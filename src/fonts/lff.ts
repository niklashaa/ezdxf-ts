// Port of upstream/src/ezdxf/fonts/lff.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Basic tools for the LibreCAD Font Format:
// https://github.com/Rallaz/LibreCAD/wiki/lff-definition
//
// PORT: pure text parsing; `loads(text)` takes the decoded font text. The
// glyph renderer (GlyphCache) mirrors upstream and uses the ported
// `path.add2dPolyline` + `Path.extendMultiPath`.

import { Vec2, BoundingBox2d, Matrix44, OCS } from "../math/index.js";
import { Path, tools as pathTools } from "../path/index.js";
import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";

export function loads(s: string): LCFont {
  const lines = s.split("\n");
  const [name, letterSpacing, wordSpacing] = parseProperties(lines);
  const lcf = new LCFont(name, letterSpacing, wordSpacing);
  for (const [glyph, parentCode] of parseGlyphs(lines)) {
    lcf.add(glyph, parentCode);
  }
  return lcf;
}

export class LCFont {
  name: string;
  letterSpacing: number;
  wordSpacing: number;
  private _glyphs: Map<number, Glyph> = new Map();

  constructor(name = "", letterSpacing = 0.0, wordSpacing = 0.0) {
    this.name = name;
    this.letterSpacing = letterSpacing;
    this.wordSpacing = wordSpacing;
  }

  get length(): number {
    return this._glyphs.size;
  }

  getItem(item: number): Glyph {
    const g = this._glyphs.get(item);
    if (g === undefined) {
      throw new Error(`KeyError: ${item}`);
    }
    return g;
  }

  has(item: number): boolean {
    return this._glyphs.has(item);
  }

  add(glyph: Glyph, parentCode = 0): void {
    if (parentCode) {
      const parentGlyph = this._glyphs.get(parentCode);
      if (parentGlyph === undefined) {
        return;
      }
      glyph = parentGlyph.extend(glyph);
    }
    this._glyphs.set(glyph.code, glyph);
  }

  get(code: number): Glyph | null {
    return this._glyphs.get(code) ?? null;
  }
}

// A polyline is a sequence of vertices; each vertex is [x, y] or [x, y, bulge].
export type Polyline = readonly (readonly number[])[];

export class Glyph {
  code: number;
  polylines: readonly Polyline[];

  constructor(code: number, polylines: readonly Polyline[]) {
    this.code = code;
    this.polylines = [...polylines];
  }

  extend(glyph: Glyph): Glyph {
    const polylines = [...this.polylines, ...glyph.polylines];
    return new Glyph(glyph.code, polylines);
  }

  toPath(): GlyphPath {
    const finalPath = new Path();
    const ocs = new OCS();
    for (const polyline of this.polylines) {
      const p = new Path(); // empty path is required
      pathTools.add2dPolyline(p, [...convertBulgeValues(polyline)], false, ocs, 0);
      finalPath.extendMultiPath(p);
    }
    return new GlyphPath(finalPath);
  }
}

export function* convertBulgeValues(
  polyline: Polyline,
): IterableIterator<readonly number[]> {
  // In DXF the bulge value is always stored at the start vertex of the arc.
  const lastIndex = polyline.length - 1;
  for (let index = 0; index < polyline.length; index++) {
    const vertex = polyline[index]!;
    let bulge = 0.0;
    if (index < lastIndex) {
      const nextVertex = polyline[index + 1]!;
      if (nextVertex.length > 2) {
        bulge = nextVertex[2]!;
      }
    }
    yield [vertex[0]!, vertex[1]!, bulge];
  }
}

export function parseProperties(lines: string[]): [string, number, number] {
  let fontName = "";
  let letterSpacing = 0.0;
  let wordSpacing = 0.0;
  for (let line of lines) {
    line = line.trim();
    if (!line.startsWith("#")) {
      continue;
    }
    const idx = line.indexOf(":");
    if (idx === -1) {
      continue;
    }
    let name = line.slice(0, idx);
    const value = line.slice(idx + 1);
    name = name.slice(1).trim();
    if (name === "Name") {
      fontName = value.trim();
    } else if (name === "LetterSpacing") {
      const v = parseFloatStrict(value);
      if (v !== null) {
        letterSpacing = v;
      }
    } else if (name === "WordSpacing") {
      const v = parseFloatStrict(value);
      if (v !== null) {
        wordSpacing = v;
      }
    }
  }
  return [fontName, letterSpacing, wordSpacing];
}

