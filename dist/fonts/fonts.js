// Port of upstream/src/ezdxf/fonts/fonts.py
// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// PORT SCOPE / DEVIATIONS (phase 6 — real font machinery)
// -------------------------------------------------------
// This module now ports the full `ezdxf.fonts.fonts` behavior on top of the
// browser-oriented FontManager (fontManager.ts). The one structural change from
// upstream is font DISCOVERY:
//
//   * Upstream scans OS font directories from disk at import time (`load()`).
//   * Here fonts are REGISTERED as binary data: call `registerFont(name, data)`
//     (re-exported from fontManager) before resolving a font. With NOTHING
//     registered, `makeFont` falls back to `MonospaceFont` for every name —
//     exactly the upstream "no font installed" path, which preserves the
//     behavior every existing consumer/test relied on in the phase-5 shim.
//
// Fully ported: MonospaceFont, TrueTypeFont/ShapeFileFont/LibreCadFont (glyph
// rendering + measurement), make_font resolution order, and the font-face
// resolution helpers (get_font_face / resolve_font_face / find_best_match / …).
//
// Not ported: filesystem scanning (`build*`, `sideload_ttf`, cache file
// dumps/loads), the OS font-directory tables, and legacy codepage handling.
import { Path } from "../path/index.js";
import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath } from "./glyphs.js";
import { FontManager, SUPPORTED_TTF_TYPES, FontNotFoundError, UnsupportedFont, } from "./fontManager.js";
import { TTFontRenderer } from "./ttfonts.js";
import { FONT_SYNONYMS } from "./fontSynonyms.js";
export { FontMeasurements } from "./fontMeasurements.js";
export { FontFace } from "./fontFace.js";
export { GlyphPath, Glyphs } from "./glyphs.js";
export { FontManager, FontNotFoundError, UnsupportedFont, } from "./fontManager.js";
/** The shared FontManager instance (upstream: module-level `font_manager`). */
export const fontManager = new FontManager();
/**
 * Registers a font from raw binary `data` under `fileName`. Replaces upstream's
 * filesystem scanning. Supported: .ttf/.ttc/.otf, .shx/.shp, .lff.
 */
