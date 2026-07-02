// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
// Port of ezdxf/src/ezdxf/math/curvetools.py
import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BSpline } from "./bspline.js";
import { Bezier4P } from "./bezier4p.js";
import { Bezier3P } from "./bezier3p.js";
import { BoundingBox } from "./bbox.js";
import { cubicEquation } from "./linalg.js";
import { isClose } from "../python.js";

type AnyVec = Vec2 | Vec3;
export type AnyBezier = Bezier3P | Bezier4P;

/**
 * Convert quadratic Bézier curves (`Bezier3P`) into cubic Bézier curves
 * (`Bezier4P`).
 */
export function quadraticToCubicBezier<T extends AnyVec>(curve: Bezier3P<T>): Bezier4P<T> {
  const [start, control, end] = curve.controlPoints;
  const control1 = start.add(control.sub(start as never).mul(2).div(3) as never);
  const control2 = end.add(control.sub(end as never).mul(2).div(3) as never);
  return new Bezier4P<T>([start, control1 as T, control2 as T, end]);
}

/**
 * Convert multiple quadratic or cubic Bézier curves into a single cubic
 * B-spline.
 *
 * For good results the curves must be lined up seamlessly, i.e. the starting
 * point of the following curve must be the same as the end point of the
 * previous curve. G1 continuity or better at the connection points of the
 * Bézier curves is required to get best results.
 */
export function bezierToBspline(curves: Iterable<AnyBezier>): BSpline {
  // Source: https://math.stackexchange.com/questions/2960974/convert-continuous-bezier-curve-to-b-spline
  function getPoints(bezier: AnyBezier): readonly AnyVec[] {
    const points = bezier.controlPoints;
    if (points.length < 4) {
      return quadraticToCubicBezier(bezier as Bezier3P).controlPoints;
    }
    return points;
  }

  const bezierCurvePoints = [...curves].map((c) => getPoints(c));
  if (bezierCurvePoints.length === 0) {
    throw new Error("one or more Bézier curves required");
  }
  // Control points of the B-spline are the same as of the Bézier curves.
  // Remove duplicate control points at start and end of the curves.
  const controlPoints: AnyVec[] = [...bezierCurvePoints[0]!];
  for (const c of bezierCurvePoints.slice(1)) {
    controlPoints.push(...c.slice(1));
  }
  const knots: number[] = [0, 0, 0, 0]; // multiplicity of the 1st and last control point is 4
  const n = bezierCurvePoints.length;
  for (let k = 1; k < n; k++) {
    knots.push(k, k, k); // multiplicity of the inner control points is 3
  }
  knots.push(n, n, n, n);
  return new BSpline(controlPoints, 4, knots);
}

/** Returns `true` if the given adjacent Bézier curves have G1 continuity. */
export function haveBezierCurvesG1Continuity(
  b1: AnyBezier,
  b2: AnyBezier,
  g1Tol = 1e-4,
): boolean {
  const b1Pnts = b1.controlPoints;
  const b2Pnts = b2.controlPoints;

  if (!b1Pnts[b1Pnts.length - 1]!.isclose(b2Pnts[0]! as never)) {
    return false; // start- and end point are not close enough
  }

  let te: AnyVec;
  try {
    te = b1Pnts[b1Pnts.length - 1]!.sub(b1Pnts[b1Pnts.length - 2]! as never).normalize();
  } catch {
    return false; // tangent calculation not possible
  }

  let ts: AnyVec;
  try {
    ts = b2Pnts[1]!.sub(b2Pnts[0]! as never).normalize();
  } catch {
    return false; // tangent calculation not possible
  }

  // 0 = normal; 1 = same direction; -1 = opposite direction
  return isClose(te.dot(ts as never), 1.0, 1e-9, g1Tol);
}

export function reverseBezierCurves(curves: AnyBezier[]): AnyBezier[] {
  const reversed = curves.map((c) => c.reverse());
  reversed.reverse();
  return reversed;
}

/**
 * Split a Bézier curve at parameter `t`.
 *
 * Returns the control points for two new Bézier curves of the same degree and
 * type as the input curve. (source: pomax)
 *
 * @param controlPoints of the Bézier curve as `Vec2` or `Vec3` objects.
 *   Requires 3 points for a quadratic curve, 4 points for a cubic curve, ...
 * @param t parameter where to split the curve in the range [0, 1]
 */
export function splitBezier<T extends AnyVec>(
  controlPoints: readonly T[],
  t: number,
): [T[], T[]] {
  if (controlPoints.length < 2) {
    throw new Error("2 or more control points required");
  }
  if (t < 0.0 || t > 1.0) {
    throw new Error("parameter `t` must be in range [0, 1]");
  }
  const left: T[] = [];
  const right: T[] = [];

  function split(points: readonly T[]): void {
    const n = points.length - 1;
    left.push(points[0]!);
    right.push(points[n]!);
    if (n === 0) {
      return;
    }
    const next: T[] = [];
    for (let i = 0; i < n; i++) {
      const a = (points[i] as Vec3).mul(1.0 - t);
      const b = (points[i + 1] as Vec3).mul(t);
      next.push(a.add(b) as unknown as T);
    }
    split(next);
  }

  split(controlPoints);
  return [left, right];
}

/**
 * Returns a quadratic Bézier curve `Bezier3P` from three points. The curve
 * starts at `p1`, goes through `p2` and ends at `p3`. (source: pomax)
 */
