// Port of upstream/src/ezdxf/addons/drawing/properties.py
// Copyright (c) 2020-2023, Manfred Moitzi / Matthew Broadway
// License: MIT License
import { pyRound } from "../../python.js";
import { RGB, int2rgb, DXF_DEFAULT_COLORS } from "../../colors.js";
import * as acadctb from "../acadctb.js";
import { Attrib, Insert, Face3d, Viewport, } from "../../entities/index.js";
import { CONTINUOUS_PATTERN } from "../../entities/ltype.js";
import { DXFPolygon } from "../../entities/polygon.js";
import { InsertUnits, Measurement } from "../../enums.js";
import { makeTableKey as layerKey } from "../../lldxf/validator.js";
import * as constNs from "../../lldxf/const.js";
import * as fonts from "../../fonts/index.js";
import { scalePattern } from "../../tools/pattern.js";
export { layerKey };
const tableKey = layerKey;
export const MODEL_SPACE_BG_COLOR = "#212830";
export const PAPER_SPACE_BG_COLOR = "#ffffff";
export const VIEWPORT_COLOR = "#aaaaaa"; // arbitrary choice
export const OLE2FRAME_COLOR = "#89adba"; // arbitrary choice
export function isDarkColor(color, dark = 0.2) {
    return RGB.fromHex(color).luminance <= dark;
}
export class Filling {
    static SOLID = 0;
    static PATTERN = 1;
    static GRADIENT = 2;
    type = Filling.SOLID;
    name = "SOLID";
    angle = 0.0; // in degrees
    gradientColor1 = null;
    gradientColor2 = null;
    gradientCentered = 0.0;
    patternScale = 1.0;
    pattern = [];
}
/**
 * An implementation-agnostic representation of DXF entity properties after
 * resolving all DXF-specific rules ("by layer", "by block", ...).
 */
export class Properties {
    // color string format "#RRGGBB" or "#RRGGBBAA"
    color = "#ffffff";
    pen = 7; // equals the ACI (1-255), for pen based backends
    linetypeName = "CONTINUOUS";
    linetypePattern = CONTINUOUS_PATTERN;
    linetypeScale = 1.0;
    lineweight = 0.25; // in mm
    isVisible = true;
    layer = "0";
    font = null; // null: use default font
    filling = null;
    units = InsertUnits.Unitless;
    toString() {
        return `(${this.color}, ${this.linetypeName}, ${this.lineweight}, "${this.layer}")`;
    }
    /** Returns color as RGB. */
    get rgb() {
        return RGB.fromHex(this.color);
    }
    /** Returns perceived color luminance in range [0, 1] from dark to light. */
    get luminance() {
        return this.rgb.luminance;
    }
}
/**
 * The condensed properties handed to the backend. PORT: upstream is a
 * NamedTuple; here it is an immutable class with tuple-like helpers used by the
 * recorder (`key4`) and DXF backend (`key`).
 */
