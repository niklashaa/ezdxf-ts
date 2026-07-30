import type { Vec2, Vec3, UVec } from "./vector.js";
export * from "./vector.js";
export * from "./matrix44.js";
export * from "./construct.js";
export * from "./construct2d.js";
export * from "./construct3d.js";
export * from "./linalg.js";
export * from "./legacy.js";
export * from "./perlin.js";
export * from "./mapboxEarcut.js";
export * from "./bsplineCore.js";
export * from "./bezier.js";
export * from "./bezier3p.js";
export * from "./bezier4p.js";
export * from "./bezierInterpolation.js";
export * from "./parametrize.js";
export * from "./bspline.js";
export * from "./bbox.js";
export * from "./bulge.js";
export * from "./shape.js";
export * from "./line.js";
export * from "./circle.js";
export * from "./box.js";
export * from "./offset2d.js";
export * from "./ucs.js";
export * from "./arc.js";
export * from "./ellipse.js";
export * from "./polyline.js";
export * from "./transformtools.js";
export * from "./eulerspiral.js";
export * from "./curvetools.js";
export * from "./clipping.js";
export * from "./rtree.js";
export * from "./clustering.js";
export * from "./cspline.js";
export * from "./triangulation.js";
export { TOLERANCE } from "./construct.js";
export type { EllipseLike } from "./bezier4p.js";
export declare const ABS_TOL = 1e-12;
export declare const REL_TOL = 1e-9;
/** True if all corresponding vectors in `a` and `b` are close. */
export declare function closeVectors(a: Iterable<Vec2 | Vec3>, b: Iterable<UVec>, relTol?: number, absTol?: number): boolean;
/**
 * Extended rounding function; `rounding` defines the limit (0 = remove
 * fraction, 0.5 = round to next x.5/x.0, 5 = round to multiple of 5, ...).
 */
export declare function xround(value: number, rounding?: number): number;
