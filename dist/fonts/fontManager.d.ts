import { FontFace } from "./fontFace.js";
import { TTFont } from "./ttfParser.js";
import * as shapefile from "./shapefile.js";
import * as lff from "./lff.js";
export declare const SUPPORTED_TTF_TYPES: Set<string>;
export declare const SUPPORTED_SHAPE_FILES: Set<string>;
export declare const NO_FONT_FACE: FontFace;
export declare const FALLBACK_SHAPE_FILES: string[];
export declare const FALLBACK_LFF: string[];
export declare const DEFAULT_FONTS: string[];
export declare const GENERIC_FONT_FAMILY: Record<string, string>;
export declare class FontNotFoundError extends Error {
}
export declare class UnsupportedFont extends Error {
}
declare class CacheEntry {
    readonly filePath: string;
    readonly fontFace: FontFace;
    constructor(filePath: string, // registered file name (no parent dirs)
    fontFace: FontFace);
}
export declare function filterFamily(family: string, entries: Iterable<CacheEntry>): CacheEntry[];
export declare function filterStyle(style: string, entries: Iterable<CacheEntry>): CacheEntry[];
export declare class FontManager {
    private _fontCache;
    private _matchCache;
    private _loadedTtfFonts;
    private _loadedShapeFileGlyphCaches;
    private _loadedLffGlyphCaches;
    private _shapeData;
    private _lffText;
    private _fallbackFontName;
    private _fallbackShapeFile;
    /**
     * Registers a font from raw binary `data` under `fileName` (e.g.
     * "Arial.ttf", "txt.shx", "standard.lff"). Replaces upstream filesystem
     * scanning: the per-file classification of `scan_folder` lives here.
     */
    registerFont(fileName: string, data: Uint8Array): void;
    hasFont(fontName: string): boolean;
    clear(): void;
    fallbackFontName(): string;
    fallbackShapefile(): string;
    fallbackLff(): string;
    getTtfFont(fontName: string): TTFont;
    getShapefileGlyphCache(fontName: string): shapefile.GlyphCache;
    getLffGlyphCache(fontName: string): lff.GlyphCache;
    getFontFace(fontName: string | null): FontFace;
    findBestMatch(family?: string, style?: string, weight?: number, width?: number, italic?: boolean | null): FontFace | null;
    findFontName(fontFace: FontFace): string;
    addSynonyms(synonyms: Record<string, string>, reverse?: boolean): void;
}
export {};
