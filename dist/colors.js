// Port of upstream/src/ezdxf/colors.py
// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
import { pyRound } from "./python.js";
// PORT: upstream `float2transparency`/`transparency2float` are defined verbatim
// in BOTH ezdxf.colors and ezdxf.tools.__init__. The tools copy is already
// ported (src/tools/utils.ts); re-export it here rather than duplicate the logic.
export { float2transparency, transparency2float } from "./tools/utils.js";
/**
 * Immutable RGB color value.
 *
 * Ports upstream's `RGB` `NamedTuple`. It is iterable (yields `r`, `g`, `b`) so
 * it destructures and spreads like the original tuple.
 *
 * @remarks r, g, b are channels in range [0, 255].
 */
export class RGB {
    r;
    g;
    b;
    constructor(r, g, b) {
        this.r = r;
        this.g = g;
        this.b = b;
    }
    /** Returns the color value as a tuple of floats in range [0, 1]. */
    toFloats() {
        return [this.r / 255, this.g / 255, this.b / 255];
    }
    /** Returns an {@link RGB} instance from floats in range [0, 1]. */
    static fromFloats(rgb) {
        const r = Math.max(Math.min(255, pyRound(rgb[0] * 255)), 0);
        const g = Math.max(Math.min(255, pyRound(rgb[1] * 255)), 0);
        const b = Math.max(Math.min(255, pyRound(rgb[2] * 255)), 0);
        return new RGB(r, g, b);
    }
    /** Returns the color value as hex string "#RRGGBB". */
    toHex() {
        return `#${hex2(this.r)}${hex2(this.g)}${hex2(this.b)}`;
    }
    /**
     * Returns an {@link RGB} instance from a hex color string; `color` is a hex
     * string "RRGGBB" with an optional leading "#", an appended alpha channel is
     * ignored.
     */
    static fromHex(color) {
        const hexString = color.replace(/^#+/, "");
        const r = parseInt(hexString.slice(0, 2), 16);
        const g = parseInt(hexString.slice(2, 4), 16);
        const b = parseInt(hexString.slice(4, 6), 16);
        return new RGB(r, g, b);
    }
    /**
     * Returns perceived luminance for an RGB color in range [0.0, 1.0] from dark
     * to light.
     */
    get luminance() {
        return luminance(this);
    }
    *[Symbol.iterator]() {
        yield this.r;
        yield this.g;
        yield this.b;
    }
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
export class RGBA {
    r;
    g;
    b;
    a;
    constructor(r, g, b, a = 255) {
        this.r = r;
        this.g = g;
        this.b = b;
        this.a = a;
    }
    /** Returns the color value as a tuple of floats in range [0, 1]. */
    toFloats() {
        return [this.r / 255, this.g / 255, this.b / 255, this.a / 255];
    }
    /**
     * Returns an {@link RGBA} instance from floats in range [0, 1]. The alpha
     * channel is optional; the default alpha channel is 255 (opaque).
     */
    static fromFloats(values) {
        const r = Math.max(Math.min(255, pyRound(values[0] * 255)), 0);
        const g = Math.max(Math.min(255, pyRound(values[1] * 255)), 0);
        const b = Math.max(Math.min(255, pyRound(values[2] * 255)), 0);
        let a = 255; // default to opaque == RGB(r, g, b)
        if (values.length > 3) {
            a = Math.max(Math.min(255, pyRound(values[3] * 255)), 0);
        }
        return new RGBA(r, g, b, a);
    }
    /** Returns the color value as hex string "#RRGGBBAA". */
    toHex() {
        return `#${hex2(this.r)}${hex2(this.g)}${hex2(this.b)}${hex2(this.a)}`;
    }
    /**
     * Returns an {@link RGBA} instance from a hex color string; `color` is a hex
     * string "RRGGBBAA" with an optional leading "#". The alpha channel is
     * optional; the default alpha channel is 255 (opaque).
     */
    static fromHex(color) {
        const hexString = color.replace(/^#+/, "");
        const r = parseInt(hexString.slice(0, 2), 16);
        const g = parseInt(hexString.slice(2, 4), 16);
        const b = parseInt(hexString.slice(4, 6), 16);
        let a = 255;
        if (hexString.length > 6) {
            a = parseInt(hexString.slice(6, 8), 16);
        }
        return new RGBA(r, g, b, a);
    }
    /**
     * Returns perceived luminance for an RGB color in range [0.0, 1.0] from dark
     * to light.
     */
    get luminance() {
        return luminance(this);
    }
    *[Symbol.iterator]() {
        yield this.r;
        yield this.g;
        yield this.b;
        yield this.a;
    }
}
/** Lowercase 2-digit hex, matching Python's `f"{value:02x}"`. */
function hex2(value) {
    return value.toString(16).padStart(2, "0");
}
export const BYBLOCK = 0;
export const BYLAYER = 256;
export const BYOBJECT = 257;
export const RED = 1;
export const YELLOW = 2;
export const GREEN = 3;
export const CYAN = 4;
export const BLUE = 5;
export const MAGENTA = 6;
export const BLACK = 7;
export const WHITE = 7;
export const GRAY = 8;
export const LIGHT_GRAY = 9;
// Flags for raw color int values:
// Take color from layer, ignore other bytes.
export const COLOR_TYPE_BY_LAYER = 0xc0;
// Take color from insertion, ignore other bytes
export const COLOR_TYPE_BY_BLOCK = 0xc1;
// RGB value, other bytes are R,G,B.
export const COLOR_TYPE_RGB = 0xc2;
// ACI, AutoCAD color index, other bytes are 0,0,index ???
export const COLOR_TYPE_ACI = 0xc3;
// Found in MLEADER text background color (group code 91) = -939524096
// guess: use window background color
export const COLOR_TYPE_WINDOW_BG = 0xc8;
/**
 * Decode raw-color value as [type, aci | (r, g, b)], the true color value is an
 * {@link RGB} instance.
 */
export function decodeRawColor(value) {
    const data = decodeRawColorInt(value);
    if (data[0] === COLOR_TYPE_RGB) {
        return [COLOR_TYPE_RGB, int2rgb(data[1])];
    }
    return data;
}
/**
 * Decode raw-color value as [type, int], the true color value is a 24-bit int
 * value.
 */
export function decodeRawColorInt(value) {
    const flags = (value >> 24) & 0xff;
    if (flags === COLOR_TYPE_BY_BLOCK) {
        return [COLOR_TYPE_BY_BLOCK, BYBLOCK];
    }
    else if (flags === COLOR_TYPE_BY_LAYER) {
        return [COLOR_TYPE_BY_LAYER, BYLAYER];
    }
    else if (flags === COLOR_TYPE_ACI) {
        return [COLOR_TYPE_ACI, value & 0xff];
    }
    else if (flags === COLOR_TYPE_RGB) {
        return [COLOR_TYPE_RGB, value & 0xffffff];
    }
    else if (flags === COLOR_TYPE_WINDOW_BG) {
        return [COLOR_TYPE_WINDOW_BG, 0];
    }
    else {
        // ValueError -> native Error
        throw new Error(`Unknown color type: 0x${flags.toString(16).padStart(2, "0")}`);
    }
}
export const BY_LAYER_RAW_VALUE = -1073741824; // -(-(0xc0 << 24) & 0xffffffff)
export const BY_BLOCK_RAW_VALUE = -1056964608; // -(-(0xc1 << 24) & 0xffffffff)
export const WINDOW_BG_RAW_VALUE = -939524096;
/**
 * Encode a true-color value or ACI color value into a raw-color value.
 *
 * @remarks PORT: upstream shifts with `<< 24`; JS bitwise `<<` truncates to
 * int32, so `COLOR_TYPE_* * 0x1000000` is used to keep Python's wide-int
 * arithmetic before the final `& 0xffffffff` / negation (which yield the same
 * signed int32 result upstream produces).
 */
export function encodeRawColor(value) {
    if (typeof value === "number") {
        if (value === BYBLOCK) {
            return BY_BLOCK_RAW_VALUE;
        }
        else if (value === BYLAYER) {
            return BY_LAYER_RAW_VALUE;
        }
        else if (0 < value && value < 256) {
            return -(-(COLOR_TYPE_ACI * 0x1000000) & 0xffffffff) | value;
        }
        else {
            // BYOBJECT (257) -> resolve to object color; ValueError -> native Error
            throw new Error(`Invalid color index: ${value}`);
        }
    }
    else {
        return -(-(COLOR_TYPE_RGB * 0x1000000 + rgb2int(value)) & 0xffffffff);
    }
}
export const TRANSPARENCY_BYBLOCK = 0x1000000;
export const OPAQUE = 0x20000ff;
export const TRANSPARENCY_10 = 0x20000e5;
export const TRANSPARENCY_20 = 0x20000cc;
export const TRANSPARENCY_30 = 0x20000b2;
export const TRANSPARENCY_40 = 0x2000099;
export const TRANSPARENCY_50 = 0x200007f;
export const TRANSPARENCY_60 = 0x2000066;
export const TRANSPARENCY_70 = 0x200004c;
export const TRANSPARENCY_80 = 0x2000032;
export const TRANSPARENCY_90 = 0x2000019;
/** Split RGB integer `value` into an {@link RGB} instance. */
export function int2rgb(value) {
    return new RGB((value >> 16) & 0xff, // red
    (value >> 8) & 0xff, // green
    value & 0xff);
}
/** Combined integer value from an {@link RGB} instance or (r, g, b) tuple. */
export function rgb2int(rgb) {
    const [r, g, b] = rgb;
    return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}
/**
 * Convert ACI into an {@link RGB} instance, based on default AutoCAD colors.
 *
 * @remarks PORT: upstream only guards `index < 1` and relies on Python list
 * `IndexError` for the upper bound; the explicit upper check reproduces that
 * IndexError (mapped to RangeError per conventions) since JS array access
 * returns `undefined`.
 */
export function aci2rgb(index) {
    if (index < 1 || index >= DXF_DEFAULT_COLORS.length) {
        throw new RangeError(String(index)); // IndexError
    }
    return int2rgb(DXF_DEFAULT_COLORS[index]);
}
/**
 * Returns perceived luminance for an RGB color in the range [0.0, 1.0] from
 * dark to light.
 */
export function luminance(color) {
    const [r0, g0, b0] = color;
    const r = r0 / 255;
    const g = g0 / 255;
    const b = b0 / 255;
    return pyRound(Math.sqrt(0.299 * r * r + 0.587 * g * g + 0.114 * b * b), 3);
}
// color codes are 1-indexed so an additional entry was put in the 0th position
// different plot styles may choose different colors for the same code
// from ftp://ftp.ecn.purdue.edu/jshan/86/help/html/import_export/dxf_colortable.htm
// alternative color tables can be found at:
//  - https://www.temblast.com/songview/color3.htm
//  - https://gohtx.com/acadcolors.php
// modelspace color palette for AutoCAD 2020
//  - DXF_DEFAULT_COLORS values change depending on Uniform background
//    color setting in options, these values correspond the default
//    2D model space Uniform background RGB color for AutoCAD 2020: 33,40,48
export const DXF_DEFAULT_COLORS = [
    0x000000, 0xff0000, 0xffff00, 0x00ff00, 0x00ffff, 0x0000ff, 0xff00ff, 0xffffff, 0x808080, 0xc0c0c0,
    0xff0000, 0xff7f7f, 0xa50000, 0xa55252, 0x7f0000, 0x7f3f3f, 0x4c0000, 0x4c2626, 0x260000, 0x261313,
    0xff3f00, 0xff9f7f, 0xa52900, 0xa56752, 0x7f1f00, 0x7f4f3f, 0x4c1300, 0x4c2f26, 0x260900, 0x261713,
    0xff7f00, 0xffbf7f, 0xa55200, 0xa57c52, 0x7f3f00, 0x7f5f3f, 0x4c2600, 0x4c3926, 0x261300, 0x261c13,
    0xffbf00, 0xffdf7f, 0xa57c00, 0xa59152, 0x7f5f00, 0x7f6f3f, 0x4c3900, 0x4c4226, 0x261c00, 0x262113,
    0xffff00, 0xffff7f, 0xa5a500, 0xa5a552, 0x7f7f00, 0x7f7f3f, 0x4c4c00, 0x4c4c26, 0x262600, 0x262613,
    0xbfff00, 0xdfff7f, 0x7ca500, 0x91a552, 0x5f7f00, 0x6f7f3f, 0x394c00, 0x424c26, 0x1c2600, 0x212613,
    0x7fff00, 0xbfff7f, 0x52a500, 0x7ca552, 0x3f7f00, 0x5f7f3f, 0x264c00, 0x394c26, 0x132600, 0x1c2613,
    0x3fff00, 0x9fff7f, 0x29a500, 0x67a552, 0x1f7f00, 0x4f7f3f, 0x134c00, 0x2f4c26, 0x092600, 0x172613,
    0x00ff00, 0x7fff7f, 0x00a500, 0x52a552, 0x007f00, 0x3f7f3f, 0x004c00, 0x264c26, 0x002600, 0x132613,
    0x00ff3f, 0x7fff9f, 0x00a529, 0x52a567, 0x007f1f, 0x3f7f4f, 0x004c13, 0x264c2f, 0x002609, 0x135817,
    0x00ff7f, 0x7fffbf, 0x00a552, 0x52a57c, 0x007f3f, 0x3f7f5f, 0x004c26, 0x264c39, 0x002613, 0x13581c,
    0x00ffbf, 0x7fffdf, 0x00a57c, 0x52a591, 0x007f5f, 0x3f7f6f, 0x004c39, 0x264c42, 0x00261c, 0x135858,
    0x00ffff, 0x7fffff, 0x00a5a5, 0x52a5a5, 0x007f7f, 0x3f7f7f, 0x004c4c, 0x264c4c, 0x002626, 0x135858,
    0x00bfff, 0x7fdfff, 0x007ca5, 0x5291a5, 0x005f7f, 0x3f6f7f, 0x00394c, 0x26427e, 0x001c26, 0x135858,
    0x007fff, 0x7fbfff, 0x0052a5, 0x527ca5, 0x003f7f, 0x3f5f7f, 0x00264c, 0x26397e, 0x001326, 0x131c58,
    0x003fff, 0x7f9fff, 0x0029a5, 0x5267a5, 0x001f7f, 0x3f4f7f, 0x00134c, 0x262f7e, 0x000926, 0x131758,
    0x0000ff, 0x7f7fff, 0x0000a5, 0x5252a5, 0x00007f, 0x3f3f7f, 0x00004c, 0x26267e, 0x000026, 0x131358,
    0x3f00ff, 0x9f7fff, 0x2900a5, 0x6752a5, 0x1f007f, 0x4f3f7f, 0x13004c, 0x2f267e, 0x090026, 0x171358,
    0x7f00ff, 0xbf7fff, 0x5200a5, 0x7c52a5, 0x3f007f, 0x5f3f7f, 0x26004c, 0x39267e, 0x130026, 0x1c1358,
    0xbf00ff, 0xdf7fff, 0x7c00a5, 0x9152a5, 0x5f007f, 0x6f3f7f, 0x39004c, 0x42264c, 0x1c0026, 0x581358,
    0xff00ff, 0xff7fff, 0xa500a5, 0xa552a5, 0x7f007f, 0x7f3f7f, 0x4c004c, 0x4c264c, 0x260026, 0x581358,
    0xff00bf, 0xff7fdf, 0xa5007c, 0xa55291, 0x7f005f, 0x7f3f6f, 0x4c0039, 0x4c2642, 0x26001c, 0x581358,
    0xff007f, 0xff7fbf, 0xa50052, 0xa5527c, 0x7f003f, 0x7f3f5f, 0x4c0026, 0x4c2639, 0x260013, 0x58131c,
    0xff003f, 0xff7f9f, 0xa50029, 0xa55267, 0x7f001f, 0x7f3f4f, 0x4c0013, 0x4c262f, 0x260009, 0x581317,
    0x000000, 0x656565, 0x666666, 0x999999, 0xcccccc, 0xffffff,
];
// paperspace color palette for AutoCAD 2020
//  - DXF_DEFAULT_PAPERSPACE_COLORS values change depending on Uniform background
//    color setting in options, these values correspond the default
//    Sheet/layout Uniform background color for AutoCAD 2020: White (RGB 255,255,255)
export const DXF_DEFAULT_PAPERSPACE_COLORS = [
    0x000000, 0xff0000, 0xffff00, 0x00ff00, 0x00ffff, 0x0000ff, 0xff00ff, 0x000000, 0x808080, 0xc0c0c0,
    0xff0000, 0xff7f7f, 0xa50000, 0xa55252, 0x7f0000, 0x7f3f3f, 0x4c0000, 0x4c2626, 0x260000, 0x261313,
    0xff3f00, 0xff9f7f, 0xa52900, 0xa56752, 0x7f1f00, 0x7f4f3f, 0x4c1300, 0x4c2f26, 0x260900, 0x261713,
    0xff7f00, 0xffbf7f, 0xa55200, 0xa57c52, 0x7f3f00, 0x7f5f3f, 0x4c2600, 0x4c3926, 0x261300, 0x261c13,
    0xffbf00, 0xffdf7f, 0xa57c00, 0xa59152, 0x7f5f00, 0x7f6f3f, 0x4c3900, 0x4c4226, 0x261c00, 0x262113,
    0xffff00, 0xffff7f, 0xa5a500, 0xa5a552, 0x7f7f00, 0x7f7f3f, 0x4c4c00, 0x4c4c26, 0x262600, 0x262613,
    0xbfff00, 0xdfff7f, 0x7ca500, 0x91a552, 0x5f7f00, 0x6f7f3f, 0x394c00, 0x424c26, 0x1c2600, 0x212613,
    0x7fff00, 0xbfff7f, 0x52a500, 0x7ca552, 0x3f7f00, 0x5f7f3f, 0x264c00, 0x394c26, 0x132600, 0x1c2613,
    0x3fff00, 0x9fff7f, 0x29a500, 0x67a552, 0x1f7f00, 0x4f7f3f, 0x134c00, 0x2f4c26, 0x092600, 0x172613,
    0x00ff00, 0x7fff7f, 0x00a500, 0x52a552, 0x007f00, 0x3f7f3f, 0x004c00, 0x264c26, 0x002600, 0x132613,
    0x00ff3f, 0x7fff9f, 0x00a529, 0x52a567, 0x007f1f, 0x3f7f4f, 0x004c13, 0x264c2f, 0x002609, 0x132617,
    0x00ff7f, 0x7fffbf, 0x00a552, 0x52a57c, 0x007f3f, 0x3f7f5f, 0x004c26, 0x264c39, 0x002613, 0x13261c,
    0x00ffbf, 0x7fffdf, 0x00a57c, 0x52a591, 0x007f5f, 0x3f7f6f, 0x004c39, 0x264c42, 0x00261c, 0x132621,
    0x00ffff, 0x7fffff, 0x00a5a5, 0x52a5a5, 0x007f7f, 0x3f7f7f, 0x004c4c, 0x264c4c, 0x002626, 0x132626,
    0x00bfff, 0x7fdfff, 0x007ca5, 0x5291a5, 0x005f7f, 0x3f6f7f, 0x00394c, 0x26424c, 0x001c26, 0x132126,
    0x007fff, 0x7fbfff, 0x0052a5, 0x527ca5, 0x003f7f, 0x3f5f7f, 0x00264c, 0x26394c, 0x001326, 0x131c26,
    0x003fff, 0x7f9fff, 0x0029a5, 0x5267a5, 0x001f7f, 0x3f4f7f, 0x00134c, 0x262f4c, 0x000926, 0x131726,
    0x0000ff, 0x7f7fff, 0x0000a5, 0x5252a5, 0x00007f, 0x3f3f7f, 0x00004c, 0x26264c, 0x000026, 0x131326,
    0x3f00ff, 0x9f7fff, 0x2900a5, 0x6752a5, 0x1f007f, 0x4f3f7f, 0x13004c, 0x2f264c, 0x090026, 0x171326,
    0x7f00ff, 0xbf7fff, 0x5200a5, 0x7c52a5, 0x3f007f, 0x5f3f7f, 0x26004c, 0x39264c, 0x130026, 0x1c1326,
    0xbf00ff, 0xdf7fff, 0x7c00a5, 0x9152a5, 0x5f007f, 0x6f3f7f, 0x39004c, 0x42264c, 0x1c0026, 0x211326,
    0xff00ff, 0xff7fff, 0xa500a5, 0xa552a5, 0x7f007f, 0x7f3f7f, 0x4c004c, 0x4c264c, 0x260026, 0x261326,
    0xff00bf, 0xff7fdf, 0xa5007c, 0xa55291, 0x7f005f, 0x7f3f6f, 0x4c0039, 0x4c2642, 0x26001c, 0x261321,
    0xff007f, 0xff7fbf, 0xa50052, 0xa5527c, 0x7f003f, 0x7f3f5f, 0x4c0026, 0x4c2639, 0x260013, 0x26131c,
    0xff003f, 0xff7f9f, 0xa50029, 0xa55267, 0x7f001f, 0x7f3f4f, 0x4c0013, 0x4c262f, 0x260009, 0x261317,
    0x000000, 0x2d2d2d, 0x5b5b5b, 0x898989, 0xb7b7b7, 0xb3b3b3,
];
