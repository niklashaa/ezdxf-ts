import { Vec3 } from "./vector.js";
import { BSpline } from "./bspline.js";
/**
 * This class represents an euler spiral (clothoid) for `curvature` (radius of
 * curvature).
 *
 * This is a parametric curve, which always starts at the origin = (0, 0).
 */
export declare class EulerSpiral {
    curvature: number;
    curvaturePowers: number[];
    private _cache;
    constructor(curvature?: number);
    /** Get radius of circle at distance `t`. */
    radius(t: number): number;
    /** Get tangent at distance `t` as `Vec3` object. */
    tangent(t: number): Vec3;
    /** Get distance L from origin for `radius`. */
    distance(radius: number): number;
    /** Get point at distance `t` as `Vec3`. */
    point(t: number): Vec3;
    /**
     * Approximate curve of length with line segments. Generates segments+1
     * vertices as `Vec3` objects.
     */
    approximate(length: number, segments: number): Generator<Vec3>;
    /** Get circle center at distance `t`. */
    circleCenter(t: number): Vec3;
    /**
     * Approximate euler spiral as B-spline.
     *
     * @param length length of euler spiral
     * @param segments count of fit points for B-spline calculation
     * @param degree degree of BSpline
     * @param method calculation method for parameter vector t
     */
    bspline(length: number, segments?: number, degree?: number, method?: string): BSpline;
}
