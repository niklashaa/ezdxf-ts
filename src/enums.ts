// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/enums.py — DXF related enumerations. See CONVENTIONS.md.
//
// PORT: enum style — Python `IntEnum`/`IntFlag`/`Enum` are all ported to TS
// numeric `enum`s. This mirrors Python most faithfully: named members with
// integer values, reverse name lookup (`TextHAlign[0] === "LEFT"`), and natural
// bitwise combination for the `IntFlag` types (`MTextStroke`, `SortEntities`).
// Members whose value comes from `const.py` reference the ported `const.ts`
// binding (a TS "computed" enum member), keeping this file a single source of
// truth just like upstream.
//
// PORT: the align-flag lookup tables use `(TextHAlign, TextVAlign)` tuples as
// dict keys upstream. JS `Map` compares object keys by identity, so the reverse
// tables are keyed by a stringified tuple via `alignFlagsKey()`. Forward tables
// keyed by an enum member use the enum's numeric value directly.

import {
  LEFT as C_LEFT,
  CENTER as C_CENTER,
  RIGHT as C_RIGHT,
  ALIGNED as C_ALIGNED,
  FIT as C_FIT,
  BASELINE as C_BASELINE,
  BOTTOM as C_BOTTOM,
  MIDDLE as C_MIDDLE,
  TOP as C_TOP,
  MTEXT_TOP_LEFT,
  MTEXT_TOP_CENTER,
  MTEXT_TOP_RIGHT,
  MTEXT_MIDDLE_LEFT,
  MTEXT_MIDDLE_CENTER,
  MTEXT_MIDDLE_RIGHT,
  MTEXT_BOTTOM_LEFT,
  MTEXT_BOTTOM_CENTER,
  MTEXT_BOTTOM_RIGHT,
  MTEXT_LEFT_TO_RIGHT,
  MTEXT_TOP_TO_BOTTOM,
  MTEXT_BY_STYLE,
  MTEXT_AT_LEAST,
  MTEXT_EXACT,
  MTEXT_BG_OFF,
  MTEXT_BG_COLOR,
  MTEXT_BG_WINDOW_COLOR,
  MTEXT_BG_CANVAS_COLOR,
} from "./lldxf/const.js";

/** Enumeration for DXF attribute: `Text.dxf.halign`. */
export enum TextHAlign {
  LEFT = C_LEFT,
  CENTER = C_CENTER,
  RIGHT = C_RIGHT,
  ALIGNED = C_ALIGNED,
  MIDDLE = 4,
  FIT = C_FIT,
}

/** Enumeration for DXF attribute: `Text.dxf.valign`. */
export enum TextVAlign {
  BASELINE = C_BASELINE,
  BOTTOM = C_BOTTOM,
  MIDDLE = C_MIDDLE,
  TOP = C_TOP,
}

/**
 * Text alignment enum for the `Text`, `Attrib` and `AttDef` entities.
 *
 * PORT: upstream uses `auto()` starting at 1; the explicit 1..15 values match.
 */
export enum TextEntityAlignment {
  LEFT = 1,
  CENTER = 2,
  RIGHT = 3,
  ALIGNED = 4,
  MIDDLE = 5,
  FIT = 6,
  BOTTOM_LEFT = 7,
  BOTTOM_CENTER = 8,
  BOTTOM_RIGHT = 9,
  MIDDLE_LEFT = 10,
  MIDDLE_CENTER = 11,
  MIDDLE_RIGHT = 12,
  TOP_LEFT = 13,
  TOP_CENTER = 14,
  TOP_RIGHT = 15,
}

/** Stringified `(TextHAlign, TextVAlign)` key for the reverse lookup tables. */
export function alignFlagsKey(
  halign: TextHAlign,
  valign: TextVAlign,
): string {
  return `${halign},${valign}`;
}

export const MAP_TEXT_ENUM_TO_ALIGN_FLAGS: ReadonlyMap<
  TextEntityAlignment,
  readonly [TextHAlign, TextVAlign]
