import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { ConstructionRay, ConstructionLine } from "./line.js";
import { BoundingBox2d } from "./bbox.js";
/**
 * Construction tool for 2D circles.
 */
export declare class ConstructionCircle {
    center: Vec2;
    radius: number;
    /**
     * @param center center point as `Vec2` compatible object
     * @param radius circle radius > 0
     */
    constructor(center: UVec, radius?: number);
    toString(): string;
    /**
     * Creates a circle from three points, all points have to be compatible to
     * `Vec2`.
     */
    static from3p(p1: UVec, p2: UVec, p3: UVec): ConstructionCircle;
    /** 2D bounding box of circle as `BoundingBox2d` object. */
    get boundingBox(): BoundingBox2d;
    /** Move circle about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx: number, dy: number): void;
    /**
     * Returns point on circle at `angle` as `Vec2` object.
     *
     * @param angle angle in radians, counter-clockwise around the z-axis,
     *   x-axis = 0 deg.
     */
    pointAt(angle: number): Vec2;
    /**
     * Yields vertices of the circle for iterable `angles`.
     *
     * @param angles iterable of angles as radians, counter-clockwise around the
     *   z-axis, x-axis = 0 deg.
     */
    vertices(angles: Iterable<number>): IterableIterator<Vec2>;
    /**
     * Approximate the circle by vertices, argument `sagitta` is the max. distance
     * from the center of an arc segment to the center of its chord. Returns a
     * closed polygon where the start vertex is coincident with the end vertex.
     */
    flattening(sagitta: number): IterableIterator<Vec2>;
    /** Returns `true` if `point` is inside circle. */
    inside(point: UVec): boolean;
    /**
     * Returns tangent to circle at `angle` as `ConstructionRay` object.
     *
     * @param angle angle in radians
     */
    tangent(angle: number): ConstructionRay;
    /**
     * Returns intersection points of circle and `ray` as a sequence of `Vec2`
     * objects (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectRay(ray: ConstructionRay, absTol?: number): Vec2[];
    /**
     * Returns intersection points of circle and `line` as a sequence of `Vec2`
     * objects (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectLine(line: ConstructionLine, absTol?: number): Vec2[];
    /**
     * Returns intersection points of two circles as a sequence of `Vec2` objects
     * (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests
     */
    intersectCircle(other: ConstructionCircle, absTol?: number): Vec2[];
}
