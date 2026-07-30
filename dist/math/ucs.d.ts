import { Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { RGB } from "../colors.js";
/**
 * Minimal structural stand-in for `ezdxf.layouts.BaseLayout` (unported).
 *
 * PORT: upstream `render_axis` draws into a `BaseLayout` via `add_line`; only
 * the `addLine` method used here is modelled so the render helpers compile
 * without the (not-yet-ported) entities/layouts stack.
 */
export interface RenderLayout {
    addLine(start: UVec, end: UVec, dxfattribs: {
        color: number;
    }): void;
}
/**
 * Establish an OCS for a given extrusion vector.
 */
export declare class OCS {
    /** True if the extrusion differs from the WCS z-axis. */
    transform: boolean;
    /** Transformation matrix, only defined when {@link transform} is true. */
    matrix: Matrix44;
    /**
     * @param extrusion extrusion vector
     */
    constructor(extrusion?: UVec);
    /** x-axis unit vector */
    get ux(): Vec3;
    /** y-axis unit vector */
    get uy(): Vec3;
    /** z-axis unit vector */
    get uz(): Vec3;
    /** Returns OCS vector for WCS `point`. */
    fromWcs(point: UVec): Vec3;
    /** Returns iterable of OCS vectors from WCS `points`. */
    pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    /** Returns WCS vector for OCS `point`. */
    toWcs(point: UVec): Vec3;
    /** Returns iterable of WCS vectors for OCS `points`. */
    pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    /** Render axis as 3D lines into a `layout`. */
    renderAxis(layout: RenderLayout, length?: number, colors?: RGB): void;
}
/**
 * Establish a user coordinate system (UCS). The UCS is defined by the origin
 * and two unit vectors for the x-, y- or z-axis, all axes in WCS. The missing
 * axis is the cross product of the given axes.
 *
 * Unit vectors don't have to be normalized, normalization is done at
 * initialization; this is also the reason why scaling gets lost by copying or
 * rotating.
 */
export declare class UCS {
    matrix: Matrix44;
    /**
     * @param origin defines the UCS origin in world coordinates
     * @param ux defines the UCS x-axis as vector in WCS
     * @param uy defines the UCS y-axis as vector in WCS
     * @param uz defines the UCS z-axis as vector in WCS
     */
    constructor(origin?: UVec, ux?: UVec | null, uy?: UVec | null, uz?: UVec | null);
    /** x-axis unit vector */
    get ux(): Vec3;
    /** y-axis unit vector */
    get uy(): Vec3;
    /** z-axis unit vector */
    get uz(): Vec3;
    /** Returns the origin */
    get origin(): Vec3;
    /** Set origin. */
    set origin(v: UVec);
    /** Returns a copy of this UCS. */
    copy(): UCS;
    /** Returns WCS point for UCS `point`. */
    toWcs(point: UVec): Vec3;
    /** Returns iterable of WCS vectors for UCS `points`. */
    pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    /** Returns WCS direction for UCS `vector` without origin adjustment. */
    directionToWcs(vector: UVec): Vec3;
    /** Returns UCS point for WCS `point`. */
    fromWcs(point: UVec): Vec3;
    /** Returns iterable of UCS vectors from WCS `points`. */
    pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    /** Returns UCS vector for WCS `vector` without origin adjustment. */
    directionFromWcs(vector: UVec): Vec3;
    /**
     * Returns OCS vector for UCS `point`. The OCS is defined by the z-axis of the
     * UCS.
     */
    toOcs(point: UVec): Vec3;
    /**
     * Returns iterable of OCS vectors for UCS `points`. The OCS is defined by the
     * z-axis of the UCS.
     *
     * @param points iterable of UCS vertices
     */
    pointsToOcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    /**
     * Transforms `angle` from current UCS to the parent coordinate system (most
     * likely the WCS) including the transformation to the OCS established by the
     * extrusion vector {@link UCS.uz}.
     *
     * @param angle in UCS in degrees
     */
    toOcsAngleDeg(angle: number): number;
    /**
     * Transforms `angle` from current UCS to the parent coordinate system (most
     * likely the WCS) including the transformation to the OCS established by the
     * extrusion vector {@link UCS.uz}.
     *
     * @param angle in UCS in radians
     */
    toOcsAngleRad(angle: number): number;
    /**
     * Transforms UCS `direction` vector into OCS direction vector of the parent
     * coordinate system (most likely the WCS), target OCS is defined by the UCS
     * z-axis.
     */
    ucsDirectionToOcsDirection(direction: Vec3): Vec3;
    /**
     * Returns a new rotated UCS, with the same origin as the source UCS. The
     * rotation vector is located in the origin and has WCS coordinates e.g.
     * (0, 0, 1) is the WCS z-axis as rotation vector.
     *
     * @param axis arbitrary rotation axis as vector in WCS
     * @param angle rotation angle in radians
     */
    rotate(axis: UVec, angle: number): UCS;
    /**
     * Returns a new rotated UCS, rotation axis is the local x-axis.
     *
     * @param angle rotation angle in radians
     */
    rotateLocalX(angle: number): UCS;
    /**
     * Returns a new rotated UCS, rotation axis is the local y-axis.
     *
     * @param angle rotation angle in radians
     */
    rotateLocalY(angle: number): UCS;
    /**
     * Returns a new rotated UCS, rotation axis is the local z-axis.
     *
     * @param angle rotation angle in radians
     */
    rotateLocalZ(angle: number): UCS;
    /**
     * Shifts current UCS by `delta` vector and returns `self`.
     *
     * @param delta shifting vector
     */
    shift(delta: UVec): UCS;
    /**
     * Place current UCS at new origin `location` and returns `self`.
     *
     * @param location new origin in WCS
     */
    moveto(location: UVec): UCS;
    /**
     * General inplace transformation interface, returns `self` (floating
     * interface).
     *
     * @param m 4x4 transformation matrix ({@link Matrix44})
     */
    transform(m: Matrix44): UCS;
    /** Returns `true` if cartesian coordinate system. */
    get isCartesian(): boolean;
    /**
     * Returns a new UCS defined by the origin, the x-axis vector and an arbitrary
     * point in the xy-plane.
     */
    static fromXAxisAndPointInXy(origin: UVec, axis: UVec, point: UVec): UCS;
    /**
     * Returns a new UCS defined by the origin, the x-axis vector and an arbitrary
     * point in the xz-plane.
     */
    static fromXAxisAndPointInXz(origin: UVec, axis: UVec, point: UVec): UCS;
    /**
     * Returns a new UCS defined by the origin, the y-axis vector and an arbitrary
     * point in the xy-plane.
     */
    static fromYAxisAndPointInXy(origin: UVec, axis: UVec, point: UVec): UCS;
    /**
     * Returns a new UCS defined by the origin, the y-axis vector and an arbitrary
     * point in the yz-plane.
     */
    static fromYAxisAndPointInYz(origin: UVec, axis: UVec, point: UVec): UCS;
    /**
     * Returns a new UCS defined by the origin, the z-axis vector and an arbitrary
     * point in the xz-plane.
     */
    static fromZAxisAndPointInXz(origin: UVec, axis: UVec, point: UVec): UCS;
    /**
     * Returns a new UCS defined by the origin, the z-axis vector and an arbitrary
     * point in the yz-plane.
     */
    static fromZAxisAndPointInYz(origin: UVec, axis: UVec, point: UVec): UCS;
    /** Render axis as 3D lines into a `layout`. */
    renderAxis(layout: RenderLayout, length?: number, colors?: RGB): void;
}
/**
 * UCS is equal to the WCS and OCS (extrusion = 0, 0, 1).
 *
 * PORT: upstream's pass-through methods return the *same* object they receive
 * (a plain tuple stays a tuple). To satisfy the `Vec3` return types the ports
 * normalize the input to a fresh `Vec3`; the result is value-identical.
 */
export declare class PassTroughUCS extends UCS {
    constructor();
    toWcs(point: UVec): Vec3;
    pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    toOcs(point: UVec): Vec3;
    pointsToOcs(points: Iterable<UVec>): IterableIterator<Vec3>;
    toOcsAngleDeg(angle: number): number;
    toOcsAngleRad(angle: number): number;
    fromWcs(point: UVec): Vec3;
    pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3>;
}
