// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/shape.py — Shape2d construction tool.
// Behavior matched exactly per CONVENTIONS.md.
//
// PORT: upstream stores the vertices in a `NumpyPoints2d` (ezdxf.npshapes) as a
// compact numpy array purely as a storage/perf optimization. That backend is
// not ported here; vertices are stored directly as a `Vec2[]`. All observable
// behavior (transform, bbox, indexing, len) is preserved.
import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { BoundingBox2d } from "./bbox.js";
import { convexHull2d } from "./construct2d.js";

/**
 * Construction tools for 2D shapes.
 *
 * A 2D geometry object as list of `Vec2` objects, vertices can be moved,
 * rotated and scaled.
 */
export class Shape2d {
  private _vertices: Vec2[];

  /**
   * @param vertices iterable of `Vec2` compatible objects.
   */
  constructor(vertices?: Iterable<UVec>) {
    this._vertices = vertices != null ? Vec2.list(vertices) : [];
  }

  get vertices(): Vec2[] {
    return this._vertices.slice();
  }

  /** Returns the bounding box of the shape. */
  get boundingBox(): BoundingBox2d {
    return new BoundingBox2d(this._vertices);
  }

  copy(): Shape2d {
    const ctor = this.constructor as new () => Shape2d;
    const clone = new ctor();
    clone._vertices = this._vertices.slice();
    return clone;
  }

  private transformInplace(m: Matrix44): void {
    if (this._vertices.length === 0) {
      return;
    }
    const array = this._vertices.map((v) => [v.x, v.y]);
    m.transformArrayInplace(array, 2);
    this._vertices = array.map((row) => new Vec2(row[0]!, row[1]!));
  }

  /** Translate shape about `vector`. */
  translate(vector: UVec): void {
    const offset = new Vec2(vector);
    this.transformInplace(Matrix44.translate(offset.x, offset.y, 0));
  }

  /** Scale shape about `sx` in x-axis and `sy` in y-axis. */
  scale(sx = 1.0, sy = 1.0): void {
    this.transformInplace(Matrix44.scale(sx, sy, 1));
  }

  /** Scale shape uniform about `scale` in x- and y-axis. */
  scaleUniform(scale: number): void {
    this.transformInplace(Matrix44.scale(scale, scale, 1));
  }

  /** Rotate shape around rotation `center` about `angle` in degrees. */
  rotate(angle: number, center?: UVec): void {
    this.rotateRad((angle * Math.PI) / 180, center);
  }

  /** Rotate shape around rotation `center` about `angle` in radians. */
  rotateRad(angle: number, center?: UVec): void {
    let m = Matrix44.zRotate(angle);
    if (center != null) {
      const p = new Vec2(center);
      m = Matrix44.translate(-p.x, -p.y, 0)
        .matmul(m)
        .matmul(Matrix44.translate(p.x, p.y, 0));
    }
    this.transformInplace(m);
  }

  /**
   * Returns a new offset shape, for more information see also the
   * `offset_vertices_2d` function.
   *
   * @param offset line offset perpendicular to direction of shape segments
   *   defined by vertices order, offset > 0 is 'left' of line segment,
   *   offset < 0 is 'right' of line segment
   * @param closed `true` to handle as closed shape
   */
  // PORT: TODO — depends on ezdxf.math.offset2d.offset_vertices_2d, which is
  // not ported yet (wave 4; pulls in line.py / ConstructionRay). Wire this up
  // once offset2d.ts lands.
  offset(_offset: number, _closed = false): Shape2d {
    throw new Error(
      "Shape2d.offset() not implemented: offset2d module not ported yet",
    );
  }

  /** Returns convex hull as new shape. */
  convexHull(): Shape2d {
    const ctor = this.constructor as new (vertices?: Iterable<UVec>) => Shape2d;
    return new ctor(convexHull2d(this._vertices));
  }

  // Sequence interface

  /** Returns `count` of vertices. */
  get length(): number {
    return this._vertices.length;
  }

  /** Get vertex by index `item` (supports negative indices like Python). */
  at(item: number): Vec2 {
    const n = this._vertices.length;
    const idx = item < 0 ? n + item : item;
    const v = this._vertices[idx];
    if (v === undefined) {
      throw new RangeError("shape index out of range");
    }
    return v;
  }

  *[Symbol.iterator](): IterableIterator<Vec2> {
    yield* this._vertices;
  }

  /**
   * Append single `vertex`.
   *
   * @param vertex vertex as `Vec2` compatible object
   */
  append(vertex: UVec): void {
    this.extend([vertex]);
  }

  /**
   * Append multiple `vertices`.
   *
   * @param vertices iterable of vertices as `Vec2` compatible objects
   */
  extend(vertices: Iterable<UVec>): void {
    this._vertices = this._vertices.concat(Vec2.list(vertices));
  }
}
