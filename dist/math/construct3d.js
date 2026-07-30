// Ported from ezdxf/src/ezdxf/math/construct3d.py
// Copyright (c) 2020-2025, Manfred Moitzi — MIT License
//
// 3D construction helpers and the Plane class. numpy usage in the upstream
// module (shoelace signed area in `isVertexOrderCcw3d`) is trivial array math
// and is hand-rolled here.
import { Vec3, Vec2, X_AXIS, Y_AXIS, Z_AXIS, ZeroDivisionError, } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { intersectionRayRay3d, isPointInPolygon2d } from "./construct.js";
import { earcut } from "./mapboxEarcut.js";
import { isClose } from "../python.js";
const PI2 = Math.PI / 2.0;
// PORT: TODO dedupe — minimal local copy of `math.bbox.BoundingBox` (unported,
// wave 4). Only the vertex-list constructor and `inside()` are needed here.
class BoundingBox {
    extmin;
    extmax;
    hasData;
    constructor(vertices) {
        const list = Vec3.list(vertices);
        if (list.length === 0) {
            this.extmin = new Vec3(Infinity, Infinity, Infinity);
            this.extmax = this.extmin;
            this.hasData = false;
            return;
        }
        let minX = Infinity;
        let minY = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        let maxZ = -Infinity;
        for (const v of list) {
            const [x, y, z] = v.xyz;
            if (x < minX)
                minX = x;
            if (y < minY)
                minY = y;
            if (z < minZ)
                minZ = z;
            if (x > maxX)
                maxX = x;
            if (y > maxY)
                maxY = y;
            if (z > maxZ)
                maxZ = z;
        }
        this.extmin = new Vec3(minX, minY, minZ);
        this.extmax = new Vec3(maxX, maxY, maxZ);
        this.hasData = true;
    }
    inside(vertex) {
        if (!this.hasData) {
            return false;
        }
        const [x, y, z] = new Vec3(vertex).xyz;
        const [xmin, ymin, zmin] = this.extmin.xyz;
        const [xmax, ymax, zmax] = this.extmax.xyz;
        return (xmin <= x &&
            x <= xmax &&
            ymin <= y &&
            y <= ymax &&
            zmin <= z &&
            z <= zmax);
    }
}
// PORT: TODO dedupe — minimal local copy of `math.ucs.OCS` (unported, wave 4).
// Implements the Arbitrary Axis Algorithm; only the WCS<->OCS conversions used
// by `_isIntersectionPointInside3dPolygon` / `mapboxEarcut3d` are provided.
const _1_OVER_64 = 1.0 / 64.0;
class OCS {
    transform;
    matrix;
    constructor(extrusion = Z_AXIS) {
        const az = new Vec3(extrusion).normalize();
        this.transform = !az.isclose(Z_AXIS);
        if (this.transform) {
            let ax;
            if (Math.abs(az.x) < _1_OVER_64 && Math.abs(az.y) < _1_OVER_64) {
                ax = Y_AXIS.cross(az);
            }
            else {
                ax = Z_AXIS.cross(az);
            }
            ax = ax.normalize();
            const ay = az.cross(ax).normalize();
            this.matrix = Matrix44.ucs(ax, ay, az);
        }
    }
    fromWcs(point) {
        const p3 = new Vec3(point);
        if (this.transform) {
            return this.matrix.ocsFromWcs(p3);
        }
        return p3;
    }
    *pointsFromWcs(points) {
        for (const p of Vec3.generate(points)) {
            if (this.transform) {
                yield this.matrix.ocsFromWcs(p);
            }
            else {
                yield p;
            }
        }
    }
    toWcs(point) {
        if (this.transform) {
            return this.matrix.ocsToWcs(point);
        }
        return new Vec3(point);
    }
    *pointsToWcs(points) {
        for (const p of Vec3.generate(points)) {
            if (this.transform) {
                yield this.matrix.ocsToWcs(p);
            }
            else {
                yield p;
            }
        }
    }
}
// PORT: TODO dedupe — minimal local copy of `math.triangulation.mapbox_earcut_3d`
// (unported, phase 5), needed by `anyVertexInsideFace`.
function* mapboxEarcut3d(exterior) {
    const polygon = Vec3.list(exterior);
    if (polygon.length === 0) {
        return;
    }
    if (polygon[0].isclose(polygon[polygon.length - 1])) {
        polygon.pop();
    }
    const count = polygon.length;
    if (count < 3) {
        return;
    }
    if (count === 3) {
        yield [polygon[0], polygon[1], polygon[2]];
        return;
    }
    const ocs = new OCS(safeNormalVector(polygon));
    const elevation = ocs.fromWcs(polygon[0]).z;
    const exteriorOcs = [...ocs.pointsFromWcs(polygon)];
    for (const triangle of earcut(exteriorOcs, [])) {
        yield [
            ...ocs.pointsToWcs(triangle.map((v) => new Vec3(v.x, v.y, elevation))),
        ];
    }
}
/**
 * Returns `true` if sequence of vectors is a planar face.
 *
 * @param face sequence of `Vec3` objects
 * @param absTol tolerance for normals check
 */
