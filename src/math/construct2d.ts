// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/math/construct2d.py — 2D construction helpers.
// Upstream `__all__` is mirrored as this module's named exports.
import { Vec2, Vec3, X_AXIS, Y_AXIS, ZeroDivisionError } from "./vector.js";
import type { UVec } from "./vector.js";
import type { Matrix44 } from "./matrix44.js";
import { arcAngleSpanRad } from "./construct.js";
import { isClose, pyMod } from "../python.js";

export const TOLERANCE = 1e-10;
export const RADIANS_90 = Math.PI / 2.0;
export const RADIANS_180 = Math.PI;
export const RADIANS_270 = RADIANS_90 * 3.0;
export const RADIANS_360 = 2.0 * Math.PI;

const TAU = 2.0 * Math.PI; // math.tau

/** Return sign of float `f` as -1 or +1, 0 returns +1 */
export function sign(f: number): number {
  return f < 0.0 ? -1.0 : +1.0;
}

/** Python divmod(a, b): returns [floor(a / b), a - floor(a / b) * b]. */
function divmod(a: number, b: number): [number, number] {
  const q = Math.floor(a / b);
  return [q, a - q * b];
}

/** Return decimal degrees as tuple (Degrees, Minutes, Seconds). */
export function decdeg2dms(value: number): [number, number, number] {
  const [mnt0, sec] = divmod(value * 3600.0, 60.0);
  const [deg, mnt] = divmod(mnt0, 60.0);
  return [deg, mnt, sec];
}

/**
 * Returns the counter-clockwise params span of an elliptic arc from start-
 * to end param.
 *
 * Returns the param span in the range [0, 2π], 2π is a full ellipse.
 * Alias to function `arcAngleSpanRad`.
 */
export function ellipseParamSpan(startParam: number, endParam: number): number {
  return arcAngleSpanRad(startParam, endParam);
}

/** Returns the closest point to a given `base` point, or null for no points. */
export function closestPoint(
  base: UVec,
  points: Iterable<UVec>,
): Vec3 | null {
  const b = new Vec3(base);
  let minDist: number | null = null;
  let found: Vec3 | null = null;
  for (const point of points) {
    const p = new Vec3(point);
    const dist = b.distance(p);
    if (minDist === null || dist < minDist) {
      minDist = dist;
      found = p;
    }
  }
  return found;
}

/**
 * Returns the 2D convex hull of given `points` as a closed polyline
 * (first vertex equals the last vertex). The z-axis is ignored.
 *
 * @throws Error if fewer than 3 unique points are given.
 */
export function convexHull2d(points: Iterable<UVec>): Vec2[] {
  // Source: https://massivealgorithms.blogspot.com/2019/01/convex-hull-sweep-line.html?m=1
  const cross = (o: Vec2, a: Vec2, b: Vec2): number =>
    a.sub(o).det(b.sub(o));

  // PORT: upstream does `Vec2.list(set(points))` — deduplicate the raw points
  // then drop the z-axis. Here we deduplicate on the projected (x, y) key,
  // which matches upstream for any 2D-distinct input (all tests use z == 0).
  const seen = new Map<string, Vec2>();
  for (const p of Vec2.generate(points)) {
    seen.set(`${p.x},${p.y}`, p);
  }
  const vertices = [...seen.values()];
  vertices.sort((a, b) => (a.lt(b) ? -1 : b.lt(a) ? 1 : 0));
  if (vertices.length < 3) {
    throw new Error(
      "Convex hull calculation requires 3 or more unique points.",
    );
  }

  const n = vertices.length;
  const hull: Vec2[] = new Array<Vec2>(2 * n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    while (k >= 2 && cross(hull[k - 2]!, hull[k - 1]!, vertices[i]!) <= 0.0) {
      k -= 1;
    }
    hull[k] = vertices[i]!;
    k += 1;
  }
  const t = k + 1;
  for (let i = n - 2; i >= 0; i--) {
    while (k >= t && cross(hull[k - 2]!, hull[k - 1]!, vertices[i]!) <= 0.0) {
      k -= 1;
    }
    hull[k] = vertices[i]!;
    k += 1;
  }
  return hull.slice(0, k);
}

