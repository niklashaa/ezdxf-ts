// Copyright (c) 2012-2025, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/bspline.py — B-splines, global/local/rational
// interpolation, knot generation and B-spline tools. Ported behavior-exactly
// per CONVENTIONS.md.
//
// numpy usages are hand-rolled: np.array/np.zeros -> nested number[] arrays,
// np.linspace/np.cumsum/np.unique/np.searchsorted -> local helpers, and the
// numpy-based solver dispatch goes through the ported linalg module.
import { Vec3, NULLVEC, type UVec } from "./vector.js";
import { Basis, Evaluator } from "./bsplineCore.js";
import {
  createTVector,
  estimateEndTangentMagnitude,
  estimateTangents,
} from "./parametrize.js";
// Upstream `bspline.py` imports create_t_vector into its namespace via
// `from ezdxf.math import ... create_t_vector`; test_624 relies on it being
// importable from the bspline module, so re-export it here.
export { createTVector } from "./parametrize.js";
import { distancePointLine3d } from "./construct3d.js";
import { arcAngleSpanDeg } from "./construct.js";
import { BoundingBox } from "./bbox.js";
import * as linalg from "./linalg.js";
import { DXFValueError } from "../lldxf/const.js";
import { isClose, pyRound } from "../python.js";
import type { Matrix44 } from "./matrix44.js";
import { cubicBezierInterpolation } from "./bezierInterpolation.js";
import type { Bezier4P } from "./bezier4p.js";

// ---------------------------------------------------------------------------
// numpy helpers
// ---------------------------------------------------------------------------

/** np.linspace(start, stop, num) with endpoint=True. */
function linspace(start: number, stop: number, num: number): number[] {
  if (num <= 0) return [];
  if (num === 1) return [start];
  const step = (stop - start) / (num - 1);
  const result: number[] = [];
  for (let i = 0; i < num; i++) result.push(start + i * step);
  // ensure exact endpoint like numpy
  result[num - 1] = stop;
  return result;
}

/** np.unique(np.array(a)): sorted unique values. */
function uniqueSorted(a: readonly number[]): number[] {
  const sorted = [...a].sort((x, y) => x - y);
  const result: number[] = [];
  for (const v of sorted) {
    if (result.length === 0 || result[result.length - 1] !== v) result.push(v);
  }
  return result;
}

/** np.cumsum. */
function cumsum(a: readonly number[]): number[] {
  const result: number[] = [];
  let s = 0.0;
  for (const v of a) {
    s += v;
    result.push(s);
  }
  return result;
}

/** np.searchsorted(a, v, side="right"): first index i with a[i] > v. */
function searchsortedRight(a: readonly number[], v: number): number {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (v < a[mid]!) {
      hi = mid;
    } else {
      lo = mid + 1;
    }
  }
  return lo;
}

/** numpy.isclose(a, b): |a - b| <= atol + rtol*|b|, atol=1e-8, rtol=1e-5. */
function npIsClose(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-8 + 1e-5 * Math.abs(b);
}

/** Python list slice assignment `arr[start:stop] = values` (variable length). */
function spliceAssign<T>(arr: T[], start: number, stop: number, values: T[]): void {
  arr.splice(start, stop - start, ...values);
}

/** Converts a list of Vec3 into a matrix of rows [x, y, z] (like np.array). */
function pointsToRows(points: readonly Vec3[]): number[][] {
  return points.map((v) => [v.x, v.y, v.z]);
}

// ---------------------------------------------------------------------------
// high level functions
// ---------------------------------------------------------------------------

/**
 * Returns a cubic BSpline from fit points as close as possible to common CAD
 * applications like BricsCAD.
 */
export function fitPointsToCadCv(
  fitPoints: Iterable<UVec>,
  tangents?: Iterable<UVec>,
): BSpline {
  const points = Vec3.list(fitPoints);
  if (points.length < 2) {
    throw new Error("two or more points required ");
  }

  if (tangents === undefined) {
    const [controlPoints, knots] = cadFitPointInterpolation(points);
    return new BSpline(controlPoints, 4, knots);
  }
  const t = Vec3.list(tangents);
  const [m1, m2] = estimateEndTangentMagnitude(points, "chord");
  const startTangent = t[0]!.normalize(m1);
  const endTangent = t[t.length - 1]!.normalize(m2);

  return globalBsplineInterpolation(points, 3, [startTangent, endTangent], "chord");
}

/**
 * Returns a cubic BSpline from fit points **without** end tangents, using cubic
 * Bézier interpolation to create multiple Bézier curves combined into a single
 * B-spline.
 */
export function fitPointsToCubicBezier(fitPoints: Iterable<UVec>): BSpline {
  const points = Vec3.list(fitPoints);
  if (points.length < 2) {
    throw new Error("two or more points required ");
  }

  const bezierCurves = cubicBezierInterpolation(points);
  return bezierToBspline(bezierCurves);
}

/**
 * PORT: ezdxf.math.curvetools.bezier_to_bspline restricted to the cubic case.
 * cubicBezierInterpolation always yields Bezier4P curves (4 control points), so
 * the quadratic-to-cubic branch of the upstream helper is never reached here.
 * curvetools is ported in a later wave; this inlines only what
 * fitPointsToCubicBezier needs.
 */
function bezierToBspline(curves: Iterable<Bezier4P<Vec3>>): BSpline {
  const bezierCurvePoints = [...curves].map((c) => c.controlPoints);
  if (bezierCurvePoints.length === 0) {
    throw new Error("one or more Bézier curves required");
  }
  const controlPoints: Vec3[] = [...bezierCurvePoints[0]!];
  for (const c of bezierCurvePoints.slice(1)) {
    controlPoints.push(...c.slice(1));
  }
  const knots: number[] = [0, 0, 0, 0];
  const n = bezierCurvePoints.length;
  for (let k = 1; k < n; k++) knots.push(k, k, k);
  knots.push(n, n, n, n);
  return new BSpline(controlPoints, 4, knots);
}

/**
 * B-spline interpolation by the Global Curve Interpolation, given the fit
 * points and the degree of the B-spline.
 */
export function globalBsplineInterpolation(
  fitPoints: Iterable<UVec>,
  degree = 3,
  tangents?: Iterable<UVec>,
  method = "chord",
): BSpline {
  const fitPointsList = Vec3.list(fitPoints);
  let count = fitPointsList.length;
  const order = degree + 1;

  if (tangents !== undefined) {
    // two control points for tangents will be added
    count += 2;
  }
  if (order > count && tangents === undefined) {
    throw new Error(`More fit points required for degree ${degree}`);
  }

  const tVector = createTVector(fitPointsList, method);
  // natural knot generation for uneven degrees else averaged
  const knotGenerationMethod = degree % 2 ? "natural" : "average";
  let controlPoints: Vec3[];
  let knots: number[];
  if (tangents !== undefined) {
    const tangentsList = Vec3.list(tangents);
    if (tangentsList.length === 2) {
      [controlPoints, knots] = globalBsplineInterpolationEndTangents(
        fitPointsList,
        tangentsList[0]!,
        tangentsList[1]!,
        degree,
        tVector,
        knotGenerationMethod,
      );
    } else if (tangentsList.length === fitPointsList.length) {
      [controlPoints, knots] = globalBsplineInterpolationFirstDerivatives(
        fitPointsList,
        tangentsList,
        degree,
        tVector,
      );
    } else {
      throw new Error(
        "Invalid count of tangents, two tangents as start- and end " +
          "tangent constrains or one tangent for each fit point.",
      );
    }
  } else {
    [controlPoints, knots] = unconstrainedGlobalBsplineInterpolation(
      fitPointsList,
      degree,
      tVector,
      knotGenerationMethod,
    );
  }
  return new BSpline(controlPoints, order, knots);
}

