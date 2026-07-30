import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
/** Raised when an intersection of parallel rays is requested. */
export declare class ParallelRaysError extends Error {
    constructor(message?: string);
}
/**
 * Construction tool for infinite 2D rays.
 */
export declare class ConstructionRay {
    private readonly _location;
    private readonly _angle;
    private readonly _slope;
    private readonly _yof0;
    private readonly _direction;
    private readonly _isVertical;
    private readonly _isHorizontal;
    /**
     * @param p1 definition point 1
     * @param p2 ray direction as 2nd point or `null`
     * @param angle ray direction as angle in radians or `null`
     */
    constructor(p1: UVec, p2?: UVec | null, angle?: number | null);
    /** Location vector as `Vec2`. */
    get location(): Vec2;
    /** Direction vector as `Vec2`. */
    get direction(): Vec2;
    /** Slope of ray or `null` if vertical. */
    get slope(): number | null;
    /** Angle between x-axis and ray in radians. */
    get angle(): number;
    /** Angle between x-axis and ray in degrees. */
    get angleDeg(): number;
    /** `true` if ray is vertical (parallel to y-axis). */
    get isVertical(): boolean;
    /** `true` if ray is horizontal (parallel to x-axis). */
    get isHorizontal(): boolean;
    toString(): string;
    /** Returns `true` if rays are parallel. */
    isParallel(other: ConstructionRay): boolean;
    /**
     * Returns the intersection point of `self` and `other`.
     *
     * @throws ParallelRaysError if rays are parallel
     */
    intersect(other: ConstructionRay): Vec2;
    /** Returns orthogonal ray at `location`. */
    orthogonal(location: UVec): ConstructionRay;
    /**
     * Returns y-value of ray for `x` location.
     *
     * @throws Error for vertical rays
     */
    yof(x: number): number;
    /**
     * Returns x-value of ray for `y` location.
     *
     * @throws Error for horizontal rays
     */
    xof(y: number): number;
    /** Bisectrix between `self` and `other`. */
    bisectrix(other: ConstructionRay): ConstructionRay;
}
/**
 * Construction tool for 2D lines.
 *
 * Similar to `ConstructionRay`, but has a start- and endpoint. The direction of
 * the line goes from start- to endpoint, "left of line" is always in relation
 * to this line direction.
 */
export declare class ConstructionLine {
    start: Vec2;
    end: Vec2;
    constructor(start: UVec, end: UVec);
    toString(): string;
    /** Bounding box of line as `BoundingBox2d` object. */
    get boundingBox(): BoundingBox2d;
    /** Move line about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx: number, dy: number): void;
    get sortedPoints(): readonly [Vec2, Vec2];
    /** Collinear `ConstructionRay`. */
    get ray(): ConstructionRay;
    isEqual(other: ConstructionLine): boolean;
    lt(other: ConstructionLine): boolean;
    /** Returns length of line. */
    length(): number;
    /** Returns mid point of line. */
    midpoint(): Vec2;
    /** `true` if line is vertical. */
    get isVertical(): boolean;
    /** `true` if line is horizontal. */
    get isHorizontal(): boolean;
    /** Returns `true` if `point` is inside of line bounding box. */
    insideBoundingBox(point: UVec): boolean;
    /**
     * Returns the intersection point of two lines or `null` if they have no
     * intersection point.
     */
    intersect(other: ConstructionLine, absTol?: number): Vec2 | null;
    /** Returns `true` if has intersection with `other` line. */
    hasIntersection(other: ConstructionLine, absTol?: number): boolean;
    /**
     * Returns `true` if `point` is left of construction line in relation to the
     * line direction from start to end. If `colinear` is `true`, a colinear point
     * is also left of the line.
     */
    isPointLeftOfLine(point: UVec, colinear?: boolean): boolean;
}