export function enclosingAngles(
  angle: number,
  startAngle: number,
  endAngle: number,
  ccw = true,
  absTol = TOLERANCE,
): boolean {
  const isclose = (a: number, b: number): boolean => isClose(a, b, 1e-9, absTol);

  const s = pyMod(startAngle, TAU);
  const e = pyMod(endAngle, TAU);
  const a = pyMod(angle, TAU);
  if (isclose(s, e)) {
    return isclose(s, a);
  }

  let r: boolean;
  if (s < e) {
    r = s < a && a < e;
  } else {
    r = !(e < a && a < s);
  }
  return ccw ? r : !r;
}

/**
 * Returns `true` if `point` is on the line defined by `start` and `end`.
 *
 * @param ray if `true` the point has to be on the infinite ray, if `false`
 *   the point has to be on the line segment.
 * @param absTol tolerance for the on-the-line test.
 */
export function isPointOnLine2d(
  point: Vec2,
  start: Vec2,
  end: Vec2,
  ray = true,
  absTol = TOLERANCE,
): boolean {
  const pointX = point.x;
  const pointY = point.y;
  let startX = start.x;
  let startY = start.y;
  let endX = end.x;
  let endY = end.y;
  const onLine =
    Math.abs(
      (endY - startY) * pointX -
        (endX - startX) * pointY +
        (endX * startY - endY * startX),
    ) <= absTol;
  if (!onLine || ray) {
    return onLine;
  } else {
    if (startX > endX) {
      [startX, endX] = [endX, startX];
    }
    if (!(startX - absTol <= pointX && pointX <= endX + absTol)) {
      return false;
    }
    if (startY > endY) {
      [startY, endY] = [endY, startY];
    }
    if (!(startY - absTol <= pointY && pointY <= endY + absTol)) {
      return false;
    }
    return true;
  }
}

/**
 * Returns `-1` if `point` is left of line, `+1` if `point` is right of line
 * and `0` if `point` is on the line. The line is defined by `start` and `end`.
 */
export function pointToLineRelation(
  point: Vec2,
  start: Vec2,
  end: Vec2,
  absTol = TOLERANCE,
): number {
  const rel =
    (end.x - start.x) * (point.y - start.y) -
    (end.y - start.y) * (point.x - start.x);
  if (Math.abs(rel) <= absTol) {
    return 0;
  } else if (rel < 0) {
    return +1;
  } else {
    return -1;
  }
}

/**
 * Returns `true` if `point` is "left of line" defined by `start` and `end`.
 * A colinear point is also "left of line" if argument `colinear` is `true`.
 */
export function isPointLeftOfLine(
  point: Vec2,
  start: Vec2,
  end: Vec2,
  colinear = false,
): boolean {
  const rel = pointToLineRelation(point, start, end);
  if (colinear) {
    return rel < 1;
  } else {
    return rel < 0;
  }
}

/**
 * Returns the normal distance from `point` to the 2D line defined by `start`
 * and `end`.
 *
 * @throws ZeroDivisionError if `start` and `end` are coincident (not a line).
 */
export function distancePointLine2d(
  point: Vec2,
  start: Vec2,
  end: Vec2,
): number {
  // https://en.wikipedia.org/wiki/Distance_from_a_point_to_a_line
  if (start.isclose(end)) {
    throw new ZeroDivisionError("Not a line.");
  }
  return (
    Math.abs(start.sub(point).det(end.sub(point))) / end.sub(start).magnitude
  );
}

export function circleRadius3p(a: Vec3, b: Vec3, c: Vec3): number {
  const ba = b.sub(a);
  const ca = c.sub(a);
  const cb = c.sub(b);
  const upper = ba.magnitude * ca.magnitude * cb.magnitude;
  const lower = ba.cross(ca).magnitude * 2.0;
  // PORT: Python `upper / lower` raises ZeroDivisionError for collinear points
  // (lower == 0); callers such as parametrize.arc_distances rely on that.
  if (lower === 0) {
    throw new ZeroDivisionError();
  }
  return upper / lower;
}

/**
 * Returns the area of a polygon. Returns the projected area in the xy-plane
 * for any vertices (z-axis is ignored).
 */
