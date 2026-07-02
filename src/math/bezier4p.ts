// Copyright (c) 2010-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_bezier4p.py (cubic Bézier curve Bezier4P
// plus cubic_bezier_arc_parameters / cubic_bezier_from_arc /
// cubic_bezier_from_ellipse). Behavior matched exactly per CONVENTIONS.md.
import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { arcAngleSpanDeg } from "./construct.js";
import { isClose, pyMod } from "../python.js";

/** Any point type accepted by Bezier4P: `Vec2` or `Vec3`. */
type AnyVec = Vec2 | Vec3;

// Python math.tau
const TAU = Math.PI * 2.0;

/**
 * Implements an optimized cubic Bézier curve for exact 4 control points.
 *
 * A Bézier curve is a parametric curve, parameter `t` goes from 0 to 1, where
 * 0 is the first control point and 1 is the fourth control point.
 *
 * The class supports points of type `Vec2` and `Vec3` as input, the class
 * instances are immutable.
 *
 * @typeParam T control point type (`Vec2` or `Vec3`).
 */
export class Bezier4P<T extends AnyVec = AnyVec> {
  private readonly _controlPoints: readonly [T, T, T, T];
  private readonly _offset: T;

  /**
   * @param defpoints sequence of definition points as `Vec2` or `Vec3`
   *   compatible objects.
   */
  constructor(defpoints: readonly T[]) {
    if (defpoints.length !== 4) {
      throw new Error("Four control points required.");
    }
    const first = defpoints[0]!;
    const typeName = first.constructor.name;
    if (typeName !== "Vec2" && typeName !== "Vec3") {
      throw new TypeError(`invalid point type: ${typeName}`);
    }

    // The start point is the curve offset
    const offset = first;
    this._offset = offset;
    // moving the curve to the origin reduces floating point errors:
    this._controlPoints = defpoints.map((p) => p.sub(offset as never)) as unknown as [
      T,
      T,
      T,
      T,
    ];
  }

  /** Control points as tuple of `Vec3` or `Vec2` objects. */
  get controlPoints(): readonly [T, T, T, T] {
    // ezdxf optimization: p0 is always (0, 0, 0)
    const [, p1, p2, p3] = this._controlPoints;
    const offset = this._offset;
    return [
      offset,
      p1.add(offset as never) as T,
      p2.add(offset as never) as T,
      p3.add(offset as never) as T,
    ];
  }

  /**
   * Returns direction vector of tangent for location `t` at the Bézier-curve.
   *
   * @param t curve position in the range `[0, 1]`.
   */
  tangent(t: number): T {
    if (!(0 <= t && t <= 1.0)) {
      throw new Error("t not in range [0 to 1]");
    }
    return this._getCurveTangent(t);
  }

  /**
   * Returns point for location `t` at the Bézier-curve.
   *
   * @param t curve position in the range `[0, 1]`.
   */
  point(t: number): T {
    if (!(0 <= t && t <= 1.0)) {
      throw new Error("t not in range [0 to 1]");
    }
    return this._getCurvePoint(t);
  }

  /**
   * Approximate the Bézier curve by vertices, yields `segments` + 1 vertices.
   *
   * @param segments count of segments for approximation.
   */
  *approximate(segments: number): IterableIterator<T> {
    if (segments < 1) {
      throw new Error(String(segments));
    }
    const deltaT = 1.0 / segments;
    const cp = this.controlPoints;
    yield cp[0];
    for (let segment = 1; segment < segments; segment++) {
      yield this._getCurvePoint(deltaT * segment);
    }
    yield cp[3];
  }

  /**
   * Adaptive recursive flattening. The argument `segments` is the minimum count
   * of approximation segments, if the distance from the center of the
   * approximation segment to the curve is bigger than `distance` the segment
   * will be subdivided.
   *
   * @param distance maximum distance from the center of the cubic (C3) curve to
   *   the center of the linear (C1) curve between two approximation points to
   *   determine if a segment should be subdivided.
   * @param segments minimum segment count.
   */
  *flattening(distance: number, segments = 4): IterableIterator<T> {
    const stack: [number, T][] = [];
    const dt = 1.0 / segments;
    let t0 = 0.0;
    let t1: number;
    const cp = this.controlPoints;
    let startPoint: T = cp[0];
    let endPoint: T;

    yield startPoint;
    while (t0 < 1.0) {
      t1 = t0 + dt;
      if (isClose(t1, 1.0)) {
        endPoint = cp[3];
        t1 = 1.0;
      } else {
        endPoint = this._getCurvePoint(t1);
      }

      for (;;) {
        const midT = (t0 + t1) * 0.5;
        const midPoint = this._getCurvePoint(midT);
        const chkPoint = startPoint.lerp(endPoint as never) as T;

        const d = chkPoint.distance(midPoint as never);
        if (d < distance) {
          yield endPoint;
          t0 = t1;
          startPoint = endPoint;
          const popped = stack.pop();
          if (popped !== undefined) {
            [t1, endPoint] = popped;
          } else {
            break;
          }
        } else {
          stack.push([t1, endPoint]);
          t1 = midT;
          endPoint = midPoint;
        }
      }
    }
  }

