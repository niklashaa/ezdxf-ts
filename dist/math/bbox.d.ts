import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
/**
 * Any bounding box, regardless of dimensionality. Used where upstream accepts
 * `AbstractBoundingBox[T]` for the `other` argument (a 3D box may be compared
 * with a 2D box and vice-versa).
 */
export type AnyBoundingBox = AbstractBoundingBox<Vec2 | Vec3>;
export declare abstract class AbstractBoundingBox<T extends Vec2 | Vec3> {
    extmin: T;
    extmax: T;
    /** Factory mirroring `self.__class__(vertices)`. */
    protected abstract construct(vertices?: Iterable<UVec>): AbstractBoundingBox<T>;
    copy(): AbstractBoundingBox<T>;
    toString(): string;
    /** repr form: `Name([extmin, extmax])` or `Name()` when empty. */
    repr(): string;
    [Symbol.iterator](): IterableIterator<T>;
    abstract extend(vertices: Iterable<UVec>): void;
    abstract get isEmpty(): boolean;
    abstract inside(vertex: UVec): boolean;
    abstract hasIntersection(other: AnyBoundingBox): boolean;
    abstract hasOverlap(other: AnyBoundingBox): boolean;
    abstract intersection(other: AnyBoundingBox): AbstractBoundingBox<T>;
    /**
     * Returns `true` if the `other` bounding box is completely inside this
     * bounding box.
     */
    contains(other: AnyBoundingBox): boolean;
    /**
     * Returns `true` if any vertex is inside this bounding box. Vertices at the
     * box border are inside!
     */
    anyInside(vertices: Iterable<UVec>): boolean;
    /**
     * Returns `true` if all vertices are inside this bounding box. Vertices at
     * the box border are inside!
     */
    allInside(vertices: Iterable<UVec>): boolean;
    /** Returns `true` if the bounding box has known limits. */
    get hasData(): boolean;
    /** Returns size of bounding box. */
    get size(): T;
    /** Returns center of bounding box. */
    get center(): T;
    /**
     * Returns a new bounding box as union of this and `other` bounding box.
     */
    union(other: AnyBoundingBox): AbstractBoundingBox<T>;
    /**
     * Returns the corners of the bounding box in the xy-plane as `Vec2` objects.
     */
    rectVertices(): readonly Vec2[];
    /**
     * Grow or shrink the bounding box by an uniform value in x, y and z-axis. A
     * negative value shrinks the bounding box. Raises an error for shrinking the
     * size of the bounding box to zero or below in any dimension.
     */
    grow(value: number): void;
}
export declare class BoundingBox extends AbstractBoundingBox<Vec3> {
    constructor(vertices?: Iterable<UVec>);
    protected construct(vertices?: Iterable<UVec>): BoundingBox;
    /**
     * Returns `true` if the bounding box is empty or has a size of 0 in any or
     * all dimensions or is undefined.
     */
    get isEmpty(): boolean;
    /** Extend bounds by `vertices`. */
    extend(vertices: Iterable<UVec>): void;
    /**
     * Returns `true` if `vertex` is inside this bounding box. Vertices at the
     * box border are inside!
     */
    inside(vertex: UVec): boolean;
    /**
     * Returns `true` if this bounding box intersects with `other` but does not
     * include touching bounding boxes.
     */
    hasIntersection(other: AnyBoundingBox): boolean;
    /**
     * Returns `true` if this bounding box intersects with `other` but in contrast
     * to `hasIntersection` includes touching bounding boxes too.
     */
    hasOverlap(other: AnyBoundingBox): boolean;
    /** Returns the 3D corners of the bounding box as `Vec3` objects. */
    cubeVertices(): readonly Vec3[];
    /**
     * Returns the bounding box of the intersection cube of both 3D bounding
     * boxes. Returns an empty bounding box if the intersection volume is 0.
     */
    intersection(other: AnyBoundingBox): BoundingBox;
}
export declare class BoundingBox2d extends AbstractBoundingBox<Vec2> {
    constructor(vertices?: Iterable<UVec>);
    protected construct(vertices?: Iterable<UVec>): BoundingBox2d;
    /**
     * Returns `true` if the bounding box is empty. The bounding box has a size of
     * 0 in any or all dimensions or is undefined.
     */
    get isEmpty(): boolean;
    /** Extend bounds by `vertices`. */
    extend(vertices: Iterable<UVec>): void;
    /**
     * Returns `true` if `vertex` is inside this bounding box. Vertices at the
     * box border are inside!
     */
    inside(vertex: UVec): boolean;
    /**
     * Returns `true` if this bounding box intersects with `other` but does not
     * include touching bounding boxes.
     */
    hasIntersection(other: AnyBoundingBox): boolean;
    /**
     * Returns the bounding box of the intersection rectangle of both 2D bounding
     * boxes. Returns an empty bounding box if the intersection area is 0.
     */
    intersection(other: AnyBoundingBox): BoundingBox2d;
    /**
     * Returns `true` if this bounding box intersects with `other` but in contrast
     * to `hasIntersection` includes touching bounding boxes too.
     */
    hasOverlap(other: AnyBoundingBox): boolean;
}
/** Returns the extents of the bounding box as tuple (extmin, extmax). */
export declare function extents3d(vertices: Iterable<UVec>): [Vec3, Vec3];
/** Returns the extents of the bounding box as tuple (extmin, extmax). */
export declare function extents2d(vertices: Iterable<UVec>): [Vec2, Vec2];
