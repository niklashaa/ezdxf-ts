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
import { LEFT as C_LEFT, CENTER as C_CENTER, RIGHT as C_RIGHT, ALIGNED as C_ALIGNED, FIT as C_FIT, BASELINE as C_BASELINE, BOTTOM as C_BOTTOM, MIDDLE as C_MIDDLE, TOP as C_TOP, MTEXT_TOP_LEFT, MTEXT_TOP_CENTER, MTEXT_TOP_RIGHT, MTEXT_MIDDLE_LEFT, MTEXT_MIDDLE_CENTER, MTEXT_MIDDLE_RIGHT, MTEXT_BOTTOM_LEFT, MTEXT_BOTTOM_CENTER, MTEXT_BOTTOM_RIGHT, MTEXT_LEFT_TO_RIGHT, MTEXT_TOP_TO_BOTTOM, MTEXT_BY_STYLE, MTEXT_AT_LEAST, MTEXT_EXACT, MTEXT_BG_OFF, MTEXT_BG_COLOR, MTEXT_BG_WINDOW_COLOR, MTEXT_BG_CANVAS_COLOR, } from "./lldxf/const.js";
/** Enumeration for DXF attribute: `Text.dxf.halign`. */
export var TextHAlign;
(function (TextHAlign) {
    TextHAlign[TextHAlign["LEFT"] = 0] = "LEFT";
    TextHAlign[TextHAlign["CENTER"] = 1] = "CENTER";
    TextHAlign[TextHAlign["RIGHT"] = 2] = "RIGHT";
    TextHAlign[TextHAlign["ALIGNED"] = 3] = "ALIGNED";
    TextHAlign[TextHAlign["MIDDLE"] = 4] = "MIDDLE";
    TextHAlign[TextHAlign["FIT"] = 5] = "FIT";
})(TextHAlign || (TextHAlign = {}));
/** Enumeration for DXF attribute: `Text.dxf.valign`. */
export var TextVAlign;
(function (TextVAlign) {
    TextVAlign[TextVAlign["BASELINE"] = 0] = "BASELINE";
    TextVAlign[TextVAlign["BOTTOM"] = 1] = "BOTTOM";
    TextVAlign[TextVAlign["MIDDLE"] = 2] = "MIDDLE";
    TextVAlign[TextVAlign["TOP"] = 3] = "TOP";
})(TextVAlign || (TextVAlign = {}));
/**
 * Text alignment enum for the `Text`, `Attrib` and `AttDef` entities.
 *
 * PORT: upstream uses `auto()` starting at 1; the explicit 1..15 values match.
 */