  private _getCurvePoint(t: number): T {
    // 1st control point (p0) is always (0, 0, 0)
    // => p0 * a is always (0, 0, 0)
    // add offset at last - it is maybe very large
    const [, p1, p2, p3] = this._controlPoints;
    const t2 = t * t;
    const oneMinusT = 1.0 - t;
    // a = _1_minus_t_square * _1_minus_t
    const b = 3.0 * oneMinusT * oneMinusT * t;
    const c = 3.0 * oneMinusT * t2;
    const d = t2 * t;
    return p1
      .mul(b)
      .add(p2.mul(c) as never)
      .add(p3.mul(d) as never)
      .add(this._offset as never) as T;
  }

  private _getCurveTangent(t: number): T {
    // tangent vector is independent from offset location!
    // 1st control point (p0) is always (0, 0, 0)
    // => p0 * a is always (0, 0, 0)
    const [, p1, p2, p3] = this._controlPoints;
    const t2 = t * t;
    // a = -3.0 * (1.0 - t) ** 2
    const b = 3.0 * (1.0 - 4.0 * t + 3.0 * t2);
    const c = 3.0 * t * (2.0 - 3.0 * t);
    const d = 3.0 * t2;
    return p1
      .mul(b)
      .add(p2.mul(c) as never)
      .add(p3.mul(d) as never) as T;
  }

  /**
   * Returns estimated length of Bézier-curve as approximation by line
   * `segments`.
   */
  approximatedLength(segments = 128): number {
    let length = 0.0;
    let prevPoint: T | null = null;
    for (const point of this.approximate(segments)) {
      if (prevPoint !== null) {
        length += prevPoint.distance(point as never);
      }
      prevPoint = point;
    }
    return length;
  }

  /** Returns a new Bézier-curve with reversed control point order. */
  reverse(): Bezier4P<T> {
    return new Bezier4P<T>([...this.controlPoints].reverse() as T[]);
  }

  /**
   * General transformation interface, returns a new `Bezier4P` curve as a 3D
   * curve.
   *
   * @param m 4x4 transformation `Matrix44`.
   */
  transform(m: Matrix44): Bezier4P<Vec3> {
    const defpoints = Vec3.generate(this.controlPoints);
    return new Bezier4P<Vec3>([...m.transformVertices(defpoints)]);
  }
}

/**
 * Returns an approximation for a circular 2D arc by multiple cubic
 * Bézier-curves.
 *
 * @param center circle center as `Vec3` compatible object.
 * @param radius circle radius.
 * @param startAngle start angle in degrees.
 * @param endAngle end angle in degrees.
 * @param segments count of Bézier-curve segments, at least one segment for each
 *   quarter (90 deg), 1 for as few as possible.
 */
export function* cubicBezierFromArc(
  center: UVec = [0, 0, 0],
  radius = 1,
  startAngle = 0,
  endAngle = 360,
  segments = 1,
): IterableIterator<Bezier4P<Vec3>> {
  const center_ = new Vec3(center);
  radius = Number(radius);
  const angleSpan = arcAngleSpanDeg(startAngle, endAngle);
  if (Math.abs(angleSpan) < 1e-9) {
    return;
  }

  const s = startAngle;
  // Python: math.radians(s) % math.tau
  let start = pyMod(radians(s), TAU);
  let end = radians(s + angleSpan);
  while (start > end) {
    end += TAU;
  }

  for (const controlPoints of cubicBezierArcParameters(start, end, segments)) {
    const defpoints = controlPoints.map((p) => center_.add(p.mul(radius)));
    yield new Bezier4P<Vec3>(defpoints);
  }
}

/**
 * Structural interface of `ConstructionEllipse` fields read by
 * {@link cubicBezierFromEllipse}. ellipse.ts is unported (wave 5), so this
 * function is typed against the minimal shape it actually touches.
 */
