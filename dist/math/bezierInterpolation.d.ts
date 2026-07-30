import { Vec3, type UVec } from "./vector.js";
import { Bezier4P } from "./bezier4p.js";
/**
 * Returns an interpolation curve for given data `points` as multiple cubic
 * Bézier-curves. Returns n-1 cubic Bézier-curves for n given data points,
 * curve i goes from point[i] to point[i+1].
 */
export declare function cubicBezierInterpolation(points: Iterable<UVec>): Generator<Bezier4P<Vec3>>;
/**
 * Returns interpolated and optionally normalized tangents from a cubic Bézier
 * interpolation of `fitPoints`.
 */
export declare function tangentsCubicBezierInterpolation(fitPoints: readonly Vec3[], normalize?: boolean): Vec3[];
