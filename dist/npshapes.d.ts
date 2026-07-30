import { Matrix44, Vec2, Vec3, BoundingBox2d, type UVec } from "./math/index.js";
import { Path, type PathElement } from "./path/index.js";
export declare class NumpyShapesException extends Error {
}
export declare class EmptyShapeError extends NumpyShapesException {
}
/**
 * Represents a 2D path; the control vertices and commands are stored as flat
 * arrays. Cannot build paths from scratch (not a drop-in replacement for
 * {@link Path}). Transform/reverse/extend are done inplace.
 */
export declare class NumpyPath2d {
    protected _vertices: number[][];
    protected _commands: number[];
    constructor(path: Path | null);
    /** Returns the extents of the bounding box as tuple `[extmin, extmax]`. */
    extents(): [Vec2, Vec2];
    npVertices(): number[][];
    /** Transforms the vertices of the shape inplace. */
    transformInplace(m: Matrix44): void;
    /** Returns the shape vertices as list of {@link Vec2}. */
    vertices(): Vec2[];
    /** Returns the shape vertices as list of 2-tuples. */
    toTuples(): [number, number][];
    /** Returns the shape vertices as list of lists. */
    toList(): number[][];
    /** Returns the bounding box of all vertices. */
    bbox(): BoundingBox2d;
    get length(): number;
    /** Returns the start point as {@link Vec2}. */
    get start(): Vec2;
    /** Returns the end point as {@link Vec2}. */
    get end(): Vec2;
    controlVertices(): Vec2[];
    clone(): NumpyPath2d;
    /** Internal API. */
    commandCodes(): number[];
    commands(): IterableIterator<PathElement>;
    /** Returns a new {@link Path} instance. */
    toPath(): Path;
    static fromVertices(verticesIn: Iterable<Vec2 | Vec3>, close?: boolean): NumpyPath2d;
    /** Returns `true` if the path contains multiple sub-paths. */
    get hasSubPaths(): boolean;
    /** Returns `true` if the start point is close to the end point. */
    get isClosed(): boolean;
    /** Returns `true` if the path has any line segments. */
    get hasLines(): boolean;
    /** Returns `true` if the path has any curve segments. */
    get hasCurves(): boolean;
    /** Yields all sub-paths as Single-Path objects. */
    subPaths(): NumpyPath2d[];
    /** Returns `true` if 2D path has clockwise orientation. */
    hasClockwiseOrientation(): boolean;
    /** Reverse path orientation inplace. */
    reverse(): NumpyPath2d;
    /** Apply clockwise orientation inplace. */
    clockwise(): NumpyPath2d;
    /** Apply counter-clockwise orientation inplace. */
    counterClockwise(): NumpyPath2d;
    /** Flatten path to vertices as {@link Vec2} instances. */
    flattening(distance: number, segments?: number): IterableIterator<Vec2>;
    /**
     * Extend an existing path by appending additional paths. The paths are
     * connected by MOVE_TO commands if the end- and start point of sequential
     * paths are not coincident (multi-path).
     */
    extend(pathsIn: readonly NumpyPath2d[]): void;
    /**
     * Returns a new path of concatenated paths. The paths are connected by
     * MOVE_TO commands if the end- and start point of sequential paths are not
     * coincident (multi-path).
     */
    static concatenate(paths: readonly NumpyPath2d[]): NumpyPath2d;
}
/** Represents an array of 2D points. */
export declare class NumpyPoints2d {
    protected _vertices: number[][];
    constructor(points: Iterable<Vec2 | Vec3> | null);
    extents(): [Vec2, Vec2];
    npVertices(): number[][];
    transformInplace(m: Matrix44): void;
    vertices(): Vec2[];
    toTuples(): [number, number][];
    toList(): number[][];
    bbox(): BoundingBox2d;
    clone(): NumpyPoints2d;
    get length(): number;
}
/** Represents an array of 3D points. */
export declare class NumpyPoints3d {
    protected _vertices: number[][];
    constructor(points: Iterable<Vec2 | Vec3 | UVec> | null);
    extents(): [Vec3, Vec3];
    npVertices(): number[][];
    transformInplace(m: Matrix44): void;
    vertices(): Vec3[];
    clone(): NumpyPoints3d;
    get length(): number;
}
export declare function singlePaths(paths: Iterable<NumpyPath2d>): NumpyPath2d[];
/**
 * Returns a new list of paths, with outer paths oriented counter-clockwise and
 * holes oriented clockwise.
 */
export declare function orientPaths(paths: NumpyPath2d[]): NumpyPath2d[];
