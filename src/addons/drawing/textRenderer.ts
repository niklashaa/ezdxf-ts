// Port of upstream/src/ezdxf/addons/drawing/text_renderer.py
// Copyright (c) 2022-2023, Manfred Moitzi
// License: MIT License
import type { FontFace, FontMeasurements } from "../../fonts/index.js";
import type { NumpyPath2d } from "../../npshapes.js";

/** Minimal requirement to be usable as a universal text renderer. */
export abstract class TextRenderer {
  abstract getFontMeasurements(
    fontFace: FontFace,
    capHeight?: number,
  ): FontMeasurements;

  abstract getTextLineWidth(
    text: string,
    fontFace: FontFace,
    capHeight?: number,
  ): number;

  abstract getTextPath(
    text: string,
    fontFace: FontFace,
    capHeight?: number,
  ): NumpyPath2d;

  abstract getTextGlyphPaths(
    text: string,
    fontFace: FontFace,
    capHeight?: number,
  ): NumpyPath2d[];

  abstract isStrokeFont(fontFace: FontFace): boolean;
}