export function isPlanarFace(face, absTol = 1e-9) {
    if (face.length < 3) {
        return false;
    }
    if (face.length === 3) {
        return true;
    }
    let firstNormal = null;
    for (let index = 0; index < face.length - 2; index++) {
        const a = face[index];
        const b = face[index + 1];
        const c = face[index + 2];
        let normal;
        try {
            normal = b.sub(a).cross(c.sub(b)).normalize();
        }
        catch (e) {
            if (e instanceof ZeroDivisionError) {
                continue; // colinear edge
            }
            throw e;
        }
        if (firstNormal === null) {
            firstNormal = normal;
        }
        else if (!firstNormal.isclose(normal, 1e-9, absTol)) {
            return false;
        }
    }
    return firstNormal !== null;
}
/**
 * Subdivides faces by subdividing edges and adding a center vertex.
 *
 * @param face a sequence of `Vec3`
 * @param quads create quad faces if `true` else create triangles
 */
// PORT: upstream types `face` as Sequence[Vec3] but relies on duck typing so
// Vec2 vertices work too (`midPos` is always a Vec3 via Vec3.sum). The union
// type preserves that behavior; see test_614 `subdivide_vec2_square`.
export function* subdivideFace(face, quads = true) {
    if (face.length < 3) {
        throw new Error("3 or more vertices required.");
    }
    const lenFace = face.length;
    const midPos = Vec3.sum(face).div(lenFace);
    const subdivLocation = [];
    for (let i = 0; i < lenFace; i++) {
        subdivLocation.push(face[i].lerp(face[(i + 1) % lenFace]));
    }
    for (let index = 0; index < lenFace; index++) {
        const vertex = face[index];
        const prev = subdivLocation[(index - 1 + lenFace) % lenFace];
        if (quads) {
            yield [vertex, subdivLocation[index], midPos, prev];
        }
        else {
            yield [prev, vertex, midPos];
            yield [vertex, subdivLocation[index], midPos];
        }
    }
}
/**
 * Subdivides faces into triangles by adding a center vertex.
 *
 * @param faces iterable of faces as sequence of `Vec3`
 * @param maxVertexCount subdivide only ngons with more vertices
 */
export function* subdivideNgons(faces, maxVertexCount = 4) {
    for (const face of faces) {
        if (face.length <= maxVertexCount) {
            yield Vec3.tuple(face);
        }
        else {
            const midPos = Vec3.sum(face).div(face.length);
            const lenFace = face.length;
            for (let index = 0; index < lenFace; index++) {
                yield [face[(index - 1 + lenFace) % lenFace], face[index], midPos];
            }
        }
    }
}
/**
 * Returns normal vector for 3 points, which is the normalized cross product
 * for: `a->b x a->c`.
 */
export function normalVector3p(a, b, c) {
    return b.sub(a).cross(c.sub(a)).normalize();
}
/**
 * Safe function to detect the normal vector for a face or polygon defined by
 * 3 or more `vertices`.
 */
