// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_construct.py (pure-Python implementation of
// the Cython-accelerated construction tools). Behavior matched exactly per
// CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import { isClose, pyMod } from "../python.js";
export const TOLERANCE = 1e-10;
export const RAD_ABS_TOL = 1e-15;
export const DEG_ABS_TOL = 1e-13;
/**
 * Returns `true` if the given 2D `vertices` have clockwise orientation.
 * Ignores the z-axis of all vertices.
 *
 * @throws Error when there are less than 3 vertices.
 */
export function hasClockwiseOrientation(vertices) {
    const verts = Vec2.list(vertices);
    if (verts.length < 3) {
        throw new Error("At least 3 vertices required.");
    }
    // close polygon:
    if (!verts[0].isclose(verts[verts.length - 1])) {
        verts.push(verts[0]);
    }
    let s = 0.0;
    for (let i = 0; i < verts.length - 1; i++) {
        const p1 = verts[i];
        const p2 = verts[i + 1];
        s += (p2.x - p1.x) * (p2.y + p1.y);
    }
    return s > 0.0;
}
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
export function intersectionLineLine2d(line1, line2, virtual = true, absTol = TOLERANCE) {
    // Algorithm based on: http://paulbourke.net/geometry/pointlineplane/
    // chapter: Intersection point of two line segments in 2 dimensions
    const s1 = line1[0]; // the subject line
    const s2 = line1[1];
    const c1 = line2[0]; // the clipping line
    const c2 = line2[1];
    const s1x = s1.x;
    const s1y = s1.y;
    const s2x = s2.x;
    const s2y = s2.y;
    const c1x = c1.x;
    const c1y = c1.y;
    const c2x = c2.x;
    const c2y = c2.y;
    const den = (c2y - c1y) * (s2x - s1x) - (c2x - c1x) * (s2y - s1y);
    if (Math.abs(den) <= absTol) {
        return null;
    }
    const us = ((c2x - c1x) * (s1y - c1y) - (c2y - c1y) * (s1x - c1x)) / den;
    const intersectionPoint = new Vec2(s1x + us * (s2x - s1x), s1y + us * (s2y - s1y));
    if (virtual) {
        return intersectionPoint;
    }
    // 0 = intersection point is the start point of the line
    // 1 = intersection point is the end point of the line
    // otherwise: linear interpolation
    const lwr = 0.0; // tolerances required?
    const upr = 1.0; // tolerances required?
    if (lwr <= us && us <= upr) {
        // intersection point is on the subject line
        const uc = ((s2x - s1x) * (s1y - c1y) - (s2y - s1y) * (s1x - c1x)) / den;
        if (lwr <= uc && uc <= upr) {
            // intersection point is on the clipping line
            return intersectionPoint;
        }
    }
    return null;
}
/** Returns determinant. */
function determinant(v1, v2, v3) {
    const e11 = v1.x, e12 = v1.y, e13 = v1.z;
    const e21 = v2.x, e22 = v2.y, e23 = v2.z;
    const e31 = v3.x, e32 = v3.y, e33 = v3.z;
    return (e11 * e22 * e33 +
        e12 * e23 * e31 +
        e13 * e21 * e32 -
        e13 * e22 * e31 -
        e11 * e23 * e32 -
        e12 * e21 * e33);
}
/**
 * Calculate intersection of two 3D rays, returns a 0-tuple for parallel rays,
 * a 1-tuple for intersecting rays and a 2-tuple for not intersecting and not
 * parallel rays with points of the closest approach on each ray.
 *
 * @param ray1 first ray as tuple of two points as `Vec3` objects.
 * @param ray2 second ray as tuple of two points as `Vec3` objects.
 * @param absTol absolute tolerance for comparisons.
 */
export function intersectionRayRay3d(ray1, ray2, absTol = TOLERANCE) {
    // source: http://www.realtimerendering.com/intersections.html#I304
    const o1 = ray1[0];
    const p1o = ray1[1];
    const d1 = p1o.sub(o1).normalize();
    const o2 = ray2[0];
    const p2o = ray2[1];
    const d2 = p2o.sub(o2).normalize();
    const d1xd2 = d1.cross(d2);
    const denominator = d1xd2.magnitudeSquare;
    if (denominator <= absTol) {
        // ray1 is parallel to ray2
        return [];
    }
    else {
        const o2o1 = o2.sub(o1);
        const det1 = determinant(o2o1, d2, d1xd2);
        const det2 = determinant(o2o1, d1, d1xd2);
        const p1 = o1.add(d1.mul(det1 / denominator));
        const p2 = o2.add(d2.mul(det2 / denominator));
        if (p1.isclose(p2, 1e-9, absTol)) {
            // ray1 and ray2 have an intersection point
            return [p1];
        }
        else {
            // ray1 and ray2 do not have an intersection point,
            // p1 and p2 are the points of closest approach on each ray
            return [p1, p2];
        }
    }
}
/**
 * Returns the counter-clockwise angle span from `start` to `end` in degrees.
 *
 * Returns the angle span in the range of [0, 360], 360 is a full circle.
 * Full circle handling is a special case, because normalization of angles which
 * describe a full circle would return 0 if treated as regular angles.
 */
export function arcAngleSpanDeg(start, end) {
    // Input values are equal, returns 0 by definition:
    if (isClose(start, end, 1e-9, DEG_ABS_TOL)) {
        return 0.0;
    }
    // Normalized start- and end angles are equal, but input values are
    // different, returns 360 by definition:
    start = pyMod(start, 360.0);
    if (isClose(start, pyMod(end, 360.0), 1e-9, DEG_ABS_TOL)) {
        return 360.0;
    }
    // Special treatment for end angle == 360 deg:
    if (!isClose(end, 360.0, 1e-9, DEG_ABS_TOL)) {
        end = pyMod(end, 360.0);
    }
    if (end < start) {
        end += 360.0;
    }
    return end - start;
}
/**
 * Returns the counter-clockwise angle span from `start` to `end` in radians.
 *
 * Returns the angle span in the range of [0, 2π], 2π is a full circle.
 * Full circle handling is a special case, because normalization of angles which
 * describe a full circle would return 0 if treated as regular angles.
 */
