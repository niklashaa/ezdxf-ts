import { NumpyPath2d, NumpyPoints2d } from "../../npshapes.js";
import { Vec2, Path, BoundingBox2d, Matrix44 } from "./deps.js";
import { Properties } from "./properties.js";
/** Abstract base class for implementing a low level output backend. */
export declare abstract class Backend {
    /**
     * Draws a polyline from a sequence `points`. The input coordinates are page
     * coordinates in plot units. The `points` sequence can contain 0 or more
     * points!
     */
    abstract drawPolyline(properties: Properties, points: readonly Vec2[]): void;
    /**
     * Draws filled or outline paths from the sequence of `paths`. The input
     * coordinates are page coordinates in plot units. Draws outline paths if
     * `filled` is false and filled paths otherwise.
     */
    abstract drawPaths(properties: Properties, paths: readonly Path[], filled: boolean): void;
}
export declare enum RecordType {
    POLYLINE = 1,
    FILLED_PATHS = 2,
    OUTLINE_PATHS = 3
}
export declare class DataRecord {
    readonly type: RecordType;
    readonly propertyHash: string;
    data: NumpyPoints2d | NumpyPath2d[];
    constructor(type: RecordType, propertyHash: string, data: NumpyPoints2d | NumpyPath2d[]);
}
/** The `Recorder` class records the output of the `Plotter` class. */
export declare class Recorder extends Backend {
    private _records;
    private _properties;
    private _pens;
    /**
     * Returns a `Player` instance with the original recordings. Make a copy of
     * this player to protect the original recordings from being modified.
     */
    player(): Player;
    drawPolyline(properties: Properties, points: readonly Vec2[]): void;
    drawPaths(properties: Properties, paths: readonly Path[], filled: boolean): void;
    store(recordType: RecordType, properties: Properties, args: NumpyPoints2d | NumpyPath2d[]): void;
}
/**
 * This class replays the recordings of the `Recorder` class on another backend.
 * The class can modify the recorded output.
 */
export declare class Player {
    private _records;
    private _properties;
    private _bbox;
    constructor(records: DataRecord[], properties: Map<string, Properties>);
    /** Returns a new `Player` instance with a copy of recordings. */
    copy(): Player;
    /** Yields all recordings as `[RecordType, Properties, Data]` tuples. */
    recordings(): IterableIterator<[
        RecordType,
        Properties,
        NumpyPoints2d | NumpyPath2d[]
    ]>;
    /** Returns the bounding box of all recorded polylines and polygons. */
    bbox(): BoundingBox2d;
    updateBbox(): void;
    /** Replay the recording on another backend. */
    replay(backend: Backend): void;
    /** Transforms the recordings by a transformation matrix `m`. */
    transform(m: Matrix44): void;
    /**
     * Sort filled paths by descending luminance (from light to dark).
     *
     * This also changes the plot order in the way that all filled paths are
     * plotted before polylines and outline paths.
     */
    sortFilledPaths(): void;
}
/**
 * Returns a matrix to place the bbox in the first quadrant of the coordinate
 * system (+x, +y).
 */
export declare function placementMatrix(bbox: BoundingBox2d, sx?: number, sy?: number, rotation?: number): Matrix44;