export function area(vertices: Iterable<UVec>): number {
  const vec2s = Vec2.list(vertices);
  if (vec2s.length < 3) {
    return 0.0;
  }
  // close polygon:
  if (!vec2s[0]!.isclose(vec2s[vec2s.length - 1]!)) {
    vec2s.push(vec2s[0]!);
  }
  return npArea(vec2s.map((v) => [v.x, v.y]));
}

/**
 * Returns the area of a polygon. The polygon has to be closed
 * (first vertex == last vertex) and should have 3 or more corner vertices.
 *
 * @param vertices array of [x, y, ...] rows, n > 1.
 */
export function npArea(vertices: readonly (readonly number[])[]): number {
  let s = 0.0;
  for (let i = 0; i < vertices.length - 1; i++) {
    const p1 = vertices[i]!;
    const p2 = vertices[i + 1]!;
    s += p1[0]! * p2[1]! - p1[1]! * p2[0]!;
  }
  return Math.abs(s) * 0.5;
}

/**
 * Returns `true` if matrix `m` performs a non-uniform xy-scaling. Uniform
 * scaling is not stretching in this context.
 */
export function hasMatrix2dStretching(m: Matrix44): boolean {
  const ux = m.transformDirection(X_AXIS);
  const uy = m.transformDirection(Y_AXIS);
  return !isClose(ux.magnitudeSquare, uy.magnitudeSquare);
}

/**
 * Returns `true` if the 2D `polygon` is convex. Supports open and closed
 * polygons with clockwise or counter-clockwise vertex orientation.
 *
 * Coincident vertices are always skipped and if argument `strict` is `true`,
 * polygons with collinear vertices are not considered convex.
 *
 * This solution works only for simple non-self-intersecting polygons!
 */
export function isConvexPolygon2d(
  polygon: readonly Vec2[],
  { strict = false, epsilon = 1e-6 }: { strict?: boolean; epsilon?: number } = {},
): boolean {
  if (polygon.length < 3) {
    return false;
  }

  let globalSign = 0;
  let currentSign = 0;
  let prev = polygon[polygon.length - 1]!;
  let prevPrev = polygon[polygon.length - 2]!;
  for (const vertex of polygon) {
    if (vertex.isclose(prev)) {
      // skip coincident vertices
      continue;
    }

    const det = prev.sub(vertex).det(prevPrev.sub(prev));
    if (Math.abs(det) >= epsilon) {
      currentSign = det < 0.0 ? -1 : +1;
      if (!globalSign) {
        globalSign = currentSign;
      }
      // do all determinants have the same sign?
      if (globalSign !== currentSign) {
        return false;
      }
    } else if (strict) {
      // collinear vertices
      return false;
    }

    prevPrev = prev;
    prev = vertex;
  }
  return Boolean(globalSign);
}

/**
 * Returns `true` if the given points represent a rectangle aligned with the
 * coordinate system axes.
 *
 * The rectangle can be open or closed (first point == last point) and oriented
 * clockwise or counter-clockwise. Only works with 4 or 5 vertices; rectangles
 * that have sides with collinear edges are not considered rectangles.
 */
export function isAxesAlignedRectangle2d(points: readonly Vec2[]): boolean {
  const isHorizontal = (a: Vec2, b: Vec2): boolean => isClose(a.y, b.y);
  const isVertical = (a: Vec2, b: Vec2): boolean => isClose(a.x, b.x);

  let count = points.length;
  if (points[0]!.isclose(points[points.length - 1]!)) {
    count -= 1;
  }
  if (count !== 4) {
    return false;
  }
  const [p0, p1, p2, p3] = points as readonly [Vec2, Vec2, Vec2, Vec2];
  if (
    isHorizontal(p0, p1) &&
    isVertical(p1, p2) &&
    isHorizontal(p2, p3) &&
    isVertical(p3, p0)
  ) {
    return true;
  }
  if (
    isHorizontal(p1, p2) &&
    isVertical(p2, p3) &&
    isHorizontal(p3, p0) &&
    isVertical(p0, p1)
  ) {
    return true;
  }
  return false;
}
