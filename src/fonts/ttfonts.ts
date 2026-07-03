// Port of upstream/src/ezdxf/fonts/ttfonts.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT: upstream uses fontTools (`TTFont`, glyph pens, `getBestCmap`). Here the
// font is our hand-written {@link TTFont} table parser (ttfParser.ts). The
// `PathPen`/`glyph_set` indirection is unnecessary — glyph outlines come from
// `TTFont.getGlyphPathByGid` directly. Kerning is not implemented (upstream
// default is kerning=False -> `NoKerning`); `KerningTable` is deferred.

import { Matrix44, BoundingBox2d } from "../math/index.js";
import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
import { TTFont, UnsupportedFontError } from "./ttfParser.js";

export const UNICODE_WHITE_SQUARE = 9633; // U+25A1
export const UNICODE_REPLACEMENT_CHAR = 65533; // U+FFFD

/** Kerning that always returns 0 (the ezdxf default). */
export class NoKerning {
  get(_c0: string, _c1: string): number {
    return 0.0;
  }
}

export class TTFontRenderer extends Glyphs {
  font: TTFont;
  cmap: Map<number, number>;
  kerning: NoKerning;
  fontMeasurements: FontMeasurements;
  spaceWidth: number;

  private _glyphPathCache: Map<number, GlyphPath> = new Map();
  private _glyphWidthCache: Map<number, number> = new Map();
  private _undefinedGid = 0; // .notdef

  constructor(font: TTFont, kerning = false) {
    super();
    this.font = font;
    if (!font.hasCmap) {
      throw new UnsupportedFontError(
        `font '${this.fontName}' has no character map.`,
      );
    }
    this.cmap = font.getBestCmap();
    this.kerning = new NoKerning();
    void kerning; // KerningTable deferred (see module header)
    this.fontMeasurements = this._getFontMeasurements();
    this.spaceWidth = this.detectSpaceWidth();
  }

  get fontName(): string {
    return this.font.familyName || "unknown";
  }

  private _getFontMeasurements(): FontMeasurements {
    let bbox = new BoundingBox2d(this.getGlyphPath("x").controlVertices());
    const baseline = bbox.extmin.y;
    const xHeight = bbox.extmax.y - baseline;
    bbox = new BoundingBox2d(this.getGlyphPath("A").controlVertices());
    const capHeight = bbox.extmax.y - baseline;
    bbox = new BoundingBox2d(this.getGlyphPath("p").controlVertices());
    const descenderHeight = baseline - bbox.extmin.y;
    return new FontMeasurements(baseline, capHeight, xHeight, descenderHeight);
  }

  getScalingFactor(capHeight: number): number {
    return (1.0 / this.fontMeasurements.capHeight) * capHeight;
  }

  private gidForChar(char: string): number {
    const cp = char.codePointAt(0);
    if (cp === undefined) {
      return this._undefinedGid;
    }
    return this.cmap.get(cp) ?? this._undefinedGid;
  }

  /** Returns the raw glyph path, without any scaling applied. */
  getGlyphPath(char: string): GlyphPath {
    const gid = this.gidForChar(char);
    const cached = this._glyphPathCache.get(gid);
    if (cached !== undefined) {
      return cached.clone();
    }
    const glyphPath = new GlyphPath(this.font.getGlyphPathByGid(gid));
    this._glyphPathCache.set(gid, glyphPath);
    return glyphPath.clone();
  }

  /** Returns the raw glyph width, without any scaling applied. */
  getGlyphWidth(char: string): number {
    const gid = this.gidForChar(char);
    const cached = this._glyphWidthCache.get(gid);
    if (cached !== undefined) {
      return cached;
    }
    const width = this.font.getAdvanceWidthGid(gid);
    this._glyphWidthCache.set(gid, width);
    return width;
  }

  /** Returns the glyph paths of string `s` as a list, scaled to cap height. */
  getTextGlyphPaths(s: string, capHeight = 1.0, widthFactor = 1.0): GlyphPath[] {
    const glyphPaths: GlyphPath[] = [];
    let xOffset = 0;
    const resizeFactor = this.getScalingFactor(capHeight);
    const yFactor = resizeFactor;
    const xFactor = resizeFactor * widthFactor;
    const m = Matrix44.scale(xFactor, yFactor, 1.0);
    const baselineY = -this.fontMeasurements.baseline * yFactor;
    for (const char of s) {
      m.setRow(3, [xOffset, baselineY, 0, 1]);
      const glyphPath = this.getGlyphPath(char);
      glyphPath.transformInplace(m);
      if (glyphPath.length) {
        glyphPaths.push(glyphPath);
      }
      xOffset += this.getGlyphWidth(char) * xFactor;
    }
    return glyphPaths;
  }

  /** Returns the space width for the raw (unscaled) font. */
  detectSpaceWidth(): number {
    return this.getGlyphWidth(" ");
  }

  getTextLength(s: string, capHeight = 1.0, widthFactor = 1.0): number {
    let width = 0;
    for (const c of s) {
      width += this.getGlyphWidth(c);
    }
    return width * this.getScalingFactor(capHeight) * widthFactor;
  }
}
