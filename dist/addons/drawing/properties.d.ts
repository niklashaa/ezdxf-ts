import { RGB } from "../../colors.js";
import * as acadctb from "../acadctb.js";
import { Configuration } from "./config.js";
import type { Color } from "./typeHints.js";
import { Viewport, Layer, type Textstyle } from "../../entities/index.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { InsertUnits, Measurement } from "../../enums.js";
import { makeTableKey as layerKey } from "../../lldxf/validator.js";
import * as fonts from "../../fonts/index.js";
import { type HatchPatternType } from "../../tools/pattern.js";
import type { Drawing } from "../../document.js";
import type { Layout } from "../../layouts/layout.js";
type CTB = acadctb.ColorDependentPlotStyles;
export { layerKey };
export declare const MODEL_SPACE_BG_COLOR = "#212830";
export declare const PAPER_SPACE_BG_COLOR = "#ffffff";
export declare const VIEWPORT_COLOR = "#aaaaaa";
export declare const OLE2FRAME_COLOR = "#89adba";
export declare function isDarkColor(color: Color, dark?: number): boolean;
export declare class Filling {
    static readonly SOLID = 0;
    static readonly PATTERN = 1;
    static readonly GRADIENT = 2;
    type: number;
    name: string;
    angle: number;
    gradientColor1: Color | null;
    gradientColor2: Color | null;
    gradientCentered: number;
    patternScale: number;
    pattern: HatchPatternType;
}
/**
 * An implementation-agnostic representation of DXF entity properties after
 * resolving all DXF-specific rules ("by layer", "by block", ...).
 */
export declare class Properties {
    color: string;
    pen: number;
    linetypeName: string;
    linetypePattern: readonly number[];
    linetypeScale: number;
    lineweight: number;
    isVisible: boolean;
    layer: string;
    font: fonts.FontFace | null;
    filling: Filling | null;
    units: InsertUnits;
    toString(): string;
    /** Returns color as RGB. */
    get rgb(): RGB;
    /** Returns perceived color luminance in range [0, 1] from dark to light. */
    get luminance(): number;
}
/**
 * The condensed properties handed to the backend. PORT: upstream is a
 * NamedTuple; here it is an immutable class with tuple-like helpers used by the
 * recorder (`key4`) and DXF backend (`key`).
 */
export declare class BackendProperties {
    readonly color: Color;
    readonly lineweight: number;
    readonly layer: string;
    readonly pen: number;
    readonly handle: string;
    constructor(color?: Color, lineweight?: number, layer?: string, pen?: number, handle?: string);
    /** Returns color as RGB. */
    get rgb(): RGB;
    /** Returns perceived color luminance in range [0, 1] from dark to light. */
    get luminance(): number;
    /** Stable hash key of the first 4 fields (color, lineweight, layer, pen). */
    key4(): string;
    /** Stable hash key of all 5 fields. */
    key(): string;
}
export declare class LayerProperties extends Properties {
    hasAciColor7: boolean;
    /**
     * Returns the layer color, or the given layout default foreground color `fg`
     * if the layer color is ACI color 7.
     */
    getEntityColorFromLayer(fg: Color): Color;
}
export declare class LayoutProperties {
    name: string;
    units: InsertUnits;
    private _backgroundColor;
    private _defaultColor;
    private _hasDarkBackground;
    constructor(name: string, backgroundColor: Color, foregroundColor?: Color | null, units?: InsertUnits, darkBackground?: boolean | null);
    /** Returns the default layout background color. */
    get backgroundColor(): Color;
    /** Returns the default layout foreground color. */
    get defaultColor(): Color;
    /** Returns `true` if the actual background-color is "dark". */
    get hasDarkBackground(): boolean;
    static modelspace(units?: InsertUnits): LayoutProperties;
    static fromLayout(layout: Layout, units?: number | null): LayoutProperties;
    /** Setup default layout colors. Format "#RRGGBB" or "#RRGGBBAA". */
    setColors(bg: Color, fg?: Color | null): void;
}
export type LayerPropsOverride = (layers: LayerProperties[]) => void;
/**
 * The render context for a DXF document. Resolves the properties of DXF
 * entities from the context they reside in to actual values.
 */
