// Port of upstream/src/ezdxf/addons/drawing/properties.py
// Copyright (c) 2020-2023, Manfred Moitzi / Matthew Broadway
// License: MIT License
import { pyRound } from "../../python.js";
import { RGB, int2rgb, DXF_DEFAULT_COLORS } from "../../colors.js";
import * as acadctb from "../acadctb.js";
import { Configuration } from "./config.js";
import type { Color } from "./typeHints.js";
import {
  Attrib,
  Insert,
  Face3d,
  Viewport,
  Layer,
  type Linetype,
  type Textstyle,
  type LayerOverrides,
} from "../../entities/index.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { CONTINUOUS_PATTERN } from "../../entities/ltype.js";
import { DXFPolygon } from "../../entities/polygon.js";
import { InsertUnits, Measurement } from "../../enums.js";
import { makeTableKey as layerKey } from "../../lldxf/validator.js";
import * as constNs from "../../lldxf/const.js";
import * as fonts from "../../fonts/index.js";
import { scalePattern, type HatchPatternType } from "../../tools/pattern.js";
import type { Drawing } from "../../document.js";
import type { Layout } from "../../layouts/layout.js";

// PORT: `acadctb` is ported concurrently as src/addons/acadctb.ts. This module
// consumes: ColorDependentPlotStyles, load(), newCtb(), OBJECT_LINETYPE,
// OBJECT_LINEWEIGHT, and per-aci entries via ctb.get(aci) with .color /
// .linetype / .lineweight / .hasObjectColor(), plus ctb.getLineweight(aci).
type CTB = acadctb.ColorDependentPlotStyles;

export { layerKey };
const tableKey = layerKey;
export const MODEL_SPACE_BG_COLOR = "#212830";
export const PAPER_SPACE_BG_COLOR = "#ffffff";
export const VIEWPORT_COLOR = "#aaaaaa"; // arbitrary choice
export const OLE2FRAME_COLOR = "#89adba"; // arbitrary choice

export function isDarkColor(color: Color, dark = 0.2): boolean {
  return RGB.fromHex(color).luminance <= dark;
}

export class Filling {
  static readonly SOLID = 0;
  static readonly PATTERN = 1;
  static readonly GRADIENT = 2;

  type = Filling.SOLID;
  name = "SOLID";
  angle = 0.0; // in degrees
  gradientColor1: Color | null = null;
  gradientColor2: Color | null = null;
  gradientCentered = 0.0;
  patternScale = 1.0;
  pattern: HatchPatternType = [];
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
  linetypePattern: readonly number[] = CONTINUOUS_PATTERN;
  linetypeScale = 1.0;
  lineweight = 0.25; // in mm
  isVisible = true;
  layer = "0";
  font: fonts.FontFace | null = null; // null: use default font
  filling: Filling | null = null;
  units: InsertUnits = InsertUnits.Unitless;

  toString(): string {
    return `(${this.color}, ${this.linetypeName}, ${this.lineweight}, "${this.layer}")`;
  }

  /** Returns color as RGB. */
  get rgb(): RGB {
    return RGB.fromHex(this.color);
  }

  /** Returns perceived color luminance in range [0, 1] from dark to light. */
  get luminance(): number {
    return this.rgb.luminance;
  }
}

/**
 * The condensed properties handed to the backend. PORT: upstream is a
 * NamedTuple; here it is an immutable class with tuple-like helpers used by the
 * recorder (`key4`) and DXF backend (`key`).
 */
export class BackendProperties {
  readonly color: Color;
  readonly lineweight: number; // in mm
  readonly layer: string;
  readonly pen: number; // equals the ACI (1-255), for pen based backends
  readonly handle: string; // top level entity handle

  constructor(
    color: Color = "#000000",
    lineweight = 0.25,
    layer = "0",
    pen = 1,
    handle = "",
  ) {
    this.color = color;
    this.lineweight = lineweight;
    this.layer = layer;
    this.pen = pen;
    this.handle = handle;
  }

  /** Returns color as RGB. */
  get rgb(): RGB {
    return RGB.fromHex(this.color);
  }

