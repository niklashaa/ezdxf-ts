// Purpose: read and write AutoCAD CTB files
// Copyright (c) 2010-2023, Manfred Moitzi
// License: MIT License
// IMPORTANT: use only standard 7-Bit ascii code
//
// PORT of ezdxf/addons/acadctb.py
//
// PORT (compression boundary): upstream reads/writes zlib-compressed CTB/STB
// files. Node has `node:zlib`, browsers do not. The `load()`/`save()`
// functions are Node-only (they use `node:fs` + `node:zlib`). For browser
// usage inflate the file yourself and feed the decoded text to the public
// `parse()` method, e.g.:
//
//     const styles = new ColorDependentPlotStyles();
//     styles.parse(new TextDecoder().decode(inflatedBytesWithoutTrailingNul));
//
// The low-level `readCtbInflated()` / `readStbInflated()` helpers accept a
// pre-inflated (decompressed) `Uint8Array` payload for callers that inflate
// with their own (browser) zlib implementation.
//
// PORT (naming): snake_case functions/methods/properties → camelCase per
// CONVENTIONS.md; module constants keep SCREAMING_SNAKE_CASE. Python
// `__getitem__`/`__setitem__` on the plot-style tables map to `get()`/`set()`.

import { readFileSync, writeFileSync } from "node:fs";
import { inflateSync, deflateSync } from "node:zlib";

export const END_STYLE_BUTT = 0;
export const END_STYLE_SQUARE = 1;
export const END_STYLE_ROUND = 2;
export const END_STYLE_DIAMOND = 3;
export const END_STYLE_OBJECT = 4;

export const JOIN_STYLE_MITER = 0;
export const JOIN_STYLE_BEVEL = 1;
export const JOIN_STYLE_ROUND = 2;
export const JOIN_STYLE_DIAMOND = 3;
export const JOIN_STYLE_OBJECT = 5;

export const FILL_STYLE_SOLID = 64;
export const FILL_STYLE_CHECKERBOARD = 65;
export const FILL_STYLE_CROSSHATCH = 66;
export const FILL_STYLE_DIAMONDS = 67;
export const FILL_STYLE_HORIZONTAL_BARS = 68;
export const FILL_STYLE_SLANT_LEFT = 69;
export const FILL_STYLE_SLANT_RIGHT = 70;
export const FILL_STYLE_SQUARE_DOTS = 71;
export const FILL_STYLE_VERICAL_BARS = 72;
export const FILL_STYLE_OBJECT = 73;

export const DITHERING_ON = 1; // bit coded color_policy
export const GRAYSCALE_ON = 2; // bit coded color_policy
export const NAMED_COLOR = 4; // bit coded color_policy

export const AUTOMATIC = 0;
export const OBJECT_LINEWEIGHT = 0;
export const OBJECT_LINETYPE = 31;
export const OBJECT_COLOR = -1;
export const OBJECT_COLOR2 = -1006632961;

export const STYLE_COUNT = 255;

export const DEFAULT_LINE_WEIGHTS: readonly number[] = [
  0.0, 0.05, 0.09, 0.1, 0.13, 0.15, 0.18, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5,
  0.53, 0.6, 0.65, 0.7, 0.8, 0.9, 1.0, 1.06, 1.2, 1.4, 1.58, 2.0, 2.11,
];

// color_type: (thx to Rammi)

// Take color from layer, ignore other bytes.
export const COLOR_BY_LAYER = 0xc0;
// Take color from insertion, ignore other bytes
export const COLOR_BY_BLOCK = 0xc1;
// RGB value, other bytes are R,G,B.
export const COLOR_RGB = 0xc2;
// ACI, AutoCAD color index, other bytes are 0,0,index ???
export const COLOR_ACI = 0xc3;

export function colorName(index: number): string {
  return `Color_${index + 1}`;
}

export function getBool(value: string | boolean): boolean {
  if (typeof value === "string") {
    const upperstr = value.toUpperCase();
    if (upperstr === "TRUE") {
      return true;
    } else if (upperstr === "FALSE") {
      return false;
    } else {
      throw new Error(`Unknown bool value '${value}'.`);
    }
  }
  return value;
}

// PORT: `array("f", ...)` in Python stores 32-bit floats. `f32()` truncates a
// double to float32 precision so that lineweight-table `.indexOf()` lookups
// reproduce the exact CPython `array('f').index(value)` behavior.
function f32(x: number): number {
  return Math.fround(x);
}

