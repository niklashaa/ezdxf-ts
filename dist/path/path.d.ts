import { Vec3, Matrix44, BoundingBox, OCS } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { Command, type PathElement } from "./commands.js";
export declare const MAX_DISTANCE = 0.01;
export declare const MIN_SEGMENTS = 4;
export declare const G1_TOL = 0.0001;
export declare class Path {
    private _vertices;
    private _startIndex;
    private _commands;
    private _hasSubPaths;
    private _userData;
    constructor(start?: UVec);
    /** Create path instances from a list of vertices and a list of commands. */
    static fromVerticesAndCommands(vertices: Vec3[], commandCodes: Command[], userData?: unknown): Path;
    /** Returns a new transformed path. */
    transform(m: Matrix44): Path;
    /** Returns the bounding box of all control vertices. */
    bbox(): BoundingBox;
    /** Returns count of path elements. */
    get length(): number;
    /** Returns the path element at given index, slicing is not supported. */
    at(item: number): PathElement;
    [Symbol.iterator](): IterableIterator<PathElement>;
    /** Returns all path elements as list. */
    commands(): PathElement[];
    /** Returns a new copy of Path with shared immutable data. */
    clone(): Path;
    private _copyProperties;
    /**
     * Attach arbitrary user data to a Path object. The user data is copied by
     * reference, no deep copy is applied.
     */
    get userData(): unknown;
    set userData(data: unknown);
    /** Path start point, resetting the start point of an empty path is possible. */
    get start(): Vec3;
    set start(location: UVec);
    /** Path end point. */
    get end(): Vec3;
    /** Returns all path control vertices in consecutive order. */
    controlVertices(): Vec3[];
    /** Internal API. */
    commandCodes(): Command[];
    /** Returns true if the start point is close to the end point. */
    get isClosed(): boolean;
    /** Returns true if the path has any line segments. */
    get hasLines(): boolean;
    /** Returns true if the path has any curve segments. */
    get hasCurves(): boolean;
    /** Returns true if the path is a Multi-Path object with multiple sub-paths. */
    get hasSubPaths(): boolean;
    /**
     * Returns true if 2D path has clockwise orientation, ignores z-axis of all
     * control vertices.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    hasClockwiseOrientation(): boolean;
    /** Append a single path element. */
    appendPathElement(cmd: PathElement): void;
    /** Add a line from actual path end point to `location`. */
    lineTo(location: UVec): void;
    /**
     * Start a new sub-path at `location`. This creates a gap between the current
     * end-point and the start-point of the new sub-path. This converts the
     * instance into a Multi-Path object.
     *
     * If the move_to command is the first command, the start point of the path
     * will be reset to `location`.
     */
    moveTo(location: UVec): void;
    /**
     * Add a quadratic Bézier-curve from actual path end point to `location`,
     * `ctrl` is the control point for the quadratic Bézier-curve.
     */
    curve3To(location: UVec, ctrl: UVec): void;
    /**
     * Add a cubic Bézier-curve from actual path end point to `location`, `ctrl1`
     * and `ctrl2` are the control points for the cubic Bézier-curve.
     */
    curve4To(location: UVec, ctrl1: UVec, ctrl2: UVec): void;
    /** Close path by adding a line segment from the end point to the start point. */
    close(): void;
    /**
     * Close last sub-path by adding a line segment from the end point to the
     * start point of the last sub-path. Behaves like close() for Single-Path
     * instances.
     */
    closeSubPath(): void;
    private _startOfLastSubPath;
    /** Returns a new Path with reversed commands and control vertices. */
    reversed(): Path;
    /**
     * Returns new Path in clockwise orientation.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    clockwise(): Path;
    /**
     * Returns new Path in counter-clockwise orientation.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    counterClockwise(): Path;
    /**
     * Approximate path by vertices, `segments` is the count of approximation
     * segments for each Bézier curve.
     *
     * Does not yield any vertices for empty paths, where only a start point is
     * present!
     */
    approximate(segments?: number): IterableIterator<Vec3>;
    /**
     * Approximate path by vertices and use adaptive recursive flattening to
     * approximate Bézier curves. The argument `segments` is the minimum count of
     * approximation segments for each curve.
     *
     * Does not yield any vertices for empty paths, where only a start point is
     * present!
     */
    flattening(distance: number, segments?: number): IterableIterator<Vec3>;
    private _approximate;
    /** Transform path from given `ocs` to WCS coordinates inplace. */
    toWcs(ocs: OCS, elevation: number): void;
    /** Yield all sub-paths as Single-Path objects. */
    subPaths(): IterableIterator<Path>;
    /**
     * Extend the path by another path. The source path is automatically a
     * Multi-Path object. Ignores paths without any commands (empty paths).
     */
    extendMultiPath(path: Path): void;
    /**
     * Append another path to this path. Adds a line_to(path.start) if the end of
     * this path != the start of appended path.
     */
    appendPath(path: Path): void;
}
export declare function makeVertexIndex(commandCodes: Iterable<Command>): number[];
