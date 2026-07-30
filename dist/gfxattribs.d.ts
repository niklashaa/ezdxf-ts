import { RGB } from "./colors.js";
import type { Drawing } from "./document.js";
import type { DXFEntity } from "./entities/dxfentity.js";
export declare const DEFAULT_LAYER = "0";
export declare const DEFAULT_ACI_COLOR = 256;
export declare const DEFAULT_LINETYPE = "ByLayer";
export declare const DEFAULT_LINEWEIGHT = -1;
export declare const DEFAULT_LTSCALE = 1;
export declare const TRANSPARENCY_BYBLOCK = -1;
/** A stored true-color value: the raw value assigned (tuple or RGB). */
type RgbValue = RGB | readonly number[];
type GfxAttribsOptions = {
    layer?: string;
    color?: number;
    rgb?: RgbValue | null;
    linetype?: string;
    lineweight?: number;
    transparency?: number | null;
    ltscale?: number;
};
/**
 * Represents often used DXF attributes of graphical entities.
 *
 * Ports upstream `GfxAttribs`. Constructor arguments are keyword-only in Python
 * and are passed here as a single options object.
 */
export declare class GfxAttribs {
    private _layer;
    private _aciColor;
    private _trueColor;
    private _linetype;
    private _lineweight;
    private _transparency;
    private _ltscale;
    constructor({ layer, color, rgb, linetype, lineweight, transparency, ltscale, }?: GfxAttribsOptions);
    toString(): string;
    /** PORT: `__repr__`. */
    repr(): string;
    /** PORT: `__iter__` — yields the (name, value) pairs of {@link items}. */
    [Symbol.iterator](): IterableIterator<[string, unknown]>;
    /**
     * Returns the DXF attributes as a list of name/value pairs, including the
     * default values if `defaultValues` is ``true``. The true_color and
     * transparency attributes do not have default values, the absence of these
     * attributes is the default value.
     */
    items(defaultValues?: boolean): [string, unknown][];
    /**
     * Returns the DXF attributes as a plain object, including the default values
     * if `defaultValues` is ``true``.
     */
    asdict(defaultValues?: boolean): Record<string, unknown>;
    get layer(): string;
    set layer(name: string);
    get color(): number;
    set color(value: number);
    get rgb(): RgbValue | null;
    set rgb(value: RgbValue | null);
    get linetype(): string;
    set linetype(name: string);
    get lineweight(): number;
    set lineweight(value: number);
    get transparency(): number | null;
    set transparency(value: number | null);
    get ltscale(): number;
    set ltscale(value: number);
    /**
     * Load default DXF attributes from the HEADER section: `$CLAYER`, `$CECOLOR`,
     * `$CELTYPE`, `$CELWEIGHT`, `$CELTSCALE`.
     */
    static loadFromHeader(doc: Drawing): GfxAttribs;
    /**
     * Write DXF attributes as default values to the HEADER section: `$CLAYER`
     * (if a layer table entry exists), `$CECOLOR`, `$CELTYPE` (if a linetype table
     * entry exists), `$CELWEIGHT`, `$CELTSCALE`.
     */
    writeToHeader(doc: Drawing): void;
    /** Get the graphical attributes of an `entity` as a {@link GfxAttribs}. */
    static fromEntity(entity: DXFEntity): GfxAttribs;
    /**
     * Construct a {@link GfxAttribs} from a record of raw DXF values. Supported
     * keys: layer, color, true_color, rgb, linetype, lineweight, transparency,
     * ltscale.
     */
    static fromDict(d: Record<string, unknown>): GfxAttribs;
}
export {};