export function registerFont(fileName, data) {
    fontManager.registerFont(fileName, data);
}
export const SHX_FONTS = {
    AMGDT: "amgdt___.ttf",
    "AMGDT.SHX": "amgdt___.ttf",
    COMPLEX: "complex_.ttf",
    "COMPLEX.SHX": "complex_.ttf",
    ISOCP: "isocp.ttf",
    "ISOCP.SHX": "isocp.ttf",
    ITALIC: "italicc_.ttf",
    "ITALIC.SHX": "italicc_.ttf",
    GOTHICG: "gothicg_.ttf",
    "GOTHICG.SHX": "gothicg_.ttf",
    GREEKC: "greekc.ttf",
    "GREEKC.SHX": "greekc.ttf",
    ROMANS: "romans__.ttf",
    "ROMANS.SHX": "romans__.ttf",
    SCRIPTS: "scripts_.ttf",
    "SCRIPTS.SHX": "scripts_.ttf",
    SCRIPTC: "scriptc_.ttf",
    "SCRIPTC.SHX": "scriptc_.ttf",
    SIMPLEX: "simplex_.ttf",
    "SIMPLEX.SHX": "simplex_.ttf",
    SYMATH: "symath__.ttf",
    "SYMATH.SHX": "symath__.ttf",
    SYMAP: "symap___.ttf",
    "SYMAP.SHX": "symap___.ttf",
    SYMETEO: "symeteo_.ttf",
    "SYMETEO.SHX": "symeteo_.ttf",
    TXT: "txt_____.ttf", // Default AutoCAD font
    "TXT.SHX": "txt_____.ttf",
};
export const LFF_FONTS = {
    TXT: "standard.lff",
    "TXT.SHX": "standard.lff",
};
export const TTF_TO_SHX = (() => {
    const out = {};
    for (const [k, v] of Object.entries(SHX_FONTS)) {
        if (k.endsWith("SHX")) {
            out[v] = k;
        }
    }
    return out;
})();
export const DESCENDER_FACTOR = 0.333; // from TXT SHX font - just guessing
export const X_HEIGHT_FACTOR = 0.666; // from TXT SHX font - just guessing
export const MONOSPACE = "*monospace"; // last resort fallback font for measurement
export function mapShxToTtf(fontName) {
    const fontUpper = fontName.toUpperCase();
    if (fontUpper in SHX_FONTS) {
        fontName = SHX_FONTS[fontUpper];
    }
    return fontName;
}
export function mapShxToLff(fontName) {
    const fontUpper = fontName.toUpperCase();
    const name = LFF_FONTS[fontUpper] ?? "";
    if (fontManager.hasFont(name)) {
        return name;
    }
    let lffName;
    if (!fontUpper.endsWith(".SHX")) {
        lffName = fontName + ".lff";
    }
    else {
        lffName = fontName.slice(0, -4) + ".lff";
    }
    if (fontManager.hasFont(lffName)) {
        return lffName;
    }
    return fontName;
}
export function isShxFontName(fontName) {
    const name = fontName.toLowerCase();
    if (name.endsWith(".shx")) {
        return true;
    }
    if (!name.includes(".")) {
        return true;
    }
    return false;
}
export function mapTtfToShx(ttf) {
    return TTF_TO_SHX[ttf.toLowerCase()];
}
export function findFontFace(fontName) {
    return fontManager.getFontFace(fontName);
}
export function getFontFace(fontName, mapShx = true) {
    if (typeof fontName !== "string") {
        throw new TypeError("font_name has invalid type");
    }
    if (mapShx) {
        fontName = mapShxToTtf(fontName);
    }
    return findFontFace(fontName);
}
export function resolveShxFontName(fontName, order) {
    if (order.length === 0) {
        return fontName;
    }
    order = order.toLowerCase();
    for (const typeStr of order) {
        if (typeStr === "t") {
            const name = mapShxToTtf(fontName);
            if (fontManager.hasFont(name)) {
                return name;
            }
        }
        else if (typeStr === "s") {
            if (!fontName.toLowerCase().endsWith(".shx")) {
                fontName += ".shx";
            }
            if (fontManager.hasFont(fontName)) {
                return fontName;
            }
        }
        else if (typeStr === "l") {
            const name = mapShxToLff(fontName);
            if (fontManager.hasFont(name)) {
                return name;
            }
        }
    }
    return fontName;
}
export function resolveFontFace(fontName, order = "tsl") {
    if (typeof fontName !== "string") {
        throw new TypeError("font_name has invalid type");
    }
    if (isShxFontName(fontName)) {
        fontName = resolveShxFontName(fontName, order);
    }
    return findFontFace(fontName);
}
export function getFontMeasurements(fontName, mapShx = true) {
    if (mapShx) {
        fontName = mapShxToTtf(fontName);
    }
    else if (isShxFontName(fontName)) {
        return new FontMeasurements(0, 1, X_HEIGHT_FACTOR, DESCENDER_FACTOR);
    }
    const font = new TrueTypeFont(fontName, 1);
    return font.measurements;
}
export function findBestMatch(opts = {}) {
    const { family = "sans-serif", style = "Regular", weight = 400, width = 5, italic = false, } = opts;
    return fontManager.findBestMatch(family, style, weight, width, italic);
}
export function findFontFileName(fontFace) {
    return fontManager.findFontName(fontFace);
}
/** Adds font-name synonyms (macOS<->Windows). No filesystem scan in this port. */
export function load() {
    fontManager.addSynonyms(FONT_SYNONYMS, true);
}
// SUT = System Under Test. Upstream sets this in build_sut_font_manager_cache()
// when the repository test-fonts are loaded; here the test harness registers the
// fonts as binary data and flips this flag (see tests/fonts/sut.ts).
export let SUT_FONT_MANAGER_CACHE = false;
/** Marks the SUT font cache as loaded (test-harness use only). */
export function markSutFontManagerCacheLoaded() {
    SUT_FONT_MANAGER_CACHE = true;
}
export var FontRenderType;
(function (FontRenderType) {
    FontRenderType[FontRenderType["OUTLINE"] = 1] = "OUTLINE";
    FontRenderType[FontRenderType["STROKE"] = 2] = "STROKE";
})(FontRenderType || (FontRenderType = {}));
/** The `ezdxf` font abstraction for text measurement and text path rendering. */
export class AbstractFont {
    static fontRenderType = FontRenderType.STROKE;
    name = "undefined";
    measurements;
    constructor(measurements) {
        this.measurements = measurements;
    }
}
/**
 * Represents a monospaced font where each letter has the same cap-/descender
 * height and width. Exists only for generic text measurement and does not
 * render real glyphs (text paths are the enclosing rectangle).
 */
