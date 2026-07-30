import { Vec3 } from "./vector.js";
/**
 * A cubic Hermite spline or cubic Hermite interpolator is a spline where each
 * piece is a third-degree polynomial specified in Hermite form, that is, by its
 * values and first derivatives at the end points of the corresponding domain
 * interval.
 *
 * Source: https://en.wikipedia.org/wiki/Cubic_Hermite_spline
 */
export declare class CSpline {
    p0: Vec3;
    p1: Vec3;
    m0: Vec3;
    m1: Vec3;
    constructor(p0: Vec3, p1: Vec3, m0: Vec3, m1: Vec3);
    point(t: number): Vec3;
}
export declare function approximate(csplines: Iterable<CSpline>, count: number): IterableIterator<Vec3>;