/**
 * B-spline interpolation by 'Local Cubic Curve Interpolation', which creates a
 * B-spline from fit points and estimated tangent directions.
 */
export function localCubicBsplineInterpolation(
  fitPoints: Iterable<UVec>,
  method = "5-points",
  tangents?: Iterable<UVec>,
): BSpline {
  const fitPointsList = Vec3.list(fitPoints);
  let tangentsList: Vec3[];
  if (tangents !== undefined) {
    tangentsList = Vec3.list(tangents);
  } else {
    tangentsList = estimateTangents(fitPointsList, method);
  }
  const [controlPoints, knots] = localCubicBsplineInterpolationFromTangents(
    fitPointsList,
    tangentsList,
  );
  return new BSpline(controlPoints, 4, knots);
}

/** Returns the count of required knot-values for a B-spline. */
export function requiredKnotValues(count: number, order: number): number {
  const k = Math.trunc(order);
  const n = Math.trunc(count) - 1;
  const p = k - 1;
  if (!(2 <= k && k <= n + 1)) {
    throw new DXFValueError("Invalid count/order combination");
  }
  // n + p + 2 = count + order
  return n + p + 2;
}

/** Returns the count of required fit points to calculate the spline control points. */
export function requiredFitPoints(order: number, tangents = true): number {
  if (tangents) {
    order -= 2;
  }
  return Math.max(order, 2);
}

/** Returns the required count of control points for a valid B-spline. */
export function requiredControlPoints(order: number): number {
  return Math.max(order, 2);
}

/** Normalize knot vector into range [0, 1]. */
export function normalizeKnots(knots: readonly number[]): number[] {
  const minVal = knots[0]!;
  const maxVal = knots[knots.length - 1]! - minVal;
  return knots.map((v) => (v - minVal) / maxVal);
}

/** Returns a uniform knot vector for a B-spline of `order` and `count` control points. */
export function uniformKnotVector(
  count: number,
  order: number,
  normalize = false,
): number[] {
  const maxValue = normalize ? count + order - 1 : 1.0;
  const result: number[] = [];
  for (let k = 0; k < count + order; k++) result.push(k / maxValue);
  return result;
}

/** Returns an open (clamped) uniform knot vector. */
export function openUniformKnotVector(
  count: number,
  order: number,
  normalize = false,
): number[] {
  const k = count - order;
  let maxValue: number;
  let tail: number[];
  if (normalize) {
    maxValue = count - order + 1;
    tail = new Array<number>(order).fill(1.0);
  } else {
    maxValue = 1.0;
    tail = new Array<number>(order).fill(1.0 + k);
  }

  const knots = new Array<number>(order).fill(0.0);
  for (let v = 0; v < k; v++) knots.push((1.0 + v) / maxValue);
  knots.push(...tail);
  return knots;
}

/** Returns a 'clamped' knot vector for B-splines, normalized in the range [0, 1]. */
export function knotsFromParametrization(
  n: number,
  p: number,
  t: Iterable<number>,
  method = "average",
  constrained = false,
): number[] {
  const order = Math.trunc(p + 1);
  if (order > n + 1) {
    throw new DXFValueError("Invalid n/p combination, more fit points required.");
  }

  const tArr = [...t].map((v) => Number(v));
  if (tArr[0] !== 0.0 || !isClose(tArr[tArr.length - 1]!, 1.0)) {
    throw new Error("Parametrization vector t has to be normalized.");
  }

  if (method === "average") {
    return constrained
      ? averagedKnotsConstrained(n, p, tArr)
      : averagedKnotsUnconstrained(n, p, tArr);
  } else if (method === "natural") {
    return constrained
      ? naturalKnotsConstrained(n, p, tArr)
      : naturalKnotsUnconstrained(n, p, tArr);
  } else {
    throw new Error(`Unknown knot generation method: ${method}`);
  }
}

/** Returns an averaged knot vector from parametrization vector `t` (unconstrained). */
export function averagedKnotsUnconstrained(
  n: number,
  p: number,
  t: readonly number[],
): number[] {
  console.assert(t[0] === 0.0);
  console.assert(isClose(t[t.length - 1]!, 1.0));

  const knots = new Array<number>(p + 1).fill(0.0);
  for (let j = 1; j < n - p + 1; j++) {
    let s = 0.0;
    for (let i = j; i < j + p; i++) s += t[i]!;
    knots.push(s / p);
  }
  if (knots[knots.length - 1]! > 1.0) {
    throw new Error("Normalized [0, 1] values required");
  }
  knots.push(...new Array<number>(p + 1).fill(1.0));
  return knots;
}

/** Returns an averaged knot vector from parametrization vector `t` (constrained). */
export function averagedKnotsConstrained(
  n: number,
  p: number,
  t: readonly number[],
): number[] {
  console.assert(t[0] === 0.0);
  console.assert(isClose(t[t.length - 1]!, 1.0));

  const knots = new Array<number>(p + 1).fill(0.0);
  for (let j = 0; j < n - p; j++) {
    let s = 0.0;
    for (let i = j; i < j + p - 1; i++) s += t[i]!;
    knots.push(s / p);
  }
  knots.push(...new Array<number>(p + 1).fill(1.0));
  return knots;
}

/** Returns a 'natural' knot vector from parametrization vector `t` (unconstrained). */
export function naturalKnotsUnconstrained(
  n: number,
  p: number,
  t: readonly number[],
): number[] {
  console.assert(t[0] === 0.0);
  console.assert(isClose(t[t.length - 1]!, 1.0));

  const knots = new Array<number>(p + 1).fill(0.0);
  knots.push(...t.slice(2, n - p + 2));
  knots.push(...new Array<number>(p + 1).fill(1.0));
  return knots;
}

/** Returns a 'natural' knot vector from parametrization vector `t` (constrained). */
export function naturalKnotsConstrained(
  n: number,
  p: number,
  t: readonly number[],
): number[] {
  console.assert(t[0] === 0.0);
  console.assert(isClose(t[t.length - 1]!, 1.0));

  const knots = new Array<number>(p + 1).fill(0.0);
  knots.push(...t.slice(1, n - p + 1));
  knots.push(...new Array<number>(p + 1).fill(1.0));
  return knots;
}

/**
 * Returns a knot vector from parametrization vector `t` for a B-spline
 * constrained by first derivatives at all fit points.
 */
export function doubleKnots(n: number, p: number, t: readonly number[]): number[] {
  console.assert(t[0] === 0.0);
  console.assert(isClose(t[t.length - 1]!, 1.0));

  const u = new Array<number>(p + 1).fill(0.0);
  let prevT = 0.0;

  const u1: number[] = [];
  for (const t1 of t.slice(1, -1)) {
    if (p === 2) {
      // add one knot between prev_t and t
      u1.push((prevT + t1) / 2.0);
      u1.push(t1);
    } else {
      if (prevT === 0.0) {
        // first knot
        u1.push(t1 / 2);
      } else {
        // add one knot at the 1st third and one knot at the 2nd third
        u1.push((2 * prevT + t1) / 3.0);
        u1.push((prevT + 2 * t1) / 3.0);
      }
    }
    prevT = t1;
  }
  u.push(...u1.slice(0, n * 2 - p));
  u.push((t[t.length - 2]! + 1.0) / 2.0); // last knot
  u.push(...new Array<number>(p + 1).fill(1.0));
  return u;
}