export function safeNormalVector(vertices) {
    if (vertices.length < 3) {
        throw new Error("3 or more vertices required");
    }
    const a = vertices[0];
    const b = vertices[1];
    const c = vertices[2];
    try {
        // fast path
        return b.sub(a).cross(c.sub(a)).normalize();
    }
    catch (e) {
        if (e instanceof ZeroDivisionError) {
            // safe path, can still raise ZeroDivisionError
            return bestFitNormal(vertices);
        }
        throw e;
    }
}
/**
 * Returns the "best fit" normal for a plane defined by three or more vertices.
 * This function tolerates imperfect plane vertices. Safe function to detect the
 * extrusion vector of flat arbitrary polygons.
 */
export function bestFitNormal(vertices) {
    // Source: https://gamemath.com/book/geomprims.html#plane_best_fit (9.5.3)
    const list = Vec3.list(vertices);
    if (list.length < 3) {
        throw new Error("3 or more vertices required");
    }
    const first = list[0];
    if (!first.isclose(list[list.length - 1])) {
        list.push(first); // close polygon
    }
    let [prevX, prevY, prevZ] = first.xyz;
    let nx = 0.0;
    let ny = 0.0;
    let nz = 0.0;
    for (let i = 1; i < list.length; i++) {
        const [x, y, z] = list[i].xyz;
        nx += (prevZ + z) * (prevY - y);
        ny += (prevX + x) * (prevZ - z);
        nz += (prevY + y) * (prevX - x);
        prevX = x;
        prevY = y;
        prevZ = z;
    }
    return new Vec3(nx, ny, nz).normalize();
}
/**
 * Returns the normal distance from a `point` to a 3D line.
 *
 * @param point point to test
 * @param start start point of the 3D line
 * @param end end point of the 3D line
 */
export function distancePointLine3d(point, start, end) {
    if (start.isclose(end)) {
        throw new ZeroDivisionError("Not a line.");
    }
    const v1 = point.sub(start);
    // point projected onto line start to end:
    const v2 = end.sub(start).project(v1);
    // Pythagoras:
    const diff = v1.magnitudeSquare - v2.magnitudeSquare;
    if (diff <= 0.0) {
        // This should not happen (abs(v1) > abs(v2)), but floating point
        // imprecision at very small values makes it possible!
        return 0.0;
    }
    return Math.sqrt(diff);
}
/**
 * Returns the intersection point of two 3D lines, returns `null` if lines do
 * not intersect.
 *
 * @param line1 first line as tuple of two points as `Vec3` objects
 * @param line2 second line as tuple of two points as `Vec3` objects
 * @param virtual `true` returns any intersection point, `false` returns only
 *   real intersection points
 * @param absTol absolute tolerance for comparisons
 */
export function intersectionLineLine3d(line1, line2, virtual = true, absTol = 1e-10) {
    const res = intersectionRayRay3d(line1, line2, absTol);
    if (res.length !== 1) {
        return null;
    }
    const point = res[0];
    if (virtual) {
        return point;
    }
    if (new BoundingBox(line1).inside(point) && new BoundingBox(line2).inside(point)) {
        return point;
    }
    return null;
}
/**
 * Returns a combined transformation matrix for translation, scaling and
 * rotation about the z-axis.
 *
 * @param move translation vector
 * @param scale x-, y- and z-axis scaling as float triplet, e.g. (2, 2, 1)
 * @param zRotation rotation angle about the z-axis in radians
 */
