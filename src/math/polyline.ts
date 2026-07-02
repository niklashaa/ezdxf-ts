// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
// Port of ezdxf/src/ezdxf/math/polyline.py
import { Vec2, Vec3, NULLVEC } from "./vector.js";
import type { UVec } from "./vector.js";
import { intersectionLineLine2d } from "./construct.js";
import { intersectionLineLine3d } from "./construct3d.js";
import { BoundingBox, BoundingBox2d } from "./bbox.js";
import type { AbstractBoundingBox } from "./bbox.js";

const REL_TOL = 1e-9;

/**
 * numpy.linspace(start, stop, num): `num` evenly spaced samples over
 * [start, stop] inclusive.
 */
function linspace(start: number, stop: number, num: number): number[] {
  if (num <= 0) return [];
  if (num === 1) return [start];
  const step = (stop - start) / (num - 1);
  const result: number[] = [];
  for (let i = 0; i < num; i++) result.push(start + i * step);
  result[num - 1] = stop; // exact endpoint like numpy
  return result;
}

/**
 * Python list indexing including negative indices; raises `RangeError`
 * (Python `IndexError`) when out of range.
 */
function pyGet<T>(arr: readonly T[], i: number): T {
  const idx = i < 0 ? i + arr.length : i;
  if (idx < 0 || idx >= arr.length) {
    throw new RangeError("index out of range");
  }
  return arr[idx]!;
}