/** Returns best suited linear equation solver depending on matrix configuration. */
function getBestSolver(
  matrix: number[][] | linalg.Matrix,
  degree: number,
): linalg.Solver {
  let m: linalg.Matrix;
  if (!(matrix instanceof linalg.Matrix)) {
    m = new linalg.Matrix(matrix);
  } else {
    m = matrix;
  }

  if (m.nrows < 20) {
    // use default equation solver
    return new linalg.NumpySolver(m.matrix);
  } else {
    const [m1, m2] = linalg.detectBandedMatrix(m, false);
    const A = linalg.compactBandedMatrix(m, m1, m2);
    return new linalg.BandedMatrixLU(A, m1, m2);
  }
}

/**
 * Interpolates the control points for a B-spline by global interpolation from
 * fit points without any constraints.
 */
export function unconstrainedGlobalBsplineInterpolation(
  fitPoints: readonly Vec3[],
  degree: number,
  tVector: readonly number[],
  knotGenerationMethod = "average",
): [Vec3[], number[]] {
  const knots = knotsFromParametrization(
    fitPoints.length - 1,
    degree,
    tVector,
    knotGenerationMethod,
    false,
  );
  const N = new Basis(knots, degree + 1, fitPoints.length);
  const solver = getBestSolver(
    tVector.map((t) => N.basisVector(t)),
    degree,
  );
  const matB = pointsToRows(fitPoints);
  const controlPoints = solver.solveMatrix(matB);
  return [Vec3.list(controlPoints.rows()), knots];
}

/**
 * Calculates the control points for a B-spline by global interpolation from fit
 * points and the 1st derivative of the start- and end point as constraints.
 */
export function globalBsplineInterpolationEndTangents(
  fitPoints: readonly Vec3[],
  startTangent: Vec3,
  endTangent: Vec3,
  degree: number,
  tVector: readonly number[],
  knotGenerationMethod = "average",
): [Vec3[], number[]] {
  const fp = [...fitPoints]; // upstream mutates this list with inserts
  const n = fp.length - 1;
  const p = degree;
  if (degree > 3) {
    // 'average' produces weird results for degree > 3, 'natural' is better
    knotGenerationMethod = "natural";
  }
  const knots = knotsFromParametrization(
    n + 2,
    p,
    tVector,
    knotGenerationMethod,
    true,
  );

  const N = new Basis(knots, p + 1, n + 3);
  const rows: number[][] = tVector.map((u) => N.basisVector(u));
  const spacing = new Array<number>(n + 1).fill(0.0);
  rows.splice(1, 0, [-1.0, 1.0, ...spacing]);
  rows.splice(rows.length - 1, 0, [...spacing, -1.0, 1.0]);
  fp.splice(1, 0, startTangent.mul(knots[p + 1]! / p));
  fp.splice(fp.length - 1, 0, endTangent.mul((1.0 - knots[knots.length - (p + 2)]!) / p));

  const solver = getBestSolver(rows, degree);
  const controlPoints = solver.solveMatrix(pointsToRows(fp));
  return [Vec3.list(controlPoints.rows()), knots];
}

/**
 * Calculates the control points for a B-spline by global interpolation from fit
 * points without any constraints in the same way as AutoCAD and BricsCAD.
 */
export function cadFitPointInterpolation(
  fitPoints: readonly Vec3[],
): [Vec3[], number[]] {
  const fp = [...fitPoints]; // upstream mutates this list with inserts
  const tVector = createTVector(fp, "chord");
  const n = fp.length - 1;
  const p = 3;
  const knots = knotsFromParametrization(n + 2, p, tVector, "natural", true);

  const coefficients1 = (): number[] => {
    // Piegl & Tiller: "The NURBS Book" formula (3.9)
    const up1 = knots[p + 1]!;
    const up2 = knots[p + 2]!;
    const f = (p * (p - 1)) / up1;
    return [
      f / up1, // P0
      (-f * (up1 + up2)) / (up1 * up2), // P1
      f / up2, // P2
    ];
  };

  const coefficients2 = (): number[] => {
    // Piegl & Tiller: "The NURBS Book" formula (3.10)
    const m = knots.length - 1;
    const ump1 = knots[m - p - 1]!;
    const ump2 = knots[m - p - 2]!;
    const f = (p * (p - 1)) / (1.0 - ump1);
    return [
      f / (1.0 - ump2), // Pn-2
      (-f * (2.0 - ump1 - ump2)) / (1.0 - ump1) / (1.0 - ump2), // Pn-1
      f / (1.0 - ump1), // Pn
    ];
  };

  const N = new Basis(knots, p + 1, n + 3);
  const rows: number[][] = tVector.map((u) => N.basisVector(u));
  const spacing = new Array<number>(n).fill(0.0);
  rows.splice(1, 0, [...coefficients1(), ...spacing]);
  rows.splice(rows.length - 1, 0, [...spacing, ...coefficients2()]);

  // C"(0) == 0
  fp.splice(1, 0, new Vec3(0, 0, 0));
  // C"(1) == 0
  fp.splice(fp.length - 1, 0, new Vec3(0, 0, 0));

  const solver = getBestSolver(rows, p);
  const controlPoints = solver.solveMatrix(pointsToRows(fp));
  return [Vec3.list(controlPoints.rows()), knots];
}

/**
 * Interpolates the control points for a B-spline by a global interpolation from
 * fit points and 1st derivatives as constraints.
 */
export function globalBsplineInterpolationFirstDerivatives(
  fitPoints: readonly Vec3[],
  derivatives: readonly Vec3[],
  degree: number,
  tVector: readonly number[],
): [Vec3[], number[]] {
  const p = degree;
  const n = fitPoints.length - 1;
  const knots = doubleKnots(n, p, tVector);
  const count = fitPoints.length * 2;
  const N = new Basis(knots, p + 1, count);

  function* nbasis(t: number): Generator<number[]> {
    const span = N.findSpan(t);
    const front = span - p;
    const back = count + p + 1 - span;
    for (const basis of N.basisFuncsDerivatives(span, t, 1)) {
      yield [
        ...new Array<number>(front).fill(0.0),
        ...basis,
        ...new Array<number>(back).fill(0.0),
      ];
    }
  }

  const A: number[][] = [
    [1.0, ...new Array<number>(count - 1).fill(0.0)], // Q0
    [-1.0, 1.0, ...new Array<number>(count - 2).fill(0.0)], // D0
  ];
  const ncols = A[0]!.length;
  for (let i = 1; i < tVector.length - 1; i++) {
    for (const row of nbasis(tVector[i]!)) {
      A.push(row.slice(0, ncols)); // Qi, Di
    }
  }
  // swapped equations!
  A.push([...new Array<number>(count - 2).fill(0.0), -1.0, 1.0]); // Dn
  A.push([...new Array<number>(count - 1).fill(0.0), 1.0]); // Qn
  console.assert(
    new Set(A.map((row) => row.length)).size === 1,
    "inhomogeneous matrix detected",
  );

  // Build right handed matrix B
  const B: Vec3[] = [];
  for (let i = 0; i < fitPoints.length; i++) {
    B.push(fitPoints[i]!, derivatives[i]!); // Qi, Di
  }

  // also swap last rows!
  const tmp = B[B.length - 1]!;
  B[B.length - 1] = B[B.length - 2]!;
  B[B.length - 2] = tmp; // Dn, Qn

  // modify equation for derivatives D0 and Dn
  B[1] = B[1]!.mul(knots[p + 1]! / p);
  B[B.length - 2] = B[B.length - 2]!.mul(
    (1.0 - knots[knots.length - (p + 2)]!) / p,
  );
  const solver = getBestSolver(A, degree);
  const controlPoints = solver.solveMatrix(pointsToRows(B));
  return [Vec3.list(controlPoints.rows()), knots];
}