export function quadraticBezierFrom3p(p1: UVec, p2: UVec, p3: UVec): Bezier3P<Vec3> {
  function uFunc(t: number): number {
    const mt = 1.0 - t;
    const mt2 = mt * mt;
    return mt2 / (t * t + mt2);
  }

  function ratio(t: number): number {
    const t2 = t * t;
    const mt = 1.0 - t;
    const mt2 = mt * mt;
    return Math.abs((t2 + mt2 - 1.0) / (t2 + mt2));
  }

  const s = new Vec3(p1);
  const b = new Vec3(p2);
  const e = new Vec3(p3);
  const d1 = s.sub(b).magnitude;
  const d2 = e.sub(b).magnitude;
  const t = d1 / (d1 + d2);
  const u = uFunc(t);
  const c = s.mul(u).add(e.mul(1.0 - u));
  const a = b.add(b.sub(c).div(ratio(t)));
  return new Bezier3P<Vec3>([s, a, e]);
}

/**
 * Returns a cubic Bézier curve `Bezier4P` from three points. The curve starts
 * at `p1`, goes through `p2` and ends at `p3`. (source: pomax)
 */
export function cubicBezierFrom3p(p1: UVec, p2: UVec, p3: UVec): Bezier4P<Vec3> {
  const qbez = quadraticBezierFrom3p(p1, p2, p3);
  return quadraticToCubicBezier(qbez);
}

/** Returns the `BoundingBox` of a cubic Bézier curve of type `Bezier4P`. */
export function cubicBezierBbox(curve: Bezier4P, absTol = 1e-12): BoundingBox {
  const cp = curve.controlPoints;
  const points: AnyVec[] = [cp[0]!, cp[3]!];
  // zip(*cp): iterate over each axis (x, y, z), collecting the 4 control-point
  // components for that axis.
  const comps = cp.map((p) => [...p]);
  const nAxis = comps[0]!.length;
  for (let ax = 0; ax < nAxis; ax++) {
    const p1 = comps[0]![ax]!;
    const p2 = comps[1]![ax]!;
    const p3 = comps[2]![ax]!;
    const p4 = comps[3]![ax]!;
    const a = 3.0 * (-p1 + 3.0 * p2 - 3.0 * p3 + p4);
    const b = 6.0 * (p1 - 2.0 * p2 + p3);
    const c = 3.0 * (p2 - p1);
    if (Math.abs(a) < absTol) {
      let t: number;
      if (Math.abs(b) < absTol) {
        t = -c; // or skip this case?
      } else {
        t = -c / b;
      }
      if (0.0 < t && t < 1.0) {
        points.push(curve.point(t));
      }
      continue;
    }

    const disc = b * b - 4.0 * a * c;
    if (disc < 0) {
      // domain error (math.sqrt raises ValueError)
      continue;
    }
    const sqrtBb4ac = Math.sqrt(disc);
    const aa = 2.0 * a;
    let t = (-b + sqrtBb4ac) / aa;
    if (0.0 < t && t < 1.0) {
      points.push(curve.point(t));
    }
    t = (-b - sqrtBb4ac) / aa;
    if (0.0 < t && t < 1.0) {
      points.push(curve.point(t));
    }
  }
  return new BoundingBox(points);
}

/** Returns the `BoundingBox` of a quadratic Bézier curve of type `Bezier3P`. */
export function quadraticBezierBbox(curve: Bezier3P, absTol = 1e-12): BoundingBox {
  return cubicBezierBbox(quadraticToCubicBezier(curve), absTol);
}

function bezier4poly(
  a: number,
  b: number,
  c: number,
  d: number,
): [number, number, number, number] {
  const a3 = a * 3.0;
  const b3 = b * 3.0;
  const c3 = c * 3.0;
  return [-a + b3 - c3 + d, a3 - b * 6.0 + c3, -a3 + b3, a];
}

/**
 * Returns the parameters of the intersection points between the ray defined by
 * two points `p0` and `p1` and the cubic Bézier curve defined by four control
 * points `cp`.
 */
export function intersectionParamsRayCubicBezier(
  p0: AnyVec,
  p1: AnyVec,
  cp: readonly AnyVec[],
): number[] {
  const A = p1.y - p0.y;
  const B = p0.x - p1.x;
  const C = p0.x * (p0.y - p1.y) + p0.y * (p1.x - p0.x);

  const [c0, c1, c2, c3] = cp;
  const bx = bezier4poly(c0!.x, c1!.x, c2!.x, c3!.x);
  const by = bezier4poly(c0!.y, c1!.y, c2!.y, c3!.y);
  return cubicEquation(
    A * bx[0] + B * by[0],
    A * bx[1] + B * by[1],
    A * bx[2] + B * by[2],
    A * bx[3] + B * by[3] + C,
  )
    .filter((v) => 0.0 <= v && v <= 1.0)
    .sort((x, y) => x - y);
}

/**
 * Returns the intersection points between the `ray` defined by two points `p0`
 * and `p1` and the given cubic Bézier `curve`. Ignores the z-axis of 3D curves.
 *
 * Returns 0-3 intersection points as `Vec2` objects in the order start- to end
 * point of the curve.
 */
export function intersectionRayCubicBezier2d(
  p0: UVec,
  p1: UVec,
  curve: Bezier4P,
): readonly Vec2[] {
  const params = intersectionParamsRayCubicBezier(
    new Vec2(p0),
    new Vec2(p1),
    curve.controlPoints,
  );
  return Vec2.tuple(params.map((t) => curve.point(t)));
}