// PORT: Python `int(value)` where `value` may be a string parsed from the file.
function toInt(value: unknown, dflt: number): number {
  if (value === undefined || value === null) return dflt;
  if (typeof value === "number") return Math.trunc(value);
  const n = parseInt(String(value).trim(), 10);
  return Number.isNaN(n) ? dflt : n;
}

function toFloat(value: unknown, dflt: number): number {
  if (value === undefined || value === null) return dflt;
  if (typeof value === "number") return value;
  const n = Number(String(value).trim());
  return Number.isNaN(n) ? dflt : n;
}

function toStr(value: unknown, dflt: string): string {
  if (value === undefined || value === null) return dflt;
  return String(value);
}

// PORT: Python `str(float)` — String() matches CPython float repr for the
// simple values stored in CTB/STB files.
function pyFloatStr(x: number): string {
  return String(x);
}

/**
 * A file-like text stream. PORT of Python's `io.StringIO` for the `write()`
 * methods which take a text stream argument.
 */
export interface TextStream {
  write(s: string): void;
}

export class StringIO implements TextStream {
  private buf = "";
  write(s: string): void {
    this.buf += s;
  }
  getvalue(): string {
    return this.buf;
  }
  close(): void {
    // no-op
  }
}

type PlotStyleData = Record<string, unknown>;

export class PlotStyle {
  parent: PlotStyleTable | null;
  index: number;
  name: string;
  localizedName: string;
  description: string;
  private _color: number;
  private _colorType: number;
  private _modeColor: number | undefined;
  private _colorPolicy: number;
  physicalPenNumber: number;
  virtualPenNumber: number;
  screen: number;
  linepatternSize: number;
  linetype: number;
  adaptiveLinetype: boolean;
  lineweight: number;
  endStyle: number;
  joinStyle: number;
  fillStyle: number;

  constructor(
    index: number,
    data: PlotStyleData | null = null,
    parent: PlotStyleTable | null = null,
  ) {
    const d: PlotStyleData = data || {};
    this.parent = parent;
    this.index = Math.trunc(index);
    this.name = toStr(d["name"], colorName(index));
    this.localizedName = toStr(d["localized_name"], colorName(index));
    this.description = toStr(d["description"], "");
    // do not set _color, _modeColor or _colorPolicy directly
    // use the color setter, and the getters/setters dithering and grayscale
    this._color = toInt(d["color"], OBJECT_COLOR);
    this._colorType = COLOR_RGB;
    if (this._color !== OBJECT_COLOR) {
      this._modeColor = toInt(d["mode_color"], this._color);
    }
    this._colorPolicy = toInt(d["color_policy"], DITHERING_ON);
    this.physicalPenNumber = toInt(d["physical_pen_number"], AUTOMATIC);
    this.virtualPenNumber = toInt(d["virtual_pen_number"], AUTOMATIC);
    this.screen = toInt(d["screen"], 100);
    this.linepatternSize = toFloat(d["linepattern_size"], 0.5);
    this.linetype = toInt(d["linetype"], OBJECT_LINETYPE); // 0 .. 30
    this.adaptiveLinetype = getBool(
      (d["adaptive_linetype"] as string | boolean | undefined) ?? true,
    );

    // lineweight index
    this.lineweight = toInt(d["lineweight"], OBJECT_LINEWEIGHT);
    this.endStyle = toInt(d["end_style"], END_STYLE_OBJECT);
    this.joinStyle = toInt(d["join_style"], JOIN_STYLE_OBJECT);
    this.fillStyle = toInt(d["fill_style"], FILL_STYLE_OBJECT);
  }

  /**
   * Get style color as `[r, g, b]` tuple or `null`, if style has object color.
   */
  get color(): readonly [number, number, number] | null {
    if (this.hasObjectColor()) {
      return null; // object color
    } else {
      const [r, g, b] = int2color(this._modeColor as number);
      return [r, g, b];
    }
  }

  /** Set color as RGB values. */
  set color(rgb: readonly [number, number, number]) {
    const [r, g, b] = rgb;
    // when defining a user-color, `mode_color` represents the real true_color
    // as (r, g, b) tuple and color_type = COLOR_RGB (0xC2); AutoCAD corrects
    // the `color` value itself, so we mirror it from `mode_color`.
    this._modeColor = modeColor2int(r, g, b, this._colorType);
    this._color = this._modeColor;
  }