export function basicTransformation(move = [0, 0, 0], scale = [1, 1, 1], zRotation = 0) {
    const [sx, sy, sz] = new Vec3(scale).xyz;
    const m = Matrix44.scale(sx, sy, sz);
    if (zRotation) {
        m.imul(Matrix44.zRotate(zRotation));
    }
    const translate = new Vec3(move);
    if (!translate.isNull) {
        m.imul(Matrix44.translate(translate.x, translate.y, translate.z));
    }
    return m;
}
const PLANE_EPSILON = 1e-9;
export var PlaneLocationState;
(function (PlaneLocationState) {
    PlaneLocationState[PlaneLocationState["COPLANAR"] = 0] = "COPLANAR";
    PlaneLocationState[PlaneLocationState["FRONT"] = 1] = "FRONT";
    PlaneLocationState[PlaneLocationState["BACK"] = 2] = "BACK";
    PlaneLocationState[PlaneLocationState["SPANNING"] = 3] = "SPANNING";
})(PlaneLocationState || (PlaneLocationState = {}));
/**
 * Construction tool for 3D planes.
 *
 * Represents a plane in 3D space as a normal vector and the perpendicular
 * distance from the origin.
 */
export class Plane {
    _normal;
    _distanceFromOrigin;
    constructor(normal, distance) {
        if (normal.isNull) {
            throw new Error("invalid plane normal");
        }
        this._normal = normal;
        // the (perpendicular) distance of the plane from (0, 0, 0)
        this._distanceFromOrigin = distance;
    }
    /** Normal vector of the plane. */
    get normal() {
        return this._normal;
    }
    /** The (perpendicular) distance of the plane from origin (0, 0, 0). */
    get distanceFromOrigin() {
        return this._distanceFromOrigin;
    }
    /** Returns the location vector. */
    get vector() {
        return this._normal.mul(this._distanceFromOrigin);
    }
    /** Returns a new plane from 3 points in space. */
    static from3p(a, b, c) {
        let n;
        try {
            n = b.sub(a).cross(c.sub(a)).normalize();
        }
        catch (e) {
            if (e instanceof ZeroDivisionError) {
                throw new Error("undefined plane: colinear vertices");
            }
            throw e;
        }
        return new Plane(n, n.dot(a));
    }
    /** Returns a new plane from the given location vector. */
    static fromVector(vector) {
        const v = new Vec3(vector);
        try {
            return new Plane(v.normalize(), v.magnitude);
        }
        catch (e) {
            if (e instanceof ZeroDivisionError) {
                throw new Error("invalid NULL vector");
            }
            throw e;
        }
    }
    /** Returns a copy of the plane. */
    copy() {
        return new Plane(this._normal, this._distanceFromOrigin);
    }
    toString() {
        return `Plane(${this._normal.toString()}, ${this._distanceFromOrigin})`;
    }
    isEqual(other) {
        return this.vector.isEqual(other.vector);
    }
    /**
     * Returns signed distance of vertex `v` to plane, if distance is > 0, `v` is
     * in 'front' of plane, in direction of the normal vector, if distance is < 0,
     * `v` is at the 'back' of the plane, in the opposite direction of the normal
     * vector.
     */
    signedDistanceTo(v) {
        return this._normal.dot(v) - this._distanceFromOrigin;
    }
    /** Returns absolute (unsigned) distance of vertex `v` to plane. */
    distanceTo(v) {
        return Math.abs(this.signedDistanceTo(v));
    }
    /**
     * Returns `true` if vertex `v` is coplanar, distance from plane to vertex `v`
     * is 0.
     */
    isCoplanarVertex(v, absTol = 1e-9) {
        return this.distanceTo(v) < absTol;
    }
    /**
     * Returns `true` if plane `p` is coplanar, normal vectors in same or opposite
     * direction.
     */
    isCoplanarPlane(p, absTol = 1e-9) {
        return (this._normal.isclose(p._normal, 1e-9, absTol) ||
            this._normal.isclose(p._normal.negate(), 1e-9, absTol));
    }
    /**
     * Returns the intersection point of the 3D line from `start` to `end` and
     * this plane or `null` if there is no intersection. If the argument
     * `coplanar` is `false` the start- or end point of the line are ignored as
     * intersection points.
     */
    intersectLine(start, end, { coplanar = true, absTol = PLANE_EPSILON } = {}) {
        const state0 = this.vertexLocationState(start, absTol);
        const state1 = this.vertexLocationState(end, absTol);
        if (state0 === state1) {
            return null;
        }
        if (!coplanar &&
            (state0 === PlaneLocationState.COPLANAR ||
                state1 === PlaneLocationState.COPLANAR)) {
            return null;
        }
        const n = this.normal;
        const weight = (this.distanceFromOrigin - n.dot(start)) / n.dot(end.sub(start));
        return start.lerp(end, weight);
    }
    /**
     * Returns the intersection point of the infinite 3D ray defined by `origin`
     * and the `direction` vector and this plane or `null` if there is no
     * intersection. A coplanar ray does not intersect the plane!
     */
    intersectRay(origin, direction) {
        const n = this.normal;
        const denom = n.dot(direction);
        if (denom === 0) {
            return null;
        }
        const weight = (this.distanceFromOrigin - n.dot(origin)) / denom;
        return origin.add(direction.mul(weight));
    }
    /**
     * Returns the `PlaneLocationState` of the given `vertex` relative to this
     * plane.
     */
    vertexLocationState(vertex, absTol = PLANE_EPSILON) {
        const distance = this._normal.dot(vertex) - this._distanceFromOrigin;
        if (distance < -absTol) {
            return PlaneLocationState.BACK;
        }
        else if (distance > absTol) {
            return PlaneLocationState.FRONT;
        }
        return PlaneLocationState.COPLANAR;
    }
}
/**
 * Split a convex `polygon` by the given `plane`.
 *
 * Returns a tuple of front- and back vertices (front, back). Returns also
 * coplanar polygons if the argument `coplanar` is `true`, the coplanar vertices
 * goes into either front or back depending on their orientation with respect to
 * this plane.
 */