export class BackendProperties {
    color;
    lineweight; // in mm
    layer;
    pen; // equals the ACI (1-255), for pen based backends
    handle; // top level entity handle
    constructor(color = "#000000", lineweight = 0.25, layer = "0", pen = 1, handle = "") {
        this.color = color;
        this.lineweight = lineweight;
        this.layer = layer;
        this.pen = pen;
        this.handle = handle;
    }
    /** Returns color as RGB. */
    get rgb() {
        return RGB.fromHex(this.color);
    }
    /** Returns perceived color luminance in range [0, 1] from dark to light. */
    get luminance() {
        return this.rgb.luminance;
    }
    /** Stable hash key of the first 4 fields (color, lineweight, layer, pen). */
    key4() {
        return JSON.stringify([this.color, this.lineweight, this.layer, this.pen]);
    }
    /** Stable hash key of all 5 fields. */
    key() {
        return JSON.stringify([
            this.color,
            this.lineweight,
            this.layer,
            this.pen,
            this.handle,
        ]);
    }
}
export class LayerProperties extends Properties {
    hasAciColor7 = false;
    /**
     * Returns the layer color, or the given layout default foreground color `fg`
     * if the layer color is ACI color 7.
     */
    getEntityColorFromLayer(fg) {
        return this.hasAciColor7 ? fg : this.color;
    }
}
const DEFAULT_LAYER_PROPERTIES = new LayerProperties();
export class LayoutProperties {
    name;
    units;
    _backgroundColor = "";
    _defaultColor = "";
    _hasDarkBackground = false;
    constructor(name, backgroundColor, foregroundColor = null, units = InsertUnits.Unitless, darkBackground = null) {
        this.name = name;
        this.units = units;
        this.setColors(backgroundColor, foregroundColor);
        if (darkBackground !== null) {
            this._hasDarkBackground = darkBackground;
        }
    }
    /** Returns the default layout background color. */
    get backgroundColor() {
        return this._backgroundColor;
    }
    /** Returns the default layout foreground color. */
    get defaultColor() {
        return this._defaultColor;
    }
    /** Returns `true` if the actual background-color is "dark". */
    get hasDarkBackground() {
        return this._hasDarkBackground;
    }
    static modelspace(units = InsertUnits.Unitless) {
        return new LayoutProperties("Model", MODEL_SPACE_BG_COLOR, null, units);
    }
    static fromLayout(layout, units = null) {
        const bg = layout.name === "Model" ? MODEL_SPACE_BG_COLOR : PAPER_SPACE_BG_COLOR;
        if (units === null) {
            units = layout.units;
        }
        return new LayoutProperties(layout.name, bg, null, units);
    }
    /** Setup default layout colors. Format "#RRGGBB" or "#RRGGBBAA". */
    setColors(bg, fg = null) {
        if (!isValidColor(bg)) {
            throw new Error(`Invalid background color: ${bg}`);
        }
        this._backgroundColor = bg;
        if (bg.length === 9) {
            bg = bg.slice(0, 7);
        }
        this._hasDarkBackground = isDarkColor(bg);
        if (fg !== null) {
            if (!isValidColor(fg)) {
                throw new Error(`Invalid foreground color: ${fg}`);
            }
            this._defaultColor = fg;
        }
        else {
            this._defaultColor = this._hasDarkBackground ? "#ffffff" : "#000000";
        }
    }
}
/**
 * The render context for a DXF document. Resolves the properties of DXF
 * entities from the context they reside in to actual values.
 */
