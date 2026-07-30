import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
/**
 * Construction tool for 3D polylines.
 *
 * A polyline construction tool to measure, interpolate and divide anything
 * that can be approximated or flattened into vertices. This is an immutable
 * data structure which supports the `Sequence` interface.
 *
 * PORT: Python `len(self)` maps to {@link count} because the getter name
 * `length` is used for the overall polyline length (as in upstream).
 * `__getitem__` maps to {@link at} (int) and {@link slice} (Python slices).
 */
export declare class ConstructionPolyline implements Iterable<Vec3> {
    private readonly _relTol;
    private readonly _vertices;
    private readonly _distances;
    constructor(vertices: Iterable<UVec>, close?: boolean, relTol?: number);
    /** len(self): number of vertices. */
    get count(): number;
    /** iter(self) */
    [Symbol.iterator](): Iterator<Vec3>;
    /** vertex = self[item] for integer `item` (supports negative indices). */
    at(item: number): Vec3;
    /** self[start:stop] slice: returns a new polyline of the same type. */
    slice(start?: number, stop?: number): ConstructionPolyline;
    /** Returns the overall length of the polyline. */
    get length(): number;
    /** Returns `true` if the polyline is closed (first vertex == last vertex). */
    get isClosed(): boolean;
    /**
     * Returns the tuple (distance from start, distance from previous vertex,
     * vertex). All distances measured along the polyline.
     */
    data(index: number): [number, number, Vec3];
    /**
     * Returns the data index of the exact or next data entry for the given
     * `distance`. Returns the index of last entry if `distance` > length.
     */
    indexAt(distance: number): number;
    private _indexAt;
    /**
     * Returns the interpolated vertex at the given `distance` from the start of
     * the polyline.
     */
    vertexAt(distance: number): Vec3;
    private _vertexAt;
    /**
     * Returns `count` interpolated vertices along the polyline. Argument `count`
     * has to be greater than 2 and the start- and end vertices are always
     * included.
     */
    divide(count: number): Generator<Vec3>;
    /**
     * Returns interpolated vertices along the polyline. Each vertex has a fixed
     * distance `length` from its predecessor. Yields the last vertex if argument
     * `forceLast` is `true` even if the last distance is not equal to `length`.
     */
    divideByLength(length: number, forceLast?: boolean): Generator<Vec3>;
}
/** Structural type of a parametrized curve providing a `point(t)` method. */
export interface SupportsPointMethod {
    point(t: number): UVec;
}
/**
 * Approximation tool for parametrized curves.
 *
 * - approximate parameter `t` for a given distance from the start of the curve
 * - approximate the distance for a given parameter `t` from the start of the curve
 *
 * These approximations can be applied to all parametrized curves which provide
 * a `point` method, like `Bezier4P`, `Bezier3P` and `BSpline`.
 */
export declare class ApproxParamT {
    private readonly _polyline;
    private readonly _maxT;
    private readonly _step;
    constructor(curve: SupportsPointMethod, { maxT, segments }?: {
        maxT?: number;
        segments?: number;
    });
    get maxT(): number;
    get polyline(): ConstructionPolyline;
    /** Approximate parameter t for the given `distance` from the start of the curve. */
    paramT(distance: number): number;
    /**
     * Approximate the distance from the start of the curve to the point `t` on
     * the curve.
     */
    distance(t: number): number;
}
/**
 * Returns the intersection points for two polylines as list of `Vec2` objects,
 * the list is empty if no intersection points exist. Does not return self
 * intersection points of `p1` or `p2`. Duplicate intersection points are
 * removed from the result list, but the list does not have a particular order.
 */
export declare function intersectPolylines2d(p1: readonly Vec2[], p2: readonly Vec2[], absTol?: number): Vec2[];
/**
 * Returns the intersection points for two polylines as list of `Vec3` objects,
 * the list is empty if no intersection points exist. Does not return self
 * intersection points of `p1` or `p2`. Duplicate intersection points are
 * removed from the result list, but the list does not have a particular order.
 */
export declare function intersectPolylines3d(p1: readonly Vec3[], p2: readonly Vec3[], absTol?: number): Vec3[];
