import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
import { TTFont } from "./ttfParser.js";
export declare const UNICODE_WHITE_SQUARE = 9633;
export declare const UNICODE_REPLACEMENT_CHAR = 65533;
/** Kerning that always returns 0 (the ezdxf default). */
export declare class NoKerning {
    get(_c0: string, _c1: string): number;
}
export declare class TTFontRenderer extends Glyphs {
    font: TTFont;
    cmap: Map<number, number>;
    kerning: NoKerning;
    fontMeasurements: FontMeasurements;
    spaceWidth: number;
    private _glyphPathCache;
    private _glyphWidthCache;
    private _undefinedGid;
    constructor(font: TTFont, kerning?: boolean);
    get fontName(): string;
    private _getFontMeasurements;
    getScalingFactor(capHeight: number): number;
    private gidForChar;
    /** Returns the raw glyph path, without any scaling applied. */
    getGlyphPath(char: string): GlyphPath;
    /** Returns the raw glyph width, without any scaling applied. */
    getGlyphWidth(char: string): number;
    /** Returns the glyph paths of string `s` as a list, scaled to cap height. */
    getTextGlyphPaths(s: string, capHeight?: number, widthFactor?: number): GlyphPath[];
    /** Returns the space width for the raw (unscaled) font. */
    detectSpaceWidth(): number;
    getTextLength(s: string, capHeight?: number, widthFactor?: number): number;
}