export class RenderContext {
    _savedStates = [];
    linePattern = new Map();
    currentBlockReferenceProperties = null;
    exportMode;
    overrideCtb;
    layers = new Map();
    fonts = new Map();
    units = InsertUnits.Unitless; // modelspace units
    linetypeScale = 1.0;
    measurement = Measurement.Imperial;
    pdsize = 0;
    pdmode = 0;
    documentDir = null;
    _hatchPatternCache = new Map();
    currentLayoutProperties = LayoutProperties.modelspace();
    plotStyles;
    shxResolveOrder;
    _layerPropertiesOverride = null;
    constructor(doc = null, opts = {}) {
        this.exportMode = opts.exportMode ?? false;
        this.overrideCtb = opts.ctb ?? "";
        this.plotStyles = RenderContext._loadPlotStyleTable(this.overrideCtb);
        // Order for resolving SHX fonts: 1. TrueType; 2. SHX; 3. LFF
        this.shxResolveOrder = "tsl";
        if (doc) {
            this.linePattern = loadLinePattern(doc.linetypes);
            this.setCurrentLayout(doc.modelspace());
            this.linetypeScale = doc.header.get("$LTSCALE", 1.0);
            this.pdsize = doc.header.get("$PDSIZE", 1.0);
            this.pdmode = doc.header.get("$PDMODE", 0);
            const filename = doc.filename;
            if (filename != null) {
                this.documentDir = dirname(filename.replace(/\\/g, "/"));
            }
            this._setupTextStyles(doc);
            const insunits = doc.header.get("$INSUNITS", 0);
            this.units = insunits in InsertUnits ? insunits : InsertUnits.Unitless;
            const meas = doc.header.get("$MEASUREMENT", 0);
            this.measurement =
                meas === Measurement.Metric ? Measurement.Metric : Measurement.Imperial;
            if (this.units === InsertUnits.Unitless) {
                this.units =
                    this.measurement === Measurement.Metric
                        ? InsertUnits.Meters
                        : InsertUnits.Inches;
            }
        }
        this.currentLayoutProperties.units = this.units; // default modelspace
    }
    setLayerPropertiesOverride(func = null) {
        this._layerPropertiesOverride = func;
    }
    _overrideLayerProperties(layers) {
        if (this._layerPropertiesOverride) {
            this._layerPropertiesOverride(layers);
        }
    }
    /** Set the current layout and update layout specific properties. */
    setCurrentLayout(layout, ctb = "") {
        // the given ctb has the highest priority
        if (typeof ctb === "string") {
            if (ctb === "") {
                ctb = typeof this.overrideCtb === "string" ? this.overrideCtb : this.overrideCtb;
            }
            if (ctb === "") {
                ctb = layout.getPlotStyleFilename();
            }
        }
        this.currentLayoutProperties = LayoutProperties.fromLayout(layout);
        this.plotStyles = RenderContext._loadPlotStyleTable(ctb);
        this.layers = new Map();
        if (layout.doc) {
            this.layers = this._setupLayers(layout.doc);
            this._overrideLayerProperties([...this.layers.values()]);
        }
    }
    /** Returns a shallow copy. */
    copy() {
        const ctx = Object.create(RenderContext.prototype);
        Object.assign(ctx, this);
        return ctx;
    }
    /**
     * Where the user has not specified a value, populate configuration fields
     * based on the DXF header values.
     */
    updateConfiguration(config) {
        const changes = {};
        if (config.pdsize === null)
            changes.pdsize = this.pdsize;
        if (config.pdmode === null)
            changes.pdmode = this.pdmode;
        if (config.measurement === null)
            changes.measurement = this.measurement;
        return config.withChanges(changes);
    }
    _setupLayers(doc) {
        const layers = new Map();
        for (const layer of doc.layers) {
            const layerProperties = this.resolveLayerProperties(layer);
            layers.set(layerKey(layerProperties.layer), layerProperties);
        }
        return layers;
    }
    _setupTextStyles(doc) {
        for (const textStyle of doc.styles) {
            this.addTextStyle(textStyle);
        }
    }
    _setupVpLayers(vp) {
        const doc = vp.doc;
        const frozenLayerNames = new Set(vp.frozenLayers.map((n) => layerKey(n)));
        const vpHandle = vp.dxf.handle;
        const layers = new Map();
        for (let layer of doc.layers) {
            layer = layer;
            const overrides = layer.getVpOverrides();
            if (overrides.hasOverrides(vpHandle)) {
                layer = layer.copy();
                RenderContext._applyLayerOverrides(vpHandle, layer, overrides);
            }
            const layerProperties = this.resolveLayerProperties(layer);
            const key = layerKey(layerProperties.layer);
            layers.set(key, layerProperties);
            if (frozenLayerNames.has(key)) {
                layerProperties.isVisible = false;
            }
        }
        return layers;
    }
    static _applyLayerOverrides(vpHandle, layer, overrides) {
        layer.color = overrides.getColor(vpHandle);
        const rgbColor = overrides.getRgb(vpHandle);
        if (rgbColor !== null) {
            layer.rgb = rgbColor;
        }
        layer.transparency = overrides.getTransparency(vpHandle);
        layer.dxf.linetype = overrides.getLinetype(vpHandle);
        layer.dxf.lineweight = overrides.getLineweight(vpHandle);
    }
    fromViewport(vp) {
        if (vp.doc === null) {
            return this;
        }
        const vpCtx = this.copy();
        let ctb = vpCtx.overrideCtb;
        if (ctb === "") {
            ctb = vp.dxf.get("plot_style_name") ?? "";
        }
        if (ctb) {
            vpCtx.plotStyles = RenderContext._loadPlotStyleTable(ctb);
        }
        const layers = vpCtx._setupVpLayers(vp);
        vpCtx.layers = layers;
        vpCtx._overrideLayerProperties([...layers.values()]);
        return vpCtx;
    }
    /** Resolve layer properties. */
    resolveLayerProperties(layer) {
        const properties = new LayerProperties();
        properties.layer = layer.dxf.name;
        properties.pen = layer.dxf.color;
        properties.color = this._trueLayerColor(layer);
        const alpha = transparencyToAlpha(layer.transparency);
        if (alpha < 255) {
            properties.color = setColorAlpha(properties.color, alpha);
        }
        if (!layer.hasDxfAttrib("true_color")) {
            properties.hasAciColor7 = layer.dxf.color === 7;
        }
        properties.linetypeName = String(layer.dxf.linetype).toUpperCase();
        properties.linetypePattern =
            this.linePattern.get(properties.linetypeName) ?? CONTINUOUS_PATTERN;
        properties.lineweight = this._trueLayerLineweight(layer.dxf.lineweight);
        properties.isVisible = layer.isOn() && !layer.isFrozen();
        if (this.exportMode) {
            properties.isVisible = properties.isVisible && Boolean(layer.dxf.plot);
        }
        return properties;
    }
    /** Setup text style properties. */
    addTextStyle(textStyle) {
        const name = tableKey(textStyle.dxf.name);
        const fontFile = textStyle.dxf.font;
        let fontFace = null;
        if (fontFile === "") {
            const [family, italic, bold] = textStyle.getExtendedFontData();
            if (family) {
                fontFace = fonts.findBestMatch({
                    family,
                    weight: bold ? 700 : 400,
                    italic,
                });
            }
        }
        else {
            try {
                fontFace = fonts.resolveFontFace(fontFile, this.shxResolveOrder);
            }
            catch (e) {
                if (e instanceof fonts.FontNotFoundError) {
                    // no fonts available, not even fallback fonts
                }
                else {
                    throw e;
                }
            }
        }
        if (fontFace === null) {
            fontFace = new fonts.FontFace();
        }
        this.fonts.set(name, fontFace);
    }
    _trueLayerColor(layer) {
        if (layer.dxf.hasattr("true_color")) {
            return rgbToHex(layer.rgb);
        }
        else {
            let aci = layer.color;
            if (aci < 1 || aci > 255) {
                aci = 7;
            }
            return this._aciToTrueColor(aci);
        }
    }
    _trueLayerLineweight(lineweight) {
        if (lineweight < 0) {
            return this.defaultLineweight();
        }
        else {
            return lineweight / 100.0;
        }
    }
    static _loadPlotStyleTable(filename) {
        // PORT: upstream resolves the CTB path via
        // filemanagement.find_support_file(...) before acadctb.load(). There is no
        // filesystem support directory in the port, so a missing/unresolvable file
        // is treated as "not found" — acadctb.load() throws and we fall back to the
        // default plot-style table, mirroring upstream's IOError fallback.
        let ctb;
        if (typeof filename === "string") {
            try {
                ctb = acadctb.load(filename);
            }
            catch {
                ctb = acadctb.newCtb();
            }
        }
        else {
            ctb = filename;
        }
        // Colors in CTB files can be RGB but don't have to; initialize colors
        // without RGB values from the default AutoCAD palette:
        for (let aci = 1; aci < 256; aci++) {
            const entry = ctb.get(aci);
            if (entry.hasObjectColor()) {
                const c = int2rgb(DXF_DEFAULT_COLORS[aci]);
                entry.color = [c.r, c.g, c.b];
            }
        }
        return ctb;
    }
    /** Returns `true` if currently inside a block reference (INSERT). */
    get insideBlockReference() {
        return Boolean(this.currentBlockReferenceProperties);
    }
    pushState(blockReference) {
        this._savedStates.push(this.currentBlockReferenceProperties);
        this.currentBlockReferenceProperties = blockReference;
    }
    popState() {
        this.currentBlockReferenceProperties = this._savedStates.pop() ?? null;
    }
    /** Resolve all properties of `entity`. */
    resolveAll(entity) {
        const p = new Properties();
        p.layer = this.resolveLayer(entity);
        const resolvedLayer = layerKey(p.layer);
        p.units = this.resolveUnits();
        p.color = this.resolveColor(entity, resolvedLayer);
        p.pen = this.resolvePen(entity, resolvedLayer);
        const [name, pattern] = this.resolveLinetype(entity, resolvedLayer);
        p.linetypeName = name;
        p.linetypePattern = pattern;
        p.lineweight = this.resolveLineweight(entity, resolvedLayer);
        p.linetypeScale = this.resolveLinetypeScale(entity);
        p.isVisible = this.resolveVisible(entity, resolvedLayer);
        if (entity.isSupportedDxfAttrib("style")) {
            p.font = this.resolveFont(entity);
        }
        if (entity instanceof DXFPolygon) {
            p.filling = this.resolveFilling(entity);
        }
        return p;
    }
    resolveUnits() {
        return this.currentLayoutProperties.units;
    }
    resolveLinetypeScale(entity) {
        return entity.dxf.ltscale * this.linetypeScale;
    }
    /** Resolve the visibility state of `entity`. */
    resolveVisible(entity, resolvedLayer) {
        if (entity instanceof Insert) {
            return !Boolean(entity.dxf.invisible);
        }
        else if (entity instanceof Face3d) {
            return entity.getEdgesVisibility().some((v) => v);
        }
        else if (entity instanceof Viewport) {
            return entity.isVisible;
        }
        const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
        const layerProperties = this.layers.get(entityLayer);
        if (layerProperties && !layerProperties.isVisible) {
            return false;
        }
        else if (entity instanceof Attrib) {
            return !Boolean(entity.dxf.invisible) && !entity.isInvisible;
        }
        else {
            return !Boolean(entity.dxf.invisible);
        }
    }
    /** Resolve the layer of `entity` (relevant inside block references). */
    resolveLayer(entity) {
        let layer = entity.dxf.layer;
        if (layer === "0" && this.insideBlockReference) {
            layer = this.currentBlockReferenceProperties.layer;
        }
        return layer;
    }
    /** Resolve the rgb-color of `entity` as hex string "#RRGGBB" or "#RRGGBBAA". */
    resolveColor(entity, resolvedLayer) {
        let aci;
        if (entity.dxf.hasattr("true_color")) {
            aci = 7;
        }
        else {
            aci = entity.dxf.color; // defaults to BYLAYER
        }
        const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
        const layerProperties = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;
        let color;
        if (aci === constNs.BYLAYER) {
            color = layerProperties.getEntityColorFromLayer(this.currentLayoutProperties.defaultColor);
        }
        else if (aci === constNs.BYBLOCK) {
            if (!this.insideBlockReference) {
                color = this.currentLayoutProperties.defaultColor;
            }
            else {
                color = this.currentBlockReferenceProperties.color;
            }
        }
        else {
            // BYOBJECT
            color = this._trueEntityColor(entity.rgb, aci);
        }
        const alpha = this._entityAlphaStr(entity.dxf.get("transparency"), layerProperties.color);
        return color.slice(0, 7) + alpha;
    }
    /** Resolve the aci-color of `entity` as pen number in range [1..255]. */
    resolvePen(entity, resolvedLayer) {
        let pen = entity.dxf.color; // defaults to BYLAYER
        const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
        const layerProperties = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;
        if (pen === constNs.BYLAYER) {
            pen = layerProperties.pen;
        }
        else if (pen === constNs.BYBLOCK) {
            pen = this.insideBlockReference
                ? this.currentBlockReferenceProperties.pen
                : 7;
        }
        else if (pen === constNs.BYOBJECT) {
            pen = 7;
        }
        return pen;
    }
    /** Returns the alpha value as hex string "xx" or empty string if opaque. */
    _entityAlphaStr(rawTransparency, layerColor) {
        if (rawTransparency === constNs.TRANSPARENCY_BYBLOCK) {
            if (this.insideBlockReference) {
                return this.currentBlockReferenceProperties.color.slice(7);
            }
            return "";
        }
        else if (rawTransparency == null) {
            // No transparency attribute means "by layer" (Python `is None`).
            return layerColor.slice(7);
        }
        const alpha = rawTransparency & 0xff;
        if (alpha < 255) {
            return alpha.toString(16).padStart(2, "0");
        }
        return "";
    }
    /** Resolve the `aci` color as hex color string "#RRGGBB". */
    resolveAciColor(aci, resolvedLayer) {
        let color;
        if (aci === constNs.BYLAYER) {
            const layer = this.layers.get(layerKey(resolvedLayer)) ?? DEFAULT_LAYER_PROPERTIES;
            color = layer.getEntityColorFromLayer(this.currentLayoutProperties.defaultColor);
        }
        else if (aci === constNs.BYBLOCK) {
            color = this.insideBlockReference
                ? this.currentBlockReferenceProperties.color
                : this.currentLayoutProperties.defaultColor;
        }
        else {
            color = this._trueEntityColor(null, aci);
        }
        return color;
    }
    _trueEntityColor(trueColor, aci) {
        if (trueColor !== null) {
            return rgbToHex(trueColor);
        }
        else if (aci > 0 && aci < 256) {
            return this._aciToTrueColor(aci);
        }
        else {
            return this.currentLayoutProperties.defaultColor;
        }
    }
    _aciToTrueColor(aci) {
        if (aci === 7) {
            return this.currentLayoutProperties.defaultColor;
        }
        else {
            return rgbToHex(this.plotStyles.get(aci).color);
        }
    }
    /** Resolve the linetype of `entity`. Returns [upper-case name, pattern]. */
    resolveLinetype(entity, resolvedLayer) {
        const aci = entity.dxf.color;
        if (aci > 0 &&
            aci < 256 &&
            this.plotStyles.get(aci).linetype !== acadctb.OBJECT_LINETYPE) {
            // todo: overriding linetypes by plotstyle table
        }
        let name = entity.dxf.linetype.toUpperCase(); // default 'BYLAYER'
        let pattern;
        if (name === "BYLAYER") {
            const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
            const layer = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;
            name = layer.linetypeName;
            pattern = layer.linetypePattern;
        }
        else if (name === "BYBLOCK") {
            if (this.insideBlockReference) {
                name = this.currentBlockReferenceProperties.linetypeName;
                pattern = this.currentBlockReferenceProperties.linetypePattern;
            }
            else {
                name = "STANDARD";
                pattern = CONTINUOUS_PATTERN;
            }
        }
        else {
            pattern = this.linePattern.get(name) ?? CONTINUOUS_PATTERN;
        }
        return [name, pattern];
    }
    /** Resolve the lineweight of `entity` in mm. */
    resolveLineweight(entity, resolvedLayer) {
        const lineweight = () => {
            const aci = entity.dxf.color;
            if (aci > 0 &&
                aci < 256 &&
                this.plotStyles.get(aci).lineweight !== acadctb.OBJECT_LINEWEIGHT) {
                return this.plotStyles.getLineweight(aci) ?? this.defaultLineweight();
            }
            const lw = entity.dxf.lineweight; // default BYLAYER
            if (lw === constNs.LINEWEIGHT_BYLAYER) {
                const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
                return (this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES).lineweight;
            }
            else if (lw === constNs.LINEWEIGHT_BYBLOCK) {
                return this.insideBlockReference
                    ? this.currentBlockReferenceProperties.lineweight
                    : this.defaultLineweight();
            }
            else if (lw === constNs.LINEWEIGHT_DEFAULT) {
                return this.defaultLineweight();
            }
            else {
                return lw / 100.0;
            }
        };
        return Math.max(0.01, lineweight());
    }
    /** Returns the default lineweight of the document. */
    defaultLineweight() {
        return 0.25;
    }
    /** Resolve the text style of `entity` to a font face; null for default. */
    resolveFont(entity) {
        const style = entity.dxf.get("style", "Standard");
        return this.fonts.get(tableKey(style)) ?? null;
    }
    /** Resolve filling properties (SOLID, GRADIENT, PATTERN) of `entity`. */
    resolveFilling(entity) {
        if (!(entity instanceof DXFPolygon)) {
            return null;
        }
        const polygon = entity;
        const filling = new Filling();
        const setupGradient = () => {
            const gradient = polygon.gradient;
            filling.type = Filling.GRADIENT;
            filling.name = gradient.name.toUpperCase();
            filling.gradientColor1 = rgbToHex(gradient.color1);
            if (gradient.one_color) {
                const c = pyRound(gradient.tint * 255);
                filling.gradientColor2 = rgbToHex([c, c, c]);
            }
            else {
                filling.gradientColor2 = rgbToHex(gradient.color2);
            }
            filling.angle = gradient.rotation;
            filling.gradientCentered = gradient.centered;
        };
        const setupPattern = () => {
            filling.type = Filling.PATTERN;
            filling.name = polygon.dxf.pattern_name.toUpperCase();
            filling.patternScale = polygon.dxf.pattern_scale;
            filling.angle = polygon.dxf.pattern_angle;
            if (polygon.dxf.pattern_double) {
                filling.patternScale *= 2;
            }
            const cached = this._hatchPatternCache.get(filling.name);
            if (cached && cached.length) {
                filling.pattern = cached;
                return;
            }
            const pattern = polygon.pattern;
            if (!pattern) {
                return;
            }
            filling.pattern = scalePattern(pattern.asList(), 1.0 / filling.patternScale, -filling.angle);
            this._hatchPatternCache.set(filling.name, filling.pattern);
        };
        if (polygon.dxf.solid_fill) {
            const gradient = polygon.gradient;
            if (gradient === undefined) {
                filling.type = Filling.SOLID;
            }
            else {
                if (gradient.kind === 0) {
                    filling.type = Filling.SOLID;
                    filling.gradientColor1 = rgbToHex(gradient.color1);
                }
                else {
                    setupGradient();
                }
            }
        }
        else {
            setupPattern();
        }
        return filling;
    }
}
const COLOR_PATTERN = /^#[0-9A-Fa-f]{6,8}$/;
export function isValidColor(color) {
    if (typeof color !== "string") {
        throw new TypeError(`Invalid argument type: ${typeof color}.`);
    }
    if (color.length === 7 || color.length === 9) {
        return COLOR_PATTERN.test(color);
    }
    return false;
}
/** Returns color in hex format "#RRGGBB". */
export function rgbToHex(rgb) {
    let r, g, b;
    if (rgb instanceof RGB) {
        [r, g, b] = [rgb.r, rgb.g, rgb.b];
    }
    else {
        [r, g, b] = [rgb[0], rgb[1], rgb[2]];
    }
    return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}