export class MonospaceFont extends AbstractFont {
    static fontRenderType = FontRenderType.STROKE;
    name = MONOSPACE;
    _widthFactor;
    _spaceWidth;
    constructor(capHeight, widthFactor = 1.0, baseline = 0, descenderFactor = DESCENDER_FACTOR, xHeightFactor = X_HEIGHT_FACTOR) {
        super(new FontMeasurements(baseline, capHeight, capHeight * xHeightFactor, capHeight * descenderFactor));
        this._widthFactor = Math.abs(widthFactor);
        this._spaceWidth = this.measurements.capHeight * this._widthFactor;
    }
    textWidth(text) {
        return this.textWidthEx(text, this.measurements.capHeight, this._widthFactor);
    }
    textWidthEx(text, capHeight, widthFactor = 1.0) {
        return text.length * capHeight * widthFactor;
    }
    textPath(text) {
        return this.textPathEx(text, this.measurements.capHeight, this._widthFactor);
    }
    textPathEx(text, capHeight, widthFactor = 1.0) {
        const textWidth = this.textWidthEx(text, capHeight, widthFactor);
        const p = new Path([0, 0]);
        p.lineTo([textWidth, 0]);
        p.lineTo([textWidth, capHeight]);
        p.lineTo([0, capHeight]);
        p.close();
        return new GlyphPath(p);
    }
    textGlyphPaths(text, capHeight, widthFactor = 1.0) {
        return [this.textPathEx(text, capHeight, widthFactor)];
    }
    spaceWidth() {
        return this._spaceWidth;
    }
}
// Shared glyph-cache namespace across all cached-font subclasses (matches the
// upstream `_CachedFont._glyph_caches` class attribute).
const _glyphCaches = new Map();
class CachedFont extends AbstractFont {
    glyphCache;
    capHeight;
    widthFactor;
    _spaceWidth;
    constructor(fontName, cache, capHeight, widthFactor = 1.0) {
        const scaleFactor = cache.getScalingFactor(capHeight);
        super(cache.fontMeasurements.scale(scaleFactor));
        this.name = fontName;
        this.glyphCache = cache;
        this.capHeight = capHeight;
        this.widthFactor = widthFactor;
        this._spaceWidth = cache.spaceWidth * scaleFactor * widthFactor;
    }
    textWidth(text) {
        return this.textWidthEx(text, this.capHeight, this.widthFactor);
    }
    textWidthEx(text, capHeight, widthFactor = 1.0) {
        if (text.trim() === "") {
            return 0;
        }
        return this.glyphCache.getTextLength(text, capHeight, widthFactor);
    }
    textPath(text) {
        return this.textPathEx(text, this.capHeight, this.widthFactor);
    }
    textPathEx(text, capHeight, widthFactor = 1.0) {
        return this.glyphCache.getTextPath(text, capHeight, widthFactor);
    }
    textGlyphPaths(text, capHeight, widthFactor = 1.0) {
        return this.glyphCache.getTextGlyphPaths(text, capHeight, widthFactor);
    }
    spaceWidth() {
        return this._spaceWidth;
    }
}
export class TrueTypeFont extends CachedFont {
    static fontRenderType = FontRenderType.OUTLINE;
    constructor(fontName, capHeight, widthFactor = 1.0) {
        super(fontName, TrueTypeFont.createCache(fontName), capHeight, widthFactor);
    }
    static createCache(ttf) {
        const key = (ttf.split(/[\\/]/).pop() ?? ttf).toLowerCase();
        const cached = _glyphCaches.get(key);
        if (cached !== undefined) {
            return cached;
        }
        let cache;
        try {
            const ttFont = fontManager.getTtfFont(ttf);
            try {
                cache = new TTFontRenderer(ttFont);
            }
            catch {
                throw new UnsupportedFont();
            }
        }
        catch (e) {
            if (e instanceof UnsupportedFont) {
                const fallbackFontName = fontManager.fallbackFontName();
                cache = new TTFontRenderer(fontManager.getTtfFont(fallbackFontName));
            }
            else {
                throw e;
            }
        }
        _glyphCaches.set(key, cache);
        return cache;
    }
}
export class ShapeFileFont extends CachedFont {
    static fontRenderType = FontRenderType.STROKE;
    constructor(fontName, capHeight, widthFactor = 1.0) {
        super(fontName, ShapeFileFont.createCache(fontName), capHeight, widthFactor);
    }
    static createCache(fontName) {
        const key = fontName.toLowerCase();
        const cached = _glyphCaches.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const glyphCache = fontManager.getShapefileGlyphCache(fontName);
        _glyphCaches.set(key, glyphCache);
        return glyphCache;
    }
}
export class LibreCadFont extends CachedFont {
    static fontRenderType = FontRenderType.STROKE;
    constructor(fontName, capHeight, widthFactor = 1.0) {
        super(fontName, LibreCadFont.createCache(fontName), capHeight, widthFactor);
    }
    static createCache(fontName) {
        const key = fontName.toLowerCase();
        const cached = _glyphCaches.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const glyphCache = fontManager.getLffGlyphCache(fontName);
        _glyphCaches.set(key, glyphCache);
        return glyphCache;
    }
}
/**
 * Returns a font abstraction based on {@link AbstractFont}.
 *
 * Resolution order mirrors upstream: TTF/OTF -> TrueTypeFont, SHX/SHP ->
 * ShapeFileFont, LFF -> LibreCadFont, extension-less names via best-match. When
 * a font is not registered, falls back to {@link MonospaceFont}. The special
 * name "*monospace" always returns a {@link MonospaceFont}.
 */