  get colorType(): number | null {
    if (this.hasObjectColor()) {
      return null; // object color
    } else {
      return this._colorType;
    }
  }

  set colorType(value: number) {
    this._colorType = value;
  }

  /** Set color to object color. */
  setObjectColor(): void {
    this._color = OBJECT_COLOR;
    this._modeColor = OBJECT_COLOR;
  }

  /**
   * Set `lineweight` in millimeters. Use `0.0` to set lineweight by object.
   */
  setLineweight(lineweight: number): void {
    if (this.parent === null) throw new Error("parent required");
    this.lineweight = this.parent.getLineweightIndex(lineweight);
  }

  /**
   * Returns the lineweight in millimeters or `0.0` for use entity lineweight.
   */
  getLineweight(): number {
    if (this.parent === null) throw new Error("parent required");
    return this.parent.lineweights[this.lineweight]!;
  }

  /** `true` if style has object color. */
  hasObjectColor(): boolean {
    return this._color === OBJECT_COLOR || this._color === OBJECT_COLOR2;
  }

  /** ACI in range from 1 to 255. Has no meaning for named plot styles. */
  get aci(): number {
    return this.index + 1;
  }

  get dithering(): boolean {
    return Boolean(this._colorPolicy & DITHERING_ON);
  }

  set dithering(status: boolean) {
    if (status) {
      this._colorPolicy |= DITHERING_ON;
    } else {
      this._colorPolicy &= ~DITHERING_ON;
    }
  }

  get grayscale(): boolean {
    return Boolean(this._colorPolicy & GRAYSCALE_ON);
  }

  set grayscale(status: boolean) {
    if (status) {
      this._colorPolicy |= GRAYSCALE_ON;
    } else {
      this._colorPolicy &= ~GRAYSCALE_ON;
    }
  }

  get namedColor(): boolean {
    return Boolean(this._colorPolicy & NAMED_COLOR);
  }

  set namedColor(status: boolean) {
    if (status) {
      this._colorPolicy |= NAMED_COLOR;
    } else {
      this._colorPolicy &= ~NAMED_COLOR;
    }
  }

  /** Write style data to file-like object `stream`. */
  write(stream: TextStream): void {
    const index = this.index;
    stream.write(` ${index}{\n`);
    stream.write(`  name="${this.name}\n`);
    stream.write(`  localized_name="${this.localizedName}\n`);
    stream.write(`  description="${this.description}\n`);
    stream.write(`  color=${this._color}\n`);
    if (this._color !== OBJECT_COLOR) {
      stream.write(`  mode_color=${this._modeColor}\n`);
    }
    stream.write(`  color_policy=${this._colorPolicy}\n`);
    stream.write(`  physical_pen_number=${this.physicalPenNumber}\n`);
    stream.write(`  virtual_pen_number=${this.virtualPenNumber}\n`);
    stream.write(`  screen=${this.screen}\n`);
    stream.write(`  linepattern_size=${pyFloatStr(this.linepatternSize)}\n`);
    stream.write(`  linetype=${this.linetype}\n`);
    stream.write(
      `  adaptive_linetype=${String(Boolean(this.adaptiveLinetype)).toUpperCase()}\n`,
    );
    stream.write(`  lineweight=${this.lineweight}\n`);
    stream.write(`  fill_style=${this.fillStyle}\n`);
    stream.write(`  end_style=${this.endStyle}\n`);
    stream.write(`  join_style=${this.joinStyle}\n`);
    stream.write(" }\n");
  }
}

/** PlotStyle container */
export abstract class PlotStyleTable {
  description: string;
  scaleFactor: number;
  applyFactor: boolean;
  customLineweightDisplayUnits: number;
  lineweights: number[];

  constructor(description = "", scaleFactor = 1.0, applyFactor = false) {
    this.description = description;
    this.scaleFactor = scaleFactor;
    this.applyFactor = applyFactor;

    // set customLineweightDisplayUnits to 1 for showing lineweight in inch in
    // AutoCAD CTB editor window, but lineweight is always defined in mm
    this.customLineweightDisplayUnits = 0;
    this.lineweights = DEFAULT_LINE_WEIGHTS.map(f32);
  }

  /**
   * Get index of `lineweight` in the lineweight table or append `lineweight`
   * to lineweight table.
   */
  getLineweightIndex(lineweight: number): number {
    const idx = this.lineweights.indexOf(lineweight);
    if (idx !== -1) {
      return idx;
    }
    this.lineweights.push(f32(lineweight));
    return this.lineweights.length - 1;
  }

