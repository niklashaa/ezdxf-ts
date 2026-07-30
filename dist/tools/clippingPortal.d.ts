import { Matrix44, Vec2, BoundingBox2d, type Clipping, type UVec } from "../math/index.js";
import { NumpyPath2d, NumpyPoints2d } from "../npshapes.js";
/**
 * The ClippingShape defines a single clipping path and executes the clipping on
 * basic geometries (point, line, polyline, polygon, path, filled-path).
 */
export declare abstract class ClippingShape {
    abstract bbox(): BoundingBox2d;
    abstract isCompletelyInside(other: BoundingBox2d): boolean;
    abstract isCompletelyOutside(other: BoundingBox2d): boolean;
    abstract clipPoint(point: Vec2): Vec2 | null;
    abstract clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    abstract clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[];
    abstract clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[];
    abstract clipPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
    abstract clipFilledPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
}
interface ClippingStage {
    portal: ClippingShape;
    transform: Matrix44 | null;
}
/** The ClippingPortal manages a clipping path stack. */
export declare class ClippingPortal {
    private _stages;
    get isActive(): boolean;
    /** Number of clipping stages currently on the stack. Used for testing. */
    get stackDepth(): number;
    push(portal: ClippingShape, transform: Matrix44 | null): void;
    pop(): void;
    foreachStage(command: (stage: ClippingStage) => boolean): void;
    clipPoint(point: Vec2): Vec2 | null;
    clipLine(start: Vec2, end: Vec2): [Vec2, Vec2][];
    clipPolyline(points: NumpyPoints2d): NumpyPoints2d[];
    clipPolygon(points: NumpyPoints2d): NumpyPoints2d[];
    clipPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): NumpyPath2d[];
    clipFilledPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): NumpyPath2d[];
    transformMatrix(m: Matrix44): Matrix44;
}
/**
 * Represents an arbitrary polygon as clipping shape. Removes the geometry
 * outside the clipping polygon.
 */
export declare class ClippingPolygon extends ClippingShape {
    protected _bbox: BoundingBox2d;
    clipper: Clipping;
    constructor(bbox: BoundingBox2d, clipper: Clipping);
    bbox(): BoundingBox2d;
    isCompletelyInside(_other: BoundingBox2d): boolean;
    isCompletelyOutside(other: BoundingBox2d): boolean;
    clipPoint(point: Vec2): Vec2 | null;
    clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[];
    clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[];
    clipPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
    clipFilledPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
}
/**
 * Represents a rectangle (edges parallel to the axes) as clipping shape.
 */
export declare class ClippingRect extends ClippingPolygon {
    removeAll: boolean;
    constructor(vertices: Iterable<UVec>);
    isCompletelyInside(other: BoundingBox2d): boolean;
    isCompletelyOutside(other: BoundingBox2d): boolean;
    clipPoint(point: Vec2): Vec2 | null;
    clipLine(start: Vec2, end: Vec2): readonly (readonly [Vec2, Vec2])[];
    clipPolyline(points: NumpyPoints2d): readonly NumpyPoints2d[];
    clipPolygon(points: NumpyPoints2d): readonly NumpyPoints2d[];
    clipPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
    clipFilledPaths(paths: Iterable<NumpyPath2d>, maxSagitta: number): IterableIterator<NumpyPath2d>;
}
/** Represents an arbitrary convex polygon as clipping shape. */
export declare class ConvexClippingPolygon extends ClippingPolygon {
    constructor(vertices: Iterable<UVec>);
    isCompletelyInside(_other: BoundingBox2d): boolean;
    isCompletelyOutside(other: BoundingBox2d): boolean;
}
/** Represents an arbitrary concave polygon as clipping shape. */
export declare class ConcaveClippingPolygon extends ClippingPolygon {
    constructor(vertices: Iterable<UVec>);
    isCompletelyInside(_other: BoundingBox2d): boolean;
    isCompletelyOutside(other: BoundingBox2d): boolean;
}
/**
 * Represents an arbitrary inverted clipping polygon. Removes the geometry
 * inside the clipping polygon. The `outerBounds` must be larger than the
 * content to clip to work correctly.
 */
export declare class InvertedClippingPolygon extends ClippingPolygon {
    constructor(vertices: Iterable<UVec>, outerBounds: BoundingBox2d);
    isCompletelyInside(_other: BoundingBox2d): boolean;
    isCompletelyOutside(other: BoundingBox2d): boolean;
}
/** Returns the best (fastest) clipping shape for the given clipping polygon. */
export declare function findBestClippingShape(polygon: Iterable<UVec>): ClippingShape;
/**
 * Returns an inverted clipping shape that removes the geometry inside the
 * clipping polygon and beyond the outer bounds.
 */
export declare function makeInvertedClippingShape(polygon: Iterable<UVec>, outerBounds: BoundingBox2d): ClippingShape;
export {};