/** Python bisect.bisect_left(a, x): leftmost insertion index keeping `a` sorted. */
function bisectLeft(a: readonly number[], x: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Construction tool for 3D polylines.
 *
 * A polyline construction tool to measure, interpolate and divide anything
 * that can be approximated or flattened into vertices. This is an immutable
 * data structure which supports the `Sequence` interface.
 *
 * PORT: Python `len(self)` maps to {@link count} because the getter name
 * `length` is used for the overall polyline length (as in upstream).
 * `__getitem__` maps to {@link at} (int) and {@link slice} (Python slices).
 */
export class ConstructionPolyline implements Iterable<Vec3> {
  private readonly _relTol: number;
  private readonly _vertices: Vec3[];
  private readonly _distances: number[];

  constructor(vertices: Iterable<UVec>, close = false, relTol: number = REL_TOL) {
    this._relTol = relTol;
    const v3list: Vec3[] = Vec3.list(vertices);
    this._vertices = v3list;
    if (close && v3list.length > 2) {
      if (!v3list[0]!.isclose(v3list[v3list.length - 1]!, this._relTol)) {
        v3list.push(v3list[0]!);
      }
    }
    this._distances = distances(v3list);
  }

  /** len(self): number of vertices. */
  get count(): number {
    return this._vertices.length;
  }

  /** iter(self) */
  [Symbol.iterator](): Iterator<Vec3> {
    return this._vertices[Symbol.iterator]();
  }

  /** vertex = self[item] for integer `item` (supports negative indices). */
  at(item: number): Vec3 {
    return pyGet(this._vertices, item);
  }

  /** self[start:stop] slice: returns a new polyline of the same type. */
  slice(start?: number, stop?: number): ConstructionPolyline {
    return new ConstructionPolyline(this._vertices.slice(start, stop), false, this._relTol);
  }

  /** Returns the overall length of the polyline. */
  get length(): number {
    if (this._distances.length) {
      return this._distances[this._distances.length - 1]!;
    }
    return 0.0;
  }

  /** Returns `true` if the polyline is closed (first vertex == last vertex). */
  get isClosed(): boolean {
    if (this._vertices.length > 2) {
      return this._vertices[0]!.isclose(
        this._vertices[this._vertices.length - 1]!,
        this._relTol,
      );
    }
    return false;
  }

  /**
   * Returns the tuple (distance from start, distance from previous vertex,
   * vertex). All distances measured along the polyline.
   */
  data(index: number): [number, number, Vec3] {
    const vertices = this._vertices;
    if (vertices.length === 0) {
      throw new Error("empty polyline");
    }
    const distances = this._distances;

    if (index === 0) {
      return [0.0, 0.0, vertices[0]!];
    }
    const prevDistance = pyGet(distances, index - 1);
    const currentDistance = pyGet(distances, index);
    const vertex = pyGet(vertices, index);
    return [currentDistance, currentDistance - prevDistance, vertex];
  }

  /**
   * Returns the data index of the exact or next data entry for the given
   * `distance`. Returns the index of last entry if `distance` > length.
   */
  indexAt(distance: number): number {
    if (distance <= 0.0) {
      return 0;
    }
    if (distance >= this.length) {
      return Math.max(0, this.count - 1);
    }
    return this._indexAt(distance);
  }

  private _indexAt(distance: number): number {
    // fast method without any checks
    return bisectLeft(this._distances, distance);
  }

  /**
   * Returns the interpolated vertex at the given `distance` from the start of
   * the polyline.
   */
  vertexAt(distance: number): Vec3 {
    if (distance < 0.0 || distance > this.length) {
      throw new Error("distance out of range");
    }
    if (this._vertices.length < 2) {
      throw new Error("not enough vertices for interpolation");
    }
    return this._vertexAt(distance);
  }

  private _vertexAt(distance: number): Vec3 {
    // fast method without any checks
    const vertices = this._vertices;
    const distances = this._distances;
    const index1 = this._indexAt(distance);
    if (index1 === 0) {
      return vertices[0]!;
    }
    let index0 = index1 - 1;
    const distance1 = distances[index1]!;
    let distance0 = distances[index0]!;
    // skip coincident vertices:
    while (index0 > 0 && distance0 === distance1) {
      index0 -= 1;
      distance0 = distances[index0]!;
    }
    if (distance0 === distance1) {
      throw new Error("internal interpolation error");
    }

    const factor = (distance - distance0) / (distance1 - distance0);
    return vertices[index0]!.lerp(vertices[index1]!, factor);
  }

  /**
   * Returns `count` interpolated vertices along the polyline. Argument `count`
   * has to be greater than 2 and the start- and end vertices are always
   * included.
   */
  *divide(count: number): Generator<Vec3> {
    if (count < 2) {
      throw new Error(`invalid count: ${count}`);
    }
    for (const distance of linspace(0.0, this.length, count)) {
      yield this._vertexAt(distance);
    }
  }

  /**
   * Returns interpolated vertices along the polyline. Each vertex has a fixed
   * distance `length` from its predecessor. Yields the last vertex if argument
   * `forceLast` is `true` even if the last distance is not equal to `length`.
   */
  *divideByLength(length: number, forceLast = false): Generator<Vec3> {
    if (length <= 0.0) {
      throw new Error(`invalid length: ${length}`);
    }
    if (this._vertices.length < 2) {
      throw new Error("not enough vertices for interpolation");
    }

    const totalLength = this.length;
    let distance = 0.0;

    let vertex: Vec3 = NULLVEC;
    while (distance <= totalLength) {
      vertex = this._vertexAt(distance);
      yield vertex;
      distance += length;
    }

    if (forceLast && !vertex.isclose(this._vertices[this._vertices.length - 1]!)) {
      yield this._vertices[this._vertices.length - 1]!;
    }
  }
}

function distances(vertices: Iterable<Vec3>): number[] {
  // distance from start vertex of the polyline to the vertex
  let currentStation = 0.0;
  const result: number[] = [];
  let prevVertex = new Vec3();
  for (const vertex of vertices) {
    if (result.length) {
      const distantVec = vertex.sub(prevVertex);
      currentStation += distantVec.magnitude;
      result.push(currentStation);
    } else {
      result.push(currentStation);
    }
    prevVertex = vertex;
  }
  return result;
}

/** Structural type of a parametrized curve providing a `point(t)` method. */
export interface SupportsPointMethod {
  point(t: number): UVec;
}

/**
 * Approximation tool for parametrized curves.
 *
 * - approximate parameter `t` for a given distance from the start of the curve
 * - approximate the distance for a given parameter `t` from the start of the curve
 *
 * These approximations can be applied to all parametrized curves which provide
 * a `point` method, like `Bezier4P`, `Bezier3P` and `BSpline`.
 */
export class ApproxParamT {
  private readonly _polyline: ConstructionPolyline;
  private readonly _maxT: number;
  private readonly _step: number;

  constructor(
    curve: SupportsPointMethod,
    { maxT = 1.0, segments = 100 }: { maxT?: number; segments?: number } = {},
  ) {
    if (!(segments > 0)) {
      throw new Error("segments must be > 0");
    }
    this._polyline = new ConstructionPolyline(
      linspace(0.0, maxT, segments + 1).map((t) => curve.point(t)),
    );
    this._maxT = maxT;
    this._step = maxT / segments;
  }

  get maxT(): number {
    return this._maxT;
  }

  get polyline(): ConstructionPolyline {
    return this._polyline;
  }

  /** Approximate parameter t for the given `distance` from the start of the curve. */
  paramT(distance: number): number {
    const poly = this._polyline;
    if (distance >= poly.length) {
      return this._maxT;
    }

    const tStep = this._step;
    const i = poly.indexAt(distance);
    const [station, d0] = poly.data(i);
    let t = tStep * i; // t for station
    if (d0 > 1e-12) {
      t -= (tStep * (station - distance)) / d0;
    }
    return Math.min(this._maxT, t);
  }

  /**
   * Approximate the distance from the start of the curve to the point `t` on
   * the curve.
   */
  distance(t: number): number {
    if (t <= 0.0) {
      return 0.0;
    }
    const poly = this._polyline;
    if (t >= this._maxT) {
      return poly.length;
    }

    const step = this._step;
    const index = Math.trunc(t / step) + 1;
    const [station, d0] = poly.data(index);
    return station - (d0 * (step * index - t)) / step;
  }
}

/**
 * Returns the intersection points for two polylines as list of `Vec2` objects,
 * the list is empty if no intersection points exist. Does not return self
 * intersection points of `p1` or `p2`. Duplicate intersection points are
 * removed from the result list, but the list does not have a particular order.
 */
export function intersectPolylines2d(
  p1: readonly Vec2[],
  p2: readonly Vec2[],
  absTol = 1e-10,
): Vec2[] {
  const intersect = new PolylineIntersection2d(p1, p2, absTol);
  intersect.execute();
  return intersect.intersections;
}

/**
 * Returns the intersection points for two polylines as list of `Vec3` objects,
 * the list is empty if no intersection points exist. Does not return self
 * intersection points of `p1` or `p2`. Duplicate intersection points are
 * removed from the result list, but the list does not have a particular order.
 */
export function intersectPolylines3d(
  p1: readonly Vec3[],
  p2: readonly Vec3[],
  absTol = 1e-10,
): Vec3[] {
  const intersect = new PolylineIntersection3d(p1, p2, absTol);
  intersect.execute();
  return intersect.intersections;
}

function divide(a: number, b: number): [number, number, number, number] {
  const m = Math.floor((a + b) / 2);
  return [a, m, m, b];
}

abstract class PolylineIntersection {
  // At each recursion level the bounding box for each half of the polyline
  // will be created two times, using a cache is an advantage:
  protected bboxCache: Map<string, AbstractBoundingBox<Vec2 | Vec3>> = new Map();
  protected abstract p1Length(): number;
  protected abstract p2Length(): number;

  protected abstract bbox1(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3>;
  protected abstract bbox2(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3>;
  protected abstract lineIntersection(s1: number, e1: number, s2: number, e2: number): void;

  execute(): void {
    const l1 = this.p1Length();
    const l2 = this.p2Length();
    if (l1 < 2 || l2 < 2) {
      // polylines with only one vertex
      return;
    }
    this.intersect(0, l1 - 1, 0, l2 - 1);
  }

  overlap(s1: number, e1: number, s2: number, e2: number): boolean {
    e1 += 1;
    e2 += 1;
    // If one part of the polylines has less than 2 vertices no intersection
    // calculation is required:
    if (e1 - s1 < 2 || e2 - s2 < 2) {
      return false;
    }

    const cache = this.bboxCache;
    const key1 = `1,${s1},${e1}`;
    let bbox1 = cache.get(key1);
    if (bbox1 === undefined) {
      bbox1 = this.bbox1(s1, e1);
      cache.set(key1, bbox1);
    }

    const key2 = `2,${s2},${e2}`;
    let bbox2 = cache.get(key2);
    if (bbox2 === undefined) {
      bbox2 = this.bbox2(s2, e2);
      cache.set(key2, bbox2);
    }
    return bbox1.hasOverlap(bbox2 as never);
  }

  intersect(s1: number, e1: number, s2: number, e2: number): void {
    if (e1 - s1 === 1 && e2 - s2 === 1) {
      this.lineIntersection(s1, e1, s2, e2);
      return;
    }
    const [s1a, e1b, s1c, e1d] = divide(s1, e1);
    const [s2a, e2b, s2c, e2d] = divide(s2, e2);

    if (this.overlap(s1a, e1b, s2a, e2b)) {
      this.intersect(s1a, e1b, s2a, e2b);
    }
    if (this.overlap(s1a, e1b, s2c, e2d)) {
      this.intersect(s1a, e1b, s2c, e2d);
    }
    if (this.overlap(s1c, e1d, s2a, e2b)) {
      this.intersect(s1c, e1d, s2a, e2b);
    }
    if (this.overlap(s1c, e1d, s2c, e2d)) {
      this.intersect(s1c, e1d, s2c, e2d);
    }
  }
}

class PolylineIntersection2d extends PolylineIntersection {
  intersections: Vec2[] = [];

  constructor(
    private p1: readonly Vec2[],
    private p2: readonly Vec2[],
    private absTol = 1e-10,
  ) {
    super();
  }

  protected p1Length(): number {
    return this.p1.length;
  }
  protected p2Length(): number {
    return this.p2.length;
  }

  protected bbox1(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3> {
    return new BoundingBox2d(this.p1.slice(s, e));
  }
  protected bbox2(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3> {
    return new BoundingBox2d(this.p2.slice(s, e));
  }

  protected lineIntersection(s1: number, e1: number, s2: number, e2: number): void {
    const line1 = [this.p1[s1]!, this.p1[e1]!];
    const line2 = [this.p2[s2]!, this.p2[e2]!];
    const p = intersectionLineLine2d(line1, line2, false, this.absTol);
    if (p !== null && !this.intersections.some((ip) => p.isclose(ip, 1e-9, this.absTol))) {
      this.intersections.push(p);
    }
  }
}

class PolylineIntersection3d extends PolylineIntersection {
  intersections: Vec3[] = [];

  constructor(
    private p1: readonly Vec3[],
    private p2: readonly Vec3[],
    private absTol = 1e-10,
  ) {
    super();
  }

  protected p1Length(): number {
    return this.p1.length;
  }
  protected p2Length(): number {
    return this.p2.length;
  }

  protected bbox1(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3> {
    return new BoundingBox(this.p1.slice(s, e));
  }
  protected bbox2(s: number, e: number): AbstractBoundingBox<Vec2 | Vec3> {
    return new BoundingBox(this.p2.slice(s, e));
  }

  protected lineIntersection(s1: number, e1: number, s2: number, e2: number): void {
    const line1 = [this.p1[s1]!, this.p1[e1]!];
    const line2 = [this.p2[s2]!, this.p2[e2]!];
    const p = intersectionLineLine3d(line1, line2, false, this.absTol);
    if (p !== null && !this.intersections.some((ip) => p.isclose(ip, 1e-9, this.absTol))) {
      this.intersections.push(p);
    }
  }
}
