// Port of upstream/src/ezdxf/fonts/glyphs.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT: `GlyphPath` is a type alias of `NumpyPath2d` (src/npshapes.ts), exactly
// like upstream (`GlyphPath: TypeAlias = NumpyPath2d`). Python's abstract base
// class `Glyphs` becomes a TS abstract class with the same abstract/concrete
// method split; `get_text_path` is the only concrete method and is preserved.

import { NumpyPath2d } from "../npshapes.js";
import type { FontMeasurements } from "./fontMeasurements.js";

// GlyphPath is a value+type alias of NumpyPath2d (matches upstream TypeAlias):
// usable as a constructor / static-method holder AND as a type annotation.
export const GlyphPath = NumpyPath2d;
export type GlyphPath = NumpyPath2d;

export abstract class Glyphs {
  abstract fontMeasurements: FontMeasurements; // of the raw font
  abstract spaceWidth: number; // word spacing of the raw font

  abstract getScalingFactor(capHeight: number): number;

  abstract getTextLength(
    text: string,
    capHeight: number,
    widthFactor?: number,
  ): number;

  getTextPath(text: string, capHeight: number, widthFactor = 1.0): GlyphPath {
    const glyphPaths = this.getTextGlyphPaths(text, capHeight, widthFactor);
    if (glyphPaths.length === 0) {
      return new NumpyPath2d(null);
    }
    return NumpyPath2d.concatenate(glyphPaths);
  }

  abstract getTextGlyphPaths(
    text: string,
    capHeight: number,
    widthFactor?: number,
  ): GlyphPath[];
}
