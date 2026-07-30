import { Vec2, type UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
/**
 * The clipping protocol. A `ClippingShape2d`-like interface implemented by all
 * clipping classes in this module.
 */
export interface Clipping {
    /** Returns the parts of the clipped polygon. */
    clipPolygon(polygon: readonly Vec2[]): readonly (readonly Vec2[])[];
    /** Returns the parts of the clipped polyline. */
    clipPolyline(polyline: readonly Vec2[]): readonly (readonly Vec2[])[];
    /** Returns the parts of the clipped line. */
    clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    /** Returns `true` if `point` is inside the clipping path. */
    isInside(point: Vec2): boolean;
}
/** The clipping path is an arbitrary convex 2D polygon. */
export declare class ConvexClippingPolygon2d implements Clipping {
    readonly absTol: number;
    private _clippingPolygon;
    constructor(vertices: Iterable<Vec2>, ccwCheck?: boolean, absTol?: number);
    clipPolyline(polyline: readonly Vec2[]): Vec2[][];
    clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    clipPolygon(polygon: readonly Vec2[]): readonly Vec2[][];
    isInside(point: Vec2): boolean;
}
/**
 * The clipping path is an axis-aligned rectangle, where all sides are parallel
 * to the x- and y-axis.
 */
export declare class ClippingRect2d implements Clipping {
    readonly absTol: number;
    private _bbox;
    private _clippingPolygon;
    private _lineClipper;
    constructor(bottomLeft: Vec2, topRight: Vec2, absTol?: number);
    clipPolygon(polygon: readonly Vec2[]): readonly Vec2[][];
    clipPolyline(polyline: readonly Vec2[]): Vec2[][];
    clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    isInside(point: Vec2): boolean;
    /** Returns `true` if `other` bounding box intersects the clipping rectangle. */
    hasIntersection(other: BoundingBox2d): boolean;
}
/** The clipping path is an arbitrary concave 2D polygon. */
export declare class ConcaveClippingPolygon2d implements Clipping {
    readonly absTol: number;
    protected _clippingPolygon: Vec2[];
    protected _bbox: BoundingBox2d;
    constructor(vertices: Iterable<Vec2>, absTol?: number);
    isInside(point: Vec2): boolean;
    clipLine(start: Vec2, end: Vec2): (readonly [Vec2, Vec2])[];
    clipPolyline(polyline: readonly Vec2[]): Vec2[][];
    clipPolygon(polygon: readonly Vec2[]): readonly (readonly Vec2[])[];
}
/**
 * Returns the parts of the clipped subject. Both polygons can be concave.
 *
 * @param clipper clipping window closed polygon
 * @param subject closed polygon to clip
 */
export declare function clipArbitraryPolygons(clipper: Vec2[], subject: Vec2[]): Vec2[][];
/** Returns `true` if `polygon` has any collinear edge to line `start->end`. */
export declare function hasCollinearEdge(polygon: Vec2[], start: Vec2, end: Vec2): boolean;
/**
 * Returns all intersections of polygon with line. All intersection points are
 * ordered from start to end of line. Start and end points are not included if
 * not explicit intersection points.
 *
 * Note: Returns duplicate intersection points when the line intersects at the
 * connection point of two polygon edges!
 */
export declare function polygonLineIntersections2d(polygon: Vec2[], line: readonly [Vec2, Vec2], absTol?: number): Vec2[];
/**
 * This class represents an inverted clipping path. Everything between the inner
 * polygon and the outer extents is considered as inside. The inner clipping
 * path is an arbitrary 2D polygon.
 *
 * Important: The `outerBounds` must be larger than the content to clip to work
 * correctly.
 */
export declare class InvertedClippingPolygon2d extends ConcaveClippingPolygon2d {
    constructor(innerPolygon: Iterable<Vec2>, outerBounds: BoundingBox2d, absTol?: number);
}
/**
 * Creates a closed inverted clipping polygon by connecting the inner polygon
 * with the surrounding rectangle at their closest vertices.
 */
export declare function makeInvertedClippingPolygon(innerPolygon: Vec2[], outerBounds: BoundingBox2d, absTol?: number): Vec2[];
/** Returns the indices of the closest vertices of both lists. */
export declare function findClosestVertices(vertices0: Vec2[], vertices1: readonly Vec2[]): [number, number];
export declare class IntersectionError extends Error {
}
/**
 * Returns the intersection point between two lines.
 *
 * This special implementation excludes the line end points as intersection
 * points!
 *
 * Algorithm based on: http://paulbourke.net/geometry/lineline2d/
 */
export declare function lineIntersection(s1: Vec2, s2: Vec2, c1: Vec2, c2: Vec2, tol?: number): [Vec2 | null, number, number];
export declare enum BooleanOperation {
    UNION = "union",
    DIFFERENCE = "difference",
    INTERSECTION = "intersection"
}
/**
 * Returns the INTERSECTION of polygon `p1` & polygon `p2`. This algorithm works
 * only for polygons with real intersection points and line end points on face
 * edges are not considered as such intersection points!
 */
export declare function greinerHormannIntersection(p1: Iterable<UVec>, p2: Iterable<UVec>): Vec2[][];
/**
 * Returns the DIFFERENCE of polygon `p1` - polygon `p2`. This algorithm works
 * only for polygons with real intersection points and line end points on face
 * edges are not considered as such intersection points!
 */
export declare function greinerHormannDifference(p1: Iterable<UVec>, p2: Iterable<UVec>): Vec2[][];
/**
 * Returns the UNION of polygon `p1` | polygon `p2`. This algorithm works only
 * for polygons with real intersection points and line end points on face edges
 * are not considered as such intersection points!
 */
export declare function greinerHormannUnion(p1: Iterable<UVec>, p2: Iterable<UVec>): Vec2[][];
/**
 * Implements a 2d clipping function to perform 3 boolean operations:
 *
 * - UNION: p1 | p2 ... p1 OR p2
 * - INTERSECTION: p1 & p2 ... p1 AND p2
 * - DIFFERENCE: p1 \ p2 ... p1 - p2
 *
 * Based on the paper "Efficient Clipping of Arbitrary Polygons" by Günther
 * Greiner and Kai Hormann. This algorithm works only for polygons with real
 * intersection points and line end points on face edges are not considered as
 * such intersection points!
 */
export declare function greinerHormann(p1: Iterable<UVec>, p2: Iterable<UVec>, op: BooleanOperation): Vec2[][];
/**
 * Cohen-Sutherland 2D line clipping algorithm, source:
 * https://en.wikipedia.org/wiki/Cohen%E2%80%93Sutherland_algorithm
 */
export declare class CohenSutherlandLineClipping2d {
    x_min: number;
    x_max: number;
    y_min: number;
    y_max: number;
    /**
     * @param wMin bottom-left corner of the clipping rectangle
     * @param wMax top-right corner of the clipping rectangle
     */
    constructor(wMin: Vec2, wMax: Vec2);
    encode(x: number, y: number): number;
    /**
     * Returns the clipped line part as `[Vec2, Vec2]` or an empty array.
     *
     * @param p0 start-point of the line to clip
     * @param p1 end-point of the line to clip
     */
    clipLine(p0: Vec2, p1: Vec2): readonly Vec2[];
}