  /** Argument `index` is the lineweight table index, not the ACI. */
  setTableLineweight(index: number, lineweight: number): number {
    if (index >= 0 && index < this.lineweights.length) {
      this.lineweights[index] = f32(lineweight);
      return index;
    }
    this.lineweights.push(f32(lineweight));
    return this.lineweights.length - 1;
  }

  /** Returns lineweight in millimeters of lineweight table entry `index`. */
  getTableLineweight(index: number): number {
    return this.lineweights[index]!;
  }

  /** Save CTB or STB file as `filename` to the file system. (Node-only) */
  save(filename: string): void {
    const chunks: Uint8Array[] = [];
    const stream: BinaryStream = {
      write(data: Uint8Array): void {
        chunks.push(data);
      },
    };
    this.write(stream);
    writeFileSync(filename, concatBytes(chunks));
  }

  /** Compress and write the CTB or STB file to binary `stream`. */
  write(stream: BinaryStream): void {
    const memfile = new StringIO();
    this.writeContent(memfile);
    memfile.write(String.fromCharCode(0)); // end of file
    const body = memfile.getvalue();
    memfile.close();
    _compress(stream, body);
  }

  abstract writeContent(stream: TextStream): void;

  /** Write custom lineweight table to text `stream`. */
  _writeLineweights(stream: TextStream): void {
    stream.write("custom_lineweight_table{\n");
    this.lineweights.forEach((weight, index) => {
      stream.write(` ${index}=${weight.toFixed(2)}\n`);
    });
    stream.write("}\n");
  }

  /** Parse plot styles from CTB string `text`. */
  parse(text: string): void {
    const setLineweights = (
      lineweights: Record<string, string> | null | undefined,
    ): void => {
      if (lineweights === null || lineweights === undefined) {
        return;
      }
      const keys = Object.keys(lineweights);
      this.lineweights = new Array<number>(keys.length).fill(0.0);
      for (const [key, value] of Object.entries(lineweights)) {
        this.lineweights[toInt(key, 0)] = f32(toFloat(value, 0.0));
      }
    };

    const parser = new PlotStyleFileParser(text);
    this.description = toStr(parser.get("description", ""), "");
    this.scaleFactor = toFloat(parser.get("scale_factor", 1.0), 1.0);
    this.applyFactor = getBool(
      parser.get("apply_factor", true) as string | boolean,
    );
    this.customLineweightDisplayUnits = toInt(
      parser.get("custom_lineweight_display_units", 0),
      0,
    );
    setLineweights(
      parser.get("custom_lineweight_table", null) as Record<
        string,
        string
      > | null,
    );
    this.loadStyles(
      parser.get("plot_style", {}) as Record<string, PlotStyleData>,
    );
  }

  abstract loadStyles(styles: Record<string, PlotStyleData>): void;
}

export class ColorDependentPlotStyles extends PlotStyleTable {
  private _styles: PlotStyle[];

  constructor(description = "", scaleFactor = 1.0, applyFactor = false) {
    super(description, scaleFactor, applyFactor);
    this._styles = [];
    for (let index = 0; index < STYLE_COUNT; index++) {
      this._styles.push(new PlotStyle(index, null, this));
    }
    // 1-based array: insert dummy value for index 0
    this._styles.unshift(new PlotStyle(256));
  }

  /** Returns PlotStyle for ACI `aci`. (Python `__getitem__`) */
  get(aci: number): PlotStyle {
    if (aci > 0 && aci < 256) {
      return this._styles[aci]!;
    } else {
      throw new RangeError(String(aci));
    }
  }

  /** Set plot `style` for `aci`. (Python `__setitem__`) */
  set(aci: number, style: PlotStyle): void {
    if (aci > 0 && aci < 256) {
      style.parent = this;
      this._styles[aci] = style;
    } else {
      throw new RangeError(String(aci));
    }
  }

  /** Iterable of all plot styles. */
  *[Symbol.iterator](): IterableIterator<PlotStyle> {
    for (let i = 1; i < this._styles.length; i++) {
      yield this._styles[i]!;
    }
  }

  /** Set `aci` to new attributes defined by `data` dict. */
  newStyle(aci: number, data: PlotStyleData | null = null): PlotStyle {
    // ctb table index = aci - 1
    // ctb table starts with index 0, where aci == 0 means BYBLOCK
    const style = new PlotStyle(aci - 1, data);
    style.colorType = COLOR_RGB;
    this.set(aci, style);
    return style;
  }

