// Port of upstream/src/ezdxf/tools/clipping_portal.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import {
  Matrix44,
  Vec2,
  BoundingBox2d,
  isConvexPolygon2d,
  isAxesAlignedRectangle2d,
  ClippingRect2d,
  ConvexClippingPolygon2d,
  ConcaveClippingPolygon2d,
  InvertedClippingPolygon2d,
  type Clipping,
  type UVec,
} from "../math/index.js";
import { NumpyPath2d, NumpyPoints2d } from "../npshapes.js";

/**
 * The ClippingShape defines a single clipping path and executes the clipping on
 * basic geometries (point, line, polyline, polygon, path, filled-path).
 */
export abstract class ClippingShape {
  abstract bbox(): BoundingBox2d;
  abstract isCompletelyInside(other: BoundingBox2d): boolean;
  // returning false means: I don't know!
  abstract isCompletelyOutside(other: BoundingBox2d): boolean;
  abstract clipPoint(point: Vec2): Vec2 | null;
  abstract clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
  abstract clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[];
  abstract clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[];
  abstract clipPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d>;
  abstract clipFilledPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d>;
}

interface ClippingStage {
  portal: ClippingShape;
  transform: Matrix44 | null;
}

/** The ClippingPortal manages a clipping path stack. */
export class ClippingPortal {
  private _stages: ClippingStage[] = [];

  get isActive(): boolean {
    return this._stages.length > 0;
  }

  /** Number of clipping stages currently on the stack. Used for testing. */
  get stackDepth(): number {
    return this._stages.length;
  }

  push(portal: ClippingShape, transform: Matrix44 | null): void {
    this._stages.push({ portal, transform });
  }

  pop(): void {
    if (this._stages.length) {
      this._stages.pop();
    }
  }

  foreachStage(command: (stage: ClippingStage) => boolean): void {
    for (let i = this._stages.length - 1; i >= 0; i--) {
      if (!command(this._stages[i]!)) {
        return;
      }
    }
  }

  clipPoint(point: Vec2): Vec2 | null {
    let result: Vec2 | null = point;
    this.foreachStage((stage) => {
      if (stage.transform) {
        const p = stage.transform.transform(result!);
        result = new Vec2(p.x, p.y);
      }
      result = stage.portal.clipPoint(result!);
      return result !== null;
    });
    return result;
  }

  clipLine(start: Vec2, end: Vec2): [Vec2, Vec2][] {
    let result: [Vec2, Vec2][] = [[start, end]];
    this.foreachStage((stage) => {
      const lines = result;
      result = [];
      for (let [s, e] of lines) {
        if (stage.transform) {
          const [ts, te] = [...stage.transform.fast2dTransform([s, e])];
          s = ts!;
          e = te!;
        }
        result.push(...(stage.portal.clipLine(s, e) as [Vec2, Vec2][]));
      }
      return result.length > 0;
    });
    return result;
  }

  clipPolyline(points: NumpyPoints2d): NumpyPoints2d[] {
    let result: NumpyPoints2d[] = [points];
    this.foreachStage((stage) => {
      const polylines = result;
      result = [];
      for (const polyline of polylines) {
        if (stage.transform) {
          polyline.transformInplace(stage.transform);
        }
        result.push(...stage.portal.clipPolyline(polyline));
      }
      return result.length > 0;
    });
    return result;
  }

  clipPolygon(points: NumpyPoints2d): NumpyPoints2d[] {
    let result: NumpyPoints2d[] = [points];
    this.foreachStage((stage) => {
      const polygons = result;
      result = [];
      for (const polygon of polygons) {
        if (stage.transform) {
          polygon.transformInplace(stage.transform);
        }
        result.push(...stage.portal.clipPolygon(polygon));
      }
      return result.length > 0;
    });
    return result;
  }

  clipPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): NumpyPath2d[] {
    let result: NumpyPath2d[] = [...paths];
    this.foreachStage((stage) => {
      const stagePaths = result;
      result = [];
      for (const path of stagePaths) {
        if (stage.transform) {
          path.transformInplace(stage.transform);
        }
      }
      result.push(...stage.portal.clipPaths(stagePaths, maxSagitta));
      return result.length > 0;
    });
    return result;
  }

  clipFilledPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): NumpyPath2d[] {
    let result: NumpyPath2d[] = [...paths];
    this.foreachStage((stage) => {
      const stagePaths = result;
      result = [];
      for (const path of stagePaths) {
        if (stage.transform) {
          path.transformInplace(stage.transform);
        }
      }
      result.push(...stage.portal.clipFilledPaths(stagePaths, maxSagitta));
      return result.length > 0;
    });
    return result;
  }

  transformMatrix(m: Matrix44): Matrix44 {
    for (let i = this._stages.length - 1; i >= 0; i--) {
      const transform = this._stages[i]!.transform;
      if (transform !== null) {
        m = m.mul(transform);
      }
    }
    return m;
  }
}

/**
 * Represents an arbitrary polygon as clipping shape. Removes the geometry
 * outside the clipping polygon.
 */
export class ClippingPolygon extends ClippingShape {
  protected _bbox: BoundingBox2d;
  clipper: Clipping;

  constructor(bbox: BoundingBox2d, clipper: Clipping) {
    super();
    if (!bbox.hasData) {
      throw new Error("clipping box not detectable");
    }
    this._bbox = bbox;
    this.clipper = clipper;
  }

  bbox(): BoundingBox2d {
    return this._bbox;
  }

  isCompletelyInside(_other: BoundingBox2d): boolean {
    return false; // I don't know!
  }

  isCompletelyOutside(other: BoundingBox2d): boolean {
    return !this._bbox.hasIntersection(other);
  }

  clipPoint(point: Vec2): Vec2 | null {
    if (!this.clipper.isInside(new Vec2(point.x, point.y))) {
      return null;
    }
    return point;
  }

  clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[] {
    return this.clipper.clipLine(start, end);
  }

  clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[] {
    const clipper = this.clipper;
    if (points.length === 0) {
      return [];
    }
    const polylineBbox = new BoundingBox2d(points.extents());
    if (this.isCompletelyOutside(polylineBbox)) {
      return [];
    }
    if (this.isCompletelyInside(polylineBbox)) {
      return [points];
    }
    return clipper
      .clipPolyline(points.vertices())
      .filter((part) => part.length > 0)
      .map((part) => new NumpyPoints2d(part));
  }

  clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[] {
    const clipper = this.clipper;
    if (points.length < 2) {
      return [];
    }
    const polygonBbox = new BoundingBox2d(points.extents());
    if (this.isCompletelyOutside(polygonBbox)) {
      return [];
    }
    if (this.isCompletelyInside(polygonBbox)) {
      return [points];
    }
    return clipper
      .clipPolygon(points.vertices())
      .filter((part) => part.length > 0)
      .map((part) => new NumpyPoints2d(part));
  }

  *clipPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d> {
    const clipper = this.clipper;
    for (const path of paths) {
      for (const subPath of path.subPaths()) {
        const pathBbox = new BoundingBox2d(subPath.controlVertices());
        if (!pathBbox.hasData) {
          continue;
        }
        if (this.isCompletelyInside(pathBbox)) {
          yield subPath;
          continue;
        }
        if (this.isCompletelyOutside(pathBbox)) {
          continue;
        }
        const polyline = Vec2.list(subPath.flattening(maxSagitta, 4));
        for (const part of clipper.clipPolyline(polyline)) {
          if (part.length > 0) {
            yield NumpyPath2d.fromVertices(part, false);
          }
        }
      }
    }
  }

  *clipFilledPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d> {
    const clipper = this.clipper;
    for (const path of paths) {
      for (const subPath of path.subPaths()) {
        if (subPath.length < 2) {
          continue;
        }
        const pathBbox = new BoundingBox2d(subPath.controlVertices());
        if (this.isCompletelyInside(pathBbox)) {
          yield subPath;
          continue;
        }
        if (this.isCompletelyOutside(pathBbox)) {
          continue;
        }
        for (const part of clipper.clipPolygon(
          Vec2.list(subPath.flattening(maxSagitta, 4)),
        )) {
          if (part.length > 0) {
            yield NumpyPath2d.fromVertices(part, true);
          }
        }
      }
    }
  }
}

/**
 * Represents a rectangle (edges parallel to the axes) as clipping shape.
 */
export class ClippingRect extends ClippingPolygon {
  removeAll: boolean;

