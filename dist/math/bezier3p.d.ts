import { Vec2, Vec3 } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
/** Any point type accepted by Bezier3P: `Vec2` or `Vec3`. */
type AnyVec = Vec2 | Vec3;
/**
 * Implements an optimized quadratic Bézier curve for exact 3 control points.
 *
 * The class supports points of type `Vec2` and `Vec3` as input, the class
 * instances are immutable.
 *
 * @typeParam T control point type (`Vec2` or `Vec3`).
 */
export declare class Bezier3P<T extends AnyVec = AnyVec> {
    private readonly _controlPoints;
    private readonly _offset;
    /**
     * @param defpoints sequence of definition points as `Vec2` or `Vec3`
     *   compatible objects.
     */
    constructor(defpoints: readonly T[]);
    /** Control points as tuple of `Vec3` or `Vec2` objects. */
    get controlPoints(): readonly [T, T, T];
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
     * Returns estimated length of Bézier-curve as approximation by line
     * `segments`.
     */
    approximatedLength(segments?: number): number;
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum count
     * of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided.
     *
     * @param distance maximum distance from the center of the quadratic (C2)
     *   curve to the center of the linear (C1) curve between two approximation
     *   points to determine if a segment should be subdivided.
     * @param segments minimum segment count.
     */
    flattening(distance: number, segments?: number): IterableIterator<T>;
    private _getCurvePoint;
    private _getCurveTangent;
    /** Returns a new Bézier-curve with reversed control point order. */
    reverse(): Bezier3P<T>;
    /**
     * General transformation interface, returns a new `Bezier3P` curve and it is
     * always a 3D curve.
     *
     * @param m 4x4 transformation `Matrix44`.
     */
    transform(m: Matrix44): Bezier3P<Vec3>;
}
export {};