/**
 * Interpolates the control points for a cubic B-spline by local interpolation
 * from fit points and tangents as unit vectors for each fit point.
 */
export function localCubicBsplineInterpolationFromTangents(
  fitPoints: readonly Vec3[],
  tangents: readonly Vec3[],
): [Vec3[], number[]] {
  console.assert(fitPoints.length === tangents.length);
  console.assert(fitPoints.length > 2);

  const degree = 3;
  const order = degree + 1;
  const controlPoints: Vec3[] = [fitPoints[0]!];
  let u = 0.0;
  const params: number[] = [];
  for (let i = 0; i < fitPoints.length - 1; i++) {
    const p0 = fitPoints[i]!;
    const p3 = fitPoints[i + 1]!;
    const t0 = tangents[i]!;
    const t3 = tangents[i + 1]!;
    const a = 16.0 - t0.add(t3).magnitudeSquare; // always > 0!
    const b = 12.0 * p3.sub(p0).dot(t0.add(t3));
    const c = -36.0 * p3.sub(p0).magnitudeSquare;
    const solution = linalg.quadraticEquation(a, b, c);
    if (solution.length < 2) {
      // complex solution
      continue;
    }
    const alphaPlus = solution[0]!;
    const p1 = p0.add(t0.mul(alphaPlus).div(3.0));
    const p2 = p3.sub(t3.mul(alphaPlus).div(3.0));
    controlPoints.push(p1, p2);
    u += 3.0 * p1.sub(p0).magnitude;
    params.push(u);
  }
  controlPoints.push(fitPoints[fitPoints.length - 1]!);

  const knots = new Array<number>(order).fill(0.0);
  const maxU = params[params.length - 1]!;
  for (const v of params.slice(0, -1)) {
    const knot = v / maxU;
    knots.push(knot, knot);
  }
  knots.push(...new Array<number>(4).fill(1.0));

  console.assert(knots.length === requiredKnotValues(controlPoints.length, order));
  return [controlPoints, knots];
}

// ---------------------------------------------------------------------------
// Duck-typed interfaces for not-yet-ported construction classes.
// ---------------------------------------------------------------------------

/** Minimal ConstructionArc interface used by the BSpline factories. */
export interface ArcLike {
  center: Vec3;
  radius: number;
  startAngle: number;
  endAngle: number;
  vertices(angles: Iterable<number>): Iterable<UVec>;
  angles(num: number): Iterable<number>;
}

/** Minimal ConstructionEllipse interface used by the BSpline factories. */
export interface EllipseLike {
  center: UVec;
  majorAxis: Vec3;
  minorAxis: Vec3;
  startParam: number;
  paramSpan: number;
  vertices(params: Iterable<number>): Iterable<UVec>;
  params(num: number): Iterable<number>;
}

/** Minimal geomdl BSpline.Curve interface for from_nurbs_python_curve. */
export interface NurbsPythonCurve {
  ctrlpts: Iterable<UVec>;
  order: number;
  knotvector: Iterable<number>;
  weights?: Iterable<number>;
}

// ---------------------------------------------------------------------------
// BSpline class
// ---------------------------------------------------------------------------

/** B-spline construction tool. */
export class BSpline {
  private readonly _controlPoints: readonly Vec3[];
  private readonly _basis: Basis;
  private readonly _clamped: boolean;

  constructor(
    controlPoints: Iterable<UVec>,
    order = 4,
    knots?: Iterable<number>,
    weights?: Iterable<number>,
  ) {
    this._controlPoints = Vec3.tuple(controlPoints);
    const count = this._controlPoints.length;
    order = Math.trunc(order);
    if (order > count) {
      throw new DXFValueError(
        `got ${count} control points, need ${order} or more for order of ${order}`,
      );
    }

    let knotsArr: number[];
    if (knots === undefined) {
      knotsArr = openUniformKnotVector(count, order, true);
    } else {
      knotsArr = [...knots];
      const requiredKnotCount = count + order;
      if (knotsArr.length !== requiredKnotCount) {
        throw new Error(
          `${requiredKnotCount} knot values required, got ${knotsArr.length}.`,
        );
      }
      if (knotsArr[0] !== 0.0) {
        knotsArr = normalizeKnots(knotsArr);
      }
    }
    this._basis = new Basis(knotsArr, order, count, weights);
    this._clamped =
      new Set(knotsArr.slice(0, order)).size === 1 &&
      new Set(knotsArr.slice(knotsArr.length - order)).size === 1;
  }

  toString(): string {
    return (
      `BSpline degree=${this.degree}, ${this.count} ` +
      `control points, ${this.knots().length} knot values, ` +
      `${this.weights().length} weights`
    );
  }

  /** Control points as tuple of Vec3. */
  get controlPoints(): readonly Vec3[] {
    return this._controlPoints;
  }

  /** Count of control points, (n + 1 in text book notation). */
  get count(): number {
    return this._controlPoints.length;
  }

  /** Biggest knot value. */
  get maxT(): number {
    return this._basis.maxT;
  }

  /** Order (k) of B-spline = p + 1 */
  get order(): number {
    return this._basis.order;
  }

  /** Degree (p) of B-spline = order - 1 */
  get degree(): number {
    return this._basis.degree;
  }

  get evaluator(): Evaluator {
    return new Evaluator(this._basis, this._controlPoints);
  }

  /** Returns true if curve is a rational B-spline (has weights). */
  get isRational(): boolean {
    return this._basis.isRational;
  }

  /** Returns true if curve is a clamped (open) B-spline. */
  get isClamped(): boolean {
    return this._clamped;
  }

  /** Returns BSpline defined by fit points. */
  static fromFitPoints(points: Iterable<UVec>, degree = 3, method = "chord"): BSpline {
    return globalBsplineInterpolation(points, degree, undefined, method);
  }

  /** Returns an ellipse approximation as BSpline with `num` control points. */
  static ellipseApproximation(ellipse: EllipseLike, num = 16): BSpline {
    return globalBsplineInterpolation(ellipse.vertices(ellipse.params(num)), 2);
  }

  /** Returns an arc approximation as BSpline with `num` control points. */
  static arcApproximation(arc: ArcLike, num = 16): BSpline {
    return globalBsplineInterpolation(arc.vertices(arc.angles(num)), 2);
  }

  /** Returns the ellipse as BSpline of 2nd degree with as few control points as possible. */
  static fromEllipse(ellipse: EllipseLike): BSpline {
    return rationalBsplineFromEllipse(ellipse, 1);
  }

  /** Returns the arc as BSpline of 2nd degree with as few control points as possible. */
  static fromArc(arc: ArcLike): BSpline {
    return rationalBsplineFromArc(
      arc.center,
      arc.radius,
      arc.startAngle,
      arc.endAngle,
      1,
    );
  }

  /** Interface to the NURBS-Python (geomdl) package. */
  static fromNurbsPythonCurve(curve: NurbsPythonCurve): BSpline {
    return new BSpline(curve.ctrlpts, curve.order, curve.knotvector, curve.weights);
  }

  /** Returns a new BSpline object with reversed control point order. */
  reverse(): BSpline {
    const reverseKnots = (): number[] => {
      const normalized = normalizeKnots(this.knots());
      const result: number[] = [];
      for (let i = normalized.length - 1; i >= 0; i--) {
        result.push(1.0 - normalized[i]!);
      }
      return result;
    };

    return new BSpline(
      [...this.controlPoints].reverse(),
      this.order,
      reverseKnots(),
      this.isRational ? [...this.weights()].reverse() : undefined,
    );
  }