  /** Returns perceived color luminance in range [0, 1] from dark to light. */
  get luminance(): number {
    return this.rgb.luminance;
  }

  /** Stable hash key of the first 4 fields (color, lineweight, layer, pen). */
  key4(): string {
    return JSON.stringify([this.color, this.lineweight, this.layer, this.pen]);
  }

  /** Stable hash key of all 5 fields. */
  key(): string {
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
  getEntityColorFromLayer(fg: Color): Color {
    return this.hasAciColor7 ? fg : this.color;
  }
}

const DEFAULT_LAYER_PROPERTIES = new LayerProperties();

export class LayoutProperties {
  name: string;
  units: InsertUnits;
  private _backgroundColor = "";
  private _defaultColor = "";
  private _hasDarkBackground = false;

  constructor(
    name: string,
    backgroundColor: Color,
    foregroundColor: Color | null = null,
    units: InsertUnits = InsertUnits.Unitless,
    darkBackground: boolean | null = null,
  ) {
    this.name = name;
    this.units = units;
    this.setColors(backgroundColor, foregroundColor);
    if (darkBackground !== null) {
      this._hasDarkBackground = darkBackground;
    }
  }

  /** Returns the default layout background color. */
  get backgroundColor(): Color {
    return this._backgroundColor;
  }

  /** Returns the default layout foreground color. */
  get defaultColor(): Color {
    return this._defaultColor;
  }

  /** Returns `true` if the actual background-color is "dark". */
  get hasDarkBackground(): boolean {
    return this._hasDarkBackground;
  }

  static modelspace(units: InsertUnits = InsertUnits.Unitless): LayoutProperties {
    return new LayoutProperties("Model", MODEL_SPACE_BG_COLOR, null, units);
  }

  static fromLayout(layout: Layout, units: number | null = null): LayoutProperties {
    const bg = layout.name === "Model" ? MODEL_SPACE_BG_COLOR : PAPER_SPACE_BG_COLOR;
    if (units === null) {
      units = layout.units;
    }
    return new LayoutProperties(layout.name, bg, null, units as InsertUnits);
  }

  /** Setup default layout colors. Format "#RRGGBB" or "#RRGGBBAA". */
  setColors(bg: Color, fg: Color | null = null): void {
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
    } else {
      this._defaultColor = this._hasDarkBackground ? "#ffffff" : "#000000";
    }
  }
}

export type LayerPropsOverride = (layers: LayerProperties[]) => void;

/**
 * The render context for a DXF document. Resolves the properties of DXF
 * entities from the context they reside in to actual values.
 */
export class RenderContext {
  private _savedStates: (Properties | null)[] = [];
  linePattern: Map<string, readonly number[]> = new Map();
  currentBlockReferenceProperties: Properties | null = null;
  exportMode: boolean;
  overrideCtb: string | CTB;
  layers: Map<string, LayerProperties> = new Map();
  fonts: Map<string, fonts.FontFace> = new Map();
  units: InsertUnits = InsertUnits.Unitless; // modelspace units
  linetypeScale = 1.0;
  measurement: Measurement = Measurement.Imperial;
  pdsize = 0;
  pdmode = 0;
  documentDir: string | null = null;
  private _hatchPatternCache: Map<string, HatchPatternType> = new Map();
  currentLayoutProperties: LayoutProperties = LayoutProperties.modelspace();
  plotStyles: CTB;
  shxResolveOrder: string;
  private _layerPropertiesOverride: LayerPropsOverride | null = null;

