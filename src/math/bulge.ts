// Copyright (c) 2018-2022 Manfred Moitzi
// License: MIT License
// source: http://www.lee-mac.com/bulgeconversion.html
// source: http://www.afralisp.net/archive/lisp/Bulges1.htm
//
// TypeScript port of ezdxf/math/bulge.py — DXF bulge <-> arc conversions.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";

// Module-private helpers (not part of upstream `__all__`).

/**
 * Returns the point at a specified `angle` and `distance` from point `p`.
 *
 * @param p point as `Vec2` compatible object
 * @param angle angle in radians
 * @param distance distance
 */
function polar(p: UVec, angle: number, distance: number): Vec2 {
  return new Vec2(p).add(Vec2.fromAngle(angle, distance));
}

/**
 * Returns angle a line defined by two endpoints and x-axis in radians.
 *
 * @param p1 start point as `Vec2` compatible object
 * @param p2 end point as `Vec2` compatible object
 */
function lineAngle(p1: UVec, p2: UVec): number {
  return new Vec2(p2).sub(new Vec2(p1)).angle;
}

function signedBulgeRadius(
  startPoint: UVec,
  endPoint: UVec,
  bulge: number,
): number {
  return (
    (new Vec2(startPoint).distance(new Vec2(endPoint)) *
      (1.0 + bulge * bulge)) /
    4.0 /
    bulge
  );
}

/**
 * Returns bulge parameters from arc parameters.
 *
 * @param center circle center point as `Vec2` compatible object
 * @param startAngle start angle in radians
 * @param endAngle end angle in radians
 * @param radius circle radius
 * @returns tuple `[startPoint, endPoint, bulge]`
 */
export function arcToBulge(
  center: UVec,
  startAngle: number,
  endAngle: number,
  radius: number,
): [Vec2, Vec2, number] {
  const startPoint = polar(center, startAngle, radius);
  const endPoint = polar(center, endAngle, radius);
  const pi2 = Math.PI * 2;
  // math.fmod matches JS `%` (truncated division, sign of dividend).
  const a = ((pi2 + (endAngle - startAngle)) % pi2) / 4.0;
  const bulge = Math.sin(a) / Math.cos(a);
  return [startPoint, endPoint, bulge];
}

/**
 * Returns bulge value defined by three points.
 *
 * Based on 3-Points to Bulge by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param point arbitrary point as `Vec2` compatible object
 */
export function bulge3Points(
  startPoint: UVec,
  endPoint: UVec,
  point: UVec,
): number {
  const a =
    (Math.PI - lineAngle(point, startPoint) + lineAngle(point, endPoint)) / 2;
  return Math.sin(a) / Math.cos(a);
}

/**
 * Returns arc parameters from bulge parameters.
 *
 * The arcs defined by bulge values of `LWPolyline` and 2D `Polyline` entities
 * start at the vertex which includes the bulge value and end at the following
 * vertex.
 *
 * The return values always describe a counter-clockwise oriented arc, so for
 * clockwise arcs (negative bulge values) the start and end angles are swapped
 * and the arc starts at the `endPoint` and ends at the `startPoint`.
 *
 * Based on Bulge to Arc by Lee Mac.
 *
 * @returns tuple `[center, startAngle, endAngle, radius]`
 */
export function bulgeToArc(
  startPoint: UVec,
  endPoint: UVec,
  bulge: number,
): [Vec2, number, number, number] {
  const r = signedBulgeRadius(startPoint, endPoint, bulge);
  const a =
    lineAngle(startPoint, endPoint) + (Math.PI / 2 - Math.atan(bulge) * 2);
  const c = polar(startPoint, a, r);
  if (bulge < 0) {
    return [c, lineAngle(c, endPoint), lineAngle(c, startPoint), Math.abs(r)];
  } else {
    return [c, lineAngle(c, startPoint), lineAngle(c, endPoint), Math.abs(r)];
  }
}

/**
 * Returns center of arc described by the given bulge parameters.
 *
 * Based on Bulge Center by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param bulge bulge value as number
 */
export function bulgeCenter(
  startPoint: UVec,
  endPoint: UVec,
  bulge: number,
): Vec2 {
  const start = new Vec2(startPoint);
  const a =
    lineAngle(start, endPoint) + (Math.PI / 2.0 - Math.atan(bulge) * 2.0);
  return start.add(
    Vec2.fromAngle(a, signedBulgeRadius(start, endPoint, bulge)),
  );
}

/**
 * Returns radius of arc defined by the given bulge parameters.
 *
 * Based on Bulge Radius by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param bulge bulge value
 */
export function bulgeRadius(
  startPoint: UVec,
  endPoint: UVec,
  bulge: number,
): number {
  return Math.abs(signedBulgeRadius(startPoint, endPoint, bulge));
}

/**
 * Returns the bulge value for the given arc radius and chord length.
 * Returns 0 if the radius is zero or the radius is too small for the given
 * chord length to create an arc.
 *
 * @param radius arc radius
 * @param chord chord length
 */
export function bulgeFromRadiusAndChord(radius: number, chord: number): number {
  // https://github.com/mozman/ezdxf/discussions/758
  // Python raises ZeroDivisionError on chord / (2 * radius) when radius == 0.
  if (radius === 0) {
    return 0.0;
  }
  const x = chord / (2.0 * radius);
  const disc = 1.0 - x * x;
  // Python raises ValueError (domain error) from math.sqrt(disc) when disc < 0.
  if (disc < 0.0) {
    return 0.0;
  }
  return x / (1.0 + Math.sqrt(disc));
}

/**
 * Returns the bulge value for the given arc angle.
 *
 * @param angle arc angle in radians
 */
export function bulgeFromArcAngle(angle: number): number {
  // https://github.com/mozman/ezdxf/discussions/758
  return Math.tan(angle / 4.0);
}