export declare class RenderContext {
    private _savedStates;
    linePattern: Map<string, readonly number[]>;
    currentBlockReferenceProperties: Properties | null;
    exportMode: boolean;
    overrideCtb: string | CTB;
    layers: Map<string, LayerProperties>;
    fonts: Map<string, fonts.FontFace>;
    units: InsertUnits;
    linetypeScale: number;
    measurement: Measurement;
    pdsize: number;
    pdmode: number;
    documentDir: string | null;
    private _hatchPatternCache;
    currentLayoutProperties: LayoutProperties;
    plotStyles: CTB;
    shxResolveOrder: string;
    private _layerPropertiesOverride;
    constructor(doc?: Drawing | null, opts?: {
        ctb?: string | CTB;
        exportMode?: boolean;
    });
    setLayerPropertiesOverride(func?: LayerPropsOverride | null): void;
    private _overrideLayerProperties;
    /** Set the current layout and update layout specific properties. */
    setCurrentLayout(layout: Layout, ctb?: string | CTB): void;
    /** Returns a shallow copy. */
    copy(): RenderContext;
    /**
     * Where the user has not specified a value, populate configuration fields
     * based on the DXF header values.
     */
    updateConfiguration(config: Configuration): Configuration;
    private _setupLayers;
    private _setupTextStyles;
    private _setupVpLayers;
    private static _applyLayerOverrides;
    fromViewport(vp: Viewport): RenderContext;
    /** Resolve layer properties. */
    resolveLayerProperties(layer: Layer): LayerProperties;
    /** Setup text style properties. */
    addTextStyle(textStyle: Textstyle): void;
    private _trueLayerColor;
    private _trueLayerLineweight;
    private static _loadPlotStyleTable;
    /** Returns `true` if currently inside a block reference (INSERT). */
    get insideBlockReference(): boolean;
    pushState(blockReference: Properties): void;
    popState(): void;
    /** Resolve all properties of `entity`. */
    resolveAll(entity: DXFGraphic): Properties;
    resolveUnits(): InsertUnits;
    resolveLinetypeScale(entity: DXFGraphic): number;
    /** Resolve the visibility state of `entity`. */
    resolveVisible(entity: DXFGraphic, resolvedLayer?: string): boolean;
    /** Resolve the layer of `entity` (relevant inside block references). */
    resolveLayer(entity: DXFGraphic): string;
    /** Resolve the rgb-color of `entity` as hex string "#RRGGBB" or "#RRGGBBAA". */
    resolveColor(entity: DXFGraphic, resolvedLayer?: string): Color;
    /** Resolve the aci-color of `entity` as pen number in range [1..255]. */
    resolvePen(entity: DXFGraphic, resolvedLayer?: string): number;
    /** Returns the alpha value as hex string "xx" or empty string if opaque. */
    private _entityAlphaStr;
    /** Resolve the `aci` color as hex color string "#RRGGBB". */
    resolveAciColor(aci: number, resolvedLayer: string): Color;
    private _trueEntityColor;
    private _aciToTrueColor;
    /** Resolve the linetype of `entity`. Returns [upper-case name, pattern]. */
    resolveLinetype(entity: DXFGraphic, resolvedLayer?: string): [string, readonly number[]];
    /** Resolve the lineweight of `entity` in mm. */
    resolveLineweight(entity: DXFGraphic, resolvedLayer?: string): number;
    /** Returns the default lineweight of the document. */
    defaultLineweight(): number;
    /** Resolve the text style of `entity` to a font face; null for default. */
    resolveFont(entity: DXFGraphic): fonts.FontFace | null;
    /** Resolve filling properties (SOLID, GRADIENT, PATTERN) of `entity`. */
    resolveFilling(entity: DXFGraphic): Filling | null;
}
export declare function isValidColor(color: Color): boolean;
/** Returns color in hex format "#RRGGBB". */
export declare function rgbToHex(rgb: RGB | readonly number[]): Color;
/** Returns hex string color as RGB. */
export declare function hexToRgb(hexString: Color): RGB;
/** Returns `color` including the new `alpha` channel in hex "#RRGGBBAA". */
export declare function setColorAlpha(color: Color, alpha: number): Color;
/** Set layer state of `layers` to on/off. */
export declare function setLayersState(layers: LayerProperties[], layerNames: Iterable<string>, state?: boolean): void;