export function splitPolygonByPlane(polygon, plane, { coplanar = true, absTol = PLANE_EPSILON } = {}) {
    let polygonType = PlaneLocationState.COPLANAR;
    const vertexTypes = [];
    let frontVertices = [];
    let backVertices = [];
    const vertices = [...polygon];
    const w = plane.distanceFromOrigin;
    const normal = plane.normal;
    // Classify each point as well as the entire polygon into one of four classes:
    // COPLANAR, FRONT, BACK, SPANNING = FRONT + BACK
    for (const vertex of vertices) {
        const vertexType = plane.vertexLocationState(vertex, absTol);
        polygonType |= vertexType;
        vertexTypes.push(vertexType);
    }
    // Put the polygon in the correct list, splitting it when necessary.
    if (polygonType === PlaneLocationState.COPLANAR) {
        if (coplanar) {
            const polygonNormal = bestFitNormal(vertices);
            if (normal.dot(polygonNormal) > 0) {
                frontVertices = vertices;
            }
            else {
                backVertices = vertices;
            }
        }
    }
    else if (polygonType === PlaneLocationState.FRONT) {
        frontVertices = vertices;
    }
    else if (polygonType === PlaneLocationState.BACK) {
        backVertices = vertices;
    }
    else if (polygonType === PlaneLocationState.SPANNING) {
        const lenVertices = vertices.length;
        for (let index = 0; index < lenVertices; index++) {
            const nextIndex = (index + 1) % lenVertices;
            const vertexType = vertexTypes[index];
            const nextVertexType = vertexTypes[nextIndex];
            const vertex = vertices[index];
            const nextVertex = vertices[nextIndex];
            if (vertexType !== PlaneLocationState.BACK) {
                // FRONT or COPLANAR
                frontVertices.push(vertex);
            }
            if (vertexType !== PlaneLocationState.FRONT) {
                // BACK or COPLANAR
                backVertices.push(vertex);
            }
            if ((vertexType | nextVertexType) === PlaneLocationState.SPANNING) {
                const interpolationWeight = (w - normal.dot(vertex)) / normal.dot(nextVertex.sub(vertex));
                const planeIntersectionPoint = vertex.lerp(nextVertex, interpolationWeight);
                frontVertices.push(planeIntersectionPoint);
                backVertices.push(planeIntersectionPoint);
            }
        }
        if (frontVertices.length < 3) {
            frontVertices = [];
        }
        if (backVertices.length < 3) {
            backVertices = [];
        }
    }
    return [frontVertices, backVertices];
}
/**
 * Returns the intersection point of the 3D line from `start` to `end` and the
 * given `polygon`.
 *
 * @param start start point of 3D line as `Vec3`
 * @param end end point of 3D line as `Vec3`
 * @param polygon 3D polygon as iterable of `Vec3`
 * @param coplanar if `true` a coplanar start- or end point as intersection
 *   point is valid
 * @param boundary if `true` an intersection point at the polygon boundary line
 *   is valid
 * @param absTol absolute tolerance for comparisons
 */