> = new Map([
  [TextEntityAlignment.LEFT, [TextHAlign.LEFT, TextVAlign.BASELINE]],
  [TextEntityAlignment.CENTER, [TextHAlign.CENTER, TextVAlign.BASELINE]],
  [TextEntityAlignment.RIGHT, [TextHAlign.RIGHT, TextVAlign.BASELINE]],
  [TextEntityAlignment.ALIGNED, [TextHAlign.ALIGNED, TextVAlign.BASELINE]],
  [TextEntityAlignment.MIDDLE, [TextHAlign.MIDDLE, TextVAlign.BASELINE]],
  [TextEntityAlignment.FIT, [TextHAlign.FIT, TextVAlign.BASELINE]],
  [TextEntityAlignment.BOTTOM_LEFT, [TextHAlign.LEFT, TextVAlign.BOTTOM]],
  [TextEntityAlignment.BOTTOM_CENTER, [TextHAlign.CENTER, TextVAlign.BOTTOM]],
  [TextEntityAlignment.BOTTOM_RIGHT, [TextHAlign.RIGHT, TextVAlign.BOTTOM]],
  [TextEntityAlignment.MIDDLE_LEFT, [TextHAlign.LEFT, TextVAlign.MIDDLE]],
  [TextEntityAlignment.MIDDLE_CENTER, [TextHAlign.CENTER, TextVAlign.MIDDLE]],
  [TextEntityAlignment.MIDDLE_RIGHT, [TextHAlign.RIGHT, TextVAlign.MIDDLE]],
  [TextEntityAlignment.TOP_LEFT, [TextHAlign.LEFT, TextVAlign.TOP]],
  [TextEntityAlignment.TOP_CENTER, [TextHAlign.CENTER, TextVAlign.TOP]],
  [TextEntityAlignment.TOP_RIGHT, [TextHAlign.RIGHT, TextVAlign.TOP]],
]);

export const MAP_TEXT_ALIGN_FLAGS_TO_ENUM: ReadonlyMap<
  string,
  TextEntityAlignment
> = new Map(
  Array.from(MAP_TEXT_ENUM_TO_ALIGN_FLAGS, ([enumValue, [h, v]]) => [
    alignFlagsKey(h, v),
    enumValue,
  ]),
);

// Used by legacy add-ons MText and Table!
export const MAP_STRING_ALIGN_TO_FLAGS: ReadonlyMap<
  string,
  readonly [TextHAlign, TextVAlign]
> = new Map([
  ["LEFT", [TextHAlign.LEFT, TextVAlign.BASELINE]],
  ["CENTER", [TextHAlign.CENTER, TextVAlign.BASELINE]],
  ["RIGHT", [TextHAlign.RIGHT, TextVAlign.BASELINE]],
  ["ALIGNED", [TextHAlign.ALIGNED, TextVAlign.BASELINE]],
  ["MIDDLE", [TextHAlign.MIDDLE, TextVAlign.BASELINE]],
  ["FIT", [TextHAlign.FIT, TextVAlign.BASELINE]],
  ["BOTTOM_LEFT", [TextHAlign.LEFT, TextVAlign.BOTTOM]],
  ["BOTTOM_CENTER", [TextHAlign.CENTER, TextVAlign.BOTTOM]],
  ["BOTTOM_RIGHT", [TextHAlign.RIGHT, TextVAlign.BOTTOM]],
  ["MIDDLE_LEFT", [TextHAlign.LEFT, TextVAlign.MIDDLE]],
  ["MIDDLE_CENTER", [TextHAlign.CENTER, TextVAlign.MIDDLE]],
  ["MIDDLE_RIGHT", [TextHAlign.RIGHT, TextVAlign.MIDDLE]],
  ["TOP_LEFT", [TextHAlign.LEFT, TextVAlign.TOP]],
  ["TOP_CENTER", [TextHAlign.CENTER, TextVAlign.TOP]],
  ["TOP_RIGHT", [TextHAlign.RIGHT, TextVAlign.TOP]],
]);

export const MAP_FLAGS_TO_STRING_ALIGN: ReadonlyMap<string, string> = new Map(
  Array.from(MAP_STRING_ALIGN_TO_FLAGS, ([name, [h, v]]) => [
    alignFlagsKey(h, v),
    name,
  ]),
);

/** Text alignment enum for the `MText` entity. */
export enum MTextEntityAlignment {
  TOP_LEFT = MTEXT_TOP_LEFT,
  TOP_CENTER = MTEXT_TOP_CENTER,
  TOP_RIGHT = MTEXT_TOP_RIGHT,
  MIDDLE_LEFT = MTEXT_MIDDLE_LEFT,
  MIDDLE_CENTER = MTEXT_MIDDLE_CENTER,
  MIDDLE_RIGHT = MTEXT_MIDDLE_RIGHT,
  BOTTOM_LEFT = MTEXT_BOTTOM_LEFT,
  BOTTOM_CENTER = MTEXT_BOTTOM_CENTER,
  BOTTOM_RIGHT = MTEXT_BOTTOM_RIGHT,
}

export const MAP_MTEXT_ALIGN_TO_FLAGS: ReadonlyMap<
  MTextEntityAlignment,
  readonly [TextHAlign, TextVAlign]