export function makeFont(fontName, capHeight, widthFactor = 1.0) {
    if (fontName === MONOSPACE) {
        return new MonospaceFont(capHeight, widthFactor);
    }
    const ext = suffix(fontName);
    const lastResort = new MonospaceFont(capHeight, widthFactor);
    if (SUPPORTED_TTF_TYPES.has(ext)) {
        try {
            return new TrueTypeFont(fontName, capHeight, widthFactor);
        }
        catch (e) {
            if (e instanceof FontNotFoundError) {
                return lastResort;
            }
            throw e;
        }
    }
    else if (ext === ".shx" || ext === ".shp") {
        try {
            return new ShapeFileFont(fontName, capHeight, widthFactor);
        }
        catch (e) {
            if (e instanceof FontNotFoundError) {
                // fall through to default TTF
            }
            else if (e instanceof UnsupportedFont) {
                // the font exists but is not supported
                fontName = fontManager.fallbackFontName();
            }
            else {
                throw e;
            }
        }
    }
    else if (ext === ".lff") {
        try {
            return new LibreCadFont(fontName, capHeight, widthFactor);
        }
        catch (e) {
            if (!(e instanceof FontNotFoundError)) {
                throw e;
            }
            // fall through to default TTF
        }
    }
    else if (ext === "") {
        // e.g. "TXT"
        const fontFace = fontManager.findBestMatch(fontName, ".shx", 400, 5, null);
        if (fontFace !== null) {
            return makeFont(fontFace.filename, capHeight, widthFactor);
        }
    }
    else {
        fontName = fontManager.fallbackFontName();
    }
    // return default TrueType font
    try {
        return new TrueTypeFont(fontName, capHeight, widthFactor);
    }
    catch (e) {
        if (e instanceof FontNotFoundError) {
            return lastResort;
        }
        throw e;
    }
}
function suffix(fileName) {
    const noDir = fileName.split(/[\\/]/).pop() ?? fileName;
    const i = noDir.lastIndexOf(".");
    return i === -1 ? "" : noDir.slice(i).toLowerCase();
}
