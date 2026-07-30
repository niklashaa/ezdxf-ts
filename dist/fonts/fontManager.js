// Port of upstream/src/ezdxf/fonts/font_manager.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT SCOPE / DEVIATIONS
// -----------------------
// Upstream scans the operating-system font directories from disk and caches the
// results to a JSON file. This browser-oriented port has no filesystem: fonts
// are REGISTERED as binary data via `FontManager.registerFont(fileName, data)`,
// which replaces `scan_folder` / `get_ttf_font_face` / `get_shape_file_font_face`
// (the per-file classification logic is ported verbatim inside registerFont).
//
// Consequently `build`, `scan_all`, `scan_folder`, `dumps`/`loads` (the cache
// file), `platform` and the OS font-directory tables are NOT ported. The
// matching logic (`FontCache.find_best_match_ex`, `filter_family`,
// `filter_style`, `GENERIC_FONT_FAMILY`, fallback resolution) IS ported exactly.
import { FontFace } from "./fontFace.js";
import { TTFont } from "./ttfParser.js";
import * as shapefile from "./shapefile.js";
import * as lff from "./lff.js";
// TrueType and OpenType fonts (CAD apps don't support OTF, but we parse metrics):
export const SUPPORTED_TTF_TYPES = new Set([".ttf", ".ttc", ".otf"]);
// Basic stroke-fonts included in CAD applications:
export const SUPPORTED_SHAPE_FILES = new Set([".shx", ".shp", ".lff"]);
export const NO_FONT_FACE = new FontFace();
export const FALLBACK_SHAPE_FILES = ["txt.shx", "txt.shp", "iso.shx", "iso.shp"];
export const FALLBACK_LFF = ["standard.lff", "iso.lff", "simplex.lff"];
export const DEFAULT_FONTS = [
    "ArialUni.ttf", // for Windows
    "Arial Unicode.ttf", // for macOS
    "Arial.ttf", // for the case "Arial Unicode" does not exist
    "DejaVuSansCondensed.ttf", // widths of glyphs is similar to Arial
    "DejaVuSans.ttf",
    "LiberationSans-Regular.ttf",
    "OpenSans-Regular.ttf",
];
export const GENERIC_FONT_FAMILY = {
    serif: "DejaVu Serif",
    "sans-serif": "DejaVu Sans",
    monospace: "DejaVu Sans Mono",
};
export class FontNotFoundError extends Error {
}
export class UnsupportedFont extends Error {
}
function suffix(fileName) {
    const i = fileName.lastIndexOf(".");
    return i === -1 ? "" : fileName.slice(i).toLowerCase();
}
function stem(fileName) {
    const noDir = fileName.split(/[\\/]/).pop() ?? fileName;
    const i = noDir.lastIndexOf(".");
    return i === -1 ? noDir : noDir.slice(0, i);
}
function normalizeStyle(style) {
    if (style === "Book") {
        return "Regular";
    }
    return style;
}
class CacheEntry {
    filePath;
    fontFace;
    constructor(filePath, // registered file name (no parent dirs)
    fontFace) {
        this.filePath = filePath;
        this.fontFace = fontFace;
    }
}
export function filterFamily(family, entries) {
    const key = String(family).toLowerCase();
    return [...entries].filter((e) => e.fontFace.family.toLowerCase().startsWith(key));
}
export function filterStyle(style, entries) {
    const key = String(style).toLowerCase();
    return [...entries].filter((e) => e.fontFace.style.toLowerCase().includes(key));
}
class FontCache {
    _cache = new Map();
    static key(fontName) {
        return String(fontName).toLowerCase();
    }
    has(fontName) {
        return this._cache.has(FontCache.key(fontName));
    }
    getItem(item) {
        const e = this._cache.get(FontCache.key(item));
        if (e === undefined) {
            throw new PyKeyError(item);
        }
        return e;
    }
    setItem(item, entry) {
        this._cache.set(FontCache.key(item), entry);
    }
    get length() {
        return this._cache.size;
    }
    clear() {
        this._cache.clear();
    }
    values() {
        return this._cache.values();
    }
    addEntry(filePath, fontFace) {
        this._cache.set(FontCache.key(filePath), new CacheEntry(filePath, fontFace));
    }
    get(fontName, fallback) {
        const entry = this._cache.get(FontCache.key(fontName));
        if (entry !== undefined) {
            return entry;
        }
        const fb = this._cache.get(FontCache.key(fallback));
        if (fb !== undefined) {
            return fb;
        }
        throw new FontNotFoundError("no fonts available, not even fallback fonts");
    }
    findBestMatch(fontFace) {
        const entry = this._cache.get(FontCache.key(fontFace.filename));
        if (entry) {
            return entry.fontFace;
        }
        return this.findBestMatchEx(fontFace.family, fontFace.style, fontFace.weight, fontFace.width, fontFace.isItalic);
    }
    findBestMatchEx(family = "sans-serif", style = "Regular", weight = 400, width = 5, italic = false) {
        family = GENERIC_FONT_FAMILY[family] ?? family;
        let entries = filterFamily(family, this._cache.values());
        if (entries.length === 0) {
            return null;
        }
        else if (entries.length === 1) {
            return entries[0].fontFace;
        }
        const entries_ = filterStyle(style, entries);
        if (entries_.length === 1) {
            return entries_[0].fontFace;
        }
        else if (entries_.length) {
            entries = entries_;
        }
        // best match by weight, italic, width (stable sort on the tuple key).
        // Note: the width property prioritizes shapefile types: shx < shp < lff.
        const sorted = entries
            .map((e, i) => ({ e, i }))
            .sort((a, b) => {
            const ka0 = Math.abs(a.e.fontFace.weight - weight);
            const kb0 = Math.abs(b.e.fontFace.weight - weight);
            if (ka0 !== kb0)
                return ka0 - kb0;
            const ka1 = a.e.fontFace.isItalic !== italic ? 1 : 0;
            const kb1 = b.e.fontFace.isItalic !== italic ? 1 : 0;
            if (ka1 !== kb1)
                return ka1 - kb1;
            const ka2 = Math.abs(a.e.fontFace.width - width);
            const kb2 = Math.abs(b.e.fontFace.width - width);
            if (ka2 !== kb2)
                return ka2 - kb2;
            return a.i - b.i; // stable
        });
        return sorted[0].e.fontFace;
    }
}
class PyKeyError extends Error {
}
export class FontManager {
    _fontCache = new FontCache();
    _matchCache = new Map();
    _loadedTtfFonts = new Map();
    _loadedShapeFileGlyphCaches = new Map();
    _loadedLffGlyphCaches = new Map();
    _shapeData = new Map();
    _lffText = new Map();
    _fallbackFontName = "";
    _fallbackShapeFile = "";
    /**
     * Registers a font from raw binary `data` under `fileName` (e.g.
     * "Arial.ttf", "txt.shx", "standard.lff"). Replaces upstream filesystem
     * scanning: the per-file classification of `scan_folder` lives here.
     */
    registerFont(fileName, data) {
        const ext = suffix(fileName);
        const key = FontCache.key(fileName);
        if (SUPPORTED_TTF_TYPES.has(ext)) {
            let font;
            try {
                font = new TTFont(data);
            }
            catch {
                // upstream catches ALL exceptions from broken TTFs and skips them
                return;
            }
            const fontFace = new FontFace(fileName, font.familyName, normalizeStyle(font.subfamilyName), font.usWeightClass, font.usWidthClass);
            this._loadedTtfFonts.set(key, font);
            this._fontCache.addEntry(fileName, fontFace);
        }
        else if (SUPPORTED_SHAPE_FILES.has(ext)) {
            const fontFace = shapeFileFontFace(fileName, ext);
            this._fontCache.addEntry(fileName, fontFace);
            if (ext === ".lff") {
                this._lffText.set(key, new TextDecoder("utf-8").decode(data));
            }
            else {
                this._shapeData.set(key, data);
            }
        }
        // silently ignore unsupported extensions (upstream scan_folder does too)
    }
    hasFont(fontName) {
        return this._fontCache.has(fontName);
    }
    clear() {
        this._fontCache.clear();
        this._loadedTtfFonts.clear();
        this._loadedShapeFileGlyphCaches.clear();
        this._loadedLffGlyphCaches.clear();
        this._shapeData.clear();
        this._lffText.clear();
        this._matchCache.clear();
        this._fallbackFontName = "";
        this._fallbackShapeFile = "";
    }
    fallbackFontName() {
        let fallbackName = this._fallbackFontName;
        if (fallbackName) {
            return fallbackName;
        }
        fallbackName = DEFAULT_FONTS[0];
        for (const name of DEFAULT_FONTS) {
            try {
                const cacheEntry = this._fontCache.get(name, fallbackName);
                fallbackName = cacheEntry.filePath;
                break;
            }
            catch (e) {
                if (!(e instanceof FontNotFoundError)) {
                    throw e;
                }
            }
        }
        this._fallbackFontName = fallbackName;
        return fallbackName;
    }
    fallbackShapefile() {
        if (this._fallbackShapeFile) {
            return this._fallbackShapeFile;
        }
        for (const name of FALLBACK_SHAPE_FILES) {
            if (this._fontCache.has(name)) {
                this._fallbackShapeFile = name;
                return name;
            }
        }
        return "";
    }
    fallbackLff() {
        // NOTE: mirrors the upstream bug of scanning FALLBACK_SHAPE_FILES here.
        for (const name of FALLBACK_SHAPE_FILES) {
            if (this._fontCache.has(name)) {
                this._fallbackShapeFile = name;
                return name;
            }
        }
        return "";
    }
    getTtfFont(fontName) {
        const key = FontCache.key(fontName);
        const cached = this._loadedTtfFonts.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const fallbackName = this.fallbackFontName();
        let entry;
        try {
            entry = this._fontCache.get(fontName, fallbackName);
        }
        catch (e) {
            throw new FontNotFoundError(String(e));
        }
        const font = this._loadedTtfFonts.get(FontCache.key(entry.filePath));
        if (font === undefined) {
            throw new FontNotFoundError(`no parsed TTF for '${fontName}'`);
        }
        this._loadedTtfFonts.set(key, font);
        return font;
    }
    getShapefileGlyphCache(fontName) {
        const key = FontCache.key(fontName);
        const cached = this._loadedShapeFileGlyphCaches.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const fallbackName = this.fallbackShapefile();
        let entry;
        try {
            entry = this._fontCache.get(fontName, fallbackName);
        }
        catch {
            throw new FontNotFoundError(`shape font '${fontName}' not found`);
        }
        const data = this._shapeData.get(FontCache.key(entry.filePath));
        if (data === undefined) {
            throw new FontNotFoundError(`shape font '${fontName}' not found`);
        }
        let file;
        try {
            file = shapefile.readfile(entry.filePath, data);
        }
        catch (e) {
            if (e instanceof shapefile.UnsupportedShapeFile) {
                throw new UnsupportedFont(`unsupported font '${entry.filePath}': ${String(e)}`);
            }
            throw e;
        }
        let glyphCache;
        try {
            glyphCache = new shapefile.GlyphCache(file);
        }
        catch {
            throw new UnsupportedFont(`can't create glyph-cache for font '${entry.filePath}'.`);
        }
        this._loadedShapeFileGlyphCaches.set(key, glyphCache);
        return glyphCache;
    }
    getLffGlyphCache(fontName) {
        const key = FontCache.key(fontName);
        const cached = this._loadedLffGlyphCaches.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const fallbackName = this.fallbackLff();
        let entry;
        try {
            entry = this._fontCache.get(fontName, fallbackName);
        }
        catch {
            throw new FontNotFoundError(`LibreCAD font '${fontName}' not found`);
        }
        const text = this._lffText.get(FontCache.key(entry.filePath));
        if (text === undefined) {
            throw new FontNotFoundError(`LibreCAD font file '${entry.filePath}' not found`);
        }
        const font = lff.loads(text);
        let glyphCache;
        try {
            glyphCache = new lff.GlyphCache(font);
        }
        catch {
            throw new UnsupportedFont(`can't create glyph-cache for font '${entry.filePath}'.`);
        }
        this._loadedLffGlyphCaches.set(key, glyphCache);
        return glyphCache;
    }
    getFontFace(fontName) {
        const name = fontName ?? "none";
        const cacheEntry = this._fontCache.get(name, this.fallbackFontName());
        return cacheEntry.fontFace;
    }
    findBestMatch(family = "sans-serif", style = "Regular", weight = 400, width = 5, italic = false) {
        const key = JSON.stringify([family, style, weight, width, italic]);
        const cached = this._matchCache.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const fontFace = this._fontCache.findBestMatchEx(family, style, weight, width, italic);
        this._matchCache.set(key, fontFace);
        return fontFace;
    }
    findFontName(fontFace) {
        const match = this._fontCache.findBestMatch(fontFace);
        if (match === null) {
            return this.getFontFace(this.fallbackFontName()).filename;
        }
        return match.filename;
    }
    addSynonyms(synonyms, reverse = true) {
        for (const [fontName, synonym] of Object.entries(synonyms)) {
            if (!this._fontCache.has(fontName)) {
                continue;
            }
            if (this._fontCache.has(synonym)) {
                continue;
            }
            const cacheEntry = this._fontCache.getItem(fontName);
            this._fontCache.setItem(synonym, cacheEntry);
        }
        if (reverse) {
            const rev = {};
            for (const [k, v] of Object.entries(synonyms)) {
                rev[v] = k;
            }
            this.addSynonyms(rev, false);
        }
    }
}
/** Port of get_shape_file_font_face(): family=stem, style=ext, width by type. */
function shapeFileFontFace(fileName, ext) {
    // width prioritizes shapefile types for find_best_match: shx=5, shp=6, lff=7
    let width = 5;
    if (ext === ".shp") {
        width = 6;
    }
    if (ext === ".lff") {
        width = 7;
    }
    return new FontFace(fileName, // "txt.shx", "simplex.shx", ...
    stem(fileName).toLowerCase(), // "txt", "simplex", ...
    ext, // ".shx", ".shp" or ".lff"
    400, width);
}
