import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
/**
 * Returns bulge parameters from arc parameters.
 *
 * @param center circle center point as `Vec2` compatible object
 * @param startAngle start angle in radians
 * @param endAngle end angle in radians
 * @param radius circle radius
 * @returns tuple `[startPoint, endPoint, bulge]`
 */
export declare function arcToBulge(center: UVec, startAngle: number, endAngle: number, radius: number): [Vec2, Vec2, number];
/**
 * Returns bulge value defined by three points.
 *
 * Based on 3-Points to Bulge by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param point arbitrary point as `Vec2` compatible object
 */
export declare function bulge3Points(startPoint: UVec, endPoint: UVec, point: UVec): number;
/**
 * Returns arc parameters from bulge parameters.
 *
 * The arcs defined by bulge values of `LWPolyline` and 2D `Polyline` entities
 * start at the vertex which includes the bulge value and end at the following
 * vertex.
 *
 * The return values always describe a counter-clockwise oriented arc, so for
 * clockwise arcs (negative bulge values) the start and end angles are swapped
 * and the arc starts at the `endPoint` and ends at the `startPoint`.
 *
 * Based on Bulge to Arc by Lee Mac.
 *
 * @returns tuple `[center, startAngle, endAngle, radius]`
 */
export declare function bulgeToArc(startPoint: UVec, endPoint: UVec, bulge: number): [Vec2, number, number, number];
/**
 * Returns center of arc described by the given bulge parameters.
 *
 * Based on Bulge Center by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param bulge bulge value as number
 */
export declare function bulgeCenter(startPoint: UVec, endPoint: UVec, bulge: number): Vec2;
/**
 * Returns radius of arc defined by the given bulge parameters.
 *
 * Based on Bulge Radius by Lee Mac.
 *
 * @param startPoint start point as `Vec2` compatible object
 * @param endPoint end point as `Vec2` compatible object
 * @param bulge bulge value
 */
export declare function bulgeRadius(startPoint: UVec, endPoint: UVec, bulge: number): number;
/**
 * Returns the bulge value for the given arc radius and chord length.
 * Returns 0 if the radius is zero or the radius is too small for the given
 * chord length to create an arc.
 *
 * @param radius arc radius
 * @param chord chord length
 */
export declare function bulgeFromRadiusAndChord(radius: number, chord: number): number;
/**
 * Returns the bulge value for the given arc angle.
 *
 * @param angle arc angle in radians
 */
export declare function bulgeFromArcAngle(angle: number): number;
