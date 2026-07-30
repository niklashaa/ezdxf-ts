import { Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { Path } from "./path.js";
/**
 * Returns a unit circle as a `Path` object, with the center at (0, 0, 0) and
 * the radius of 1 drawing unit.
 *
 * The arc spans from the start- to the end angle in counter-clockwise
 * orientation. The end angle has to be greater than the start angle and the
 * angle span has to be greater than 0.
 *
 * @param startAngle start angle in radians
 * @param endAngle end angle in radians (endAngle > startAngle!)
 * @param segments count of Bézier-curve segments, default is one segment for
 *   each arc quarter (π/2)
 * @param transform transformation Matrix applied to the unit circle
 */
export declare function unitCircle(startAngle?: number, endAngle?: number, segments?: number, transform?: Matrix44 | null): Path;
/**
 * Returns a wedge as a `Path` object, with the center at (0, 0, 0) and the
 * radius of 1 drawing unit.
 *
 * The arc spans from the start- to the end angle in counter-clockwise
 * orientation. The end angle has to be greater than the start angle and the
 * angle span has to be greater than 0.
 */
export declare function wedge(startAngle: number, endAngle: number, segments?: number, transform?: Matrix44 | null): Path;
/**
 * Returns the transformation matrix to transform a unit circle into an
 * arbitrary circular- or elliptic arc.
 *
 * @param center curve center in WCS
 * @param radius radius of the major axis in drawing units
 * @param ratio ratio of minor axis to major axis
 * @param rotation rotation angle about the z-axis in radians
 */
export declare function ellipticTransformation(center?: UVec, radius?: number, ratio?: number, rotation?: number): Matrix44;
/**
 * Returns a closed rectangle as a `Path` object, with the center at (0, 0, 0)
 * and the given `width` and `height` in drawing units.
 */
export declare function rect(width?: number, height?: number, transform?: Matrix44 | null): Path;
/**
 * Returns a regular polygon as a `Path` object, with the center at (0, 0, 0).
 * The polygon size is determined by the edge `length` or the circum `radius`
 * argument. If both are given `length` has higher priority. Default size is a
 * `radius` of 1. The ngon starts with the first vertex on the x-axis!
 */
export declare function ngon(count: number, length?: number | null, radius?: number, transform?: Matrix44 | null): Path;
/**
 * Returns a star shape as a `Path` object, with the center at (0, 0, 0).
 *
 * Argument `count` defines the count of star spikes, `r1` defines the radius of
 * the "outer" vertices and `r2` defines the radius of the "inner" vertices, but
 * this does not mean that `r1` has to be greater than `r2`. The star shape
 * starts with the first vertex on the x-axis!
 */
export declare function star(count: number, r1: number, r2: number, transform?: Matrix44 | null): Path;
/**
 * Returns a gear (cogwheel) shape as a `Path` object, with the center at
 * (0, 0, 0).
 *
 * Warning: this function does not create correct gears for mechanical
 * engineering!
 */
export declare function gear(count: number, topWidth: number, bottomWidth: number, height: number, outsideRadius: number, transform?: Matrix44 | null): Path;
/**
 * Returns a helix as a `Path` object. The center of the helix is always
 * (0, 0, 0), a positive `pitch` value creates a helix along the +z-axis, a
 * negative value along the -z-axis.
 *
 * @param radius helix radius
 * @param pitch the height of one complete helix turn
 * @param turns count of turns
 * @param ccw creates a counter-clockwise turning (right-handed) helix if `true`
 * @param segments cubic Bezier segments per turn
 */
export declare function helix(radius: number, pitch: number, turns: number, ccw?: boolean, segments?: number): Path;
