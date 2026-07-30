import { Vec3, Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { OCS } from "./ucs.js";
export declare class TransformError extends Error {
    constructor(message?: string);
}
export declare class NonUniformScalingError extends TransformError {
    constructor(message?: string);
}
export declare class InsertTransformationError extends TransformError {
    constructor(message?: string);
}
interface ThicknessExtrusionEntity {
    dxf: {
        hasattr(name: string): boolean;
        get(name: string, def?: unknown): unknown;
        set(name: string, value: unknown): void;
    };
}
/**
 * Transforms the `thickness` and `extrusion` DXF attributes of a WCS entity
 * (e.g. LINE, POINT) inplace by transformation matrix `m`. These entities carry
 * an `extrusion` attribute but do not establish an OCS.
 */
export declare function transformThicknessAndExtrusionWithoutOcs(entity: ThicknessExtrusionEntity, m: Matrix44): void;
/**
 * Transforms the old `extrusion` vector into a new extrusion vector. Returns the
 * new extrusion vector and a boolean value: `true` if the new OCS established by
 * the new extrusion vector has a uniform scaled xy-plane, else `false`.
 *
 * The new extrusion vector is perpendicular to the plane defined by the
 * transformed x- and y-axis.
 */
export declare function transformExtrusion(extrusion: UVec, m: Matrix44): [Vec3, boolean];
export declare class OCSTransform {
    m: Matrix44;
    scaleUniform: boolean;
    oldOcs: OCS;
    newOcs: OCS;
    constructor(extrusion?: Vec3 | null, m?: Matrix44 | null);
    private _resetOcs;
    get oldExtrusion(): Vec3;
    get newExtrusion(): Vec3;
    static fromOcs(old: OCS, newOcs: OCS, m: Matrix44, scaleUniform?: boolean): OCSTransform;
    /**
     * Returns magnitude of `length` direction vector transformed from old OCS
     * into new OCS including `reflection` correction applied.
     */
    transformLength(length: UVec, reflection?: number): number;
    /** Alias of {@link transformLength}. */
    transformScaleFactor(length: UVec, reflection?: number): number;
    /**
     * Transform the width of a linear OCS entity from the old OCS into the new
     * OCS. (LWPOLYLINE!)
     */
    transformWidth(width: number): number;
    /** Transform an OCS direction from the old OCS into the new OCS. */
    transformOcsDirection(direction: Vec3): Vec3;
    /**
     * Transform the thickness attribute of an OCS entity from the old OCS into the
     * new OCS. Thickness is always applied in the z-axis direction of the OCS
     * a.k.a. extrusion vector.
     */
    transformThickness(thickness: number): number;
    /** Returns vertex transformed from old OCS into new OCS. */
    transformVertex(vertex: UVec): Vec3;
    /** Returns 2D vertex transformed from old OCS into new OCS. */
    transform2dVertex(vertex: UVec, elevation: number): Vec2;
    /** Returns direction transformed from old OCS into new OCS. */
    transformDirection(direction: UVec): Vec3;
    /** Returns angle (in radians) from old OCS transformed into new OCS. */
    transformAngle(angle: number): number;
    /** Returns angle (in degrees) from old OCS transformed into new OCS. */
    transformDegAngle(angle: number): number;
    /**
     * Returns arc start- and end angle (in radians) from old OCS transformed into
     * new OCS in counter-clockwise orientation.
     */
    transformCcwArcAngles(start: number, end: number): [number, number];
    /**
     * Returns start- and end angle (in degrees) from old OCS transformed into new
     * OCS in counter-clockwise orientation.
     */
    transformCcwArcAnglesDeg(start: number, end: number): [number, number];
    transformScaleVector(vec: Vec3): Vec3;
}
export declare class WCSTransform {
    m: Matrix44;
    hasUniformXyScaling: boolean;
    hasUniformXyzScaling: boolean;
    uniformScale: number;
    constructor(m: Matrix44);
    transformLength(value: number, axis?: string): number;
}
export declare class InsertCoordinateSystem {
    insert: Vec3;
    scaleFactorX: number;
    scaleFactorY: number;
    scaleFactorZ: number;
    rotation: number;
    extrusion: Vec3;
    /**
     * Defines an INSERT coordinate system.
     *
     * @param insert insertion location
     * @param scale scaling factors for x-, y- and z-axis
     * @param rotation rotation angle around the extrusion vector in degrees
     * @param extrusion extrusion vector which defines the OCS
     */
    constructor(insert: UVec, scale: [number, number, number], rotation: number, extrusion: UVec);
    /**
     * Returns the transformed INSERT coordinate system.
     *
     * @param m transformation matrix
     * @param tol tolerance value
     */
    transform(m: Matrix44, tol?: number): InsertCoordinateSystem;
}
export {};