  /** Returns the assigned lineweight for PlotStyle `aci` in millimeter. */
  getLineweight(aci: number): number | null {
    const style = this.get(aci);
    const lineweight = style.getLineweight();
    if (lineweight === 0.0) {
      return null;
    } else {
      return lineweight;
    }
  }

  /** Write the CTB-file to text `stream`. */
  writeContent(stream: TextStream): void {
    this._writeHeader(stream);
    this._writeAciTable(stream);
    this._writePlotStyles(stream);
    this._writeLineweights(stream);
  }

  /** Write header values of CTB-file to text `stream`. */
  _writeHeader(stream: TextStream): void {
    stream.write(`description="${this.description}\n`);
    stream.write("aci_table_available=TRUE\n");
    stream.write(`scale_factor=${this.scaleFactor.toFixed(1)}\n`);
    stream.write(`apply_factor=${String(this.applyFactor).toUpperCase()}\n`);
    stream.write(
      `custom_lineweight_display_units=${this.customLineweightDisplayUnits}\n`,
    );
  }

  /** Write AutoCAD Color Index table to text `stream`. */
  _writeAciTable(stream: TextStream): void {
    stream.write("aci_table{\n");
    for (const style of this) {
      const index = style.index;
      stream.write(` ${index}="${colorName(index)}\n`);
    }
    stream.write("}\n");
  }

  /** Write user styles to text `stream`. */
  _writePlotStyles(stream: TextStream): void {
    stream.write("plot_style{\n");
    for (const style of this) {
      style.write(stream);
    }
    stream.write("}\n");
  }

  loadStyles(styles: Record<string, PlotStyleData>): void {
    for (const [indexStr, styleData] of Object.entries(styles)) {
      const index = toInt(indexStr, 0);
      const style = new PlotStyle(index, styleData);
      style.colorType = COLOR_RGB;
      const aci = index + 1;
      this.set(aci, style);
    }
  }
}

export class NamedPlotStyles extends PlotStyleTable {
  private _styles: Map<string, PlotStyle>;

  constructor(description = "", scaleFactor = 1.0, applyFactor = false) {
    super(description, scaleFactor, applyFactor);
    const normal = new PlotStyle(0, {
      name: "Normal",
      localized_name: "Normal",
    });
    this._styles = new Map<string, PlotStyle>([["Normal", normal]]);
  }

  /** Iterable of all plot style names. */
  *[Symbol.iterator](): IterableIterator<string> {
    yield* this.keys();
  }

  /** Returns PlotStyle by `name`. (Python `__getitem__`) */
  get(name: string): PlotStyle {
    const style = this._styles.get(name);
    if (style === undefined) {
      throw new Error(`KeyError: ${name}`);
    }
    return style;
  }

  /** Delete plot style `name`. Plot style 'Normal' is not deletable. */
  del(name: string): void {
    if (name !== "Normal") {
      this._styles.delete(name);
    } else {
      throw new Error("Can't delete plot style 'Normal'. ");
    }
  }

  /** Iterable of all plot style names. */
  keys(): IterableIterator<string> {
    const keys = new Set(this._styles.keys());
    keys.delete("Normal");
    const result = ["Normal", ...Array.from(keys).sort()];
    return result[Symbol.iterator]();
  }

  /** Iterable of all plot styles as [name, PlotStyle] tuples. */
  *items(): IterableIterator<[string, PlotStyle]> {
    for (const key of this.keys()) {
      yield [key, this._styles.get(key)!];
    }
  }

  /** Iterable of all PlotStyle objects. */
  *values(): IterableIterator<PlotStyle> {
    for (const [, value] of this.items()) {
      yield value;
    }
  }

  /**
   * Create new PlotStyle `name` by attribute dict `data`, replaces existing
   * PlotStyle objects.
   */
  newStyle(
    name: string,
    data: PlotStyleData | null = null,
    localizedName: string | null = null,
  ): PlotStyle {
    if (name.toLowerCase() === "Normal") {
      throw new Error("Can't replace or modify plot style 'Normal'. ");
    }
    const d: PlotStyleData = { ...(data || {}) };
    d["name"] = name;
    d["localized_name"] = localizedName || name;
    const index = this._styles.size;
    const style = new PlotStyle(index, d, this);
    style.colorType = COLOR_ACI;
    style.namedColor = true;
    this._styles.set(name, style);
    return style;
  }