  constructor(
    doc: Drawing | null = null,
    opts: { ctb?: string | CTB; exportMode?: boolean } = {},
  ) {
    this.exportMode = opts.exportMode ?? false;
    this.overrideCtb = opts.ctb ?? "";
    this.plotStyles = RenderContext._loadPlotStyleTable(this.overrideCtb);
    // Order for resolving SHX fonts: 1. TrueType; 2. SHX; 3. LFF
    this.shxResolveOrder = "tsl";

    if (doc) {
      this.linePattern = loadLinePattern(doc.linetypes);
      this.setCurrentLayout(doc.modelspace());
      this.linetypeScale = doc.header.get("$LTSCALE", 1.0) as number;
      this.pdsize = doc.header.get("$PDSIZE", 1.0) as number;
      this.pdmode = doc.header.get("$PDMODE", 0) as number;
      const filename = doc.filename;
      if (filename != null) {
        this.documentDir = dirname(filename.replace(/\\/g, "/"));
      }
      this._setupTextStyles(doc);
      const insunits = doc.header.get("$INSUNITS", 0) as number;
      this.units = insunits in InsertUnits ? (insunits as InsertUnits) : InsertUnits.Unitless;
      const meas = doc.header.get("$MEASUREMENT", 0) as number;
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

  setLayerPropertiesOverride(func: LayerPropsOverride | null = null): void {
    this._layerPropertiesOverride = func;
  }

  private _overrideLayerProperties(layers: LayerProperties[]): void {
    if (this._layerPropertiesOverride) {
      this._layerPropertiesOverride(layers);
    }
  }

  /** Set the current layout and update layout specific properties. */
  setCurrentLayout(layout: Layout, ctb: string | CTB = ""): void {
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
      this.layers = this._setupLayers(layout.doc as unknown as Drawing);
      this._overrideLayerProperties([...this.layers.values()]);
    }
  }

  /** Returns a shallow copy. */
  copy(): RenderContext {
    const ctx = Object.create(RenderContext.prototype) as RenderContext;
    Object.assign(ctx, this);
    return ctx;
  }

  /**
   * Where the user has not specified a value, populate configuration fields
   * based on the DXF header values.
   */
  updateConfiguration(config: Configuration): Configuration {
    const changes: Record<string, unknown> = {};
    if (config.pdsize === null) changes.pdsize = this.pdsize;
    if (config.pdmode === null) changes.pdmode = this.pdmode;
    if (config.measurement === null) changes.measurement = this.measurement;
    return config.withChanges(changes);
  }

  private _setupLayers(doc: Drawing): Map<string, LayerProperties> {
    const layers = new Map<string, LayerProperties>();
    for (const layer of doc.layers) {
      const layerProperties = this.resolveLayerProperties(layer as Layer);
      layers.set(layerKey(layerProperties.layer), layerProperties);
    }
    return layers;
  }

  private _setupTextStyles(doc: Drawing): void {
    for (const textStyle of doc.styles) {
      this.addTextStyle(textStyle as Textstyle);
    }
  }

  private _setupVpLayers(vp: Viewport): Map<string, LayerProperties> {
    const doc = vp.doc! as unknown as Drawing;
    const frozenLayerNames = new Set(vp.frozenLayers.map((n) => layerKey(n)));
    const vpHandle = vp.dxf.handle as string;
    const layers = new Map<string, LayerProperties>();
    for (let layer of doc.layers) {
      layer = layer as Layer;
      const overrides = (layer as Layer).getVpOverrides();
      if (overrides.hasOverrides(vpHandle)) {
        layer = (layer as Layer).copy() as Layer;
        RenderContext._applyLayerOverrides(vpHandle, layer as Layer, overrides);
      }
      const layerProperties = this.resolveLayerProperties(layer as Layer);
      const key = layerKey(layerProperties.layer);
      layers.set(key, layerProperties);
      if (frozenLayerNames.has(key)) {
        layerProperties.isVisible = false;
      }
    }
    return layers;
  }

  private static _applyLayerOverrides(
    vpHandle: string,
    layer: Layer,
    overrides: LayerOverrides,
  ): void {
    layer.color = overrides.getColor(vpHandle);
    const rgbColor = overrides.getRgb(vpHandle);
    if (rgbColor !== null) {
      layer.rgb = rgbColor;
    }
    layer.transparency = overrides.getTransparency(vpHandle);
    layer.dxf.linetype = overrides.getLinetype(vpHandle);
    layer.dxf.lineweight = overrides.getLineweight(vpHandle);
  }

  fromViewport(vp: Viewport): RenderContext {
    if (vp.doc === null) {
      return this;
    }
    const vpCtx = this.copy();
    let ctb: string | CTB = vpCtx.overrideCtb;
    if (ctb === "") {
      ctb = (vp.dxf.get("plot_style_name") as string) ?? "";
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
  resolveLayerProperties(layer: Layer): LayerProperties {
    const properties = new LayerProperties();
    properties.layer = layer.dxf.name as string;
    properties.pen = layer.dxf.color as number;
    properties.color = this._trueLayerColor(layer);

    const alpha = transparencyToAlpha(layer.transparency);
    if (alpha < 255) {
      properties.color = setColorAlpha(properties.color, alpha);
    }

    if (!layer.hasDxfAttrib("true_color")) {
      properties.hasAciColor7 = (layer.dxf.color as number) === 7;
    }

    properties.linetypeName = String(layer.dxf.linetype).toUpperCase();
    properties.linetypePattern =
      this.linePattern.get(properties.linetypeName) ?? CONTINUOUS_PATTERN;
    properties.lineweight = this._trueLayerLineweight(layer.dxf.lineweight as number);
    properties.isVisible = layer.isOn() && !layer.isFrozen();
    if (this.exportMode) {
      properties.isVisible = properties.isVisible && Boolean(layer.dxf.plot);
    }
    return properties;
  }

  /** Setup text style properties. */
  addTextStyle(textStyle: Textstyle): void {
    const name = tableKey(textStyle.dxf.name as string);
    const fontFile = textStyle.dxf.font as string;
    let fontFace: fonts.FontFace | null = null;
    if (fontFile === "") {
      const [family, italic, bold] = textStyle.getExtendedFontData();
      if (family) {
        fontFace = fonts.findBestMatch({
          family,
          weight: bold ? 700 : 400,
          italic,
        });
      }
    } else {
      try {
        fontFace = fonts.resolveFontFace(fontFile, this.shxResolveOrder);
      } catch (e) {
        if (e instanceof fonts.FontNotFoundError) {
          // no fonts available, not even fallback fonts
        } else {
          throw e;
        }
      }
    }
    if (fontFace === null) {
      fontFace = new fonts.FontFace();
    }
    this.fonts.set(name, fontFace);
  }

  private _trueLayerColor(layer: Layer): Color {
    if (layer.dxf.hasattr("true_color")) {
      return rgbToHex(layer.rgb!);
    } else {
      let aci = layer.color;
      if (aci < 1 || aci > 255) {
        aci = 7;
      }
      return this._aciToTrueColor(aci);
    }
  }

  private _trueLayerLineweight(lineweight: number): number {
    if (lineweight < 0) {
      return this.defaultLineweight();
    } else {
      return lineweight / 100.0;
    }
  }

  private static _loadPlotStyleTable(filename: string | CTB): CTB {
    // PORT: upstream resolves the CTB path via
    // filemanagement.find_support_file(...) before acadctb.load(). There is no
    // filesystem support directory in the port, so a missing/unresolvable file
    // is treated as "not found" — acadctb.load() throws and we fall back to the
    // default plot-style table, mirroring upstream's IOError fallback.
    let ctb: CTB;
    if (typeof filename === "string") {
      try {
        ctb = acadctb.load(filename) as CTB;
      } catch {
        ctb = acadctb.newCtb();
      }
    } else {
      ctb = filename;
    }
    // Colors in CTB files can be RGB but don't have to; initialize colors
    // without RGB values from the default AutoCAD palette:
    for (let aci = 1; aci < 256; aci++) {
      const entry = ctb.get(aci);
      if (entry.hasObjectColor()) {
        const c = int2rgb(DXF_DEFAULT_COLORS[aci]!);
        entry.color = [c.r, c.g, c.b];
      }
    }
    return ctb;
  }

  /** Returns `true` if currently inside a block reference (INSERT). */
  get insideBlockReference(): boolean {
    return Boolean(this.currentBlockReferenceProperties);
  }

  pushState(blockReference: Properties): void {
    this._savedStates.push(this.currentBlockReferenceProperties);
    this.currentBlockReferenceProperties = blockReference;
  }

  popState(): void {
    this.currentBlockReferenceProperties = this._savedStates.pop() ?? null;
  }

  /** Resolve all properties of `entity`. */
  resolveAll(entity: DXFGraphic): Properties {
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

  resolveUnits(): InsertUnits {
    return this.currentLayoutProperties.units;
  }

  resolveLinetypeScale(entity: DXFGraphic): number {
    return (entity.dxf.ltscale as number) * this.linetypeScale;
  }

  /** Resolve the visibility state of `entity`. */
  resolveVisible(entity: DXFGraphic, resolvedLayer?: string): boolean {
    if (entity instanceof Insert) {
      return !Boolean(entity.dxf.invisible);
    } else if (entity instanceof Face3d) {
      return entity.getEdgesVisibility().some((v) => v);
    } else if (entity instanceof Viewport) {
      return entity.isVisible;
    }

    const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
    const layerProperties = this.layers.get(entityLayer);
    if (layerProperties && !layerProperties.isVisible) {
      return false;
    } else if (entity instanceof Attrib) {
      return !Boolean(entity.dxf.invisible) && !entity.isInvisible;
    } else {
      return !Boolean(entity.dxf.invisible);
    }
  }

  /** Resolve the layer of `entity` (relevant inside block references). */
  resolveLayer(entity: DXFGraphic): string {
    let layer = entity.dxf.layer as string;
    if (layer === "0" && this.insideBlockReference) {
      layer = this.currentBlockReferenceProperties!.layer;
    }
    return layer;
  }

  /** Resolve the rgb-color of `entity` as hex string "#RRGGBB" or "#RRGGBBAA". */
  resolveColor(entity: DXFGraphic, resolvedLayer?: string): Color {
    let aci: number;
    if (entity.dxf.hasattr("true_color")) {
      aci = 7;
    } else {
      aci = entity.dxf.color as number; // defaults to BYLAYER
    }

    const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
    const layerProperties = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;

    let color: Color;
    if (aci === constNs.BYLAYER) {
      color = layerProperties.getEntityColorFromLayer(
        this.currentLayoutProperties.defaultColor,
      );
    } else if (aci === constNs.BYBLOCK) {
      if (!this.insideBlockReference) {
        color = this.currentLayoutProperties.defaultColor;
      } else {
        color = this.currentBlockReferenceProperties!.color;
      }
    } else {
      // BYOBJECT
      color = this._trueEntityColor(entity.rgb, aci);
    }
    const alpha = this._entityAlphaStr(
      entity.dxf.get("transparency") as number | null | undefined,
      layerProperties.color,
    );
    return color.slice(0, 7) + alpha;
  }

  /** Resolve the aci-color of `entity` as pen number in range [1..255]. */
  resolvePen(entity: DXFGraphic, resolvedLayer?: string): number {
    let pen = entity.dxf.color as number; // defaults to BYLAYER
    const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
    const layerProperties = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;

    if (pen === constNs.BYLAYER) {
      pen = layerProperties.pen;
    } else if (pen === constNs.BYBLOCK) {
      pen = this.insideBlockReference
        ? this.currentBlockReferenceProperties!.pen
        : 7;
    } else if (pen === constNs.BYOBJECT) {
      pen = 7;
    }
    return pen;
  }

  /** Returns the alpha value as hex string "xx" or empty string if opaque. */
  private _entityAlphaStr(
    rawTransparency: number | null | undefined,
    layerColor: Color,
  ): string {
    if (rawTransparency === constNs.TRANSPARENCY_BYBLOCK) {
      if (this.insideBlockReference) {
        return this.currentBlockReferenceProperties!.color.slice(7);
      }
      return "";
    } else if (rawTransparency == null) {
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
  resolveAciColor(aci: number, resolvedLayer: string): Color {
    let color: Color;
    if (aci === constNs.BYLAYER) {
      const layer =
        this.layers.get(layerKey(resolvedLayer)) ?? DEFAULT_LAYER_PROPERTIES;
      color = layer.getEntityColorFromLayer(
        this.currentLayoutProperties.defaultColor,
      );
    } else if (aci === constNs.BYBLOCK) {
      color = this.insideBlockReference
        ? this.currentBlockReferenceProperties!.color
        : this.currentLayoutProperties.defaultColor;
    } else {
      color = this._trueEntityColor(null, aci);
    }
    return color;
  }

  private _trueEntityColor(
    trueColor: RGB | readonly number[] | null,
    aci: number,
  ): Color {
    if (trueColor !== null) {
      return rgbToHex(trueColor);
    } else if (aci > 0 && aci < 256) {
      return this._aciToTrueColor(aci);
    } else {
      return this.currentLayoutProperties.defaultColor;
    }
  }

  private _aciToTrueColor(aci: number): Color {
    if (aci === 7) {
      return this.currentLayoutProperties.defaultColor;
    } else {
      return rgbToHex(this.plotStyles.get(aci).color!);
    }
  }

  /** Resolve the linetype of `entity`. Returns [upper-case name, pattern]. */
  resolveLinetype(
    entity: DXFGraphic,
    resolvedLayer?: string,
  ): [string, readonly number[]] {
    const aci = entity.dxf.color as number;
    if (
      aci > 0 &&
      aci < 256 &&
      this.plotStyles.get(aci).linetype !== acadctb.OBJECT_LINETYPE
    ) {
      // todo: overriding linetypes by plotstyle table
    }
    let name = (entity.dxf.linetype as string).toUpperCase(); // default 'BYLAYER'
    let pattern: readonly number[];
    if (name === "BYLAYER") {
      const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
      const layer = this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES;
      name = layer.linetypeName;
      pattern = layer.linetypePattern;
    } else if (name === "BYBLOCK") {
      if (this.insideBlockReference) {
        name = this.currentBlockReferenceProperties!.linetypeName;
        pattern = this.currentBlockReferenceProperties!.linetypePattern;
      } else {
        name = "STANDARD";
        pattern = CONTINUOUS_PATTERN;
      }
    } else {
      pattern = this.linePattern.get(name) ?? CONTINUOUS_PATTERN;
    }
    return [name, pattern];
  }

  /** Resolve the lineweight of `entity` in mm. */
  resolveLineweight(entity: DXFGraphic, resolvedLayer?: string): number {
    const lineweight = (): number => {
      const aci = entity.dxf.color as number;
      if (
        aci > 0 &&
        aci < 256 &&
        this.plotStyles.get(aci).lineweight !== acadctb.OBJECT_LINEWEIGHT
      ) {
        return this.plotStyles.getLineweight(aci) ?? this.defaultLineweight();
      }
      const lw = entity.dxf.lineweight as number; // default BYLAYER
      if (lw === constNs.LINEWEIGHT_BYLAYER) {
        const entityLayer = resolvedLayer ?? layerKey(this.resolveLayer(entity));
        return (this.layers.get(entityLayer) ?? DEFAULT_LAYER_PROPERTIES).lineweight;
      } else if (lw === constNs.LINEWEIGHT_BYBLOCK) {
        return this.insideBlockReference
          ? this.currentBlockReferenceProperties!.lineweight
          : this.defaultLineweight();
      } else if (lw === constNs.LINEWEIGHT_DEFAULT) {
        return this.defaultLineweight();
      } else {
        return lw / 100.0;
      }
    };
    return Math.max(0.01, lineweight());
  }

  /** Returns the default lineweight of the document. */
  defaultLineweight(): number {
    return 0.25;
  }

  /** Resolve the text style of `entity` to a font face; null for default. */
  resolveFont(entity: DXFGraphic): fonts.FontFace | null {
    const style = entity.dxf.get("style", "Standard") as string;
    return this.fonts.get(tableKey(style)) ?? null;
  }

  /** Resolve filling properties (SOLID, GRADIENT, PATTERN) of `entity`. */
  resolveFilling(entity: DXFGraphic): Filling | null {
    if (!(entity instanceof DXFPolygon)) {
      return null;
    }
    const polygon = entity;
    const filling = new Filling();

    const setupGradient = (): void => {
      const gradient = polygon.gradient!;
      filling.type = Filling.GRADIENT;
      filling.name = gradient.name.toUpperCase();
      filling.gradientColor1 = rgbToHex(gradient.color1);
      if (gradient.one_color) {
        const c = pyRound(gradient.tint * 255);
        filling.gradientColor2 = rgbToHex([c, c, c]);
      } else {
        filling.gradientColor2 = rgbToHex(gradient.color2);
      }
      filling.angle = gradient.rotation;
      filling.gradientCentered = gradient.centered;
    };

    const setupPattern = (): void => {
      filling.type = Filling.PATTERN;
      filling.name = (polygon.dxf.pattern_name as string).toUpperCase();
      filling.patternScale = polygon.dxf.pattern_scale as number;
      filling.angle = polygon.dxf.pattern_angle as number;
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
      filling.pattern = scalePattern(
        pattern.asList() as unknown as HatchPatternType,
        1.0 / filling.patternScale,
        -filling.angle,
      );
      this._hatchPatternCache.set(filling.name, filling.pattern);
    };

    if (polygon.dxf.solid_fill) {
      const gradient = polygon.gradient;
      if (gradient === undefined) {
        filling.type = Filling.SOLID;
      } else {
        if (gradient.kind === 0) {
          filling.type = Filling.SOLID;
          filling.gradientColor1 = rgbToHex(gradient.color1);
        } else {
          setupGradient();
        }
      }
    } else {
      setupPattern();
    }
    return filling;
  }
}

const COLOR_PATTERN = /^#[0-9A-Fa-f]{6,8}$/;

export function isValidColor(color: Color): boolean {
  if (typeof color !== "string") {
    throw new TypeError(`Invalid argument type: ${typeof color}.`);
  }
  if (color.length === 7 || color.length === 9) {
    return COLOR_PATTERN.test(color);
  }
  return false;
}

/** Returns color in hex format "#RRGGBB". */
export function rgbToHex(rgb: RGB | readonly number[]): Color {
  let r: number, g: number, b: number;
  if (rgb instanceof RGB) {
    [r, g, b] = [rgb.r, rgb.g, rgb.b];
  } else {
    [r, g, b] = [rgb[0]!, rgb[1]!, rgb[2]!];
  }
  return `#${hex2(r)}${hex2(g)}${hex2(b)}`;
}

/** Returns hex string color as RGB. */
export function hexToRgb(hexString: Color): RGB {
  hexString = hexString.replace(/^#+/, "");
  const r = parseInt(hexString.slice(0, 2), 16);
  const g = parseInt(hexString.slice(2, 4), 16);
  const b = parseInt(hexString.slice(4, 6), 16);
  return new RGB(r, g, b);
}

/** Returns `color` including the new `alpha` channel in hex "#RRGGBBAA". */
export function setColorAlpha(color: Color, alpha: number): Color {
  if (!color.startsWith("#") || (color.length !== 7 && color.length !== 9)) {
    throw new Error(`invalid RGB color: "${color}"`);
  }
  if (alpha < 0 || alpha >= 256) {
    throw new Error(`alpha out of range: ${alpha}`);
  }
  return color.slice(0, 7) + alpha.toString(16).padStart(2, "0");
}

function transparencyToAlpha(value: number): number {
  value = Math.min(Math.max(0.0, value), 1.0);
  return pyRound((1.0 - value) * 255);
}

function loadLinePattern(linetypes: Iterable<unknown>): Map<string, readonly number[]> {
  const pattern = new Map<string, readonly number[]>();
  for (const linetype of linetypes) {
    const lt = linetype as Linetype;
    const name = (lt.dxf.name as string).toUpperCase();
    pattern.set(name, lt.simplifiedLinePattern());
  }
  return pattern;
}

/** Set layer state of `layers` to on/off. */
export function setLayersState(
  layers: LayerProperties[],
  layerNames: Iterable<string>,
  state = true,
): void {
  const uniqueLayerNames = new Set([...layerNames].map((n) => layerKey(n)));
  for (const layer of layers) {
    layer.isVisible = uniqueLayerNames.has(layerKey(layer.layer)) ? state : !state;
  }
}

function hex2(x: number): string {
  return Math.trunc(x).toString(16).padStart(2, "0");
}

function dirname(p: string): string {
  const idx = p.replace(/\/+$/, "").lastIndexOf("/");
  return idx <= 0 ? p : p.slice(0, idx);
}
