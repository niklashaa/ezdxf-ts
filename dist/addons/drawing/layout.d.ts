import { Vec2, BoundingBox2d, Matrix44 } from "../../math/index.js";
import type { Layout as DXFLayout } from "../../layouts/layout.js";
/** Page units as enum. */
export declare enum Units {
    inch = 1,
    px = 2,// no equivalent DXF unit; 1/96 inch
    pt = 3,// no equivalent DXF unit; 1/72 inch
    mm = 4,
    cm = 5
}
/** All page sizes in landscape orientation: [width, height, units]. */
export declare const PAGE_SIZES: Record<string, [number, number, Units]>;
/** Page alignment of content as enum. */
export declare enum PageAlignment {
    TOP_LEFT = 1,
    TOP_CENTER = 2,
    TOP_RIGHT = 3,
    MIDDLE_LEFT = 4,
    MIDDLE_CENTER = 5,
    MIDDLE_RIGHT = 6,
    BOTTOM_LEFT = 7,
    BOTTOM_CENTER = 8,
    BOTTOM_RIGHT = 9
}
/** Page margins definition. */
export declare class Margins {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
    constructor(top: number, right: number, bottom: number, left: number);
    /** Returns page margins with four equal margins. */
    static all(margin: number): Margins;
    /** Returns page margins with equal top-bottom and left-right margins. */
    static all2(topBottom: number, leftRight: number): Margins;
    scale(factor: number): Margins;
}
/** Page definition. */
export declare class Page {
    width: number;
    height: number;
    units: Units;
    margins: Margins;
    maxWidth: number;
    maxHeight: number;
    constructor(width: number, height: number, units?: Units, margins?: Margins, maxWidth?: number, maxHeight?: number);
    get toMmFactor(): number;
    /** Returns the page width in mm. */
    get widthInMm(): number;
    /** Returns max page width in mm. */
    get maxWidthInMm(): number;
    /** Returns the page height in mm. */
    get heightInMm(): number;
    /** Returns max page height in mm. */
    get maxHeightInMm(): number;
    /** Returns the page margins in mm. */
    get marginsInMm(): Margins;
    /** Returns `true` if the page has landscape orientation. */
    get isLandscape(): boolean;
    /** Returns `true` if the page has portrait orientation. (square is portrait) */
    get isPortrait(): boolean;
    /** Converts the page to landscape orientation. */
    toLandscape(): void;
    /** Converts the page to portrait orientation. */
    toPortrait(): void;
    /**
     * Returns the bottom-left and top-right corner of the page margins in mm.
     * The origin (0, 0) is the top-left corner if `topOrigin`, else bottom-left.
     */
    getMarginRect(topOrigin?: boolean): [Vec2, Vec2];
    /** Returns the Page based on the DXF attributes stored in the LAYOUT entity. */
    static fromDxfLayout(layout: DXFLayout): Page;
}
/** The Layout settings. */
export declare class Settings {
    contentRotation: number;
    fitPage: boolean;
    scale: number;
    pageAlignment: PageAlignment;
    cropAtMargins: boolean;
    maxStrokeWidth: number;
    minStrokeWidth: number;
    fixedStrokeWidth: number;
    outputCoordinateSpace: number;
    outputLayers: boolean;
    constructor(fields?: {
        contentRotation?: number;
        fitPage?: boolean;
        scale?: number;
        pageAlignment?: PageAlignment;
        cropAtMargins?: boolean;
        maxStrokeWidth?: number;
        minStrokeWidth?: number;
        fixedStrokeWidth?: number;
        outputCoordinateSpace?: number;
        outputLayers?: boolean;
    });
    /** Returns a shallow copy. */
    copy(): Settings;
    /** Returns the scaling factor to map page coordinates (mm) to output space. */
    pageOutputScaleFactor(page: Page): number;
}
export declare class Layout {
    flipY: number;
    renderBox: BoundingBox2d;
    constructor(renderBox: BoundingBox2d, flipY?: boolean);
    getRotation(settings: Settings): number;
    getContentSize(rotation: number): Vec2;
    getFinalPage(page: Page, settings: Settings): Page;
    getPlacementMatrix(page: Page, settings?: Settings, topOrigin?: boolean): Matrix44;
}
export declare function finalPageSize(contentSize: Vec2, page: Page, settings: Settings): Page;
export declare function limitPageSize(width: number, height: number, maxWidth: number, maxHeight: number): [number, number];
export declare function fitToPage(contentSizeMm: Vec2, page: Page): number;
/** Returns a matrix to place the bbox in the first quadrant (+x, +y). */
export declare function placementMatrix(bbox: BoundingBox2d, sx: number, sy: number, rotation: number, page: Page, outputCoordinateSpace: number, pageAlignment?: PageAlignment, topOrigin?: boolean): Matrix44;
export declare function isLeftAligned(align: PageAlignment): boolean;
export declare function isCenterAligned(align: PageAlignment): boolean;
export declare function isRightAligned(align: PageAlignment): boolean;
export declare function isTopAligned(align: PageAlignment): boolean;
export declare function isMiddleAligned(align: PageAlignment): boolean;
export declare function isBottomAligned(align: PageAlignment): boolean;
