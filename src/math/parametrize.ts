// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/parametrize.py — parametrization vectors and
// tangent estimation for B-spline interpolation. Ported behavior-exactly per
// CONVENTIONS.md.
import { Vec3 } from "./vector.js";
import {
  tangentsCubicBezierInterpolation,
  cubicBezierInterpolation,
} from "./bezierInterpolation.js";
import { circleRadius3p } from "./construct2d.js";
import { isClose } from "../python.js";

export function createTVector(fitPoints: readonly Vec3[], method: string): number[] {
  if (method === "uniform") {
    return uniformTVector(fitPoints.length);
  } else if (method === "distance" || method === "chord") {
    return distanceTVector(fitPoints);
  } else if (method === "centripetal" || method === "sqrt_chord") {
    return centripetalTVector(fitPoints);
  } else if (method === "arc") {
    return arcTVector(fitPoints);
  } else {
    throw new Error(`Unknown method: ${method}`);
  }
}

export function uniformTVector(length: number): number[] {
  const n = length - 1;
  const result: number[] = [];
  for (let t = 0; t < length; t++) result.push(t / n);
  return result;
}

export function distanceTVector(fitPoints: readonly Vec3[]): number[] {
  return normalizeDistances([...linearDistances(fitPoints)]);
}

export function centripetalTVector(fitPoints: readonly Vec3[]): number[] {
  const distances: number[] = [];
  for (let i = 0; i < fitPoints.length - 1; i++) {
    distances.push(Math.sqrt(fitPoints[i]!.distance(fitPoints[i + 1]!)));
  }
  return normalizeDistances(distances);
}

function normalizeDistances(distances: readonly number[]): number[] {
  const totalLength = distances.reduce((a, b) => a + b, 0.0);
  if (Math.abs(totalLength) <= 1e-12) {
    return [];
  }
  const params: number[] = [0.0];
  let s = 0.0;
  for (const d of distances.slice(0, -1)) {
    s += d;
    params.push(s / totalLength);
  }
  params.push(1.0);
  return params;
}

export function* linearDistances(points: Iterable<Vec3>): Generator<number> {
  let prev: Vec3 | null = null;
  for (const p of points) {
    if (prev === null) {
      prev = p;
      continue;
    }
    yield prev.distance(p);
    prev = p;
  }
}

export function chordLength(points: Iterable<Vec3>): number {
  let s = 0.0;
  for (const d of linearDistances(points)) s += d;
  return s;
}

export function arcTVector(fitPoints: readonly Vec3[]): number[] {
  const distances = [...arcDistances(fitPoints)];
  return normalizeDistances(distances);
}

export function* arcDistances(fitPoints: readonly Vec3[]): Generator<number> {
  const p = fitPoints;

  const radii: number[] = [];
  for (let i = 0; i < p.length - 2; i++) {
    let radius: number;
    try {
      radius = circleRadius3p(p[i]!, p[i + 1]!, p[i + 2]!);
    } catch {
      // ZeroDivisionError -> radius = 0.0
      radius = 0.0;
    }
    radii.push(radius);
  }

  const r = radii;
  if (r.length === 0) {
    return;
  }
  r.push(r[r.length - 1]!); // 2x last radius
  for (let k = 0; k < p.length - 1; k++) {
    const dist = p[k + 1]!.sub(p[k]!).magnitude;
    const rk = r[k]!;
    if (isClose(rk, 0)) {
      yield dist;
    } else {
      yield Math.asin(dist / 2.0 / rk) * 2.0 * rk;
    }
  }
}

/**
 * Estimate tangents for curve defined by given fit points. Calculated tangents
 * are normalized (unit-vectors).
 *
 * Available tangent estimation methods:
 *   - "3-points": 3 point interpolation
 *   - "5-points": 5 point interpolation
 *   - "bezier": tangents from an interpolated cubic bezier curve
 *   - "diff": finite difference
 */
export function estimateTangents(
  points: readonly Vec3[],
  method = "5-points",
  normalize = true,
): Vec3[] {
  method = method.toLowerCase();
  if (method.startsWith("bez")) {
    return tangentsCubicBezierInterpolation(points, normalize);
  } else if (method.startsWith("3-p")) {
    return tangents3PointInterpolation(points, "chord", normalize);
  } else if (method.startsWith("5-p")) {
    return tangents5PointInterpolation(points, normalize);
  } else if (method.startsWith("dif")) {
    return finiteDifferenceInterpolation(points, normalize);
  } else {
    throw new Error(`Unknown method: ${method}`);
  }
}

/**
 * Estimate tangent magnitude of start- and end tangents.
 *
 * Available estimation methods:
 *   - "chord": total chord length, curve approximation by straight segments
 *   - "arc": total arc length, curve approximation by arcs
 *   - "bezier-n": total length from cubic bezier curve approximation, n
 *     segments per section
 */
