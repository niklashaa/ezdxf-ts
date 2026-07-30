import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
export declare const TOLERANCE = 1e-10;
export declare const RAD_ABS_TOL = 1e-15;
export declare const DEG_ABS_TOL = 1e-13;
/**
 * Returns `true` if the given 2D `vertices` have clockwise orientation.
 * Ignores the z-axis of all vertices.
 *
 * @throws Error when there are less than 3 vertices.
 */
export declare function hasClockwiseOrientation(vertices: Iterable<UVec>): boolean;
/**
 * Compute the intersection of two lines in the xy-plane.
 *
 * @param line1 start- and end point of first line to test.
 * @param line2 start- and end point of second line to test.
 * @param virtual `true` returns any intersection point, `false` returns only
 *   real intersection points.
 * @param absTol tolerance for intersection test.
 * @returns `null` if there is no intersection point (parallel lines) or the
 *   intersection point as `Vec2`.
 */
export declare function intersectionLineLine2d(line1: readonly Vec2[], line2: readonly Vec2[], virtual?: boolean, absTol?: number): Vec2 | null;
/**
 * Calculate intersection of two 3D rays, returns a 0-tuple for parallel rays,
 * a 1-tuple for intersecting rays and a 2-tuple for not intersecting and not
 * parallel rays with points of the closest approach on each ray.
 *
 * @param ray1 first ray as tuple of two points as `Vec3` objects.
 * @param ray2 second ray as tuple of two points as `Vec3` objects.
 * @param absTol absolute tolerance for comparisons.
 */
export declare function intersectionRayRay3d(ray1: readonly Vec3[], ray2: readonly Vec3[], absTol?: number): readonly Vec3[];
/**
 * Returns the counter-clockwise angle span from `start` to `end` in degrees.
 *
 * Returns the angle span in the range of [0, 360], 360 is a full circle.
 * Full circle handling is a special case, because normalization of angles which
 * describe a full circle would return 0 if treated as regular angles.
 */
export declare function arcAngleSpanDeg(start: number, end: number): number;
/**
 * Returns the counter-clockwise angle span from `start` to `end` in radians.
 *
 * Returns the angle span in the range of [0, 2π], 2π is a full circle.
 * Full circle handling is a special case, because normalization of angles which
 * describe a full circle would return 0 if treated as regular angles.
 */
export declare function arcAngleSpanRad(start: number, end: number): number;
/**
 * Test if `point` is inside `polygon`. Returns +1 for inside, 0 for on the
 * boundary and -1 for outside.
 *
 * Supports convex and concave polygons with clockwise or counter-clockwise
 * oriented polygon vertices. Does not raise an exception for degenerated
 * polygons.
 *
 * @param point 2D point to test as `Vec2`.
 * @param polygon list of 2D points as `Vec2`.
 * @param absTol tolerance for distance check.
 * @returns +1 for inside, 0 for on the boundary, -1 for outside.
 */
export declare function isPointInPolygon2d(point: Vec2, polygon: Vec2[], absTol?: number): number;
export declare const WGS84_SEMI_MAJOR_AXIS = 6378137;
export declare const WGS84_SEMI_MINOR_AXIS = 6356752.3142;
export declare const WGS84_ELLIPSOID_ECCENTRIC = 0.08181919092890624;
export declare const CONST_E2 = 1.3591409142295225;
export declare const CONST_PI_2 = 1.5707963267948966;
export declare const CONST_PI_4 = 0.7853981633974483;
/**
 * Transform GPS (long/lat) to World Mercator.
 *
 * Transform WGS84 EPSG:4326 location given as latitude and longitude in decimal
 * degrees as used by GPS into World Mercator cartesian 2D coordinates in meters
 * EPSG:3395.
 */
export declare function gpsToWorldMercator(longitude: number, latitude: number): [number, number];
/**
 * Transform World Mercator to GPS.
 *
 * Transform WGS84 World Mercator EPSG:3395 location given as cartesian 2D
 * coordinates x, y in meters into WGS84 decimal degrees as longitude and
 * latitude EPSG:4326 as used by GPS.
 *
 * @param tol accuracy for latitude calculation.
 */
export declare function worldMercatorToGps(x: number, y: number, tol?: number): [number, number];
