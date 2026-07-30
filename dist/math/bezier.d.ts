import { Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
/**
 * Generic Bézier curve of any degree.
 *
 * This is a generic implementation which works with any count of definition
 * points greater than 2, but it is a simple and slow implementation. For more
 * performance look at the specialized `Bezier4P` and `Bezier3P` classes.
 *
 * Objects are immutable.
 */
export declare class Bezier {
    private readonly _defpoints;
    /**
     * @param defpoints iterable of definition points as `Vec3` compatible objects.
     */
    constructor(defpoints: Iterable<UVec>);
    /** Control points as tuple of `Vec3` objects. */
    get controlPoints(): readonly Vec3[];
    /**
     * Approximates curve by vertices as `Vec3` objects, vertices
     * count = segments + 1.
     */
    approximate(segments?: number): IterableIterator<Vec3>;
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum
     * count of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided.
     *
     * @param distance maximum distance from the center of the curve (Cn) to the
     *   center of the linear (C1) curve between two approximation points to
     *   determine if a segment should be subdivided.
     * @param segments minimum segment count
     */
    flattening(distance: number, segments?: number): IterableIterator<Vec3>;
    /** Yield evenly spaced parameters from 0 to 1 for given segment count. */
    params(segments: number): IterableIterator<number>;
    /**
     * Returns a point for parameter `t` in range [0, 1] as `Vec3` object.
     */
    point(t: number): Vec3;
    /**
     * Yields multiple points for parameters in vector `t` as `Vec3` objects.
     * Parameters have to be in range [0, 1].
     */
    points(t: Iterable<number>): IterableIterator<Vec3>;
    /**
     * Returns (point, 1st derivative, 2nd derivative) tuple for parameter `t`
     * in range [0, 1] as `Vec3` objects.
     */
    derivative(t: number): [Vec3, Vec3, Vec3];
    /**
     * Returns multiple (point, 1st derivative, 2nd derivative) tuples for
     * parameter vector `t` as `Vec3` objects. Parameters in range [0, 1].
     */
    derivatives(t: Iterable<number>): IterableIterator<[Vec3, Vec3, Vec3]>;
    /** Returns a new Bézier curve with reversed control point order. */
    reverse(): Bezier;
    /**
     * General transformation interface, returns a new `Bezier` curve.
     *
     * @param m 4x4 transformation matrix (`Matrix44`)
     */
    transform(m: Matrix44): Bezier;
}
export declare function bernsteinBasis(n: number, i: number, t: number): number;
export declare function factorial(n: number): number;
