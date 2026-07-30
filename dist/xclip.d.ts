import { SpatialFilter } from "./entities/spatialFilter.js";
import type { DXFEntity } from "./entities/dxfentity.js";
import { Insert } from "./entities/insert.js";
import { Vec2, Matrix44, BoundingBox2d, type UVec } from "./math/index.js";
import { RoundtripXRecord } from "./entities/acadXrecRoundtrip.js";
/**
 * Stores the SPATIAL_FILTER clipping paths in original form. All boundary paths
 * are simple polygons as a sequence of {@link Vec2}.
 */
export declare class ClippingPath {
    /** Boundary polygon for regular clipping paths (outer boundary for inverted). */
    vertices: readonly Vec2[];
    /** Inner boundary for inverted clipping paths - but not always! */
    invertedClip: readonly Vec2[];
    /** Combined inner- and outer boundaries for inverted clipping paths. */
    invertedClipCompare: readonly Vec2[];
    /** `true` for inverted clipping paths. */
    isInvertedClip: boolean;
    constructor(
    /** Boundary polygon for regular clipping paths (outer boundary for inverted). */
    vertices?: readonly Vec2[], 
    /** Inner boundary for inverted clipping paths - but not always! */
    invertedClip?: readonly Vec2[], 
    /** Combined inner- and outer boundaries for inverted clipping paths. */
    invertedClipCompare?: readonly Vec2[], 
    /** `true` for inverted clipping paths. */
    isInvertedClip?: boolean);
    /** Returns the inner clipping polygon as sequence of Vec2. */
    innerPolygon(): readonly Vec2[];
    /** Returns the maximum extents as BoundingBox2d. */
    outerBounds(): BoundingBox2d;
}
/** Helper class to manage the clipping path of INSERT entities. */
export declare class XClip {
    readonly _insert: Insert;
    private _spatialFilter;
    constructor(insert: Insert);
    /**
     * Returns the underlaying SPATIAL_FILTER entity if the INSERT entity has a
     * clipping path and returns `null` otherwise.
     */
    getSpatialFilter(): SpatialFilter | null;
    getXclipFramePolicy(): number;
    /** Returns if the INSERT entity has a clipping path. */
    get hasClippingPath(): boolean;
    /** Returns `true` if block reference clipping is enabled. */
    get isClippingEnabled(): boolean;
    /** Returns `true` if clipping path is inverted. */
    get isInvertedClip(): boolean;
    /** Enable block reference clipping. */
    enableClipping(): void;
    /** Disable block reference clipping. */
    disableClipping(): void;
    /** Returns the clipping path in block coordinates (relative to block origin). */
    getBlockClippingPath(): ClippingPath;
    /**
     * Returns the clipping path in WCS coordinates (relative to the WCS origin) as
     * 2D path projected onto the xy-plane.
     */
    getWcsClippingPath(): ClippingPath;
    /**
     * Set clipping path in block coordinates (relative to block origin).
     *
     * @throws {DXFValueError} clipping path has less than two vertices
     */
    setBlockClippingPath(vertices: Iterable<UVec>): void;
    /**
     * Set clipping path in WCS coordinates (relative to WCS origin).
     *
     * @throws {DXFValueError} clipping path has less than two vertices
     * @throws Block reference transformation matrix is not invertible
     */
    setWcsClippingPath(vertices: Iterable<UVec>): void;
    /**
     * Invert clipping path. (experimental feature)
     *
     * The outer boundary is defined by the bounding box of the given `extents`
     * vertices or auto-detected if `extents` is `null`. The `extents` are BLOCK
     * coordinates. Requires an existing clipping path that cannot be inverted.
     */
    invertClippingPath(extents?: Iterable<UVec> | null, opts?: {
        ignoreAcadCompatibility?: boolean;
    }): void;
    private _detectBlockExtents;
    private _setInvertedClippingPath;
    /**
     * Delete the clipping path. The clipping path doesn't have to exist.
     *
     * This method does not discard the extension dictionary of the base entity,
     * even when it's empty.
     */
    discardClippingPath(): void;
    private _discardInvertedClip;
    /** Discard the extension dictionary of the base entity when empty. */
    cleanup(): void;
}
/**
 * Returns the underlaying SPATIAL_FILTER entity if the given `entity` has a
 * clipping path and returns `null` otherwise.
 */
export declare function getSpatialFilter(entity: DXFEntity): SpatialFilter | null;
/**
 * Creates the extension dict, the sub-dictionary ACAD_FILTER and the
 * SPATIAL_FILTER entity if not exist.
 */
export declare function newSpatialFilter(entity: DXFEntity): SpatialFilter;
export declare function newRoundtripXrecord(spatialFilter: SpatialFilter): RoundtripXRecord;
export declare function getRoundtripXrecord(spatialFilter: SpatialFilter | null): RoundtripXRecord | null;
export declare function getRoundtripVertices(xrec: RoundtripXRecord, sectionName: string, m: Matrix44): readonly Vec2[];
export declare function bboxArea(vertices: readonly Vec2[]): number;