export function intersectionLinePolygon3d(start, end, polygon, { coplanar = true, boundary = true, absTol = PLANE_EPSILON, } = {}) {
    const vertices = [...polygon];
    if (vertices.length < 3) {
        throw new Error("3 or more vertices required");
    }
    let normal;
    try {
        normal = safeNormalVector(vertices);
    }
    catch (e) {
        if (e instanceof ZeroDivisionError) {
            return null;
        }
        throw e;
    }
    const plane = new Plane(normal, normal.dot(vertices[0]));
    const ip = plane.intersectLine(start, end, { coplanar, absTol });
    if (ip === null) {
        return null;
    }
    return isIntersectionPointInside3dPolygon(ip, vertices, normal, boundary, absTol);
}
/**
 * Returns the intersection point of the infinite 3D ray defined by `origin` and
 * the `direction` vector and the given `polygon`.
 *
 * @param origin origin point of the 3D ray as `Vec3`
 * @param direction direction vector of the 3D ray as `Vec3`
 * @param polygon 3D polygon as iterable of `Vec3`
 * @param boundary if `true` intersection points at the polygon boundary line
 *   are valid
 * @param absTol absolute tolerance for comparisons
 */
export function intersectionRayPolygon3d(origin, direction, polygon, { boundary = true, absTol = PLANE_EPSILON } = {}) {
    const vertices = [...polygon];
    if (vertices.length < 3) {
        throw new Error("3 or more vertices required");
    }
    let normal;
    try {
        normal = safeNormalVector(vertices);
    }
    catch (e) {
        if (e instanceof ZeroDivisionError) {
            return null;
        }
        throw e;
    }
    const plane = new Plane(normal, normal.dot(vertices[0]));
    const ip = plane.intersectRay(origin, direction);
    if (ip === null) {
        return null;
    }
    return isIntersectionPointInside3dPolygon(ip, vertices, normal, boundary, absTol);
}
function isIntersectionPointInside3dPolygon(ip, vertices, normal, boundary, absTol) {
    const ocs = new OCS(normal);
    const ocsVertices = Vec2.list(ocs.pointsFromWcs(vertices));
    const state = isPointInPolygon2d(new Vec2(ocs.fromWcs(ip)), ocsVertices, absTol);
    if (state > 0 || (boundary && state === 0)) {
        return ip;
    }
    return null;
}
/**
 * Barycentric coordinate calculation.
 *
 * The arguments `a`, `b` and `c` are the cartesian coordinates of an arbitrary
 * triangle in 3D space. The barycentric coordinates (b1, b2, b3) define the
 * linear combination of `a`, `b` and `c` to represent the point `p`:
 *
 *     p = a * b1 + b * b2 + c * b3
 *
 * This implementation returns the barycentric coordinates of the normal
 * projection of `p` onto the plane defined by (a, b, c).
 */
