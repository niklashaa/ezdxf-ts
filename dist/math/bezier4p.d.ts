import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
/** Any point type accepted by Bezier4P: `Vec2` or `Vec3`. */
type AnyVec = Vec2 | Vec3;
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
export declare class Bezier4P<T extends AnyVec = AnyVec> {
    private readonly _controlPoints;
    private readonly _offset;
    /**
     * @param defpoints sequence of definition points as `Vec2` or `Vec3`
     *   compatible objects.
     */
    constructor(defpoints: readonly T[]);
    /** Control points as tuple of `Vec3` or `Vec2` objects. */
    get controlPoints(): readonly [T, T, T, T];
    /**
     * Returns direction vector of tangent for location `t` at the Bézier-curve.
     *
     * @param t curve position in the range `[0, 1]`.
     */
    tangent(t: number): T;
    /**
     * Returns point for location `t` at the Bézier-curve.
     *
     * @param t curve position in the range `[0, 1]`.
     */
    point(t: number): T;
    /**
     * Approximate the Bézier curve by vertices, yields `segments` + 1 vertices.
     *
     * @param segments count of segments for approximation.
     */
    approximate(segments: number): IterableIterator<T>;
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
    flattening(distance: number, segments?: number): IterableIterator<T>;
    private _getCurvePoint;
    private _getCurveTangent;
    /**
     * Returns estimated length of Bézier-curve as approximation by line
     * `segments`.
     */
    approximatedLength(segments?: number): number;
    /** Returns a new Bézier-curve with reversed control point order. */
    reverse(): Bezier4P<T>;
    /**
     * General transformation interface, returns a new `Bezier4P` curve as a 3D
     * curve.
     *
     * @param m 4x4 transformation `Matrix44`.
     */
    transform(m: Matrix44): Bezier4P<Vec3>;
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
export declare function cubicBezierFromArc(center?: UVec, radius?: number, startAngle?: number, endAngle?: number, segments?: number): IterableIterator<Bezier4P<Vec3>>;
/**
 * Structural interface of `ConstructionEllipse` fields read by
 * {@link cubicBezierFromEllipse}. ellipse.ts is unported (wave 5), so this
 * function is typed against the minimal shape it actually touches.
 */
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
export declare function cubicBezierFromEllipse(ellipse: EllipseLike, segments?: number): IterableIterator<Bezier4P<Vec3>>;
export declare const DEFAULT_TANGENT_FACTOR: number;
export declare const OPTIMIZED_TANGENT_FACTOR = 1.3324407374108935;
export declare const TANGENT_FACTOR: number;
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
export declare function cubicBezierArcParameters(startAngle: number, endAngle: number, segments?: number): IterableIterator<[Vec3, Vec3, Vec3, Vec3]>;
export {};
