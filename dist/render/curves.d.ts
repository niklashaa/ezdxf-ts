import { Vec3, Vec2, Matrix44, EulerSpiral as _EulerSpiral } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type BaseLayout = CreatorInterface;
/**
 * Returns a random 2D path as iterable of `Vec2` objects.
 *
 * @param steps count of vertices to generate
 * @param maxStepSize max step size
 * @param maxHeading limit heading angle change per step to ± maxHeading/2 in
 *   radians
 * @param retarget specifies steps before changing global walking target
 */
export declare function random2dPath(steps?: number, maxStepSize?: number, maxHeading?: number, retarget?: number): IterableIterator<Vec2>;
/**
 * Returns a random 3D path as iterable of `Vec3` objects.
 *
 * @param steps count of vertices to generate
 * @param maxStepSize max step size
 * @param maxHeading limit heading angle change per step to ± maxHeading/2,
 *   rotation about the z-axis in radians
 * @param maxPitch limit pitch angle change per step to ± maxPitch/2, rotation
 *   about the x-axis in radians
 * @param retarget specifies steps before changing global walking target
 */
export declare function random3dPath(steps?: number, maxStepSize?: number, maxHeading?: number, maxPitch?: number, retarget?: number): IterableIterator<Vec3>;
/**
 * Render a bezier curve as 2D/3D `Polyline`.
 *
 * The `Bezier` class is implemented with multiple segments, each segment is an
 * optimized 4 point bezier curve, the 4 control points of the curve are: the
 * start point (1) and the end point (4), point (2) is start point + start
 * vector and point (3) is end point + end vector. Each segment has its own
 * approximation count.
 */
export declare class Bezier {
    points: Array<[Vec3, Vec3 | null, UVec | null, number | null]>;
    static Segment: {
        new (start: UVec, end: UVec, startTangent: UVec, endTangent: UVec, segments: number): {
            start: Vec3;
            end: Vec3;
            startTangent: Vec3;
            endTangent: Vec3;
            segments: number;
            approximate(): Iterable<Vec3>;
        };
    };
    /**
     * Set start point and start tangent.
     *
     * @param point start point
     * @param tangent start tangent as vector, example: (5, 0, 0) means a
     *   horizontal tangent with a length of 5 drawing units
     */
    start(point: UVec, tangent: UVec): void;
    /**
     * Append a control point with two control tangents.
     *
     * @param point control point
     * @param tangent1 first tangent as vector "left" of the control point
     * @param tangent2 second tangent as vector "right" of the control point, if
     *   omitted `tangent2` = `-tangent1`
     * @param segments count of line segments for the polyline approximation,
     *   count of line segments from the previous control point to the appended
     *   control point.
     */
    append(point: UVec, tangent1: UVec, tangent2?: UVec | null, segments?: number): void;
    private _buildBezierSegments;
    /**
     * Render Bezier curve as 2D/3D `Polyline`.
     *
     * @param layout `BaseLayout` object
     * @param force3d force 3D polyline rendering
     * @param dxfattribs DXF attributes for `Polyline`
     */
    render(layout: BaseLayout, force3d?: boolean, dxfattribs?: Record<string, unknown>): void;
}
/**
 * This class can be used to render B-splines into DXF R12 files as approximated
 * `Polyline` entities. The advantage of this class over the `R12Spline` class
 * is that this is a real 3D curve, which means that the B-spline vertices do
 * not have to be located in a flat plane, and no UCS class is needed to place
 * the curve in 3D space.
 */
export declare class Spline {
    points: Vec3[];
    segments: number;
    /**
     * @param points spline definition points
     * @param segments count of line segments for approximation, vertex count is
     *   `segments` + 1
     */
    constructor(points?: Iterable<UVec> | null, segments?: number);
    /**
     * Calculate overall segment count, where segments is the sub-segment count,
     * `segments` = 4, means 4 line segments between two definition points e.g. 4
     * definition points and 4 segments = 12 overall segments, useful for fit
     * point rendering.
     *
     * @param segments sub-segments count between two definition points
     */
    subdivide(segments?: number): void;
    /**
     * Render a B-spline as 2D/3D `Polyline`, where the definition points are fit
     * points.
     *
     * @param layout `BaseLayout` object
     * @param degree degree of B-spline (order = `degree` + 1)
     * @param method "uniform", "distance"/"chord", "centripetal"/"sqrt_chord" or
     *   "arc" calculation method for parameter t
     * @param dxfattribs DXF attributes for `Polyline`
     */
    renderAsFitPoints(layout: BaseLayout, degree?: number, method?: string, dxfattribs?: Record<string, unknown>): void;
    render(layout: BaseLayout, degree?: number, method?: string, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render an open uniform B-spline as 3D `Polyline`. Definition points are
     * control points.
     */
    renderOpenBspline(layout: BaseLayout, degree?: number, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render a uniform B-spline as 3D `Polyline`. Definition points are control
     * points.
     */
    renderUniformBspline(layout: BaseLayout, degree?: number, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render a closed uniform B-spline as 3D `Polyline`. Definition points are
     * control points.
     */
    renderClosedBspline(layout: BaseLayout, degree?: number, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render a rational open uniform BSpline as 3D `Polyline`. Definition points
     * are control points.
     */
    renderOpenRbspline(layout: BaseLayout, weights: Iterable<number>, degree?: number, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render a rational uniform B-spline as 3D `Polyline`. Definition points are
     * control points.
     */
    renderUniformRbspline(layout: BaseLayout, weights: Iterable<number>, degree?: number, dxfattribs?: Record<string, unknown>): void;
    /**
     * Render a rational B-spline as 3D `Polyline`. Definition points are control
     * points.
     */
    renderClosedRbspline(layout: BaseLayout, weights: Iterable<number>, degree?: number, dxfattribs?: Record<string, unknown>): void;
}
/**
 * Render an
 * [euler spiral](https://en.wikipedia.org/wiki/Euler_spiral) as a 3D `Polyline`
 * or a `Spline` entity.
 *
 * This is a parametric curve, which always starts at the origin (0, 0).
 */
export declare class EulerSpiral {
    spiral: _EulerSpiral;
    /**
     * @param curvature Radius of curvature
     */
    constructor(curvature?: number);
    /**
     * Render curve as `Polyline`.
     *
     * @param layout `BaseLayout` object
     * @param length length measured along the spiral curve from its initial
     *   position
     * @param segments count of line segments to use, vertex count is `segments` +
     *   1
     * @param matrix transformation matrix as `Matrix44`
     * @param dxfattribs DXF attributes for `Polyline`
     * @returns `Polyline`
     */
    renderPolyline(layout: BaseLayout, length?: number, segments?: number, matrix?: Matrix44 | null, dxfattribs?: Record<string, unknown>): import("../entities/polyline.js").Polyline;
    /**
     * Render curve as `Spline`.
     *
     * @param layout `BaseLayout` object
     * @param length length measured along the spiral curve from its initial
     *   position
     * @param fitPoints count of spline fit points to use
     * @param degree degree of B-spline
     * @param matrix transformation matrix as `Matrix44`
     * @param dxfattribs DXF attributes for `Spline`
     * @returns `Spline`
     */
    renderSpline(layout: BaseLayout, length?: number, fitPoints?: number, degree?: number, matrix?: Matrix44 | null, dxfattribs?: Record<string, unknown>): import("../entities/spline.js").Spline;
}
export {};