export class BarycentricCoordinates {
    a;
    b;
    c;
    _e1;
    _e2;
    _e3;
    _n;
    _denom;
    // Source: https://gamemath.com/book/geomprims.html#triangle_barycentric_space
    constructor(a, b, c) {
        this.a = new Vec3(a);
        this.b = new Vec3(b);
        this.c = new Vec3(c);
        this._e1 = this.c.sub(this.b);
        this._e2 = this.a.sub(this.c);
        this._e3 = this.b.sub(this.a);
        const e1xe2 = this._e1.cross(this._e2);
        this._n = e1xe2.normalize();
        this._denom = e1xe2.dot(this._n);
        if (Math.abs(this._denom) < 1e-9) {
            throw new Error("invalid triangle");
        }
    }
    fromCartesian(p) {
        const pv = new Vec3(p);
        const n = this._n;
        const denom = this._denom;
        const d1 = pv.sub(this.a);
        const d2 = pv.sub(this.b);
        const d3 = pv.sub(this.c);
        const b1 = this._e1.cross(d3).dot(n) / denom;
        const b2 = this._e2.cross(d1).dot(n) / denom;
        const b3 = this._e3.cross(d2).dot(n) / denom;
        return new Vec3(b1, b2, b3);
    }
    toCartesian(b) {
        const [b1, b2, b3] = new Vec3(b).xyz;
        return this.a.mul(b1).add(this.b.mul(b2)).add(this.c.mul(b3));
    }
}
/** Returns `count` evenly spaced vertices from `start` to `end`. */
export function linearVertexSpacing(start, end, count) {
    if (count <= 2) {
        return [start, end];
    }
    const distance = end.sub(start);
    if (distance.isNull) {
        return Array.from({ length: count }, () => start);
    }
    const vertices = [start];
    const step = distance.normalize(distance.magnitude / (count - 1));
    let current = start;
    for (let i = 1; i < count - 1; i++) {
        current = current.add(step);
        vertices.push(current);
    }
    vertices.push(end);
    return vertices;
}
/**
 * Returns `true` if matrix `m` performs a non-uniform xyz-scaling. Uniform
 * scaling is not stretching in this context.
 */
export function hasMatrix3dStretching(m) {
    const uxMagSqr = m.transformDirection(X_AXIS).magnitudeSquare;
    const uy = m.transformDirection(Y_AXIS);
    const uz = m.transformDirection(Z_AXIS);
    return (!isClose(uxMagSqr, uy.magnitudeSquare) ||
        !isClose(uxMagSqr, uz.magnitudeSquare));
}
/**
 * Calculate the spherical envelope for the given points. Returns the centroid
 * (a.k.a. geometric center) and the radius of the enclosing sphere.
 *
 * Note: The result does not represent the minimal bounding sphere!
 */
export function sphericalEnvelope(points) {
    const centroid = Vec3.sum(points).div(points.length);
    let radius = -Infinity;
    for (const p of points) {
        const d = centroid.distance(p);
        if (d > radius) {
            radius = d;
        }
    }
    return [centroid, radius];
}
/**
 * Returns the tangent length of an inscribe-circle of the given `radius`. The
 * direction `dir1` and `dir2` define two intersection tangents. The tangent
 * length is the distance from the intersection point of the tangents to the
 * touching point on the inscribe-circle.
 */
export function inscribeCircleTangentLength(dir1, dir2, radius) {
    const alpha = dir1.angleBetween(dir2);
    const beta = PI2 - alpha / 2.0;
    if (isClose(Math.abs(beta), PI2)) {
        return 0.0;
    }
    return Math.abs(Math.tan(beta) * radius);
}
/**
 * Returns the bending angle from `dir1` to `dir2` in radians.
 *
 * The normal vector is required to detect the bending orientation, an angle > 0
 * bends to the "left" an angle < 0 bends to the "right".
 */
export function bendingAngle(dir1, dir2, normal = Z_AXIS) {
    const angle = dir1.angleBetween(dir2);
    const nn = dir1.cross(dir2);
    if (nn.isclose(normal) || nn.isNull) {
        return angle;
    }
    else if (nn.isclose(normal.negate())) {
        return -angle;
    }
    throw new Error("invalid normal vector");
}
/** Returns a vertex from the "inside" of the given face. */
function anyVertexInsideFace(vertices) {
    // Triangulation is for concave shapes important!
    const it = mapboxEarcut3d(vertices);
    const first = it.next().value;
    return Vec3.sum(first).div(3.0);
}
/**
 * Returns the count of intersections of the normal-vector of the given `face`
 * with the `faces` in front of this `face`.
 *
 * A counter-clockwise vertex order is assumed!
 */