/** Returns hex string color as RGB. */
export function hexToRgb(hexString) {
    hexString = hexString.replace(/^#+/, "");
    const r = parseInt(hexString.slice(0, 2), 16);
    const g = parseInt(hexString.slice(2, 4), 16);
    const b = parseInt(hexString.slice(4, 6), 16);
    return new RGB(r, g, b);
}
/** Returns `color` including the new `alpha` channel in hex "#RRGGBBAA". */
export function setColorAlpha(color, alpha) {
    if (!color.startsWith("#") || (color.length !== 7 && color.length !== 9)) {
        throw new Error(`invalid RGB color: "${color}"`);
    }
    if (alpha < 0 || alpha >= 256) {
        throw new Error(`alpha out of range: ${alpha}`);
    }
    return color.slice(0, 7) + alpha.toString(16).padStart(2, "0");
}
function transparencyToAlpha(value) {
    value = Math.min(Math.max(0.0, value), 1.0);
    return pyRound((1.0 - value) * 255);
}
function loadLinePattern(linetypes) {
    const pattern = new Map();
    for (const linetype of linetypes) {
        const lt = linetype;
        const name = lt.dxf.name.toUpperCase();
        pattern.set(name, lt.simplifiedLinePattern());
    }
    return pattern;
}
/** Set layer state of `layers` to on/off. */
export function setLayersState(layers, layerNames, state = true) {
    const uniqueLayerNames = new Set([...layerNames].map((n) => layerKey(n)));
    for (const layer of layers) {
        layer.isVisible = uniqueLayerNames.has(layerKey(layer.layer)) ? state : !state;
    }
}
function hex2(x) {
    return Math.trunc(x).toString(16).padStart(2, "0");
}
function dirname(p) {
    const idx = p.replace(/\/+$/, "").lastIndexOf("/");
    return idx <= 0 ? p : p.slice(0, idx);
}