/** Python float(str) semantics: strips whitespace, requires the whole string
 *  to be numeric, else raises ValueError (here: returns null). */
function parseFloatStrict(s: string): number | null {
  const t = s.trim();
  if (t === "") {
    return null;
  }
  const v = Number(t);
  if (Number.isNaN(v)) {
    return null;
  }
  return v;
}

export function* scanGlyphs(lines: Iterable<string>): IterableIterator<string[]> {
  let glyph: string[] = [];
  for (const line of lines) {
    if (line.startsWith("[")) {
      if (glyph.length) {
        yield glyph;
      }
      glyph = [];
    }
    if (line) {
      glyph.push(line);
    }
  }
  if (glyph.length) {
    yield glyph;
  }
}

export function* stripClutter(lines: string[]): IterableIterator<string> {
  for (let line of lines) {
    line = line.trim();
    if (!line.startsWith("#")) {
      yield line;
    }
  }
}

const HEXDIGITS = new Set("0123456789abcdefABCDEF");

export function scanIntEx(s: string): number {
  if (s.length === 0) {
    return 0;
  }
  let end = s.indexOf("]");
  if (end === -1) {
    end = s.length;
  }
  let inner = s.slice(1, end).toLowerCase();
  inner = [...inner].filter((c) => HEXDIGITS.has(c)).join("");
  const v = parseInt(inner, 16);
  if (Number.isNaN(v)) {
    return 0;
  }
  return v;
}

export function* parseGlyphs(
  lines: string[],
): IterableIterator<[Glyph, number]> {
  for (const glyphLines of scanGlyphs(stripClutter(lines))) {
    let parentCode = 0;
    const glyph = [...glyphLines];
    const line = glyph.shift()!;
    if (line[0] !== "[") {
      continue;
    }
    let code: number;
    const closeIdx = line.indexOf("]");
    const inner = closeIdx === -1 ? "" : line.slice(1, closeIdx);
    const parsed = parseInt(inner, 16);
    if (closeIdx !== -1 && inner !== "" && !Number.isNaN(parsed) && isPureHex(inner)) {
      code = parsed;
    } else {
      code = scanIntEx(line);
    }
    if (code === 0) {
      continue;
    }
    // PORT: upstream indexes glyph[0] unconditionally (IndexError on a header-
    // only glyph). Guard the empty case so a glyph with no polyline lines is
    // yielded with empty polylines instead of throwing.
    const next = glyph[0];
    if (next !== undefined && next.startsWith("C")) {
      glyph.shift();
      const pc = parseInt(next.slice(1), 16);
      if (Number.isNaN(pc) || !isPureHex(next.slice(1))) {
        continue;
      }
      parentCode = pc;
    }
    const polylines = [...parsePolylines(glyph)];
    yield [new Glyph(code, polylines), parentCode];
  }
}

/** Matches Python int(s, 16): only 0-9a-fA-F (optional leading sign) allowed. */
function isPureHex(s: string): boolean {
  const t = s.trim();
  if (t === "") {
    return false;
  }
  const body = t[0] === "+" || t[0] === "-" ? t.slice(1) : t;
  if (body === "") {
    return false;
  }
  for (const c of body) {
    if (!HEXDIGITS.has(c)) {
      return false;
    }
  }
  return true;
}

export function* parsePolylines(lines: Iterable<string>): IterableIterator<Polyline> {
  for (const line of lines) {
    const polyline: number[][] = [];
    for (const vertex of line.split(";")) {
      const values = toFloats(vertex.split(","));
      if (values.length > 1) {
        polyline.push(values.slice(0, 3));
      }
    }
    yield polyline;
  }
}

export function toFloats(values: Iterable<string>): number[] {
  const strip = (value: string): number => {
    if (value.startsWith("A")) {
      value = value.slice(1);
    }
    const v = Number(value.trim());
    if (value.trim() === "" || Number.isNaN(v)) {
      return 0.0;
    }
    return v;
  };
  return [...values].map(strip);
}

export class GlyphCache extends Glyphs {
  font: LCFont;
  private _glyphCache: Map<number, GlyphPath> = new Map();
  private _advanceWidthCache: Map<number, number> = new Map();
  spaceWidth: number;
  emptyBox: GlyphPath;
  fontMeasurements: FontMeasurements;