export function frontFacesIntersectFaceNormal(faces, face, { absTol = PLANE_EPSILON } = {}) {
    const isFaceInFrontOfDetector = (verts) => {
        if (verts.length < 3) {
            return false;
        }
        return verts.some((v) => detectorPlane.signedDistanceTo(v) > absTol);
    };
    // face-normal for counter-clockwise vertex order
    const faceNormal = safeNormalVector(face);
    const origin = anyVertexInsideFace(face);
    const detectorPlane = new Plane(faceNormal, faceNormal.dot(origin));
    // collect all faces with at least one vertex in front of the detection plane.
    // The detector face is excluded by the isFaceInFrontOfDetector() function!
    const frontFaces = faces.filter(isFaceInFrontOfDetector);
    const intersectionPoints = new Set();
    for (const f of frontFaces) {
        const ip = intersectionRayPolygon3d(origin, faceNormal, f, { boundary: true, absTol });
        if (ip === null) {
            continue;
        }
        if (detectorPlane.signedDistanceTo(ip) > absTol) {
            // Only count unique intersection points, the ip could lie on an edge
            // (2 ips) or even a corner vertex (3 or more ips).
            const r = ip.round(6);
            intersectionPoints.add(`${r.x},${r.y},${r.z}`);
        }
    }
    return intersectionPoints.size;
}
/**
 * Returns `true` if the face-normal for the given `face` of a closed surface is
 * pointing outwards. A counter-clockwise vertex order is assumed, for faces with
 * clockwise vertex order the result is inverted, therefore `false` is pointing
 * outwards.
 *
 * This function does not check if the `faces` are a closed surface.
 */
export function isFaceNormalPointingOutwards(faces, face, { absTol = PLANE_EPSILON } = {}) {
    return frontFacesIntersectFaceNormal(faces, face, { absTol }) % 2 === 0;
}
/**
 * Returns `true` when the given 3D vertices have a counter-clockwise order
 * around the given normal vector.
 *
 * Works for convex and concave shapes. Does not check or care if all vertices
 * are located in a flat plane or if the normal vector is really perpendicular
 * to the shape, but the result may be incorrect in that cases.
 *
 * @param vertices corner vertices of a flat shape (polygon)
 * @param normal normal vector of the shape
 * @throws Error if input has less than 3 vertices
 */
export function isVertexOrderCcw3d(vertices, normal) {
    if (vertices.length < 3) {
        throw new Error("3 or more vertices required");
    }
    // The polygon is maybe concave, direct cross-product checks between adjacent
    // edges are unreliable. Instead, use a projected signed area method.
    // Find dominant axis:
    const absAxis = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)];
    const maxAbs = Math.max(...absAxis);
    const dom = absAxis.indexOf(maxAbs);
    // shoelace formula, projected onto the plane perpendicular to the dominant
    // axis. Returns twice the area, but only the sign is relevant here.
    const signedArea = () => {
        let ix;
        let iy;
        if (dom === 0) {
            // dominant X, use YZ plane
            ix = 1;
            iy = 2;
        }
        else if (dom === 1) {
            // dominant Y, use XZ plane
            ix = 0;
            iy = 2;
        }
        else {
            // dominant Z, use XY plane
            ix = 0;
            iy = 1;
        }
        const n = vertices.length;
        let sum = 0.0;
        for (let i = 0; i < n; i++) {
            const xi = vertices[i].xyz[ix];
            const yi = vertices[i].xyz[iy];
            const xNext = vertices[(i + 1) % n].xyz[ix];
            const yNext = vertices[(i + 1) % n].xyz[iy];
            sum += xi * yNext - yi * xNext;
        }
        return sum;
    };
    const ccw = signedArea() > 0;
    const domAxis = normal.xyz[dom];
    return ccw ? domAxis > 0 : domAxis < 0;
}