// PORT: ellipse.ts (ConstructionEllipse) is not ported yet — type the parameter
// structurally against the fields this function reads.
export interface EllipseLike {
  center: UVec;
  majorAxis: Vec3;
  minorAxis: Vec3;
  paramSpan: number;
  startParam: number;
}

/**
 * Returns an approximation for an elliptic arc by multiple cubic Bézier-curves.
 *
 * @param ellipse ellipse parameters as `ConstructionEllipse`-like object.
 * @param segments count of Bézier-curve segments, at least one segment for each
 *   quarter (π/2), 1 for as few as possible.
 */
export function* cubicBezierFromEllipse(
  ellipse: EllipseLike,
  segments = 1,
): IterableIterator<Bezier4P<Vec3>> {
  const paramSpan = ellipse.paramSpan;
  if (Math.abs(paramSpan) < 1e-9) {
    return;
  }
  let startAngle = pyMod(ellipse.startParam, TAU);
  let endAngle = startAngle + paramSpan;
  while (startAngle > endAngle) {
    endAngle += TAU;
  }

  const center = new Vec3(ellipse.center);
  const xAxis = ellipse.majorAxis;
  const yAxis = ellipse.minorAxis;
  const transform = (p: Vec3): Vec3 =>
    center.add(xAxis.mul(p.x)).add(yAxis.mul(p.y));

  for (const defpoints of cubicBezierArcParameters(startAngle, endAngle, segments)) {
    yield new Bezier4P<Vec3>(defpoints.map(transform));
  }
}

// Circular arc to Bezier curve:
// Source: https://stackoverflow.com/questions/1734745/how-to-create-circle-with-b%C3%A9zier-curves
// Optimization: https://spencermortensen.com/articles/bezier-circle/
// actual c = 0.5522847498307935  = 4.0/3.0*(sqrt(2)-1.0) and max. deviation of ~0.03%
export const DEFAULT_TANGENT_FACTOR = 4.0 / 3.0; // 1.333333333333333333
// optimal c = 0.551915024494 and max. deviation of ~0.02%
export const OPTIMIZED_TANGENT_FACTOR = 1.3324407374108935;
// Not sure if this is the correct way to apply this optimization,
// so i stick to the original version for now:
export const TANGENT_FACTOR = DEFAULT_TANGENT_FACTOR;

/**
 * Yields cubic Bézier-curve parameters for a circular 2D arc with center at
 * (0, 0) and a radius of 1 in the form of [start point, 1. control point,
 * 2. control point, end point].
 *
 * @param startAngle start angle in radians.
 * @param endAngle end angle in radians (endAngle > startAngle!).
 * @param segments count of Bézier-curve segments, at least one segment for each
 *   quarter (π/2).
 */
export function* cubicBezierArcParameters(
  startAngle: number,
  endAngle: number,
  segments = 1,
): IterableIterator<[Vec3, Vec3, Vec3, Vec3]> {
  if (segments < 1) {
    throw new Error("Invalid argument segments (>= 1).");
  }
  const deltaAngle = endAngle - startAngle;
  let arcCount: number;
  if (deltaAngle > 0) {
    // PORT: tolerate 1-ULP noise in deltaAngle (e.g. a ~180° bulge arc whose
    // paramSpan computes to PI+1ULP where CPython's operation order yields
    // exactly PI) — without this the ceil emits an extra Bezier segment and
    // control-vertex counts diverge from upstream.
    arcCount = Math.max(
      Math.ceil((deltaAngle / Math.PI) * 2.0 - 1e-12),
      segments,
    );
  } else {
    throw new Error("Delta angle from start- to end angle has to be > 0.");
  }

  const segmentAngle = deltaAngle / arcCount;
  const tangentLength = TANGENT_FACTOR * Math.tan(segmentAngle / 4.0);

  let angle = startAngle;
  let endPoint = Vec3.fromAngle(angle);
  for (let i = 0; i < arcCount; i++) {
    const startPoint = endPoint;
    angle += segmentAngle;
    endPoint = Vec3.fromAngle(angle);
    const controlPoint1 = startPoint.add([
      -startPoint.y * tangentLength,
      startPoint.x * tangentLength,
    ]);
    const controlPoint2 = endPoint.add([
      endPoint.y * tangentLength,
      -endPoint.x * tangentLength,
    ]);
    yield [startPoint, controlPoint1, controlPoint2, endPoint];
  }
}

// PORT: TODO dedupe — Python `math.radians`. vector.ts has a private `radians`
// but does not export it; keep a local copy rather than adding an export to a
// file another agent may be editing.
function radians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}