  constructor(font: LCFont) {
    super();
    this.font = font;
    this.spaceWidth = this.font.wordSpacing;
    this.emptyBox = this.getEmptyBox();
    this.fontMeasurements = this._getFontMeasurements();
  }

  getScalingFactor(capHeight: number): number {
    const ch = this.fontMeasurements.capHeight;
    if (ch === 0) {
      return 1.0;
    }
    return capHeight / ch;
  }

  getEmptyBox(): GlyphPath {
    const glyphA = this.getShape(65);
    const box = new BoundingBox2d(glyphA.controlVertices());
    const height = box.size.y;
    const width = box.size.x;
    const start = glyphA.start;
    const p = new Path(start);
    p.lineTo(start.add(new Vec2(width, 0)));
    p.lineTo(start.add(new Vec2(width, height)));
    p.lineTo(start.add(new Vec2(0, height)));
    p.close();
    p.moveTo(glyphA.end);
    return new GlyphPath(p);
  }

  private _renderShape(shapeNumber: number): GlyphPath {
    const glyph = this.font.get(shapeNumber);
    if (glyph === null) {
      if (shapeNumber > 32) {
        return this.emptyBox;
      }
      throw new PyValueError("space and non-printable characters are not glyphs");
    }
    return glyph.toPath();
  }

  getShape(shapeNumber: number): GlyphPath {
    if (shapeNumber <= 32) {
      throw new PyValueError("space and non-printable characters are not glyphs");
    }
    const cached = this._glyphCache.get(shapeNumber);
    if (cached !== undefined) {
      return cached.clone();
    }
    const glyph = this._renderShape(shapeNumber);
    this._glyphCache.set(shapeNumber, glyph);
    let advanceWidth = 0.0;
    if (glyph.length) {
      const box = glyph.bbox();
      advanceWidth = box.extmax.x + this.font.letterSpacing;
    }
    this._advanceWidthCache.set(shapeNumber, advanceWidth);
    return glyph.clone();
  }

  getAdvanceWidth(shapeNumber: number): number {
    if (shapeNumber < 32) {
      return 0.0;
    }
    if (shapeNumber === 32) {
      return this.spaceWidth;
    }
    const cached = this._advanceWidthCache.get(shapeNumber);
    if (cached !== undefined) {
      return cached;
    }
    this.getShape(shapeNumber);
    return this._advanceWidthCache.get(shapeNumber)!;
  }

  private _getFontMeasurements(): FontMeasurements {
    // ignore last move_to command, which places the pen at the start of the
    // following glyph
    let bbox = new BoundingBox2d(this.getShape("x".charCodeAt(0)).controlVertices());
    const baseline = bbox.extmin.y;
    const xHeight = bbox.extmax.y - baseline;

    bbox = new BoundingBox2d(this.getShape("A".charCodeAt(0)).controlVertices());
    const capHeight = bbox.extmax.y - baseline;
    bbox = new BoundingBox2d(this.getShape("p".charCodeAt(0)).controlVertices());
    const descenderHeight = baseline - bbox.extmin.y;
    return new FontMeasurements(baseline, capHeight, xHeight, descenderHeight);
  }

  getTextLength(text: string, capHeight: number, widthFactor = 1.0): number {
    const scalingFactor = this.getScalingFactor(capHeight) * widthFactor;
    let total = 0;
    for (const c of text) {
      total += this.getAdvanceWidth(c.codePointAt(0)!);
    }
    return total * scalingFactor;
  }

  getTextGlyphPaths(text: string, capHeight: number, widthFactor = 1.0): GlyphPath[] {
    const glyphPaths: GlyphPath[] = [];
    const sy = this.getScalingFactor(capHeight);
    const sx = sy * widthFactor;
    const m = Matrix44.scale(sx, sy, 1);
    let currentLocation = 0.0;
    for (const c of text) {
      const shapeNumber = c.codePointAt(0)!;
      if (shapeNumber > 32) {
        const glyph = this.getShape(shapeNumber);
        const r = m.getRow(3);
        m.setRow(3, [currentLocation, r[1]!, r[2]!, r[3]!]);
        glyph.transformInplace(m);
        glyphPaths.push(glyph);
      }
      currentLocation += this.getAdvanceWidth(shapeNumber) * sx;
    }
    return glyphPaths;
  }
}

class PyValueError extends Error {}
