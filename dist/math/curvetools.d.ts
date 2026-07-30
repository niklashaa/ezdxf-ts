import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BSpline } from "./bspline.js";
import { Bezier4P } from "./bezier4p.js";
import { Bezier3P } from "./bezier3p.js";
import { BoundingBox } from "./bbox.js";
type AnyVec = Vec2 | Vec3;
export type AnyBezier = Bezier3P | Bezier4P;
/**
 * Convert quadratic Bézier curves (`Bezier3P`) into cubic Bézier curves
 * (`Bezier4P`).
 */
export declare function quadraticToCubicBezier<T extends AnyVec>(curve: Bezier3P<T>): Bezier4P<T>;
/**
 * Convert multiple quadratic or cubic Bézier curves into a single cubic
 * B-spline.
 *
 * For good results the curves must be lined up seamlessly, i.e. the starting
 * point of the following curve must be the same as the end point of the
 * previous curve. G1 continuity or better at the connection points of the
 * Bézier curves is required to get best results.
 */
export declare function bezierToBspline(curves: Iterable<AnyBezier>): BSpline;
/** Returns `true` if the given adjacent Bézier curves have G1 continuity. */
export declare function haveBezierCurvesG1Continuity(b1: AnyBezier, b2: AnyBezier, g1Tol?: number): boolean;
export declare function reverseBezierCurves(curves: AnyBezier[]): AnyBezier[];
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
export declare function splitBezier<T extends AnyVec>(controlPoints: readonly T[], t: number): [T[], T[]];
/**
 * Returns a quadratic Bézier curve `Bezier3P` from three points. The curve
 * starts at `p1`, goes through `p2` and ends at `p3`. (source: pomax)
 */
export declare function quadraticBezierFrom3p(p1: UVec, p2: UVec, p3: UVec): Bezier3P<Vec3>;
/**
 * Returns a cubic Bézier curve `Bezier4P` from three points. The curve starts
 * at `p1`, goes through `p2` and ends at `p3`. (source: pomax)
 */
export declare function cubicBezierFrom3p(p1: UVec, p2: UVec, p3: UVec): Bezier4P<Vec3>;
/** Returns the `BoundingBox` of a cubic Bézier curve of type `Bezier4P`. */
export declare function cubicBezierBbox(curve: Bezier4P, absTol?: number): BoundingBox;
/** Returns the `BoundingBox` of a quadratic Bézier curve of type `Bezier3P`. */
export declare function quadraticBezierBbox(curve: Bezier3P, absTol?: number): BoundingBox;
/**
 * Returns the parameters of the intersection points between the ray defined by
 * two points `p0` and `p1` and the cubic Bézier curve defined by four control
 * points `cp`.
 */
export declare function intersectionParamsRayCubicBezier(p0: AnyVec, p1: AnyVec, cp: readonly AnyVec[]): number[];
/**
 * Returns the intersection points between the `ray` defined by two points `p0`
 * and `p1` and the given cubic Bézier `curve`. Ignores the z-axis of 3D curves.
 *
 * Returns 0-3 intersection points as `Vec2` objects in the order start- to end
 * point of the curve.
 */
export declare function intersectionRayCubicBezier2d(p0: UVec, p1: UVec, curve: Bezier4P): readonly Vec2[];
export {};
