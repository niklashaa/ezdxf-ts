import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
import { ConstructionCircle } from "./circle.js";
import { ConstructionRay, ConstructionLine } from "./line.js";
import type { UCS } from "./ucs.js";
/**
 * Construction tool for 2D arcs.
 *
 * `ConstructionArc` represents a 2D arc in the xy-plane, use an UCS to place a
 * DXF Arc entity in 3D space, see method `addToLayout`.
 */
export declare class ConstructionArc {
    center: Vec2;
    radius: number;
    startAngle: number;
    endAngle: number;
    /**
     * @param center center point as `Vec2` compatible object
     * @param radius radius
     * @param startAngle start angle in degrees
     * @param endAngle end angle in degrees
     * @param isCounterClockwise swaps start- and end angle if `false`
     */
    constructor(center?: UVec, radius?: number, startAngle?: number, endAngle?: number, isCounterClockwise?: boolean | null);
    /** start point of arc as `Vec2`. */
    get startPoint(): Vec2;
    /** end point of arc as `Vec2`. */
    get endPoint(): Vec2;
    /** Returns `true` if the arc passes the x-axis (== 0 degree). */
    get isPassingZero(): boolean;
    get circle(): ConstructionCircle;
    /** bounding box of arc as `BoundingBox2d`. */
    get boundingBox(): BoundingBox2d;
    /**
     * Returns `num` angles from start- to end angle in degrees in
     * counter-clockwise order.
     *
     * All angles are normalized in the range from [0, 360).
     */
    angles(num: number): IterableIterator<number>;
    /** Returns angle span of arc from start- to end param. */
    get angleSpan(): number;
    /**
     * Yields vertices on arc for angles in iterable `a` in WCS as location
     * vectors.
     *
     * @param a angles in the range from 0 to 360 in degrees, arc goes
     *   counter clockwise around the z-axis, WCS x-axis = 0 deg.
     */
    vertices(a: Iterable<number>): IterableIterator<Vec2>;
    /**
     * Approximate the arc by vertices in WCS, argument `sagitta` is the max.
     * distance from the center of an arc segment to the center of its chord.
     */
    flattening(sagitta: number): IterableIterator<Vec2>;
    /**
     * Yields tangents on arc for angles in iterable `a` in WCS as direction
     * vectors.
     *
     * @param a angles in the range from 0 to 360 in degrees, arc goes
     *   counter-clockwise around the z-axis, WCS x-axis = 0 deg.
     */
    tangents(a: Iterable<number>): IterableIterator<Vec2>;
    mainAxisPoints(): IterableIterator<Vec2>;
    /**
     * Move arc about `dx` in x-axis and about `dy` in y-axis, returns `self`
     * (floating interface).
     */
    translate(dx: number, dy: number): ConstructionArc;
    /**
     * Scale arc inplace uniform about `s` in x- and y-axis, returns `self`
     * (floating interface).
     */
    scaleUniform(s: number): ConstructionArc;
    /**
     * Rotate arc inplace about z-axis, returns `self` (floating interface).
     *
     * @param angle rotation angle in degrees
     */
    rotateZ(angle: number): ConstructionArc;
    /** Returns the start angle in radians. */
    get startAngleRad(): number;
    /** Returns the end angle in radians. */
    get endAngleRad(): number;
    static validateStartAndEndPoint(startPoint: UVec, endPoint: UVec): [Vec2, Vec2];
    /**
     * Create arc from two points and enclosing angle. Additional precondition:
     * arc goes by default in counter-clockwise orientation from `startPoint` to
     * `endPoint`, can be changed by `ccw` = `false`.
     *
     * @param startPoint start point as `Vec2` compatible object
     * @param endPoint end point as `Vec2` compatible object
     * @param angle enclosing angle in degrees
     * @param ccw counter-clockwise direction if `true`
     */
    static from2pAngle(startPoint: UVec, endPoint: UVec, angle: number, ccw?: boolean): ConstructionArc;
    /**
     * Create arc from two points and arc radius. Additional precondition: arc
     * goes by default in counter-clockwise orientation from `startPoint` to
     * `endPoint` can be changed by `ccw` = `false`.
     *
     * The parameter `centerIsLeft` defines if the center of the arc is left or
     * right of the line from `startPoint` to `endPoint`. Parameter `ccw` =
     * `false` swaps start- and end point, which also inverts the meaning of
     * `centerIsLeft`.
     *
     * @param startPoint start point as `Vec2` compatible object
     * @param endPoint end point as `Vec2` compatible object
     * @param radius arc radius
     * @param ccw counter-clockwise direction if `true`
     * @param centerIsLeft center point of arc is left of line from start- to
     *   end point if `true`
     */
    static from2pRadius(startPoint: UVec, endPoint: UVec, radius: number, ccw?: boolean, centerIsLeft?: boolean): ConstructionArc;
    /**
     * Create arc from three points. Additional precondition: arc goes in
     * counter-clockwise orientation from `startPoint` to `endPoint`.
     *
     * @param startPoint start point as `Vec2` compatible object
     * @param endPoint end point as `Vec2` compatible object
     * @param defPoint additional definition point as `Vec2` compatible object
     * @param ccw counter-clockwise direction if `true`
     */
    static from3p(startPoint: UVec, endPoint: UVec, defPoint: UVec, ccw?: boolean): ConstructionArc;
    /**
     * Add arc as DXF Arc entity to a layout.
     *
     * Supports 3D arcs by using an UCS. A `ConstructionArc` is always defined in
     * the xy-plane, but by using an arbitrary UCS, the arc can be placed in 3D
     * space, automatically OCS transformation included.
     *
     * @param layout destination layout as `BaseLayout` object
     * @param ucs place arc in 3D space by `UCS` object
     * @param dxfattribs additional DXF attributes for the ARC entity
     */
    addToLayout(layout: any, ucs?: UCS | null, dxfattribs?: any): any;
    /**
     * Returns intersection points of arc and `ray` as sequence of `Vec2`
     * objects.
     *
     * @param ray intersection ray
     * @param absTol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectRay(ray: ConstructionRay, absTol?: number): Vec2[];
    /**
     * Returns intersection points of arc and `line` as sequence of `Vec2`
     * objects.
     *
     * @param line intersection line
     * @param absTol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectLine(line: ConstructionLine, absTol?: number): Vec2[];
    /**
     * Returns intersection points of arc and `circle` as sequence of `Vec2`
     * objects.
     *
     * @param circle intersection circle
     * @param absTol absolute tolerance for tests
     */
    intersectCircle(circle: ConstructionCircle, absTol?: number): Vec2[];
    /**
     * Returns intersection points of two arcs as sequence of `Vec2` objects.
     *
     * @param other other intersection arc
     * @param absTol absolute tolerance for tests
     */
    intersectArc(other: ConstructionArc, absTol?: number): Vec2[];
    isPointInArcRange(point: Vec2): boolean;
}
/**
 * Returns the chord length for an arc defined by `radius` and the sagitta.
 *
 * @param radius arc radius
 * @param sagitta distance from the center of the arc to the center of its base
 */
export declare function arcChordLength(radius: number, sagitta: number): number;
/**
 * Returns the count of required segments for the approximation of an arc for a
 * given maximum sagitta.
 *
 * @param radius arc radius
 * @param angle angle span of the arc in radians
 * @param sagitta max. distance from the center of an arc segment to the center
 *   of its chord
 */
export declare function arcSegmentCount(radius: number, angle: number, sagitta: number): number;
