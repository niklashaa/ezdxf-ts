import { FontMeasurements } from "./fontMeasurements.js";
import { FontFace } from "./fontFace.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
import { FontManager } from "./fontManager.js";
export { FontMeasurements } from "./fontMeasurements.js";
export { FontFace } from "./fontFace.js";
export { GlyphPath, Glyphs } from "./glyphs.js";
export { FontManager, FontNotFoundError, UnsupportedFont, } from "./fontManager.js";
/** The shared FontManager instance (upstream: module-level `font_manager`). */
export declare const fontManager: FontManager;
/**
 * Registers a font from raw binary `data` under `fileName`. Replaces upstream's
 * filesystem scanning. Supported: .ttf/.ttc/.otf, .shx/.shp, .lff.
 */
export declare function registerFont(fileName: string, data: Uint8Array): void;
export declare const SHX_FONTS: Record<string, string>;
export declare const LFF_FONTS: Record<string, string>;
export declare const TTF_TO_SHX: Record<string, string>;
export declare const DESCENDER_FACTOR = 0.333;
export declare const X_HEIGHT_FACTOR = 0.666;
export declare const MONOSPACE = "*monospace";
export declare function mapShxToTtf(fontName: string): string;
export declare function mapShxToLff(fontName: string): string;
export declare function isShxFontName(fontName: string): boolean;
export declare function mapTtfToShx(ttf: string): string | undefined;
export declare function findFontFace(fontName: string | null): FontFace;
export declare function getFontFace(fontName: string, mapShx?: boolean): FontFace;
export declare function resolveShxFontName(fontName: string, order: string): string;
export declare function resolveFontFace(fontName: string, order?: string): FontFace;
export declare function getFontMeasurements(fontName: string, mapShx?: boolean): FontMeasurements;
export declare function findBestMatch(opts?: {
    family?: string;
    style?: string;
    weight?: number;
    width?: number;
    italic?: boolean | null;
}): FontFace | null;
export declare function findFontFileName(fontFace: FontFace): string;
/** Adds font-name synonyms (macOS<->Windows). No filesystem scan in this port. */
export declare function load(): void;
export declare let SUT_FONT_MANAGER_CACHE: boolean;
/** Marks the SUT font cache as loaded (test-harness use only). */
export declare function markSutFontManagerCacheLoaded(): void;
export declare enum FontRenderType {
    OUTLINE = 1,// render glyphs as filled paths: TTF, OTF
    STROKE = 2
}
/** The `ezdxf` font abstraction for text measurement and text path rendering. */
export declare abstract class AbstractFont {
    static readonly fontRenderType: FontRenderType;
    name: string;
    readonly measurements: FontMeasurements;
    constructor(measurements: FontMeasurements);
    /** Returns the text width in drawing units for the given `text` string. */
    abstract textWidth(text: string): number;
    /** Returns the text width in drawing units, bypassing the stored cap-height. */
    abstract textWidthEx(text: string, capHeight: number, widthFactor?: number): number;
    /** Returns the width of a "space" character a.k.a. word spacing. */
    abstract spaceWidth(): number;
    /** Returns the 2D text path for the given text. */
    abstract textPath(text: string): GlyphPath;
    /** Returns the 2D text path, bypassing the stored cap-height and width. */
    abstract textPathEx(text: string, capHeight: number, widthFactor?: number): GlyphPath;
    /** Returns a list of 2D glyph paths for the given text. */
    abstract textGlyphPaths(text: string, capHeight: number, widthFactor?: number): GlyphPath[];
}
/**
 * Represents a monospaced font where each letter has the same cap-/descender
 * height and width. Exists only for generic text measurement and does not
 * render real glyphs (text paths are the enclosing rectangle).
 */
export declare class MonospaceFont extends AbstractFont {
    static readonly fontRenderType = FontRenderType.STROKE;
    name: string;
    private readonly _widthFactor;
    private readonly _spaceWidth;
    constructor(capHeight: number, widthFactor?: number, baseline?: number, descenderFactor?: number, xHeightFactor?: number);
    textWidth(text: string): number;
    textWidthEx(text: string, capHeight: number, widthFactor?: number): number;
    textPath(text: string): GlyphPath;
    textPathEx(text: string, capHeight: number, widthFactor?: number): GlyphPath;
    textGlyphPaths(text: string, capHeight: number, widthFactor?: number): GlyphPath[];
    spaceWidth(): number;
}
declare abstract class CachedFont extends AbstractFont {
    glyphCache: Glyphs;
    capHeight: number;
    widthFactor: number;
    private readonly _spaceWidth;
    protected constructor(fontName: string, cache: Glyphs, capHeight: number, widthFactor?: number);
    textWidth(text: string): number;
    textWidthEx(text: string, capHeight: number, widthFactor?: number): number;
    textPath(text: string): GlyphPath;
    textPathEx(text: string, capHeight: number, widthFactor?: number): GlyphPath;
    textGlyphPaths(text: string, capHeight: number, widthFactor?: number): GlyphPath[];
    spaceWidth(): number;
}
export declare class TrueTypeFont extends CachedFont {
    static readonly fontRenderType = FontRenderType.OUTLINE;
    constructor(fontName: string, capHeight: number, widthFactor?: number);
    static createCache(ttf: string): Glyphs;
}
export declare class ShapeFileFont extends CachedFont {
    static readonly fontRenderType = FontRenderType.STROKE;
    constructor(fontName: string, capHeight: number, widthFactor?: number);
    static createCache(fontName: string): Glyphs;
}
export declare class LibreCadFont extends CachedFont {
    static readonly fontRenderType = FontRenderType.STROKE;
    constructor(fontName: string, capHeight: number, widthFactor?: number);
    static createCache(fontName: string): Glyphs;
}
/**
 * Returns a font abstraction based on {@link AbstractFont}.
 *
 * Resolution order mirrors upstream: TTF/OTF -> TrueTypeFont, SHX/SHP ->
 * ShapeFileFont, LFF -> LibreCadFont, extension-less names via best-match. When
 * a font is not registered, falls back to {@link MonospaceFont}. The special
 * name "*monospace" always returns a {@link MonospaceFont}.
 */
export declare function makeFont(fontName: string, capHeight: number, widthFactor?: number): AbstractFont;
