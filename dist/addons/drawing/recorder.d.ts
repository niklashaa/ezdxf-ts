import { BoundingBox2d, Matrix44, Vec2, type UVec } from "../../math/index.js";
import { NumpyPath2d, NumpyPoints2d } from "../../npshapes.js";
import { BackendInterface, type ImageData } from "./backend.js";
import { Configuration } from "./config.js";
import { BackendProperties } from "./properties.js";
import type { Color } from "./typeHints.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
export { BackendProperties };
/** A recorded drawing primitive. */
export declare abstract class DataRecord {
    propertyHash: string;
    handle: string;
    abstract bbox(): BoundingBox2d;
    abstract transformInplace(m: Matrix44): void;
    abstract deepcopy(): DataRecord;
    protected copyMetaTo(record: DataRecord): void;
}
/** n=1 point; n=2 line; n>2 filled polygon. */
export declare class PointsRecord extends DataRecord {
    points: NumpyPoints2d;
    constructor(points: NumpyPoints2d);
    bbox(): BoundingBox2d;
    transformInplace(m: Matrix44): void;
    deepcopy(): PointsRecord;
}
export declare class SolidLinesRecord extends DataRecord {
    lines: NumpyPoints2d;
    constructor(lines: NumpyPoints2d);
    bbox(): BoundingBox2d;
    transformInplace(m: Matrix44): void;
    deepcopy(): SolidLinesRecord;
}
export declare class PathRecord extends DataRecord {
    path: NumpyPath2d;
    constructor(path: NumpyPath2d);
    bbox(): BoundingBox2d;
    transformInplace(m: Matrix44): void;
    deepcopy(): PathRecord;
}
export declare class FilledPathsRecord extends DataRecord {
    paths: readonly NumpyPath2d[];
    constructor(paths: readonly NumpyPath2d[]);
    bbox(): BoundingBox2d;
    transformInplace(m: Matrix44): void;
    deepcopy(): FilledPathsRecord;
}
export declare class ImageRecord extends DataRecord {
    boundary: NumpyPoints2d;
    imageData: ImageData;
    constructor(boundary: NumpyPoints2d, imageData: ImageData);
    bbox(): BoundingBox2d;
    transformInplace(m: Matrix44): void;
    deepcopy(): ImageRecord;
}
/** Records the output of the Frontend class. */
export declare class Recorder extends BackendInterface {
    config: Configuration;
    background: Color;
    records: DataRecord[];
    properties: Map<string, BackendProperties>;
    /**
     * Returns a Player with the original recordings. Make a copy of this player
     * to protect the original recordings from being modified.
     */
    player(): Player;
    configure(config: Configuration): void;
    setBackground(color: Color): void;
    store(record: DataRecord, properties: BackendProperties): void;
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    drawPath(path: NumpyPath2d, properties: BackendProperties): void;
    drawFilledPolygon(points: NumpyPoints2d, properties: BackendProperties): void;
    drawFilledPaths(paths: Iterable<NumpyPath2d>, properties: BackendProperties): void;
    drawImage(imageData: ImageData, properties: BackendProperties): void;
    enterEntity(_entity: DXFGraphic, _properties: unknown): void;
    exitEntity(_entity: DXFGraphic): void;
    clear(): void;
    finalize(): void;
}
/** The override state for a data record during replay. */
export declare class Override {
    readonly properties: BackendProperties;
    readonly isVisible: boolean;
    constructor(properties: BackendProperties, isVisible?: boolean);
}
export type OverrideFunc = (properties: BackendProperties) => Override;
/** Plays the recordings of the Recorder backend on another backend. */
export declare class Player {
    config: Configuration;
    background: Color;
    records: DataRecord[];
    properties: Map<string, BackendProperties>;
    private _bbox;
    hasSharedRecordings: boolean;
    /** Returns a copy of the player with non-shared recordings. */
    copy(): Player;
    /** Yields all recordings as [DataRecord, BackendProperties] tuples. */
    recordings(): IterableIterator<[DataRecord, BackendProperties]>;
    /**
     * Replay the recording on another backend. The optional `override` function
     * can override the properties and visibility of data records.
     */
    replay(backend: BackendInterface, override?: OverrideFunc): void;
    /** Transforms the recordings inplace by a transformation matrix `m`. */
    transform(m: Matrix44): void;
    /** Returns the bounding box of all records. */
    bbox(): BoundingBox2d;
    updateBbox(): void;
    /** Crop recorded shapes inplace by a rectangle defined by two points. */
    cropRect(p1: UVec, p2: UVec, distance: number): void;
}
/** Crop recorded shapes by a rectangle. */
export declare function cropRecordsRect(records: DataRecord[], cropRect: BoundingBox2d, distance: number): DataRecord[];
