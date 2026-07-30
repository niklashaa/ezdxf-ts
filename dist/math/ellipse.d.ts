import { Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import type { Ellipse } from "../entities/ellipse.js";
import type { BaseLayout } from "../layouts/base.js";
/**
 * Construction tool for 3D ellipsis.
 */
export declare class ConstructionEllipse {
    center: Vec3;
    majorAxis: Vec3;
    extrusion: Vec3;
    ratio: number;
    startParam: number;
    endParam: number;
    minorAxis: Vec3;
    /**
     * @param center 3D center point
     * @param majorAxis major axis as 3D vector
     * @param extrusion normal vector of ellipse plane
     * @param ratio ratio of minor axis to major axis
     * @param startParam start param in radians
     * @param endParam end param in radians
     * @param ccw is counter-clockwise flag - swaps start- and end param if `false`
     */
    constructor(center?: UVec, majorAxis?: UVec, extrusion?: UVec, ratio?: number, startParam?: number, endParam?: number, ccw?: boolean);
    /**
     * Returns `ConstructionEllipse` from arc or circle.
     *
     * Arc and Circle parameters defined in OCS.
     *
     * @param center center in OCS
     * @param radius arc or circle radius
     * @param extrusion OCS extrusion vector
     * @param startAngle start angle in degrees
     * @param endAngle end angle in degrees
     * @param ccw arc curve goes counter clockwise from start to end if `true`
     */
    static fromArc(center?: UVec, radius?: number, extrusion?: UVec, startAngle?: number, endAngle?: number, ccw?: boolean): ConstructionEllipse;
    /** Returns a copy of this ellipse (Python `__copy__`). */
    copy(): ConstructionEllipse;
    /** Returns start point of ellipse as Vec3. */
    get startPoint(): Vec3;
    /** Returns end point of ellipse as Vec3. */
    get endPoint(): Vec3;
    /**
     * Returns required DXF attributes to build an ELLIPSE entity.
     *
     * Entity ELLIPSE has always a ratio in range from 1e-6 to 1.
     */
    dxfattribs(): Record<string, unknown>;
    /**
     * Yields main axis points of ellipse in the range from start- to end param.
     */
    mainAxisPoints(): IterableIterator<Vec3>;
    /** Transform ellipse in place by transformation matrix `m`. */
    transform(m: Matrix44): void;
    /**
     * Returns the counter-clockwise params span from start- to end param, see
     * also `ellipseParamSpan` for more information.
     */
    get paramSpan(): number;
    /**
     * Returns `num` params from start- to end param in counter-clockwise order.
     *
     * All params are normalized in the range from [0, 2π).
     */
    params(num: number): IterableIterator<number>;
    /**
     * Yields vertices on ellipse for iterable `params` in WCS.
     *
     * @param params param values in the range from [0, 2π) in radians, param
     *   goes counter-clockwise around the extrusion vector, major_axis = local
     *   x-axis = 0 rad.
     */
    vertices(params: Iterable<number>): IterableIterator<Vec3>;
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum
     * count of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided. Returns a closed polygon for a full ellipse:
     * start vertex == end vertex.
     *
     * @param distance maximum distance from the projected curve point onto the
     *   segment chord.
     * @param segments minimum segment count
     */
    flattening(distance: number, segments?: number): IterableIterator<Vec3>;
    /**
     * Yields ellipse params for all given `vertices`.
     *
     * The vertex don't have to be exact on the ellipse curve or in the range
     * from start- to end param or even in the ellipse plane. Param is calculated
     * from the intersection point of the ray projected on the ellipse plane from
     * the center of the ellipse through the vertex.
     *
     * Warning: An input for start- and end vertex at param 0 and 2π return
     * unpredictable results because of floating point inaccuracy, sometimes 0
     * and sometimes 2π.
     */
    paramsFromVertices(vertices: Iterable<UVec>): IterableIterator<number>;
    /**
     * Yields tangents on ellipse for iterable `params` in WCS as direction
     * vectors.
     *
     * @param params param values in the range from [0, 2π] in radians, param
     *   goes counter-clockwise around the extrusion vector, major_axis = local
     *   x-axis = 0 rad.
     */
    tangents(params: Iterable<number>): IterableIterator<Vec3>;
    /** Swap axis and adjust start- and end parameter. */
    swapAxis(): void;
    /**
     * Add ellipse as DXF Ellipse entity to a layout.
     *
     * @param layout destination layout as `BaseLayout` object
     * @param dxfattribs additional DXF attributes for the ELLIPSE entity
     */
    addToLayout(layout: BaseLayout, dxfattribs?: Record<string, unknown>): Ellipse;
    /**
     * Returns ellipse parameters as OCS representation.
     *
     * OCS elevation is stored in `center.z`.
     */
    toOcs(): ConstructionEllipse;
}
/**
 * Returns ellipse parameter for argument `angle`.
 *
 * @param ratio minor axis to major axis ratio as stored in the ELLIPSE entity
 *   (always <= 1).
 * @param angle angle between major axis and line from center to point on the
 *   ellipse
 * @returns the ellipse parameter in the range [0, 2π)
 */
export declare function angleToParam(ratio: number, angle: number): number;
/**
 * Returns circle angle from ellipse parameter for argument `angle`.
 *
 * @param ratio minor axis to major axis ratio as stored in the ELLIPSE entity
 *   (always <= 1).
 * @param param ellipse parameter between major axis and point on the ellipse
 *   curve
 * @returns the circle angle in the range [0, 2π)
 */
export declare function paramToAngle(ratio: number, param: number): number;
/**
 * The Rytz’s axis construction is a basic method of descriptive Geometry to
 * find the axes, the semi-major axis and semi-minor axis, starting from two
 * conjugated half-diameters.
 *
 * Given conjugated diameter `d1` is the vector from center C to point P and the
 * given conjugated diameter `d2` is the vector from center C to point Q. Center
 * of ellipse is always `(0, 0, 0)`. This algorithm works for 2D/3D vectors.
 *
 * @param d1 conjugated semi-major axis as `Vec3`
 * @param d2 conjugated semi-minor axis as `Vec3`
 * @returns Tuple of (major axis, minor axis, ratio)
 */
export declare function rytzAxisConstruction(d1: Vec3, d2: Vec3): [Vec3, Vec3, number];
/** Python's `ArithmeticError` — raised by rytzAxisConstruction. */
export declare class ArithmeticError extends Error {
    constructor(message?: string);
}
