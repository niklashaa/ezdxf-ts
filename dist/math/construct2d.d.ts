import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import type { Matrix44 } from "./matrix44.js";
export declare const TOLERANCE = 1e-10;
export declare const RADIANS_90: number;
export declare const RADIANS_180: number;
export declare const RADIANS_270: number;
export declare const RADIANS_360: number;
/** Return sign of float `f` as -1 or +1, 0 returns +1 */
export declare function sign(f: number): number;
/** Return decimal degrees as tuple (Degrees, Minutes, Seconds). */
export declare function decdeg2dms(value: number): [number, number, number];
/**
 * Returns the counter-clockwise params span of an elliptic arc from start-
 * to end param.
 *
 * Returns the param span in the range [0, 2π], 2π is a full ellipse.
 * Alias to function `arcAngleSpanRad`.
 */
export declare function ellipseParamSpan(startParam: number, endParam: number): number;
/** Returns the closest point to a given `base` point, or null for no points. */
export declare function closestPoint(base: UVec, points: Iterable<UVec>): Vec3 | null;
/**
 * Returns the 2D convex hull of given `points` as a closed polyline
 * (first vertex equals the last vertex). The z-axis is ignored.
 *
 * @throws Error if fewer than 3 unique points are given.
 */
export declare function convexHull2d(points: Iterable<UVec>): Vec2[];
export declare function enclosingAngles(angle: number, startAngle: number, endAngle: number, ccw?: boolean, absTol?: number): boolean;
/**
 * Returns `true` if `point` is on the line defined by `start` and `end`.
 *
 * @param ray if `true` the point has to be on the infinite ray, if `false`
 *   the point has to be on the line segment.
 * @param absTol tolerance for the on-the-line test.
 */
export declare function isPointOnLine2d(point: Vec2, start: Vec2, end: Vec2, ray?: boolean, absTol?: number): boolean;
/**
 * Returns `-1` if `point` is left of line, `+1` if `point` is right of line
 * and `0` if `point` is on the line. The line is defined by `start` and `end`.
 */
export declare function pointToLineRelation(point: Vec2, start: Vec2, end: Vec2, absTol?: number): number;
/**
 * Returns `true` if `point` is "left of line" defined by `start` and `end`.
 * A colinear point is also "left of line" if argument `colinear` is `true`.
 */
export declare function isPointLeftOfLine(point: Vec2, start: Vec2, end: Vec2, colinear?: boolean): boolean;
/**
 * Returns the normal distance from `point` to the 2D line defined by `start`
 * and `end`.
 *
 * @throws ZeroDivisionError if `start` and `end` are coincident (not a line).
 */
export declare function distancePointLine2d(point: Vec2, start: Vec2, end: Vec2): number;
export declare function circleRadius3p(a: Vec3, b: Vec3, c: Vec3): number;
/**
 * Returns the area of a polygon. Returns the projected area in the xy-plane
 * for any vertices (z-axis is ignored).
 */
export declare function area(vertices: Iterable<UVec>): number;
/**
 * Returns the area of a polygon. The polygon has to be closed
 * (first vertex == last vertex) and should have 3 or more corner vertices.
 *
 * @param vertices array of [x, y, ...] rows, n > 1.
 */
export declare function npArea(vertices: readonly (readonly number[])[]): number;
/**
 * Returns `true` if matrix `m` performs a non-uniform xy-scaling. Uniform
 * scaling is not stretching in this context.
 */
export declare function hasMatrix2dStretching(m: Matrix44): boolean;
/**
 * Returns `true` if the 2D `polygon` is convex. Supports open and closed
 * polygons with clockwise or counter-clockwise vertex orientation.
 *
 * Coincident vertices are always skipped and if argument `strict` is `true`,
 * polygons with collinear vertices are not considered convex.
 *
 * This solution works only for simple non-self-intersecting polygons!
 */
export declare function isConvexPolygon2d(polygon: readonly Vec2[], { strict, epsilon }?: {
    strict?: boolean;
    epsilon?: number;
}): boolean;
/**
 * Returns `true` if the given points represent a rectangle aligned with the
 * coordinate system axes.
 *
 * The rectangle can be open or closed (first point == last point) and oriented
 * clockwise or counter-clockwise. Only works with 4 or 5 vertices; rectangles
 * that have sides with collinear edges are not considered rectangles.
 */
export declare function isAxesAlignedRectangle2d(points: readonly Vec2[]): boolean;