export function arcAngleSpanRad(start, end) {
    const tau = 2.0 * Math.PI;
    // Input values are equal, returns 0 by definition:
    if (isClose(start, end, 1e-9, RAD_ABS_TOL)) {
        return 0.0;
    }
    // Normalized start- and end angles are equal, but input values are
    // different, returns 360 by definition:
    start = pyMod(start, tau);
    if (isClose(start, pyMod(end, tau), 1e-9, RAD_ABS_TOL)) {
        return tau;
    }
    // Special treatment for end angle == 2π:
    if (!isClose(end, tau, 1e-9, RAD_ABS_TOL)) {
        end = pyMod(end, tau);
    }
    if (end < start) {
        end += tau;
    }
    return end - start;
}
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
export function isPointInPolygon2d(point, polygon, absTol = TOLERANCE) {
    // Source: http://www.faqs.org/faqs/graphics/algorithms-faq/
    // Subject 2.03: How do I find if a point lies within a polygon?
    if (polygon.length < 3) {
        // empty polygon
        return -1;
    }
    if (polygon[0].isclose(polygon[polygon.length - 1])) {
        // open polygon is required
        polygon = polygon.slice(0, -1);
    }
    if (polygon.length < 3) {
        return -1;
    }
    const x = point.x;
    const y = point.y;
    let inside = false;
    let x1 = polygon[polygon.length - 1].x;
    let y1 = polygon[polygon.length - 1].y;
    for (const p of polygon) {
        const x2 = p.x;
        const y2 = p.y;
        // is point on polygon boundary line:
        // is point in x-range of line
        const [a, b] = x2 < x1 ? [x2, x1] : [x1, x2];
        if (a <= x && x <= b) {
            // is point in y-range of line
            const [c, d] = y2 < y1 ? [y2, y1] : [y1, y2];
            if (c <= y &&
                y <= d &&
                Math.abs((y2 - y1) * x - (x2 - x1) * y + (x2 * y1 - y2 * x1)) <= absTol) {
                return 0; // on boundary line
            }
        }
        if (((y1 <= y && y < y2) || (y2 <= y && y < y1)) &&
            x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) {
            inside = !inside;
        }
        x1 = x2;
        y1 = y2;
    }
    if (inside) {
        return 1; // inside polygon
    }
    else {
        return -1; // outside polygon
    }
}
// Values stored in GeoData RSS tag are not precise enough to match
// control calculation at epsg.io:
// Semi Major Axis: 6.37814e+06
// Semi Minor Axis: 6.35675e+06
export const WGS84_SEMI_MAJOR_AXIS = 6378137;
export const WGS84_SEMI_MINOR_AXIS = 6356752.3142;
export const WGS84_ELLIPSOID_ECCENTRIC = 0.08181919092890624;
export const CONST_E2 = 1.3591409142295225; // math.e / 2.0
export const CONST_PI_2 = 1.5707963267948966; // math.pi / 2.0
export const CONST_PI_4 = 0.7853981633974483; // math.pi / 4.0
function radians(deg) {
    return (deg * Math.PI) / 180;
}
function degrees(rad) {
    return (rad * 180) / Math.PI;
}
/**
 * Transform GPS (long/lat) to World Mercator.
 *
 * Transform WGS84 EPSG:4326 location given as latitude and longitude in decimal
 * degrees as used by GPS into World Mercator cartesian 2D coordinates in meters
 * EPSG:3395.
 */
export function gpsToWorldMercator(longitude, latitude) {
    longitude = radians(longitude); // east
    latitude = radians(latitude); // north
    const a = WGS84_SEMI_MAJOR_AXIS;
    const e = WGS84_ELLIPSOID_ECCENTRIC;
    const eSinLat = Math.sin(latitude) * e;
    const c = ((1.0 - eSinLat) / (1.0 + eSinLat)) ** (e / 2.0); // 7-7 p.44
    const y = a * Math.log(Math.tan(CONST_PI_4 + latitude / 2.0) * c); // 7-7 p.44
    const x = a * longitude;
    return [x, y];
}
/**
 * Transform World Mercator to GPS.
 *
 * Transform WGS84 World Mercator EPSG:3395 location given as cartesian 2D
 * coordinates x, y in meters into WGS84 decimal degrees as longitude and
 * latitude EPSG:4326 as used by GPS.
 *
 * @param tol accuracy for latitude calculation.
 */
export function worldMercatorToGps(x, y, tol = 1e-6) {
    const a = WGS84_SEMI_MAJOR_AXIS;
    const e = WGS84_ELLIPSOID_ECCENTRIC;
    const e2 = e / 2.0;
    const pi2 = CONST_PI_2;
    const t = Math.E ** (-y / a); // 7-10 p.44
    let latitudePrev = pi2 - 2.0 * Math.atan(t); // 7-11 p.45
    let latitude;
    for (;;) {
        const eSinLat = Math.sin(latitudePrev) * e;
        latitude =
            pi2 - 2.0 * Math.atan(t * ((1.0 - eSinLat) / (1.0 + eSinLat)) ** e2); // 7-9 p.44
        if (Math.abs(latitude - latitudePrev) < tol) {
            break;
        }
        latitudePrev = latitude;
    }
    const longitude = x / a; // 7-12 p.45
    return [degrees(longitude), degrees(latitude)];
}