  /** Returns the knot values as an array of floats (order + count values). */
  knots(): readonly number[] {
    return this._basis.knots;
  }

  /** Returns the weights, one for each control point, or an empty array. */
  weights(): readonly number[] {
    return this._basis.weights;
  }

  /** Approximates curve by vertices, vertices count = segments + 1. */
  approximate(segments = 20): Iterable<Vec3> {
    return this.evaluator.points(this.params(segments));
  }

  /** Yields evenly spaced parameters for given segment count. */
  params(segments: number): number[] {
    // works for clamped and unclamped curves
    const knots = this.knots();
    const lowerBound = knots[this.order - 1]!;
    const upperBound = knots[this.count]!;
    return linspace(lowerBound, upperBound, segments + 1);
  }

  /**
   * Adaptive recursive flattening. `segments` is the minimum count of
   * approximation segments between two knots.
   */
  *flattening(distance: number, segments = 4): Generator<Vec3> {
    const evaluator = this.evaluator;

    function* subdiv(
      s: Vec3,
      e: Vec3,
      startT: number,
      endT: number,
    ): Generator<Vec3> {
      const midT = (startT + endT) * 0.5;
      const m = evaluator.point(midT);
      let dist: number;
      try {
        dist = distancePointLine3d(m, s, e);
      } catch {
        // ZeroDivisionError: s == e
        dist = 0;
      }
      if (dist < distance) {
        yield e;
      } else {
        yield* subdiv(s, m, startT, midT);
        yield* subdiv(m, e, midT, endT);
      }
    }

    const knots = uniqueSorted(this.knots());
    const segF64 = segments;
    let t = knots[0]!;
    let startPoint = evaluator.point(t);
    yield startPoint;
    for (const t1 of knots.slice(1)) {
      const delta = (t1 - t) / segF64;
      while (t < t1) {
        let nextT = t + delta;
        if (npIsClose(nextT, t1)) {
          nextT = t1;
        }
        const endPoint = evaluator.point(nextT);
        yield* subdiv(startPoint, endPoint, t, nextT);
        t = nextT;
        startPoint = endPoint;
      }
    }
  }

  /** Returns point for parameter `t`. */
  point(t: number): Vec3 {
    return this.evaluator.point(t);
  }

  /** Yields points for parameter vector `t`. */
  points(t: Iterable<number>): Iterable<Vec3> {
    return this.evaluator.points(t);
  }

  /** Return point and derivatives up to `n` <= degree for parameter `t`. */
  derivative(t: number, n = 2): Vec3[] {
    return this.evaluator.derivative(t, n);
  }

  /** Yields points and derivatives up to `n` <= degree for parameter vector `t`. */
  derivatives(t: Iterable<number>, n = 2): Iterable<Vec3[]> {
    return this.evaluator.derivatives(t, n);
  }

  /** Insert an additional knot, without altering the shape of the curve. */
  insertKnot(t: number): BSpline {
    if (this._basis.isRational) {
      return this._insertKnotRational(t);
    }

    const knots = [...this._basis.knots];
    const cpoints = [...this._controlPoints];
    const p = this.degree;

    const newPoint = (index: number): Vec3 => {
      const a = (t - knots[index]!) / (knots[index + p]! - knots[index]!);
      return cpoints[index - 1]!.mul(1 - a).add(cpoints[index]!.mul(a));
    };

    if (t <= 0.0 || t >= this.maxT) {
      throw new DXFValueError("Invalid position t");
    }

    const k = this._basis.findSpan(t);
    if (k < p) {
      throw new DXFValueError("Invalid position t");
    }

    const newPoints: Vec3[] = [];
    for (let i = k - p + 1; i <= k; i++) newPoints.push(newPoint(i));
    spliceAssign(cpoints, k - p + 1, k, newPoints);
    knots.splice(k + 1, 0, t); // knot[k] <= t < knot[k+1]
    return new BSpline(cpoints, this.order, knots);
  }

  private _insertKnotRational(t: number): BSpline {
    if (!this._basis.isRational) {
      throw new TypeError("Requires a rational B-splines.");
    }

    const knots = [...this._basis.knots];
    // homogeneous point representation: (x*w, y*w, z*w, w)
    const hgPoints = toHomogeneousPoints(this);
    const p = this.degree;

    const newPoint = (index: number): number[] => {
      const a = (t - knots[index]!) / (knots[index + p]! - knots[index]!);
      const lo = hgPoints[index - 1]!;
      const hi = hgPoints[index]!;
      return lo.map((v, i) => v * (1 - a) + hi[i]! * a);
    };

    if (t <= 0.0 || t >= this.maxT) {
      throw new DXFValueError("Invalid position t");
    }

    const k = this._basis.findSpan(t);
    if (k < p) {
      throw new DXFValueError("Invalid position t");
    }
    const newPoints: number[][] = hgPoints.map((row) => [...row]);
    const inserted: number[][] = [];
    for (let i = k - p + 1; i <= k; i++) inserted.push(newPoint(i));
    spliceAssign(newPoints, k - p + 1, k, inserted);

    const [points, weights] = fromHomogeneousPoints(newPoints);
    knots.splice(k + 1, 0, t); // knot[k] <= t < knot[k+1]
    return new BSpline(points, this.order, knots, weights);
  }

  /** Insert multiple knots, without altering the shape of the curve. */
  knotRefinement(u: Iterable<number>): BSpline {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let spline: BSpline = this;
    for (const t of u) {
      spline = spline.insertKnot(t);
    }
    return spline;
  }

  /** Returns a new BSpline object transformed by a Matrix44 transformation matrix. */
  transform(m: Matrix44): BSpline {
    const cpoints = [...m.transformVertices(this.controlPoints)];
    return new BSpline(cpoints, this.order, this.knots(), this.weights());
  }

  /** Decompose a non-rational B-spline into multiple Bézier curves. */
  *bezierDecomposition(): Generator<Vec3[]> {
    // Source: "The NURBS Book": Algorithm A5.6
    if (this._basis.isRational) {
      throw new TypeError("Rational B-splines not supported.");
    }
    if (!this.isClamped) {
      throw new TypeError("Clamped B-Spline required.");
    }

    const n = this.count - 1;
    const p = this.degree;
    const knots = this._basis.knots; // U
    const controlPoints = this._controlPoints; // Pw
    const alphas = new Array<number>(knots.length).fill(0.0);

    const m = n + p + 1;
    let a = p;
    let b = p + 1;
    let bezierPoints: Vec3[] = [...controlPoints.slice(0, p + 1)]; // Qw

    while (b < m) {
      const nextBezierPoints: Vec3[] = new Array<Vec3>(p + 1).fill(NULLVEC);
      let i = b;
      while (b < m && isClose(knots[b + 1]!, knots[b]!)) {
        b += 1;
      }
      const mult = b - i + 1;
      if (mult < p) {
        const numer = knots[b]! - knots[a]!;
        for (let j = p; j > mult; j--) {
          alphas[j - mult - 1] = numer / (knots[a + j]! - knots[a]!);
        }
        const r = p - mult;
        for (let j = 1; j <= r; j++) {
          const save = r - j;
          const s = mult + j;
          for (let kk = p; kk >= s; kk--) {
            const alpha = alphas[kk - s]!;
            bezierPoints[kk] = bezierPoints[kk]!.mul(alpha).add(
              bezierPoints[kk - 1]!.mul(1.0 - alpha),
            );
          }
          if (b < m) {
            nextBezierPoints[save] = bezierPoints[p]!;
          }
        }
      }
      yield bezierPoints;

      if (b < m) {
        for (i = p - mult; i <= p; i++) {
          nextBezierPoints[i] = controlPoints[b - p + i]!;
        }
        a = b;
        b += 1;
        bezierPoints = nextBezierPoints;
      }
    }
  }