export function estimateEndTangentMagnitude(
  points: readonly Vec3[],
  method = "chord",
): [number, number] {
  if (method === "chord") {
    let totalLength = 0.0;
    for (let i = 0; i < points.length - 1; i++) {
      totalLength += points[i]!.distance(points[i + 1]!);
    }
    return [totalLength, totalLength];
  } else if (method === "arc") {
    let totalLength = 0.0;
    for (const d of arcDistances(points)) totalLength += d;
    return [totalLength, totalLength];
  } else if (method.startsWith("bezier-")) {
    const count = parseInt(method.slice(7), 10);
    let s = 0.0;
    for (const curve of cubicBezierInterpolation(points)) {
      for (const d of linearDistances(curve.approximate(count))) s += d;
    }
    return [s, s];
  } else {
    throw new Error(`Unknown tangent magnitude calculation method: ${method}`);
  }
}

/** Returns from 3 points interpolated and optional normalized tangent vectors. */
export function tangents3PointInterpolation(
  fitPoints: readonly Vec3[],
  method = "chord",
  normalize = true,
): Vec3[] {
  const q: Vec3[] = [];
  for (let i = 0; i < fitPoints.length - 1; i++) {
    q.push(fitPoints[i + 1]!.sub(fitPoints[i]!));
  }
  const t = createTVector(fitPoints, method);
  const deltaT: number[] = [];
  for (let i = 0; i < t.length - 1; i++) deltaT.push(t[i + 1]! - t[i]!);
  const d: Vec3[] = [];
  for (let i = 0; i < q.length && i < deltaT.length; i++) {
    d.push(q[i]!.div(deltaT[i]!));
  }
  const alpha: number[] = [];
  for (let i = 0; i < deltaT.length - 1; i++) {
    alpha.push(deltaT[i]! / (deltaT[i]! + deltaT[i + 1]!));
  }
  let tangents: Vec3[] = [new Vec3()]; // placeholder
  for (let k = 0; k < d.length - 1; k++) {
    tangents.push(d[k]!.mul(1.0 - alpha[k]!).add(d[k + 1]!.mul(alpha[k]!)));
  }
  tangents[0] = d[0]!.mul(2.0).sub(tangents[1]!);
  tangents.push(d[d.length - 1]!.mul(2.0).sub(tangents[tangents.length - 1]!));
  if (normalize) {
    tangents = tangents.map((v) => v.normalize());
  }
  return tangents;
}

/** Returns from 5 points interpolated and optional normalized tangent vectors. */
export function tangents5PointInterpolation(
  fitPoints: readonly Vec3[],
  normalize = true,
): Vec3[] {
  const n = fitPoints.length;
  const q = deltaQ(fitPoints);

  // q has indices 0..n+2 with q[-1] appended at the end (Python negative index).
  const qAt = (i: number): Vec3 => (i < 0 ? q[q.length + i]! : q[i]!);

  const alpha: number[] = [];
  for (let k = 0; k < n; k++) {
    const v1 = qAt(k - 1).cross(qAt(k)).magnitude;
    const v2 = qAt(k + 1).cross(qAt(k + 2)).magnitude;
    alpha.push(v1 / (v1 + v2));
  }

  let tangents: Vec3[] = [];
  for (let k = 0; k < n; k++) {
    const vk = qAt(k).mul(1.0 - alpha[k]!).add(qAt(k + 1).mul(alpha[k]!));
    tangents.push(vk);
  }
  if (normalize) {
    tangents = tangents.map((v) => v.normalize());
  }
  return tangents;
}

function deltaQ(points: readonly Vec3[]): Vec3[] {
  const n = points.length;
  const q: Vec3[] = [new Vec3()]; // placeholder
  for (let k = 0; k < n - 1; k++) {
    q.push(points[k + 1]!.sub(points[k]!));
  }
  q[0] = q[1]!.mul(2.0).sub(q[2]!);
  q.push(q[n - 1]!.mul(2.0).sub(q[n - 2]!)); // q[n]
  q.push(q[n]!.mul(2.0).sub(q[n - 1]!)); // q[n+1]
  q.push(q[0]!.mul(2.0).sub(q[1]!)); // q[-1]
  return q;
}

export function finiteDifferenceInterpolation(
  fitPoints: readonly Vec3[],
  normalize = true,
): Vec3[] {
  const f = 2.0;
  const p = fitPoints;

  let t: Vec3[] = [p[1]!.sub(p[0]!).div(f)];
  for (let k = 1; k < fitPoints.length - 1; k++) {
    t.push(p[k]!.sub(p[k - 1]!).div(f).add(p[k + 1]!.sub(p[k]!).div(f)));
  }
  t.push(p[p.length - 1]!.sub(p[p.length - 2]!).div(f));
  if (normalize) {
    t = t.map((v) => v.normalize());
  }
  return t;
}

export function cardinalInterpolation(
  fitPoints: readonly Vec3[],
  tension: number,
): Vec3[] {
  // https://en.wikipedia.org/wiki/Cubic_Hermite_spline
  const tangent = (p0: Vec3, p1: Vec3): Vec3 =>
    p0.sub(p1).normalize(1.0 - tension);

  const t: Vec3[] = [tangent(fitPoints[0]!, fitPoints[1]!)];
  for (let k = 1; k < fitPoints.length - 1; k++) {
    t.push(tangent(fitPoints[k + 1]!, fitPoints[k - 1]!));
  }
  t.push(tangent(fitPoints[fitPoints.length - 1]!, fitPoints[fitPoints.length - 2]!));
  return t;
}
