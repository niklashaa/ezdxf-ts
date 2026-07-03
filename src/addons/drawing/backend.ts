// Port of upstream/src/ezdxf/addons/drawing/backend.py
// Copyright (c) 2020-2023, Matthew Broadway
// License: MIT License
import { Vec2, Matrix44 } from "../../math/index.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import {
  NumpyPath2d,
  NumpyPoints2d,
  singlePaths,
} from "../../npshapes.js";
import { makePolygonStructure, windingDeconstruction } from "../../path/nesting.js";
import { Configuration } from "./config.js";
import type { Properties, BackendProperties } from "./properties.js";
import type { Color } from "./typeHints.js";

export type BkPath2d = NumpyPath2d;
export type BkPoints2d = NumpyPoints2d;
export const BkPath2d = NumpyPath2d;
export const BkPoints2d = NumpyPoints2d;

/**
 * An array of RGBA pixels. PORT: upstream uses a numpy ndarray; here only the
 * `shape` [height, width, channels] is required for the ported behavior — the
 * actual pixel manipulation (PIL) is not ported.
 */
export interface ImagePixels {
  readonly shape: readonly number[];
  data?: Uint8Array;
}

// PORT: upstream mutates a module-level list at index 13 (image height). Here
// `flipMatrix()` builds a fresh array instead, to avoid shared mutable state
// across concurrent image draws (identical result).

/** Image data. */
export class ImageData {
  image: ImagePixels;
  transform: Matrix44;
  pixelBoundaryPath: NumpyPoints2d;
  useClippingBoundary: boolean;
  removeOutside: boolean;

  constructor(args: {
    image: ImagePixels;
    transform: Matrix44;
    pixelBoundaryPath: NumpyPoints2d;
    useClippingBoundary?: boolean;
    removeOutside?: boolean;
  }) {
    this.image = args.image;
    this.transform = args.transform;
    this.pixelBoundaryPath = args.pixelBoundaryPath;
    this.useClippingBoundary = args.useClippingBoundary ?? false;
    this.removeOutside = args.removeOutside ?? true;
  }

  /** Returns the image size as tuple [width, height]. */
  imageSize(): [number, number] {
    const [imageHeight, imageWidth] = this.image.shape;
    return [imageWidth!, imageHeight!];
  }

  /**
   * Returns the transformation matrix to align the image coordinate system
   * with the WCS.
   */
  flipMatrix(): Matrix44 {
    const [, imageHeight] = this.imageSize();
    // index 13: image height
    return new Matrix44([
      1.0, 0.0, 0.0, 0.0,
      0.0, -1.0, 0.0, 0.0,
      0.0, 0.0, 1.0, 0.0,
      0.0, imageHeight, 0.0, 1.0,
    ]);
  }
}

/** Public interface for 2D rendering backends. */
export abstract class BackendInterface {
  abstract configure(config: Configuration): void;
  abstract enterEntity(entity: DXFGraphic, properties: Properties): void;
  abstract exitEntity(entity: DXFGraphic): void;
  abstract setBackground(color: Color): void;
  abstract drawPoint(pos: Vec2, properties: BackendProperties): void;
  abstract drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
  abstract drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void;
  abstract drawPath(path: BkPath2d, properties: BackendProperties): void;
  abstract drawFilledPaths(
    paths: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void;
  abstract drawFilledPolygon(
    points: BkPoints2d,
    properties: BackendProperties,
  ): void;
  abstract drawImage(imageData: ImageData, properties: BackendProperties): void;
  abstract clear(): void;
  abstract finalize(): void;
}

/** Abstract base backend with default implementations. */
export abstract class Backend extends BackendInterface {
  entityStack: [DXFGraphic, Properties][] = [];
  config: Configuration = new Configuration();

  override configure(config: Configuration): void {
    this.config = config;
  }

  override enterEntity(entity: DXFGraphic, properties: Properties): void {
    this.entityStack.push([entity, properties]);
  }

  override exitEntity(entity: DXFGraphic): void {
    const popped = this.entityStack.pop();
    if (!popped || popped[0] !== entity) {
      throw new Error("entity stack mismatch");
    }
  }

  /** Obtain the current entity being drawn. */
  get currentEntity(): DXFGraphic | null {
    return this.entityStack.length
      ? this.entityStack[this.entityStack.length - 1]![0]
      : null;
  }

  abstract override setBackground(color: Color): void;
  abstract override drawPoint(pos: Vec2, properties: BackendProperties): void;
  abstract override drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;

  /** Fast method to draw a bunch of solid lines with the same properties. */
  override drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void {
    for (const [s, e] of lines) {
      if (e.isclose(s)) {
        this.drawPoint(s, properties);
      } else {
        this.drawLine(s, e, properties);
      }
    }
  }

  /**
   * Draw an outline path. Fall-back implementation which approximates Bezier
   * curves by flattening as line segments.
   */
  override drawPath(path: BkPath2d, properties: BackendProperties): void {
    if (path.length) {
      const vertices = path.flattening(this.config.maxFlatteningDistance);
      let prev: Vec2 | undefined;
      for (const vertex of vertices) {
        if (prev !== undefined) {
          this.drawLine(prev, vertex, properties);
        }
        prev = vertex;
      }
    }
  }

  /** Draw multiple filled paths. Default: draw all paths as filled polygons. */
  override drawFilledPaths(
    paths: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void {
    for (const path of paths) {
      this.drawFilledPolygon(
        new NumpyPoints2d(path.flattening(this.config.maxFlatteningDistance)),
        properties,
      );
    }
  }

  abstract override drawFilledPolygon(
    points: BkPoints2d,
    properties: BackendProperties,
  ): void;
  abstract override drawImage(imageData: ImageData, properties: BackendProperties): void;
  abstract override clear(): void;

  override finalize(): void {}
}

/**
 * Separate paths into exterior paths and holes. Exterior paths are oriented
 * counter-clockwise, holes are oriented clockwise.
 */
export function orientedPaths(
  paths: Iterable<BkPath2d>,
): [BkPath2d[], BkPath2d[]] {
  // PORT: nesting expects SupportsBoundingBox; NumpyPath2d provides extents().
  const polygons = makePolygonStructure(singlePaths(paths) as never);
  const [externalPaths, holes] = windingDeconstruction<NumpyPath2d>(
    polygons as never,
  );
  for (const p of externalPaths) {
    p.counterClockwise();
  }
  for (const p of holes) {
    p.clockwise();
  }
  return [externalPaths, holes];
}
