import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
/**
 * Construction tools for 2D shapes.
 *
 * A 2D geometry object as list of `Vec2` objects, vertices can be moved,
 * rotated and scaled.
 */
export declare class Shape2d {
    private _vertices;
    /**
     * @param vertices iterable of `Vec2` compatible objects.
     */
    constructor(vertices?: Iterable<UVec>);
    get vertices(): Vec2[];
    /** Returns the bounding box of the shape. */
    get boundingBox(): BoundingBox2d;
    copy(): Shape2d;
    private transformInplace;
    /** Translate shape about `vector`. */
    translate(vector: UVec): void;
    /** Scale shape about `sx` in x-axis and `sy` in y-axis. */
    scale(sx?: number, sy?: number): void;
    /** Scale shape uniform about `scale` in x- and y-axis. */
    scaleUniform(scale: number): void;
    /** Rotate shape around rotation `center` about `angle` in degrees. */
    rotate(angle: number, center?: UVec): void;
    /** Rotate shape around rotation `center` about `angle` in radians. */
    rotateRad(angle: number, center?: UVec): void;
    /**
     * Returns a new offset shape, for more information see also the
     * `offset_vertices_2d` function.
     *
     * @param offset line offset perpendicular to direction of shape segments
     *   defined by vertices order, offset > 0 is 'left' of line segment,
     *   offset < 0 is 'right' of line segment
     * @param closed `true` to handle as closed shape
     */
    offset(offset: number, closed?: boolean): Shape2d;
    /** Returns convex hull as new shape. */
    convexHull(): Shape2d;
    /** Returns `count` of vertices. */
    get length(): number;
    /** Get vertex by index `item` (supports negative indices like Python). */
    at(item: number): Vec2;
    [Symbol.iterator](): IterableIterator<Vec2>;
    /**
     * Append single `vertex`.
     *
     * @param vertex vertex as `Vec2` compatible object
     */
    append(vertex: UVec): void;
    /**
     * Append multiple `vertices`.
     *
     * @param vertices iterable of vertices as `Vec2` compatible objects
     */
    extend(vertices: Iterable<UVec>): void;
}
