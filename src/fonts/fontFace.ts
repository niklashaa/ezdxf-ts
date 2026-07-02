// Port of upstream/src/ezdxf/fonts/font_face.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT: upstream `FontFace` is a `NamedTuple`; here it is an immutable class
// with the same default field values and derived properties. `tools/text.ts`
// carries its own local `FontFace` stub (used by MTextContext) — this is the
// canonical port living in the fonts package.

import { pyRound } from "../python.js";

export class FontFace {
  // filename without parent directories e.g. "OpenSans-Regular.ttf"
  readonly filename: string;
  readonly family: string;
  readonly style: string;
  readonly weight: number; // Normal - usWeightClass
  readonly width: number; // Medium(Normal) - usWidthClass

  constructor(
    filename = "",
    family = "sans-serif",
    style = "Regular",
    weight = 400,
    width = 5,
  ) {
    this.filename = filename;
    this.family = family;
    this.style = style;
    this.weight = weight;
    this.width = width;
  }

  /** Returns `true` if font face is italic. */
  get isItalic(): boolean {
    return this.style.toLowerCase().indexOf("italic") > -1;
  }

  /** Returns `true` if font face is oblique. */
  get isOblique(): boolean {
    return this.style.toLowerCase().indexOf("oblique") > -1;
  }

  /** Returns `true` if font face weight > 400. */
  get isBold(): boolean {
    return this.weight > 400;
  }

  /** Returns the weight as string e.g. "Thin", "Normal", "Bold", ... */
  get weightStr(): string {
    return getWeightStr(this.weight);
  }

  /** Returns the width as string e.g. "Condensed", "Expanded", ... */
  get widthStr(): string {
    return getWidthStr(this.width);
  }

  distance(fontFace: FontFace): [number, number] {
    return [this.weight - fontFace.weight, this.width - fontFace.width];
  }
}

export const WEIGHT_STR: Record<number, string> = {
  100: "Thin",
  200: "ExtraLight",
  300: "Light",
  400: "Normal",
  500: "Medium",
  600: "SemiBold",
  700: "Bold",
  800: "ExtraBold",
  900: "Black",
};

export const WIDTH_STR: Record<number, string> = {
  1: "UltraCondensed",
  2: "ExtraCondensed",
  3: "Condensed",
  4: "SemiCondensed",
  5: "Medium", // Normal
  6: "SemiExpanded",
  7: "Expanded",
  8: "ExtraExpanded",
  9: "UltraExpanded",
};

/** Returns the weight as string e.g. "Thin", "Normal", "Bold", ... */
export function getWeightStr(weight: number): string {
  const key = Math.max(Math.min(pyRound((weight + 1) / 100) * 100, 900), 100);
  return WEIGHT_STR[key]!;
}

/** Returns the width as string e.g. "Condensed", "Expanded", ... */
export function getWidthStr(width: number): string {
  const key = Math.max(Math.min(width, 9), 1);
  return WIDTH_STR[key]!;
}
