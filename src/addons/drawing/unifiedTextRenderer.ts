// Port of upstream/src/ezdxf/addons/drawing/unified_text_renderer.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import * as fonts from "../../fonts/index.js";
import { FontRenderType, AbstractFont } from "../../fonts/index.js";
import type { FontMeasurements } from "../../fonts/index.js";
import type { NumpyPath2d } from "../../npshapes.js";
import { TextRenderer } from "./textRenderer.js";

/** Supports .ttf, .ttc, .otf, .shx, .shp and .lff fonts. */
export class UnifiedTextRenderer extends TextRenderer {
  private _fontCache: Map<string, fonts.AbstractFont> = new Map();

  getFont(fontFace: fonts.FontFace): fonts.AbstractFont {
    if (!fontFace.filename && fontFace.family) {
      const found = fonts.findBestMatch({
        family: fontFace.family,
        weight: fontFace.isBold ? 700 : 400,
        italic: fontFace.isItalic,
      });
      if (found !== null) {
        fontFace = found;
      }
    }
    const key = fontFace.filename.toLowerCase();
    const cached = this._fontCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const abstractFont = fonts.makeFont(fontFace.filename, 1.0);
    this._fontCache.set(key, abstractFont);
    return abstractFont;
  }

  isStrokeFont(fontFace: fonts.FontFace): boolean {
    const abstractFont = this.getFont(fontFace);
    return (
      (abstractFont.constructor as typeof AbstractFont).fontRenderType ===
      FontRenderType.STROKE
    );
  }

  getFontMeasurements(
    fontFace: fonts.FontFace,
    capHeight = 1.0,
  ): FontMeasurements {
    const abstractFont = this.getFont(fontFace);
    return abstractFont.measurements.scale(capHeight);
  }

  getTextPath(
    text: string,
    fontFace: fonts.FontFace,
    capHeight = 1.0,
  ): NumpyPath2d {
    const abstractFont = this.getFont(fontFace);
    return abstractFont.textPathEx(text, capHeight);
  }

  getTextGlyphPaths(
    text: string,
    fontFace: fonts.FontFace,
    capHeight = 1.0,
  ): NumpyPath2d[] {
    const abstractFont = this.getFont(fontFace);
    return abstractFont.textGlyphPaths(text, capHeight);
  }

  getTextLineWidth(
    text: string,
    fontFace: fonts.FontFace,
    capHeight = 1.0,
  ): number {
    const abstractFont = this.getFont(fontFace);
    return abstractFont.textWidthEx(text, capHeight);
  }
}