  /** Approximate arbitrary B-splines by multiple segments of cubic Bézier curves. */
  cubicBezierApproximation(level = 3, segments?: number): Iterable<Bezier4P<Vec3>> {
    let points: Vec3[];
    if (segments === undefined) {
      points = [...this.points(this.approximationParams(level))];
    } else {
      points = [...this.approximate(segments)];
    }
    return cubicBezierInterpolation(points);
  }

  /**
   * Returns an educated guess of approximation segment parameters, subdivided
   * `level` times.
   */
  approximationParams(level = 3): number[] {
    let params = createTVector(this._controlPoints, "chord");
    if (params.length === 0) {
      return params;
    }
    if (this.maxT !== 1.0) {
      const maxT = this.maxT;
      params = params.map((p) => p * maxT);
    }
    for (let i = 0; i < level - 1; i++) {
      params = [...subdivideParams(params)];
    }
    return params;
  }

  /** Returns a new BSpline with a t-times elevated degree. */
  degreeElevation(t: number): BSpline {
    return degreeElevation(this, t);
  }

  /** Returns the parameter t for a point on the curve closest to the input point. */
  pointInversion(
    point: UVec,
    epsilon = 1e-8,
    maxIterations = 100,
    init = 8,
  ): number {
    return pointInversion(this, new Vec3(point), epsilon, maxIterations, init);
  }

  /** Returns a B-spline measurement tool. */
  measure(segments = 100): Measurement {
    return new Measurement(this, segments);
  }

  /** Splits the B-spline at parameter `t` and returns two new B-splines. */
  split(t: number): [BSpline, BSpline] {
    return splitBspline(this, t);
  }
}

export function* subdivideParams(p: readonly number[]): Generator<number> {
  for (let i = 0; i < p.length - 1; i++) {
    yield p[i]!;
    yield (p[i]! + p[i + 1]!) / 2.0;
  }
  yield p[p.length - 1]!;
}

/** Creates an open uniform (periodic) B-spline curve (unclamped). */
export function openUniformBspline(
  controlPoints: Iterable<UVec>,
  order = 4,
  weights?: Iterable<number>,
): BSpline {
  const cp = Vec3.tuple(controlPoints);
  const knots = uniformKnotVector(cp.length, order, false);
  return new BSpline(cp, order, knots, weights);
}

/** Creates a closed uniform (periodic) B-spline curve. */
export function closedUniformBspline(
  controlPoints: Iterable<UVec>,
  order = 4,
  weights?: Iterable<number>,
): BSpline {
  const cp = Vec3.list(controlPoints);
  cp.push(...cp.slice(0, order - 1));
  let w: number[] | undefined;
  if (weights !== undefined) {
    w = [...weights];
    w.push(...w.slice(0, order - 1));
  }
  return openUniformBspline(cp, order, w);
}

/** Returns a rational B-spline for a circular 2D arc. */
export function rationalBsplineFromArc(
  center: UVec = [0, 0],
  radius = 1,
  startAngle = 0,
  endAngle = 360,
  segments = 1,
): BSpline {
  const c = new Vec3(center);
  radius = Number(radius);

  const startRad = radians(startAngle % 360);
  const endRad = startRad + radians(arcAngleSpanDeg(startAngle, endAngle));
  const [controlPoints, weights, knots] = nurbsArcParameters(startRad, endRad, segments);
  return new BSpline(
    controlPoints.map((p) => c.add(p.mul(radius))),
    3,
    knots,
    weights,
  );
}

const PI_2 = Math.PI / 2.0;

/** Returns a rational B-spline for an elliptic arc. */
export function rationalBsplineFromEllipse(
  ellipse: EllipseLike,
  segments = 1,
): BSpline {
  const TAU = 2 * Math.PI;
  const startAngle = ((ellipse.startParam % TAU) + TAU) % TAU;
  const endAngle = startAngle + ellipse.paramSpan;

  const [controlPoints, weights, knots] = nurbsArcParameters(
    startAngle,
    endAngle,
    segments,
  );

  const center = new Vec3(ellipse.center);
  const xAxis = ellipse.majorAxis;
  const yAxis = ellipse.minorAxis;
  const transformed = controlPoints.map((p) =>
    center.add(xAxis.mul(p.x)).add(yAxis.mul(p.y)),
  );
  return new BSpline(transformed, 3, knots, weights);
}

/** Returns rational B-spline parameters for a circular 2D arc with center at (0,0), radius 1. */
export function nurbsArcParameters(
  startAngle: number,
  endAngle: number,
  segments = 1,
): [Vec3[], number[], number[]] {
  if (segments < 1) {
    throw new Error("Invalid argument segments (>= 1).");
  }
  const deltaAngle = endAngle - startAngle;
  const arcCount = Math.max(Math.ceil(deltaAngle / PI_2), segments);

  const segmentAngle = deltaAngle / arcCount;
  const segmentAngle2 = segmentAngle / 2;
  const arcWeight = Math.cos(segmentAngle2);

  // First control point
  const controlPoints: Vec3[] = [
    new Vec3(Math.cos(startAngle), Math.sin(startAngle)),
  ];
  const weights: number[] = [1.0];

  let angle = startAngle;
  const d = 1.0 / Math.cos(segmentAngle / 2.0);
  for (let i = 0; i < arcCount; i++) {
    // next control point between points on arc
    angle += segmentAngle2;
    controlPoints.push(new Vec3(Math.cos(angle) * d, Math.sin(angle) * d));
    weights.push(arcWeight);

    // next control point on arc
    angle += segmentAngle2;
    controlPoints.push(new Vec3(Math.cos(angle), Math.sin(angle)));
    weights.push(1.0);
  }

  // Knot vector calculation for B-spline of order=3
  const knots: number[] = [0.0, 0.0, 0.0];
  const step = 1.0 / ((Math.max(controlPoints.length + 1, 4) - 4) / 2.0 + 1.0);
  let g = step;
  while (g < 1.0) {
    knots.push(g, g);
    g += step;
  }
  knots.push(
    ...new Array<number>(
      requiredKnotValues(controlPoints.length, 3) - knots.length,
    ).fill(1.0),
  );

  return [controlPoints, weights, knots];
}

