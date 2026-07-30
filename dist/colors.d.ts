export { float2transparency, transparency2float } from "./tools/utils.js";
/**
 * Immutable RGB color value.
 *
 * Ports upstream's `RGB` `NamedTuple`. It is iterable (yields `r`, `g`, `b`) so
 * it destructures and spreads like the original tuple.
 *
 * @remarks r, g, b are channels in range [0, 255].
 */
export declare class RGB {
    readonly r: number;
    readonly g: number;
    readonly b: number;
    constructor(r: number, g: number, b: number);
    /** Returns the color value as a tuple of floats in range [0, 1]. */
    toFloats(): [number, number, number];
    /** Returns an {@link RGB} instance from floats in range [0, 1]. */
    static fromFloats(rgb: readonly number[]): RGB;
    /** Returns the color value as hex string "#RRGGBB". */
    toHex(): string;
    /**
     * Returns an {@link RGB} instance from a hex color string; `color` is a hex
     * string "RRGGBB" with an optional leading "#", an appended alpha channel is
     * ignored.
     */
    static fromHex(color: string): RGB;
    /**
     * Returns perceived luminance for an RGB color in range [0.0, 1.0] from dark
     * to light.
     */
    get luminance(): number;
    [Symbol.iterator](): IterableIterator<number>;
}
/**
 * Immutable RGBA color value. The default alpha channel is 255 (opaque).
 *
 * Ports upstream's `RGBA` `NamedTuple`. It is iterable (yields `r`, `g`, `b`,
 * `a`) so it destructures and spreads like the original tuple.
 *
 * @remarks r, g, b, a are channels in range [0, 255]; a=0 is transparent,
 *   a=255 is opaque.
 */
export declare class RGBA {
    readonly r: number;
    readonly g: number;
    readonly b: number;
    readonly a: number;
    constructor(r: number, g: number, b: number, a?: number);
    /** Returns the color value as a tuple of floats in range [0, 1]. */
    toFloats(): [number, number, number, number];
    /**
     * Returns an {@link RGBA} instance from floats in range [0, 1]. The alpha
     * channel is optional; the default alpha channel is 255 (opaque).
     */
    static fromFloats(values: readonly number[]): RGBA;
    /** Returns the color value as hex string "#RRGGBBAA". */
    toHex(): string;
    /**
     * Returns an {@link RGBA} instance from a hex color string; `color` is a hex
     * string "RRGGBBAA" with an optional leading "#". The alpha channel is
     * optional; the default alpha channel is 255 (opaque).
     */
    static fromHex(color: string): RGBA;
    /**
     * Returns perceived luminance for an RGB color in range [0.0, 1.0] from dark
     * to light.
     */
    get luminance(): number;
    [Symbol.iterator](): IterableIterator<number>;
}
export declare const BYBLOCK = 0;
export declare const BYLAYER = 256;
export declare const BYOBJECT = 257;
export declare const RED = 1;
export declare const YELLOW = 2;
export declare const GREEN = 3;
export declare const CYAN = 4;
export declare const BLUE = 5;
export declare const MAGENTA = 6;
export declare const BLACK = 7;
export declare const WHITE = 7;
export declare const GRAY = 8;
export declare const LIGHT_GRAY = 9;
export declare const COLOR_TYPE_BY_LAYER = 192;
export declare const COLOR_TYPE_BY_BLOCK = 193;
export declare const COLOR_TYPE_RGB = 194;
export declare const COLOR_TYPE_ACI = 195;
export declare const COLOR_TYPE_WINDOW_BG = 200;
/**
 * Decode raw-color value as [type, aci | (r, g, b)], the true color value is an
 * {@link RGB} instance.
 */
export declare function decodeRawColor(value: number): [number, number | RGB];
/**
 * Decode raw-color value as [type, int], the true color value is a 24-bit int
 * value.
 */
export declare function decodeRawColorInt(value: number): [number, number];
export declare const BY_LAYER_RAW_VALUE = -1073741824;
export declare const BY_BLOCK_RAW_VALUE = -1056964608;
export declare const WINDOW_BG_RAW_VALUE = -939524096;
/**
 * Encode a true-color value or ACI color value into a raw-color value.
 *
 * @remarks PORT: upstream shifts with `<< 24`; JS bitwise `<<` truncates to
 * int32, so `COLOR_TYPE_* * 0x1000000` is used to keep Python's wide-int
 * arithmetic before the final `& 0xffffffff` / negation (which yield the same
 * signed int32 result upstream produces).
 */
export declare function encodeRawColor(value: number | RGB): number;
export declare const TRANSPARENCY_BYBLOCK = 16777216;
export declare const OPAQUE = 33554687;
export declare const TRANSPARENCY_10 = 33554661;
export declare const TRANSPARENCY_20 = 33554636;
export declare const TRANSPARENCY_30 = 33554610;
export declare const TRANSPARENCY_40 = 33554585;
export declare const TRANSPARENCY_50 = 33554559;
export declare const TRANSPARENCY_60 = 33554534;
export declare const TRANSPARENCY_70 = 33554508;
export declare const TRANSPARENCY_80 = 33554482;
export declare const TRANSPARENCY_90 = 33554457;
/** Split RGB integer `value` into an {@link RGB} instance. */
export declare function int2rgb(value: number): RGB;
/** Combined integer value from an {@link RGB} instance or (r, g, b) tuple. */
export declare function rgb2int(rgb: RGB | readonly number[]): number;
/**
 * Convert ACI into an {@link RGB} instance, based on default AutoCAD colors.
 *
 * @remarks PORT: upstream only guards `index < 1` and relies on Python list
 * `IndexError` for the upper bound; the explicit upper check reproduces that
 * IndexError (mapped to RangeError per conventions) since JS array access
 * returns `undefined`.
 */
export declare function aci2rgb(index: number): RGB;
/**
 * Returns perceived luminance for an RGB color in the range [0.0, 1.0] from
 * dark to light.
 */
export declare function luminance(color: Iterable<number>): number;
export declare const DXF_DEFAULT_COLORS: readonly number[];
export declare const DXF_DEFAULT_PAPERSPACE_COLORS: readonly number[];