  constructor(vertices: Iterable<UVec>) {
    const polygon = Vec2.list(vertices);
    const bbox = new BoundingBox2d(polygon);
    if (!bbox.hasData) {
      throw new Error("clipping box not detectable");
    }
    const size = bbox.size;
    super(bbox, new ClippingRect2d(bbox.extmin, bbox.extmax));
    this.removeAll = size.x * size.y < 1e-9;
  }

  override isCompletelyInside(other: BoundingBox2d): boolean {
    return this._bbox.contains(other);
  }

  override isCompletelyOutside(other: BoundingBox2d): boolean {
    return !this._bbox.hasIntersection(other);
  }

  override clipPoint(point: Vec2): Vec2 | null {
    if (this.removeAll) {
      return null;
    }
    return super.clipPoint(point);
  }

  override clipLine(
    start: Vec2,
    end: Vec2,
  ): readonly (readonly [Vec2, Vec2])[] {
    if (this.removeAll) {
      return [];
    }
    return this.clipper.clipLine(start, end);
  }

  override clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[] {
    if (this.removeAll) {
      return [new NumpyPoints2d([])];
    }
    return super.clipPolyline(points);
  }

  override clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[] {
    if (this.removeAll) {
      return [new NumpyPoints2d([])];
    }
    return super.clipPolygon(points);
  }

  override *clipPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d> {
    if (this.removeAll) {
      return;
    }
    yield* super.clipPaths(paths, maxSagitta);
  }

  override *clipFilledPaths(
    paths: Iterable<NumpyPath2d>,
    maxSagitta: number,
  ): IterableIterator<NumpyPath2d> {
    if (this.removeAll) {
      return;
    }
    yield* super.clipFilledPaths(paths, maxSagitta);
  }
}

/** Represents an arbitrary convex polygon as clipping shape. */
export class ConvexClippingPolygon extends ClippingPolygon {
  constructor(vertices: Iterable<UVec>) {
    const polygon = Vec2.list(vertices);
    super(new BoundingBox2d(polygon), new ConvexClippingPolygon2d(polygon));
  }

  override isCompletelyInside(_other: BoundingBox2d): boolean {
    return false; // I don't know!
  }

  override isCompletelyOutside(other: BoundingBox2d): boolean {
    return !this._bbox.hasIntersection(other);
  }
}

/** Represents an arbitrary concave polygon as clipping shape. */
export class ConcaveClippingPolygon extends ClippingPolygon {
  constructor(vertices: Iterable<UVec>) {
    const polygon = Vec2.list(vertices);
    super(new BoundingBox2d(polygon), new ConcaveClippingPolygon2d(polygon));
  }

  override isCompletelyInside(_other: BoundingBox2d): boolean {
    return false; // I don't know!
  }

  override isCompletelyOutside(other: BoundingBox2d): boolean {
    return !this._bbox.hasIntersection(other);
  }
}

/**
 * Represents an arbitrary inverted clipping polygon. Removes the geometry
 * inside the clipping polygon. The `outerBounds` must be larger than the
 * content to clip to work correctly.
 */
export class InvertedClippingPolygon extends ClippingPolygon {
  constructor(vertices: Iterable<UVec>, outerBounds: BoundingBox2d) {
    const polygon = Vec2.list(vertices);
    super(outerBounds, new InvertedClippingPolygon2d(polygon, outerBounds));
  }

  override isCompletelyInside(_other: BoundingBox2d): boolean {
    return false; // not easy to detect
  }

  override isCompletelyOutside(other: BoundingBox2d): boolean {
    return !this._bbox.hasIntersection(other);
  }
}

/** Returns the best (fastest) clipping shape for the given clipping polygon. */
export function findBestClippingShape(polygon: Iterable<UVec>): ClippingShape {
  const points = Vec2.list(polygon);
  if (isAxesAlignedRectangle2d(points)) {
    return new ClippingRect(points);
  } else if (isConvexPolygon2d(points, { strict: false })) {
    return new ConvexClippingPolygon(points);
  }
  return new ConcaveClippingPolygon(points);
}

/**
 * Returns an inverted clipping shape that removes the geometry inside the
 * clipping polygon and beyond the outer bounds.
 */
export function makeInvertedClippingShape(
  polygon: Iterable<UVec>,
  outerBounds: BoundingBox2d,
): ClippingShape {
  return new InvertedClippingPolygon(polygon, outerBounds);
}