/** B-spline basis function. Simple recursive implementation for testing and comparison. */
export function bsplineBasis(
  u: number,
  index: number,
  degree: number,
  knots: readonly number[],
): number {
  const cache = new Map<string, number>();
  u = Number(u);

  const N = (i: number, p: number): number => {
    const key = `${i},${p}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    let retval: number;
    if (p === 0) {
      retval = knots[i]! <= u && u < knots[i + 1]! ? 1 : 0.0;
    } else {
      let dominator = knots[i + p]! - knots[i]!;
      const f1 = dominator ? ((u - knots[i]!) / dominator) * N(i, p - 1) : 0.0;

      dominator = knots[i + p + 1]! - knots[i + 1]!;
      const f2 = dominator
        ? ((knots[i + p + 1]! - u) / dominator) * N(i + 1, p - 1)
        : 0.0;

      retval = f1 + f2;
    }
    cache.set(key, retval);
    return retval;
  };

  return N(Math.trunc(index), Math.trunc(degree));
}

/** Create basis vector at parameter u. Used with bsplineBasis for testing. */
export function bsplineBasisVector(
  u: number,
  count: number,
  degree: number,
  knots: readonly number[],
): number[] {
  console.assert(knots.length === count + degree + 1);
  const basis: number[] = [];
  for (let index = 0; index < count; index++) {
    basis.push(bsplineBasis(u, index, degree, knots));
  }
  // pick up last point ??? why is this necessary ???
  if (isClose(u, knots[knots.length - 1]!)) {
    basis[basis.length - 1] = 1.0;
  }
  return basis;
}

/** Returns a new BSpline with a t-times elevated degree (algorithm A5.9). */
export function degreeElevation(spline: BSpline, t: number): BSpline {
  // Naming and structure retained to facilitate comparison with the original.
  t = Math.trunc(t);
  if (t < 1) {
    return spline;
  }
  const p = spline.degree;
  // Pw: control points
  let dim: number;
  let Pw: number[][];
  if (spline.isRational) {
    // homogeneous point representation (x*w, y*w, z*w, w)
    dim = 4;
    Pw = toHomogeneousPoints(spline);
  } else {
    dim = 3;
    Pw = spline.controlPoints.map((v) => [v.x, v.y, v.z]);
  }

  // knot vector:
  const U = [...spline.knots()];

  const n = Pw.length - 1;
  const m = n + p + 1;
  const ph = p + t;
  const ph2 = Math.floor(ph / 2);

  const zerosVec = (): number[] => new Array<number>(dim).fill(0.0);

  // control points of the elevated B-spline
  const Qw: number[][] = Array.from({ length: Pw.length * (2 + t) }, zerosVec);
  // knot vector of the elevated B-spline
  const Uh: number[] = new Array<number>(m * (2 + t)).fill(0.0);
  // coefficients for degree elevating the Bezier segments
  const bezalfs: number[][] = Array.from({ length: p + t + 1 }, () =>
    new Array<number>(p + 1).fill(0.0),
  );
  // Bezier control points of the current segment
  const bpts: number[][] = Array.from({ length: p + 1 }, zerosVec);
  // (p+t)th-degree Bezier control points of the current segment
  const ebpts: number[][] = Array.from({ length: p + t + 1 }, zerosVec);
  // leftmost control points of the next Bezier segment
  const Nextbpts: number[][] = Array.from({ length: p - 1 }, zerosVec);
  // knot insertion alphas
  const alfs: number[] = new Array<number>(p - 1).fill(0.0);

  bezalfs[0]![0] = 1.0;
  bezalfs[ph]![p] = 1.0;
  const binom = linalg.binomialCoefficient;
  for (let i = 1; i <= ph2; i++) {
    const inv = 1.0 / binom(ph, i);
    const mpi = Math.min(p, i);
    for (let j = Math.max(0, i - t); j <= mpi; j++) {
      bezalfs[i]![j] = inv * binom(p, j) * binom(t, i - j);
    }
  }
  for (let i = ph2 + 1; i < ph; i++) {
    const mpi = Math.min(p, i);
    for (let j = Math.max(0, i - t); j <= mpi; j++) {
      bezalfs[i]![j] = bezalfs[ph - i]![p - j]!;
    }
  }
  let mh = ph;
  let kind = ph + 1;
  let r = -1;
  let a = p;
  let b = p + 1;
  let cind = 1;
  let ua = U[0]!;
  Qw[0] = [...Pw[0]!];

  for (let i = 0; i <= ph; i++) Uh[i] = ua;

  // initialize first Bezier segment
  for (let i = 0; i <= p; i++) bpts[i] = [...Pw[i]!];

  while (b < m) {
    // big loop thru knot vector
    let i = b;
    while (b < m && isClose(U[b]!, U[b + 1]!)) {
      b += 1;
    }
    const mul = b - i + 1;
    mh = mh + mul + t;
    const ub = U[b]!;
    const oldr = r;
    r = p - mul;
    // insert knot u(b) r-times
    const lbz = oldr > 0 ? Math.floor((oldr + 2) / 2) : 1;
    const rbz = r > 0 ? ph - Math.floor((r + 1) / 2) : ph;
    if (r > 0) {
      // insert knot to get Bezier segment
      const numer = ub - ua;
      for (let k = p; k > mul; k--) {
        alfs[k - mul - 1] = numer / (U[a + k]! - ua);
      }
      for (let j = 1; j <= r; j++) {
        const save = r - j;
        const s = mul + j;
        for (let k = p; k >= s; k--) {
          const alf = alfs[k - s]!;
          bpts[k] = bpts[k]!.map((v, idx) => alf * v + (1.0 - alf) * bpts[k - 1]![idx]!);
        }
        Nextbpts[save] = [...bpts[p]!];
      }
    }
    for (let ii = lbz; ii <= ph; ii++) {
      // degree elevate bezier
      ebpts[ii] = zerosVec();
      const mpi = Math.min(p, ii);
      for (let j = Math.max(0, ii - t); j <= mpi; j++) {
        const coeff = bezalfs[ii]![j]!;
        ebpts[ii] = ebpts[ii]!.map((v, idx) => v + coeff * bpts[j]![idx]!);
      }
    }
    if (oldr > 1) {
      // must remove knot u=U[a] oldr times
      let first = kind - 2;
      let last = kind;
      const den = ub - ua;
      const bet = (ub - Uh[kind - 1]!) / den;
      for (let tr = 1; tr < oldr; tr++) {
        // knot removal loop
        let ii = first;
        let j = last;
        let kj = j - kind + 1;
        while (j - ii > tr) {
          if (ii < cind) {
            const alf = (ub - Uh[ii]!) / (ua - Uh[ii]!);
            Qw[ii] = Qw[ii]!.map((v, idx) => alf * v + (1.0 - alf) * Qw[ii - 1]![idx]!);
          }
          if (j >= lbz) {
            if (j - tr <= kind - ph + oldr) {
              const gam = (ub - Uh[j - tr]!) / den;
              ebpts[kj] = ebpts[kj]!.map(
                (v, idx) => gam * v + (1.0 - gam) * ebpts[kj + 1]![idx]!,
              );
            } else {
              ebpts[kj] = ebpts[kj]!.map(
                (v, idx) => bet * v + (1.0 - bet) * ebpts[kj + 1]![idx]!,
              );
            }
          }
          ii += 1;
          j -= 1;
          kj -= 1;
        }
        first -= 1;
        last += 1;
      }
    }
    if (a !== p) {
      // load the knot ua
      const cnt = ph - oldr;
      for (let ii = 0; ii < cnt; ii++) Uh[kind + ii] = ua;
      kind += cnt;
    }
    for (let j = lbz; j <= rbz; j++) {
      // load control points into Qw
      Qw[cind] = [...ebpts[j]!];
      cind += 1;
    }
    if (b < m) {
      // set up for next pass thru loop
      for (let j = 0; j < r; j++) bpts[j] = [...Nextbpts[j]!];
      for (let j = r; j <= p; j++) bpts[j] = [...Pw[b - p + j]!];
      a = b;
      b += 1;
      ua = ub;
    } else {
      // end knot
      for (let ii = 0; ii <= ph; ii++) Uh[kind + ii] = ub;
    }
  }

  const nh = mh - ph - 1;
  const countCpts = nh + 1; // text book n+1 == count of control points
  const order = ph + 1;

  let weights: number[] | undefined;
  let cpoints: number[][] | Vec3[] = Qw.slice(0, countCpts).map((row) => row.slice(0, 3));
  if (dim === 4) {
    const w = Qw.slice(0, countCpts).map((row) => row[3]!);
    cpoints = (cpoints as number[][]).map(
      (pt, idx) => new Vec3(pt[0]! / w[idx]!, pt[1]! / w[idx]!, pt[2]! / w[idx]!),
    );
    weights = w;
  }
  return new BSpline(
    cpoints as Iterable<UVec>,
    order,
    Uh.slice(0, countCpts + order),
    weights,
  );
}

/** Returns the homogeneous point representation (x*w, y*w, z*w, w). */
export function toHomogeneousPoints(spline: BSpline): number[][] {
  let weights = [...spline.weights()];
  if (weights.length === 0) {
    weights = new Array<number>(spline.count).fill(1.0);
  }
  const cp = spline.controlPoints;
  return cp.map((v, i) => {
    const w = weights[i]!;
    return [v.x * w, v.y * w, v.z * w, w];
  });
}

/** Reverts homogeneous points into control points and weights. */
export function fromHomogeneousPoints(
  hgPoints: Iterable<readonly number[]>,
): [Vec3[], number[]] {
  const points: Vec3[] = [];
  const weights: number[] = [];
  for (const point of hgPoints) {
    const w = Number(point[3]);
    points.push(new Vec3(point.slice(0, 3)).div(w));
    weights.push(w);
  }
  return [points, weights];
}

/** Returns the parameter t for a point on the curve closest to the input point. */
export function pointInversion(
  spline: BSpline,
  point: Vec3,
  epsilon = 1e-8,
  maxIterations = 100,
  init = 8,
): number {
  const maxT = spline.maxT;
  let prevDistance = Infinity;
  let u = maxT / 2;

  // Initialization phase
  const t = linspace(0, maxT, init);
  const chkPoints = [...spline.points(t)];
  for (let idx = 0; idx < t.length; idx++) {
    const dist = point.distance(chkPoints[idx]!);
    if (dist < prevDistance) {
      u = t[idx]!;
      prevDistance = dist;
    }
  }

  let noProgressCounter = 0;
  for (let iteration = 0; iteration < maxIterations; iteration++) {
    const der = spline.derivative(u, 1);
    const p = der[0]!;
    const dpdu = der[1]!;

    const diff = p.sub(point);

    const distance = diff.magnitude;
    if (distance < epsilon) {
      break; // goal reached
    }
    if (isClose(prevDistance, distance)) {
      noProgressCounter += 1;
      if (noProgressCounter > 2) {
        break;
      }
    } else {
      noProgressCounter = 0;
    }
    prevDistance = distance;

    // Update the parameter value using Newton's method
    u -= diff.dot(dpdu) / dpdu.dot(dpdu);

    // Clamp the parameter value within the valid range
    if (u < 0.0) {
      u = 0.0;
    } else if (u > maxT) {
      u = maxT;
    }
  }
  return u;
}

/** B-spline measurement tool. All measurements are based on the approximated curve. */
export class Measurement {
  private readonly _spline: BSpline;
  private readonly _parameters: number[];
  private readonly _distances: number[];
  private readonly _offsets: number[];
  readonly extmin: Vec3;
  readonly extmax: Vec3;

  constructor(spline: BSpline, segments: number) {
    if (!(spline instanceof BSpline)) {
      throw new TypeError(`BSpline instance expected, got ${typeof spline}`);
    }
    segments = Math.trunc(segments);
    if (segments < 1) {
      throw new Error(`invalid segment count: ${segments}`);
    }
    this._spline = spline;
    this._parameters = linspace(0.0, spline.maxT, segments + 1);
    const points = [...this._spline.points(this._parameters)];
    const bbox = new BoundingBox(points);
    this.extmin = bbox.extmin;
    this.extmax = bbox.extmax;
    this._distances = Measurement._measure(points); // distance between points
    this._offsets = cumsum(this._distances); // distance along curve from start
  }

  private static _measure(points: readonly Vec3[]): number[] {
    let prev = points[0]!;
    const distances = new Array<number>(points.length).fill(0.0);
    for (let index = 0; index < points.length; index++) {
      distances[index] = prev.distance(points[index]!);
      prev = points[index]!;
    }
    return distances;
  }

  /** Returns the approximated length of the B-spline. */
  get length(): number {
    return this._offsets[this._offsets.length - 1]!;
  }

  /** Returns the distance along the curve from the start point for parameter t. */
  distance(t: number): number {
    if (t <= 0.0) {
      return 0.0;
    }
    if (t >= this._spline.maxT) {
      return this.length;
    }
    const params = this._parameters;
    const index = searchsortedRight(params, t);
    const t1 = params[index]!;
    const t2 = params[index + 1]!;
    const distance = (this._distances[index + 1]! * (t - t1)) / (t2 - t1);
    return this._offsets[index]! + distance;
  }

  /** Returns the parameter t for a given distance along the curve from the start point. */
  paramAt(distance: number): number {
    const index = searchsortedRight(this._offsets, distance);
    if (index <= 0) {
      return 0.0;
    }
    const params = this._parameters;
    if (index >= params.length) {
      return this._spline.maxT;
    }
    const prev = index - 1;
    const prevDistance = distance - this._offsets[prev]!;
    const t1 = params[prev]!;
    const t2 = params[index]!;
    return t1 + (t2 - t1) * (prevDistance / this._distances[index]!);
  }

  /** Returns the interpolated B-spline parameters for dividing the curve into `count` segments. */
  divide(count: number): number[] {
    if (count < 1) {
      throw new Error(`invalid count: ${count}`);
    }
    const totalLength = this.length;
    const segLength = totalLength / count;
    let distance = segLength;
    const maxT = this._spline.maxT;
    const result: number[] = [];
    while (distance < totalLength) {
      const t = this.paramAt(distance);
      if (!isClose(maxT, t)) {
        result.push(t);
      }
      distance += segLength;
    }
    return result;
  }
}

/** Splits a B-spline at a parameter t. */
export function splitBspline(spline: BSpline, t: number): [BSpline, BSpline] {
  const tol = 1e-12;
  if (t < tol) {
    throw new Error("t must be greater than 0");
  }
  if (t > spline.maxT - tol) {
    throw new Error("t must be smaller than max_t");
  }
  const order = spline.order;

  // Clamp spline at parameter t
  const u = new Array<number>(order).fill(t);
  spline = spline.knotRefinement(u);

  const knots = [...spline.knots()];
  // Determine the knot span
  const span = searchsortedRight(knots, t);

  // Calculate the new knot vector
  const knots1 = knots.slice(0, span);
  let knots2 = knots.slice(span);

  // Append the desired parameter value to the knot vector
  knots2 = [...u, ...knots2];

  // Split control points
  const points = spline.controlPoints;
  const splitIndex = knots1.length - order;
  const points1 = points.slice(0, splitIndex);
  const points2 = points.slice(splitIndex);
  let weights1: number[] = [];
  let weights2: number[] = [];
  const weights = spline.weights();
  if (weights.length) {
    weights1 = [...weights.slice(0, splitIndex)];
    weights2 = [...weights.slice(splitIndex)];
  }
  return [
    new BSpline(points1, order, knots1, weights1),
    new BSpline(points2, order, knots2, weights2),
  ];
}

/** Returns rounded knot-values. `tolerance` defines the minimal difference (e.g. 1e-9). */
export function roundKnots(knots: number[], tolerance: number): number[] {
  const log = Math.log10(tolerance);
  // Python: math.log10 raises ValueError for tolerance <= 0 -> return knots.
  if (!Number.isFinite(log)) {
    return knots;
  }
  const ndigits = -Math.trunc(log);
  if (ndigits <= 0) {
    return knots;
  }
  return knots.map((k) => pyRound(k, ndigits));
}

/** Python math.radians. */
function radians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}