> = new Map([
  [MTextEntityAlignment.TOP_LEFT, [TextHAlign.LEFT, TextVAlign.TOP]],
  [MTextEntityAlignment.TOP_CENTER, [TextHAlign.CENTER, TextVAlign.TOP]],
  [MTextEntityAlignment.TOP_RIGHT, [TextHAlign.RIGHT, TextVAlign.TOP]],
  [MTextEntityAlignment.MIDDLE_LEFT, [TextHAlign.LEFT, TextVAlign.MIDDLE]],
  [MTextEntityAlignment.MIDDLE_CENTER, [TextHAlign.CENTER, TextVAlign.MIDDLE]],
  [MTextEntityAlignment.MIDDLE_RIGHT, [TextHAlign.RIGHT, TextVAlign.MIDDLE]],
  [MTextEntityAlignment.BOTTOM_LEFT, [TextHAlign.LEFT, TextVAlign.BOTTOM]],
  [MTextEntityAlignment.BOTTOM_CENTER, [TextHAlign.CENTER, TextVAlign.BOTTOM]],
  [MTextEntityAlignment.BOTTOM_RIGHT, [TextHAlign.RIGHT, TextVAlign.BOTTOM]],
]);

export enum MTextParagraphAlignment {
  DEFAULT = 0,
  LEFT = 1,
  RIGHT = 2,
  CENTER = 3,
  JUSTIFIED = 4,
  DISTRIBUTED = 5,
}

export enum MTextFlowDirection {
  LEFT_TO_RIGHT = MTEXT_LEFT_TO_RIGHT,
  TOP_TO_BOTTOM = MTEXT_TOP_TO_BOTTOM,
  BY_STYLE = MTEXT_BY_STYLE,
}

// exclusive state
export enum MTextLineAlignment {
  BOTTOM = 0,
  MIDDLE = 1,
  TOP = 2,
}

/**
 * IntFlag: combination of flags is supported: UNDERLINE + STRIKE_THROUGH.
 */
export enum MTextStroke {
  UNDERLINE = 1,
  STRIKE_THROUGH = 2,
  OVERLINE = 4,
}

export enum MTextLineSpacing {
  AT_LEAST = MTEXT_AT_LEAST,
  EXACT = MTEXT_EXACT,
}

export enum MTextBackgroundColor {
  OFF = MTEXT_BG_OFF,
  COLOR = MTEXT_BG_COLOR,
  WINDOW = MTEXT_BG_WINDOW_COLOR,
  CANVAS = MTEXT_BG_CANVAS_COLOR,
}

export enum InsertUnits {
  Unitless = 0,
  Inches = 1,
  Feet = 2,
  Miles = 3,
  Millimeters = 4,
  Centimeters = 5,
  Meters = 6,
  Kilometers = 7,
  Microinches = 8,
  Mils = 9,
  Yards = 10,
  Angstroms = 11,
  Nanometers = 12,
  Microns = 13,
  Decimeters = 14,
  Decameters = 15,
  Hectometers = 16,
  Gigameters = 17,
  AstronomicalUnits = 18,
  Lightyears = 19,
  Parsecs = 20,
  USSurveyFeet = 21,
  USSurveyInch = 22,
  USSurveyYard = 23,
  USSurveyMile = 24,
}

export enum Measurement {
  Imperial = 0,
  Metric = 1,
}

export enum LengthUnits {
  Scientific = 1,
  Decimal = 2,
  Engineering = 3,
  Architectural = 4,
  Fractional = 5,
}

export enum AngularUnits {
  DecimalDegrees = 0,
  DegreesMinutesSeconds = 1,
  Grad = 2,
  Radians = 3,
}

/** IntFlag. */
export enum SortEntities {
  DISABLE = 0,
  SELECTION = 1, // 1 = Sorts for object selection
  SNAP = 2, // 2 = Sorts for object snap
  REDRAW = 4, // 4 = Sorts for redraws; obsolete
  MSLIDE = 8, // 8 = Sorts for MSLIDE command slide creation; obsolete
  REGEN = 16, // 16 = Sorts for REGEN commands
  PLOT = 32, // 32 = Sorts for plotting
  POSTSCRIPT = 64, // 64 = Sorts for PostScript output; obsolete
}

/**
 * AutoCAD Color Index.
 *
 * PORT: Python allows aliased members with equal values (`BLACK = WHITE = 7`);
 * a TS numeric enum only reverse-maps 7 → the last one declared ("WHITE"),
 * which matches Python's canonical-member behaviour for aliases.
 */
export enum ACI {
  BYBLOCK = 0,
  BYLAYER = 256,
  BYOBJECT = 257,
  RED = 1,
  YELLOW = 2,
  GREEN = 3,
  CYAN = 4,
  BLUE = 5,
  MAGENTA = 6,
  BLACK = 7,
  WHITE = 7,
  GRAY = 8,
  LIGHT_GRAY = 9,
}

/** Lineweight end caps setting for new objects. */
export enum EndCaps {
  NONE = 0,
  ROUND = 1,
  ANGLE = 2,
  SQUARE = 3,
}

/** Lineweight joint setting for new objects. */
export enum JoinStyle {
  NONE = 0,
  ROUND = 1,
  ANGLE = 2,
  FLAT = 3,
}
