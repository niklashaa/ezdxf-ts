import { Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { BaseLayout } from "./base.js";
import type { DrawingLike } from "../graphicsfactory.js";
import type { DXFLayout, DXFGraphic } from "../entities/index.js";
import type { DXFNamespace } from "../entities/index.js";
type ViewportLike = DXFGraphic & {
    dxf: {
        id: number;
        status?: number;
        [k: string]: unknown;
    };
};
type GeoDataLike = unknown;
export declare function getBlockEntitySpace(doc: DrawingLike, blockRecordHandle: string): import("../entitydb.js").EntitySpace;
/**
 * Layout representation - base class for `Modelspace` and `Paperspace`.
 *
 * Every layout consist of a LAYOUT entity in the OBJECTS section, an associated
 * BLOCK in the BLOCKS section and a BLOCK_RECORD_TABLE entry.
 */
export declare class Layout extends BaseLayout {
    static readonly PLOT_VIEWPORT_BORDERS = 1;
    static readonly SHOW_PLOT_STYLES = 2;
    static readonly PLOT_CENTERED = 4;
    static readonly PLOT_HIDDEN = 8;
    static readonly USE_STANDARD_SCALE = 16;
    static readonly PLOT_PLOTSTYLES = 32;
    static readonly SCALE_LINEWEIGHTS = 64;
    static readonly PRINT_LINEWEIGHTS = 128;
    static readonly DRAW_VIEWPORTS_FIRST = 512;
    static readonly MODEL_TYPE = 1024;
    static readonly UPDATE_PAPER = 2048;
    static readonly ZOOM_TO_PAPER_ON_UPDATE = 4096;
    static readonly INITIALIZING = 8192;
    static readonly PREV_PLOT_INIT = 16384;
    dxfLayout: DXFLayout;
    constructor(layout: DXFLayout, doc: DrawingLike);
    /**
     * Returns the required structures for a new layout: a `BlockLayout` with
     * BLOCK_RECORD, BLOCK and ENDBLK entities plus a LAYOUT entity in the objects
     * section. (internal API)
     */
    static new(name: string, blockName: string, doc: DrawingLike, dxfattribs?: Record<string, unknown>): Layout;
    /** Loading interface. (internal API) */
    static load(layout: DXFLayout, doc: DrawingLike): Layout;
    /** Layout name as shown in tabs of CAD applications. */
    get name(): string;
    /**
     * Returns the DXF name space attribute of the associated `DXFLayout` object.
     *
     * This enables direct access to the underlying LAYOUT entity, e.g.
     * `layout.dxf.layout_flags`.
     */
    get dxf(): DXFNamespace;
    /** Returns the name of the associated BLOCK_RECORD as string. */
    get blockRecordName(): string;
    /**
     * Set `owner` and `paperspace` attributes of entities hosted by this layout
     * to correct values.
     */
    _repairOwnerTags(): void;
    /**
     * PORT: `__contains__`. Returns `true` if `entity` (a `DXFGraphic` object or
     * a handle hex string) is stored in this layout.
     */
    has(entity: DXFGraphic | string): boolean;
    /**
     * Delete all entities and the layout itself from entity database and all
     * linked structures. (internal API)
     */
    destroy(): void;
    get plotLayoutFlags(): number;
    /** Reset extents to given values or the AutoCAD default values. */
    resetExtents(extmin?: UVec, extmax?: UVec): void;
    /** Reset limits to given values or the AutoCAD default values. */
    resetLimits(limmin?: UVec | null, limmax?: UVec | null): void;
    /** Set the plot type. */
    setPlotType(value?: number): void;
    /** Set plot style file of type `.ctb`. */
    setPlotStyle(name?: string, show?: boolean): void;
    getPlotStyleFilename(): string;
    /** Set plot window size in (scaled) paper space units. */
    setPlotWindow(lowerLeft?: readonly [number, number], upperRight?: readonly [number, number]): void;
    getPlotUnitScaleFactor(): number;
    plotViewportBorders(state?: boolean): void;
    showPlotStyles(state?: boolean): void;
    plotCentered(state?: boolean): void;
    plotHidden(state?: boolean): void;
    useStandardScale(state?: boolean): void;
    usePlotStyles(state?: boolean): void;
    scaleLineweights(state?: boolean): void;
    printLineweights(state?: boolean): void;
    drawViewportsFirst(state?: boolean): void;
    modelType(state?: boolean): void;
    updatePaper(state?: boolean): void;
    zoomToPaperOnUpdate(state?: boolean): void;
    plotFlagsInitializing(state?: boolean): void;
    prevPlotInit(state?: boolean): void;
    setPlotFlags(flag: number, state?: boolean): void;
}
/**
 * `Modelspace` - not deletable, all entities of this layout are stored in the
 * ENTITIES section of the DXF file, the associated "*Model_Space" block is
 * empty, block name is fixed as "*Model_Space", the name is fixed as "Model".
 */
export declare class Modelspace extends Layout {
    /** Name of modelspace is fixed as "Model". */
    get name(): string;
    /**
     * Creates a new `GeoData` entity and replaces existing ones.
     *
     * PORT: reaches `objects.addGeodata` (phase-5 stub).
     */
    newGeodata(dxfattribs?: Record<string, unknown>): GeoDataLike;
    /**
     * Returns the `GeoData` entity associated to the modelspace or `null`.
     */
    getGeodata(): GeoDataLike;
}
/**
 * `Paperspace` layout. See upstream for the active/inactive layout distinction.
 */
export declare class Paperspace extends Layout {
    /**
     * Rename layout to `name`, changes the name displayed in tabs by CAD
     * applications, not the internal BLOCK name. (internal API)
     */
    rename(name: string): void;
    /** Get all VIEWPORT entities defined in this paperspace layout. */
    viewports(): ViewportLike[];
    /**
     * Returns the main viewport of this paper space layout, or `null` if no main
     * viewport exists.
     */
    mainViewport(): ViewportLike | null;
    /**
     * Add a new `Viewport` entity.
     *
     * Viewport `status`:
     *
     *   - -1 is on, but is fully off-screen, or is one of the viewports that is
     *     not active because the $MAXACTVP count is currently being exceeded.
     *   - 0 is off
     *   - any value>0 is on and active. The value indicates the order of
     *     stacking for the viewports, where 1 is the "active viewport", 2 is the
     *     next, ...
     */
    addViewport(center: UVec, size: readonly [number, number], viewCenterPoint: UVec, viewHeight: number, status?: number, dxfattribs?: Record<string, unknown>): ViewportLike;
    getNextViewportId(): number;
    /** Delete all existing viewports, and create a new main viewport. */
    resetViewports(): void;
    /**
     * Reset the main viewport of this paper space layout to the given values, or
     * reset them to the default values, deduced from the paper settings. Creates
     * a new main viewport if none exist.
     *
     * Ezdxf does not create a main viewport by default, because CAD applications
     * don't require one.
     *
     * @param center center of the viewport in paper space units
     * @param size viewport size as (width, height) tuple in paper space units
     */
    resetMainViewport(center?: UVec | null, size?: readonly [number, number] | null): ViewportLike;
    defaultViewportConfig(): [
        [
            number,
            number
        ],
        [
            number,
            number
        ]
    ];
    /** Add a new main viewport. */
    addNewMainViewport(): ViewportLike;
    setCurrentViewportHandle(handle: string): void;
    /**
     * Setup plot settings and paper size and reset viewports. All parameters in
     * given `units` (mm or inch). Reset paper limits, extents and viewports.
     */
    pageSetup(opts?: {
        size?: readonly [number, number];
        margins?: readonly [number, number, number, number];
        units?: string;
        offset?: readonly [number, number];
        rotation?: number;
        scale?: number | readonly [number, number];
        name?: string;
        device?: string;
    }): void;
    /**
     * Set paper limits to default values, all values in paperspace units but
     * without plot scale (?).
     */
    resetPaperLimits(): void;
    /**
     * Returns paper limits in plot paper units, relative to the plot origin.
     */
    getPaperLimits(): [Vec2, Vec2];
    pageSetupR12(opts?: {
        size?: readonly [number, number];
        margins?: readonly [number, number, number, number];
        units?: string;
        offset?: readonly [number, number];
        rotation?: number;
        scale?: number | readonly [number, number];
    }): void;
    /** Returns paper limits in plot paper units (DXF R12). */
    getPaperLimitsR12(): [Vec2, Vec2];
}
export {};
