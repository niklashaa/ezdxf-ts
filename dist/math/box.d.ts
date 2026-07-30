import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
import { ConstructionLine } from "./line.js";
/**
 * Construction tool for 2D rectangles.
 */
export declare class ConstructionBox {
    private _center;
    private _width;
    private _height;
    private _angle;
    private _corners;
    private _tainted;
    /**
     * @param center center of rectangle
     * @param width width of rectangle
     * @param height height of rectangle
     * @param angle angle of rectangle in degrees
     */
    constructor(center?: UVec, width?: number, height?: number, angle?: number);
    /**
     * Creates a box from two opposite corners, box sides are parallel to x- and
     * y-axis.
     */
    static fromPoints(p1: UVec, p2: UVec): ConstructionBox;
    update(): void;
    /** `BoundingBox2d` of the box. */
    get boundingBox(): BoundingBox2d;
    /** Box center. */
    get center(): Vec2;
    set center(c: UVec);
    /** Box width. */
    get width(): number;
    set width(w: number);
    /** Box height. */
    get height(): number;
    set height(h: number);
    /** Incircle radius. */
    get incircleRadius(): number;
    /** Circum circle radius. */
    get circumcircleRadius(): number;
    /** Rotation angle in degrees. */
    get angle(): number;
    set angle(a: number);
    /** Box corners as sequence of `Vec2` objects. */
    get corners(): readonly Vec2[];
    /** Iterable of box corners as `Vec2` objects. */
    [Symbol.iterator](): IterableIterator<Vec2>;
    /** Get corner by index `corner` (supports negative indices like Python). */
    at(corner: number): Vec2;
    toString(): string;
    /** Move box about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx: number, dy: number): void;
    /** Expand box: `dw` expand width, `dh` expand height. */
    expand(dw: number, dh: number): void;
    /** Scale box: `sw` scales width, `sh` scales height. */
    scale(sw: number, sh: number): void;
    /** Rotate box by `angle` in degrees. */
    rotate(angle: number): void;
    /** Returns `true` if `point` is inside of box. */
    isInside(point: UVec): boolean;
    /** Returns `true` if any corner of `other` box is inside this box. */
    isAnyCornerInside(other: ConstructionBox): boolean;
    /** Returns `true` if this box and `other` box do overlap. */
    isOverlapping(other: ConstructionBox): boolean;
    /** Returns borderlines of box as sequence of `ConstructionLine`. */
    borderLines(): readonly ConstructionLine[];
    /**
     * Returns 0, 1 or 2 intersection points between `line` and box borderlines.
     */
    intersect(line: ConstructionLine): Vec2[];
}