export var TextEntityAlignment;
(function (TextEntityAlignment) {
    TextEntityAlignment[TextEntityAlignment["LEFT"] = 1] = "LEFT";
    TextEntityAlignment[TextEntityAlignment["CENTER"] = 2] = "CENTER";
    TextEntityAlignment[TextEntityAlignment["RIGHT"] = 3] = "RIGHT";
    TextEntityAlignment[TextEntityAlignment["ALIGNED"] = 4] = "ALIGNED";
    TextEntityAlignment[TextEntityAlignment["MIDDLE"] = 5] = "MIDDLE";
    TextEntityAlignment[TextEntityAlignment["FIT"] = 6] = "FIT";
    TextEntityAlignment[TextEntityAlignment["BOTTOM_LEFT"] = 7] = "BOTTOM_LEFT";
    TextEntityAlignment[TextEntityAlignment["BOTTOM_CENTER"] = 8] = "BOTTOM_CENTER";
    TextEntityAlignment[TextEntityAlignment["BOTTOM_RIGHT"] = 9] = "BOTTOM_RIGHT";
    TextEntityAlignment[TextEntityAlignment["MIDDLE_LEFT"] = 10] = "MIDDLE_LEFT";
    TextEntityAlignment[TextEntityAlignment["MIDDLE_CENTER"] = 11] = "MIDDLE_CENTER";
    TextEntityAlignment[TextEntityAlignment["MIDDLE_RIGHT"] = 12] = "MIDDLE_RIGHT";
    TextEntityAlignment[TextEntityAlignment["TOP_LEFT"] = 13] = "TOP_LEFT";
    TextEntityAlignment[TextEntityAlignment["TOP_CENTER"] = 14] = "TOP_CENTER";
    TextEntityAlignment[TextEntityAlignment["TOP_RIGHT"] = 15] = "TOP_RIGHT";
})(TextEntityAlignment || (TextEntityAlignment = {}));
/** Stringified `(TextHAlign, TextVAlign)` key for the reverse lookup tables. */
export function alignFlagsKey(halign, valign) {
    return `${halign},${valign}`;
}
export const MAP_TEXT_ENUM_TO_ALIGN_FLAGS = new Map([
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
export const MAP_TEXT_ALIGN_FLAGS_TO_ENUM = new Map(Array.from(MAP_TEXT_ENUM_TO_ALIGN_FLAGS, ([enumValue, [h, v]]) => [
    alignFlagsKey(h, v),
    enumValue,
]));
// Used by legacy add-ons MText and Table!
export const MAP_STRING_ALIGN_TO_FLAGS = new Map([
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
export const MAP_FLAGS_TO_STRING_ALIGN = new Map(Array.from(MAP_STRING_ALIGN_TO_FLAGS, ([name, [h, v]]) => [
    alignFlagsKey(h, v),
    name,
]));
/** Text alignment enum for the `MText` entity. */
export var MTextEntityAlignment;
(function (MTextEntityAlignment) {
    MTextEntityAlignment[MTextEntityAlignment["TOP_LEFT"] = 1] = "TOP_LEFT";
    MTextEntityAlignment[MTextEntityAlignment["TOP_CENTER"] = 2] = "TOP_CENTER";
    MTextEntityAlignment[MTextEntityAlignment["TOP_RIGHT"] = 3] = "TOP_RIGHT";
    MTextEntityAlignment[MTextEntityAlignment["MIDDLE_LEFT"] = 4] = "MIDDLE_LEFT";
    MTextEntityAlignment[MTextEntityAlignment["MIDDLE_CENTER"] = 5] = "MIDDLE_CENTER";
    MTextEntityAlignment[MTextEntityAlignment["MIDDLE_RIGHT"] = 6] = "MIDDLE_RIGHT";
    MTextEntityAlignment[MTextEntityAlignment["BOTTOM_LEFT"] = 7] = "BOTTOM_LEFT";
    MTextEntityAlignment[MTextEntityAlignment["BOTTOM_CENTER"] = 8] = "BOTTOM_CENTER";
    MTextEntityAlignment[MTextEntityAlignment["BOTTOM_RIGHT"] = 9] = "BOTTOM_RIGHT";
})(MTextEntityAlignment || (MTextEntityAlignment = {}));
export const MAP_MTEXT_ALIGN_TO_FLAGS = new Map([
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
export var MTextParagraphAlignment;
(function (MTextParagraphAlignment) {
    MTextParagraphAlignment[MTextParagraphAlignment["DEFAULT"] = 0] = "DEFAULT";
    MTextParagraphAlignment[MTextParagraphAlignment["LEFT"] = 1] = "LEFT";
    MTextParagraphAlignment[MTextParagraphAlignment["RIGHT"] = 2] = "RIGHT";
    MTextParagraphAlignment[MTextParagraphAlignment["CENTER"] = 3] = "CENTER";
    MTextParagraphAlignment[MTextParagraphAlignment["JUSTIFIED"] = 4] = "JUSTIFIED";
    MTextParagraphAlignment[MTextParagraphAlignment["DISTRIBUTED"] = 5] = "DISTRIBUTED";
})(MTextParagraphAlignment || (MTextParagraphAlignment = {}));
export var MTextFlowDirection;
(function (MTextFlowDirection) {
    MTextFlowDirection[MTextFlowDirection["LEFT_TO_RIGHT"] = 1] = "LEFT_TO_RIGHT";
    MTextFlowDirection[MTextFlowDirection["TOP_TO_BOTTOM"] = 3] = "TOP_TO_BOTTOM";
    MTextFlowDirection[MTextFlowDirection["BY_STYLE"] = 5] = "BY_STYLE";
})(MTextFlowDirection || (MTextFlowDirection = {}));
// exclusive state
export var MTextLineAlignment;
(function (MTextLineAlignment) {
    MTextLineAlignment[MTextLineAlignment["BOTTOM"] = 0] = "BOTTOM";
    MTextLineAlignment[MTextLineAlignment["MIDDLE"] = 1] = "MIDDLE";
    MTextLineAlignment[MTextLineAlignment["TOP"] = 2] = "TOP";
})(MTextLineAlignment || (MTextLineAlignment = {}));
/**
 * IntFlag: combination of flags is supported: UNDERLINE + STRIKE_THROUGH.
 */
export var MTextStroke;
(function (MTextStroke) {
    MTextStroke[MTextStroke["UNDERLINE"] = 1] = "UNDERLINE";
    MTextStroke[MTextStroke["STRIKE_THROUGH"] = 2] = "STRIKE_THROUGH";
    MTextStroke[MTextStroke["OVERLINE"] = 4] = "OVERLINE";
})(MTextStroke || (MTextStroke = {}));
export var MTextLineSpacing;
(function (MTextLineSpacing) {
    MTextLineSpacing[MTextLineSpacing["AT_LEAST"] = 1] = "AT_LEAST";
    MTextLineSpacing[MTextLineSpacing["EXACT"] = 2] = "EXACT";
})(MTextLineSpacing || (MTextLineSpacing = {}));
export var MTextBackgroundColor;
(function (MTextBackgroundColor) {
    MTextBackgroundColor[MTextBackgroundColor["OFF"] = 0] = "OFF";
    MTextBackgroundColor[MTextBackgroundColor["COLOR"] = 1] = "COLOR";
    MTextBackgroundColor[MTextBackgroundColor["WINDOW"] = 2] = "WINDOW";
    MTextBackgroundColor[MTextBackgroundColor["CANVAS"] = 3] = "CANVAS";
})(MTextBackgroundColor || (MTextBackgroundColor = {}));
export var InsertUnits;
(function (InsertUnits) {
    InsertUnits[InsertUnits["Unitless"] = 0] = "Unitless";
    InsertUnits[InsertUnits["Inches"] = 1] = "Inches";
    InsertUnits[InsertUnits["Feet"] = 2] = "Feet";
    InsertUnits[InsertUnits["Miles"] = 3] = "Miles";
    InsertUnits[InsertUnits["Millimeters"] = 4] = "Millimeters";
    InsertUnits[InsertUnits["Centimeters"] = 5] = "Centimeters";
    InsertUnits[InsertUnits["Meters"] = 6] = "Meters";
    InsertUnits[InsertUnits["Kilometers"] = 7] = "Kilometers";
    InsertUnits[InsertUnits["Microinches"] = 8] = "Microinches";
    InsertUnits[InsertUnits["Mils"] = 9] = "Mils";
    InsertUnits[InsertUnits["Yards"] = 10] = "Yards";
    InsertUnits[InsertUnits["Angstroms"] = 11] = "Angstroms";
    InsertUnits[InsertUnits["Nanometers"] = 12] = "Nanometers";
    InsertUnits[InsertUnits["Microns"] = 13] = "Microns";
    InsertUnits[InsertUnits["Decimeters"] = 14] = "Decimeters";
    InsertUnits[InsertUnits["Decameters"] = 15] = "Decameters";
    InsertUnits[InsertUnits["Hectometers"] = 16] = "Hectometers";
    InsertUnits[InsertUnits["Gigameters"] = 17] = "Gigameters";
    InsertUnits[InsertUnits["AstronomicalUnits"] = 18] = "AstronomicalUnits";
    InsertUnits[InsertUnits["Lightyears"] = 19] = "Lightyears";
    InsertUnits[InsertUnits["Parsecs"] = 20] = "Parsecs";
    InsertUnits[InsertUnits["USSurveyFeet"] = 21] = "USSurveyFeet";
    InsertUnits[InsertUnits["USSurveyInch"] = 22] = "USSurveyInch";
    InsertUnits[InsertUnits["USSurveyYard"] = 23] = "USSurveyYard";
    InsertUnits[InsertUnits["USSurveyMile"] = 24] = "USSurveyMile";
})(InsertUnits || (InsertUnits = {}));
export var Measurement;
(function (Measurement) {
    Measurement[Measurement["Imperial"] = 0] = "Imperial";
    Measurement[Measurement["Metric"] = 1] = "Metric";
})(Measurement || (Measurement = {}));
export var LengthUnits;
(function (LengthUnits) {
    LengthUnits[LengthUnits["Scientific"] = 1] = "Scientific";
    LengthUnits[LengthUnits["Decimal"] = 2] = "Decimal";
    LengthUnits[LengthUnits["Engineering"] = 3] = "Engineering";
    LengthUnits[LengthUnits["Architectural"] = 4] = "Architectural";
    LengthUnits[LengthUnits["Fractional"] = 5] = "Fractional";
})(LengthUnits || (LengthUnits = {}));
export var AngularUnits;
(function (AngularUnits) {
    AngularUnits[AngularUnits["DecimalDegrees"] = 0] = "DecimalDegrees";
    AngularUnits[AngularUnits["DegreesMinutesSeconds"] = 1] = "DegreesMinutesSeconds";
    AngularUnits[AngularUnits["Grad"] = 2] = "Grad";
    AngularUnits[AngularUnits["Radians"] = 3] = "Radians";
})(AngularUnits || (AngularUnits = {}));
/** IntFlag. */
export var SortEntities;
(function (SortEntities) {
    SortEntities[SortEntities["DISABLE"] = 0] = "DISABLE";
    SortEntities[SortEntities["SELECTION"] = 1] = "SELECTION";
    SortEntities[SortEntities["SNAP"] = 2] = "SNAP";
    SortEntities[SortEntities["REDRAW"] = 4] = "REDRAW";
    SortEntities[SortEntities["MSLIDE"] = 8] = "MSLIDE";
    SortEntities[SortEntities["REGEN"] = 16] = "REGEN";
    SortEntities[SortEntities["PLOT"] = 32] = "PLOT";
    SortEntities[SortEntities["POSTSCRIPT"] = 64] = "POSTSCRIPT";
})(SortEntities || (SortEntities = {}));
/**
 * AutoCAD Color Index.
 *
 * PORT: Python allows aliased members with equal values (`BLACK = WHITE = 7`);
 * a TS numeric enum only reverse-maps 7 → the last one declared ("WHITE"),
 * which matches Python's canonical-member behaviour for aliases.
 */
export var ACI;
(function (ACI) {
    ACI[ACI["BYBLOCK"] = 0] = "BYBLOCK";
    ACI[ACI["BYLAYER"] = 256] = "BYLAYER";
    ACI[ACI["BYOBJECT"] = 257] = "BYOBJECT";
    ACI[ACI["RED"] = 1] = "RED";
    ACI[ACI["YELLOW"] = 2] = "YELLOW";
    ACI[ACI["GREEN"] = 3] = "GREEN";
    ACI[ACI["CYAN"] = 4] = "CYAN";
    ACI[ACI["BLUE"] = 5] = "BLUE";
    ACI[ACI["MAGENTA"] = 6] = "MAGENTA";
    ACI[ACI["BLACK"] = 7] = "BLACK";
    ACI[ACI["WHITE"] = 7] = "WHITE";
    ACI[ACI["GRAY"] = 8] = "GRAY";
    ACI[ACI["LIGHT_GRAY"] = 9] = "LIGHT_GRAY";
})(ACI || (ACI = {}));
/** Lineweight end caps setting for new objects. */
export var EndCaps;
(function (EndCaps) {
    EndCaps[EndCaps["NONE"] = 0] = "NONE";
    EndCaps[EndCaps["ROUND"] = 1] = "ROUND";
    EndCaps[EndCaps["ANGLE"] = 2] = "ANGLE";
    EndCaps[EndCaps["SQUARE"] = 3] = "SQUARE";
})(EndCaps || (EndCaps = {}));
/** Lineweight joint setting for new objects. */
export var JoinStyle;
(function (JoinStyle) {
    JoinStyle[JoinStyle["NONE"] = 0] = "NONE";
    JoinStyle[JoinStyle["ROUND"] = 1] = "ROUND";
    JoinStyle[JoinStyle["ANGLE"] = 2] = "ANGLE";
    JoinStyle[JoinStyle["FLAT"] = 3] = "FLAT";
})(JoinStyle || (JoinStyle = {}));
