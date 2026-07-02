// Port of upstream/src/ezdxf/fonts/fonts.py  (MINIMAL SHIM)
// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// PORT SCOPE / DEVIATIONS
// -----------------------
// This is the phase-5 subset of `ezdxf.fonts.fonts` needed by `disassemble.ts`
// and `tools/text.ts`. Only the font-measurement surface is ported:
//
//   * `AbstractFont`      — the abstract base (measurements + text_width family).
//   * `MonospaceFont`     — ported faithfully; the generic measurement font.
//   * `make_font`         — ALWAYS returns a `MonospaceFont` (see below).
//   * constants           — MONOSPACE, DESCENDER_FACTOR, X_HEIGHT_FACTOR.
//   * `FontRenderType`    — the render-type enum.
//
// DEFERRED to phase 6 (the whole TTF/SHX/LFF machinery):
//   * FontManager / glyph caches / ttfonts / shapefile / lff
//   * TrueTypeFont, ShapeFileFont, LibreCadFont, sideload_ttf
//   * font-face resolution helpers (get_font_face, resolve_font_face, ...)
//   * glyph-path rendering (`text_path` / `text_path_ex` / `text_glyph_paths`)
//
// `make_font` DEVIATION: upstream resolves the real font file (falling back to a
// `MonospaceFont` only when no font is installed). Because the glyph machinery
// is phase 6, this shim measures every font as a monospaced font — exactly the
// upstream fallback path. Measurements therefore use `len(text) * cap_height *
// width_factor`, which is coarser than real TTF/SHX metrics. Tests whose
// expected extents depend on real font metrics are skipped with a note.

import { FontMeasurements } from "./fontMeasurements.js";

export { FontMeasurements } from "./fontMeasurements.js";
export { FontFace } from "./fontFace.js";

export const DESCENDER_FACTOR = 0.333; // from TXT SHX font - just guessing
export const X_HEIGHT_FACTOR = 0.666; // from TXT SHX font - just guessing
export const MONOSPACE = "*monospace"; // last resort fallback font for measurement

export enum FontRenderType {
  // render glyphs as filled paths: TTF, OTF
  OUTLINE = 1,
  // render glyphs as line strokes: SHX, SHP
  STROKE = 2,
}

/** The `ezdxf` font abstraction for text measurement and text path rendering. */
export abstract class AbstractFont {
  static readonly fontRenderType: FontRenderType = FontRenderType.STROKE;
  name = "undefined";
  readonly measurements: FontMeasurements;

  constructor(measurements: FontMeasurements) {
    this.measurements = measurements;
  }

  /** Returns the text width in drawing units for the given `text` string. */
  abstract textWidth(text: string): number;

  /**
   * Returns the text width in drawing units, bypasses the stored `cap_height`
   * and `width_factor`.
   */
  abstract textWidthEx(
    text: string,
    capHeight: number,
    widthFactor?: number,
  ): number;

  /** Returns the width of a "space" character a.k.a. word spacing. */
  abstract spaceWidth(): number;
}

/**
 * Represents a monospaced font where each letter has the same cap- and
 * descender height and the same width. The given cap height and width factor
 * are the default values for measurements and rendering. The extended methods
 * can override these default values.
 *
 * This font exists only for generic text measurement in tests and does not
 * render any glyphs!
 *
 * PORT: the glyph-path methods (`text_path` / `text_path_ex` /
 * `text_glyph_paths`) are deferred to phase 6 and throw; measurement is exact.
 */
export class MonospaceFont extends AbstractFont {
  static override readonly fontRenderType = FontRenderType.STROKE;
  override name = MONOSPACE;
  private readonly _widthFactor: number;
  private readonly _spaceWidth: number;

  constructor(
    capHeight: number,
    widthFactor = 1.0,
    baseline = 0,
    descenderFactor = DESCENDER_FACTOR,
    xHeightFactor = X_HEIGHT_FACTOR,
  ) {
    super(
      new FontMeasurements(
        baseline,
        capHeight,
        capHeight * xHeightFactor,
        capHeight * descenderFactor,
      ),
    );
    this._widthFactor = Math.abs(widthFactor);
    this._spaceWidth = this.measurements.capHeight * this._widthFactor;
  }

  /** Returns the text width in drawing units for the given `text`. */
  override textWidth(text: string): number {
    return this.textWidthEx(
      text,
      this.measurements.capHeight,
      this._widthFactor,
    );
  }

  override textWidthEx(text: string, capHeight: number, widthFactor = 1.0): number {
    return text.length * capHeight * widthFactor;
  }

  /** Returns the width of a "space" char. */
  override spaceWidth(): number {
    return this._spaceWidth;
  }
}

/**
 * Returns a font abstraction based on class {@link AbstractFont}.
 *
 * PORT: always returns a {@link MonospaceFont} — the TTF/SHX/LFF resolution and
 * glyph machinery is deferred to phase 6, so `font_name` only selects the
 * fallback-measurement font. The special name `"*monospace"` behaves the same.
 *
 * @param fontName font file name as stored in the Textstyle entity
 * @param capHeight desired cap height in drawing units
 * @param widthFactor horizontal text stretch factor
 */
export function makeFont(
  fontName: string,
  capHeight: number,
  widthFactor = 1.0,
): AbstractFont {
  void fontName;
  return new MonospaceFont(capHeight, widthFactor);
}