  /** Returns the assigned lineweight for PlotStyle `name` in millimeter. */
  getLineweight(name: string): number | null {
    const style = this.get(name);
    const lineweight = style.getLineweight();
    if (lineweight === 0.0) {
      return null;
    } else {
      return lineweight;
    }
  }

  /** Write the STB-file to text `stream`. */
  writeContent(stream: TextStream): void {
    this._writeHeader(stream);
    this._writePlotStyles(stream);
    this._writeLineweights(stream);
  }

  /** Write header values of STB-file to text `stream`. */
  _writeHeader(stream: TextStream): void {
    stream.write(`description="${this.description}\n`);
    stream.write("aci_table_available=FALSE\n");
    stream.write(`scale_factor=${this.scaleFactor.toFixed(1)}\n`);
    stream.write(`apply_factor=${String(this.applyFactor).toUpperCase()}\n`);
    stream.write(
      `custom_lineweight_display_units=${this.customLineweightDisplayUnits}\n`,
    );
  }

  /** Write user styles to text `stream`. */
  _writePlotStyles(stream: TextStream): void {
    stream.write("plot_style{\n");
    let index = 0;
    for (const style of this.values()) {
      style.index = index;
      style.write(stream);
      index += 1;
    }
    stream.write("}\n");
  }

  loadStyles(styles: Record<string, PlotStyleData>): void {
    for (const [indexStr, styleData] of Object.entries(styles)) {
      const index = toInt(indexStr, 0);
      const style = new PlotStyle(index, styleData);
      style.colorType = COLOR_ACI;
      this._styles.set(style.name, style);
    }
  }
}

/** Read a CTB-file from a pre-inflated (decompressed) payload. */
export function readCtbInflated(content: Uint8Array): ColorDependentPlotStyles {
  const styles = new ColorDependentPlotStyles();
  styles.parse(new TextDecoder().decode(content));
  return styles;
}

/** Read a STB-file from a pre-inflated (decompressed) payload. */
export function readStbInflated(content: Uint8Array): NamedPlotStyles {
  const styles = new NamedPlotStyles();
  styles.parse(new TextDecoder().decode(content));
  return styles;
}

function _readCtb(content: Uint8Array): ColorDependentPlotStyles {
  return readCtbInflated(_decompress(content));
}

function _readStb(content: Uint8Array): NamedPlotStyles {
  return readStbInflated(_decompress(content));
}

/** Load the CTB or STB file `filename` from file system. (Node-only) */
export function load(
  filename: string,
): ColorDependentPlotStyles | NamedPlotStyles {
  const content: Uint8Array = readFileSync(filename);
  const lower = filename.toLowerCase();
  if (lower.endsWith(".ctb")) {
    return _readCtb(content);
  } else if (lower.endsWith(".stb")) {
    return _readStb(content);
  } else {
    throw new Error(`Invalid file type: "${filename}"`);
  }
}

/** Create a new CTB file. */
export function newCtb(): ColorDependentPlotStyles {
  return new ColorDependentPlotStyles();
}

/** Create a new STB file. */
export function newStb(): NamedPlotStyles {
  return new NamedPlotStyles();
}

/** A binary output stream. PORT of Python's binary `BinaryIO` for `write()`. */
export interface BinaryStream {
  write(data: Uint8Array): void;
}

/** Read and decompress the file content from a compressed byte buffer. */
function _decompress(content: Uint8Array): Uint8Array {
  const data: Uint8Array = inflateSync(content.subarray(60));
  return data.subarray(0, data.length - 1); // truncate trailing \nul
}

/** Compress `content` and write to binary `stream`. */
function _compress(stream: BinaryStream, content: string): void {
  const encoded = new TextEncoder().encode(content);
  const compBody: Uint8Array = deflateSync(encoded);
  const adlerChksum = adler32(compBody);
  stream.write(
    new TextEncoder().encode(
      "PIAFILEVERSION_2.0,CTBVER1,compress\r\npmzlibcodec",
    ),
  );
  // PORT: struct.pack("LLL", ...) — CTB files use three little-endian uint32
  // (the format the reference writer produces; the reader skips a fixed 60
  // header bytes = 48 string bytes + 12 packed bytes).
  const header = new Uint8Array(12);
  const view = new DataView(header.buffer);
  view.setUint32(0, adlerChksum >>> 0, true);
  view.setUint32(4, content.length >>> 0, true);
  view.setUint32(8, compBody.length >>> 0, true);
  stream.write(header);
  stream.write(compBody);
}

