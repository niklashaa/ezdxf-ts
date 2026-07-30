import { Vec3, Vec2, type UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
/**
 * Returns `true` if sequence of vectors is a planar face.
 *
 * @param face sequence of `Vec3` objects
 * @param absTol tolerance for normals check
 */
export declare function isPlanarFace(face: readonly Vec3[], absTol?: number): boolean;
/**
 * Subdivides faces by subdividing edges and adding a center vertex.
 *
 * @param face a sequence of `Vec3`
 * @param quads create quad faces if `true` else create triangles
 */
export declare function subdivideFace(face: readonly (Vec3 | Vec2)[], quads?: boolean): IterableIterator<(Vec3 | Vec2)[]>;
/**
 * Subdivides faces into triangles by adding a center vertex.
 *
 * @param faces iterable of faces as sequence of `Vec3`
 * @param maxVertexCount subdivide only ngons with more vertices
 */
export declare function subdivideNgons(faces: Iterable<readonly Vec3[]>, maxVertexCount?: number): IterableIterator<readonly Vec3[]>;
/**
 * Returns normal vector for 3 points, which is the normalized cross product
 * for: `a->b x a->c`.
 */
export declare function normalVector3p(a: Vec3, b: Vec3, c: Vec3): Vec3;
/**
 * Safe function to detect the normal vector for a face or polygon defined by
 * 3 or more `vertices`.
 */
export declare function safeNormalVector(vertices: readonly Vec3[]): Vec3;
/**
 * Returns the "best fit" normal for a plane defined by three or more vertices.
 * This function tolerates imperfect plane vertices. Safe function to detect the
 * extrusion vector of flat arbitrary polygons.
 */
export declare function bestFitNormal(vertices: Iterable<UVec>): Vec3;
/**
 * Returns the normal distance from a `point` to a 3D line.
 *
 * @param point point to test
 * @param start start point of the 3D line
 * @param end end point of the 3D line
 */
export declare function distancePointLine3d(point: Vec3, start: Vec3, end: Vec3): number;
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
export declare function intersectionLineLine3d(line1: readonly Vec3[], line2: readonly Vec3[], virtual?: boolean, absTol?: number): Vec3 | null;
/**
 * Returns a combined transformation matrix for translation, scaling and
 * rotation about the z-axis.
 *
 * @param move translation vector
 * @param scale x-, y- and z-axis scaling as float triplet, e.g. (2, 2, 1)
 * @param zRotation rotation angle about the z-axis in radians
 */
export declare function basicTransformation(move?: UVec, scale?: UVec, zRotation?: number): Matrix44;
export declare enum PlaneLocationState {
    COPLANAR = 0,// all the vertices are within the plane
    FRONT = 1,// all the vertices are in front of the plane
    BACK = 2,// all the vertices are at the back of the plane
    SPANNING = 3
}
/**
 * Construction tool for 3D planes.
 *
 * Represents a plane in 3D space as a normal vector and the perpendicular
 * distance from the origin.
 */
export declare class Plane {
    private _normal;
    private _distanceFromOrigin;
    constructor(normal: Vec3, distance: number);
    /** Normal vector of the plane. */
    get normal(): Vec3;
    /** The (perpendicular) distance of the plane from origin (0, 0, 0). */
    get distanceFromOrigin(): number;
    /** Returns the location vector. */
    get vector(): Vec3;
    /** Returns a new plane from 3 points in space. */
    static from3p(a: Vec3, b: Vec3, c: Vec3): Plane;
    /** Returns a new plane from the given location vector. */
    static fromVector(vector: UVec): Plane;
    /** Returns a copy of the plane. */
    copy(): Plane;
    toString(): string;
    isEqual(other: Plane): boolean;
    /**
     * Returns signed distance of vertex `v` to plane, if distance is > 0, `v` is
     * in 'front' of plane, in direction of the normal vector, if distance is < 0,
     * `v` is at the 'back' of the plane, in the opposite direction of the normal
     * vector.
     */
    signedDistanceTo(v: Vec3): number;
    /** Returns absolute (unsigned) distance of vertex `v` to plane. */
    distanceTo(v: Vec3): number;
    /**
     * Returns `true` if vertex `v` is coplanar, distance from plane to vertex `v`
     * is 0.
     */
    isCoplanarVertex(v: Vec3, absTol?: number): boolean;
    /**
     * Returns `true` if plane `p` is coplanar, normal vectors in same or opposite
     * direction.
     */
    isCoplanarPlane(p: Plane, absTol?: number): boolean;
    /**
     * Returns the intersection point of the 3D line from `start` to `end` and
     * this plane or `null` if there is no intersection. If the argument
     * `coplanar` is `false` the start- or end point of the line are ignored as
     * intersection points.
     */
    intersectLine(start: Vec3, end: Vec3, { coplanar, absTol }?: {
        coplanar?: boolean;
        absTol?: number;
    }): Vec3 | null;
    /**
     * Returns the intersection point of the infinite 3D ray defined by `origin`
     * and the `direction` vector and this plane or `null` if there is no
     * intersection. A coplanar ray does not intersect the plane!
     */
    intersectRay(origin: Vec3, direction: Vec3): Vec3 | null;
    /**
     * Returns the `PlaneLocationState` of the given `vertex` relative to this
     * plane.
     */
    vertexLocationState(vertex: Vec3, absTol?: number): PlaneLocationState;
}
/**
 * Split a convex `polygon` by the given `plane`.
 *
 * Returns a tuple of front- and back vertices (front, back). Returns also
 * coplanar polygons if the argument `coplanar` is `true`, the coplanar vertices
 * goes into either front or back depending on their orientation with respect to
 * this plane.
 */
export declare function splitPolygonByPlane(polygon: Iterable<Vec3>, plane: Plane, { coplanar, absTol }?: {
    coplanar?: boolean;
    absTol?: number;
}): [readonly Vec3[], readonly Vec3[]];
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
export declare function intersectionLinePolygon3d(start: Vec3, end: Vec3, polygon: Iterable<Vec3>, { coplanar, boundary, absTol, }?: {
    coplanar?: boolean;
    boundary?: boolean;
    absTol?: number;
}): Vec3 | null;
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
export declare function intersectionRayPolygon3d(origin: Vec3, direction: Vec3, polygon: Iterable<Vec3>, { boundary, absTol }?: {
    boundary?: boolean;
    absTol?: number;
}): Vec3 | null;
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
export declare class BarycentricCoordinates {
    readonly a: Vec3;
    readonly b: Vec3;
    readonly c: Vec3;
    private _e1;
    private _e2;
    private _e3;
    private _n;
    private _denom;
    constructor(a: UVec, b: UVec, c: UVec);
    fromCartesian(p: UVec): Vec3;
    toCartesian(b: UVec): Vec3;
}
/** Returns `count` evenly spaced vertices from `start` to `end`. */
export declare function linearVertexSpacing(start: Vec3, end: Vec3, count: number): Vec3[];
/**
 * Returns `true` if matrix `m` performs a non-uniform xyz-scaling. Uniform
 * scaling is not stretching in this context.
 */
export declare function hasMatrix3dStretching(m: Matrix44): boolean;
/**
 * Calculate the spherical envelope for the given points. Returns the centroid
 * (a.k.a. geometric center) and the radius of the enclosing sphere.
 *
 * Note: The result does not represent the minimal bounding sphere!
 */
export declare function sphericalEnvelope(points: readonly UVec[]): [Vec3, number];
/**
 * Returns the tangent length of an inscribe-circle of the given `radius`. The
 * direction `dir1` and `dir2` define two intersection tangents. The tangent
 * length is the distance from the intersection point of the tangents to the
 * touching point on the inscribe-circle.
 */
export declare function inscribeCircleTangentLength(dir1: Vec3, dir2: Vec3, radius: number): number;
/**
 * Returns the bending angle from `dir1` to `dir2` in radians.
 *
 * The normal vector is required to detect the bending orientation, an angle > 0
 * bends to the "left" an angle < 0 bends to the "right".
 */
export declare function bendingAngle(dir1: Vec3, dir2: Vec3, normal?: Vec3): number;
/**
 * Returns the count of intersections of the normal-vector of the given `face`
 * with the `faces` in front of this `face`.
 *
 * A counter-clockwise vertex order is assumed!
 */
export declare function frontFacesIntersectFaceNormal(faces: readonly (readonly Vec3[])[], face: readonly Vec3[], { absTol }?: {
    absTol?: number;
}): number;
/**
 * Returns `true` if the face-normal for the given `face` of a closed surface is
 * pointing outwards. A counter-clockwise vertex order is assumed, for faces with
 * clockwise vertex order the result is inverted, therefore `false` is pointing
 * outwards.
 *
 * This function does not check if the `faces` are a closed surface.
 */
export declare function isFaceNormalPointingOutwards(faces: readonly (readonly Vec3[])[], face: readonly Vec3[], { absTol }?: {
    absTol?: number;
}): boolean;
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
export declare function isVertexOrderCcw3d(vertices: readonly Vec3[], normal: Vec3): boolean;