// PORT: Node's `node:zlib` has no `adler32`; implement it (used only for the
// checksum written into the CTB/STB header).
function adler32(data: Uint8Array): number {
  const MOD = 65521;
  let a = 1;
  let b = 0;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]!) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * A very simple CTB/STB file parser. CTB/STB files are created by
 * applications, so the file structure should be correct in the most cases.
 */
export class PlotStyleFileParser {
  data: Record<string, unknown>;

  constructor(text: string) {
    this.data = {};
    for (const [element, value] of PlotStyleFileParser.iteritems(text)) {
      this.data[element] = value;
    }
  }

  /** Iterate over all first level (start at col 0) elements. */
  static *iteritems(
    text: string,
  ): Generator<[string, string | Record<string, unknown>]> {
    const lines = text.split("\n");
    let lineIndex = 0;

    const getName = (): string => {
      const line = lines[lineIndex]!;
      let name: string;
      if (line.endsWith("{")) {
        // start of a list like 'plot_style{'
        name = line.slice(0, -1);
      } else {
        // simple name=value line
        name = line.split("=", 1)[0]!;
      }
      return name.trim();
    };

    const getMapping = (): Record<string, unknown> => {
      const endOfList = (): boolean => lines[lineIndex]!.endsWith("}");
      const data: Record<string, unknown> = {};
      while (!endOfList()) {
        const name = getName();
        const value = getValue(); // get value or sub-list
        data[name] = value;
      }
      lineIndex += 1;
      return data; // skip '}' - end of list
    };

    const getValue = (): string | Record<string, unknown> => {
      const line = lines[lineIndex]!;
      if (line.endsWith("{")) {
        // start of a list
        lineIndex += 1;
        return getMapping();
      } else {
        // it's a simple name=value line
        // PORT: Python str.split("=", 1)[1] — split on first "=" only.
        const eq = line.indexOf("=");
        const value = sanitizedValue(line.slice(eq + 1));
        lineIndex += 1;
        return value;
      }
    };

    const skipEmptyLines = (): void => {
      while (lineIndex < lines.length && lines[lineIndex]!.length === 0) {
        lineIndex += 1;
      }
    };

    while (lineIndex < lines.length) {
      const name = getName();
      const value = getValue();
      yield [name, value];
      skipEmptyLines();
    }
  }

  get(name: string, dflt: unknown): unknown {
    return name in this.data ? this.data[name] : dflt;
  }
}

export function sanitizedValue(value: string): string {
  value = value.trim();
  if (value.startsWith('"')) {
    // strings: <name>="string
    return value.slice(1);
  }

  // remove unknown appendix like this: "0.0076200000000 (+7.Z+"8V?S_LC )"
  // the pattern is "<float|int> (<some data>)", see issue #1069
  if (value.endsWith(")")) {
    return value.split(" ")[0]!;
  }
  return value;
}

/** Convert color integer value from CTB-file to `[r, g, b, color_type]`. */
export function int2color(color: number): [number, number, number, number] {
  // PORT: Python ints are arbitrary-precision two's complement; `mode_color`
  // values are negative. Normalize to an unsigned 32-bit value first so the
  // byte extraction matches CPython's `color & 0xFF...` semantics.
  const u = ((color % 0x100000000) + 0x100000000) % 0x100000000;
  const colorType = (u >>> 24) & 0xff;
  const red = (u >>> 16) & 0xff;
  const green = (u >>> 8) & 0xff;
  const blue = u & 0xff;
  return [red, green, blue, colorType];
}

/** Convert mode_color (r, g, b, color_type) tuple to integer. */
export function modeColor2int(
  red: number,
  green: number,
  blue: number,
  colorType: number = COLOR_RGB,
): number {
  return -color2int(red, green, blue, colorType);
}

/** Convert color (r, g, b, color_type) to integer. */
export function color2int(
  red: number,
  green: number,
  blue: number,
  colorType: number,
): number {
  // PORT: `-(...) & 0xFFFFFFFF` in Python yields an unsigned 32-bit value.
  const s = colorType * 0x1000000 + red * 0x10000 + green * 0x100 + blue;
  return (0x100000000 - s) % 0x100000000;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
