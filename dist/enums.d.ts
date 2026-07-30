/** Enumeration for DXF attribute: `Text.dxf.halign`. */
export declare enum TextHAlign {
    LEFT = 0,
    CENTER = 1,
    RIGHT = 2,
    ALIGNED = 3,
    MIDDLE = 4,
    FIT = 5
}
/** Enumeration for DXF attribute: `Text.dxf.valign`. */
export declare enum TextVAlign {
    BASELINE = 0,
    BOTTOM = 1,
    MIDDLE = 2,
    TOP = 3
}
/**
 * Text alignment enum for the `Text`, `Attrib` and `AttDef` entities.
 *
 * PORT: upstream uses `auto()` starting at 1; the explicit 1..15 values match.
 */
export declare enum TextEntityAlignment {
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
    TOP_RIGHT = 15
}
/** Stringified `(TextHAlign, TextVAlign)` key for the reverse lookup tables. */
export declare function alignFlagsKey(halign: TextHAlign, valign: TextVAlign): string;
export declare const MAP_TEXT_ENUM_TO_ALIGN_FLAGS: ReadonlyMap<TextEntityAlignment, readonly [TextHAlign, TextVAlign]>;
export declare const MAP_TEXT_ALIGN_FLAGS_TO_ENUM: ReadonlyMap<string, TextEntityAlignment>;
export declare const MAP_STRING_ALIGN_TO_FLAGS: ReadonlyMap<string, readonly [TextHAlign, TextVAlign]>;
export declare const MAP_FLAGS_TO_STRING_ALIGN: ReadonlyMap<string, string>;
/** Text alignment enum for the `MText` entity. */
export declare enum MTextEntityAlignment {
    TOP_LEFT = 1,
    TOP_CENTER = 2,
    TOP_RIGHT = 3,
    MIDDLE_LEFT = 4,
    MIDDLE_CENTER = 5,
    MIDDLE_RIGHT = 6,
    BOTTOM_LEFT = 7,
    BOTTOM_CENTER = 8,
    BOTTOM_RIGHT = 9
}
export declare const MAP_MTEXT_ALIGN_TO_FLAGS: ReadonlyMap<MTextEntityAlignment, readonly [TextHAlign, TextVAlign]>;
export declare enum MTextParagraphAlignment {
    DEFAULT = 0,
    LEFT = 1,
    RIGHT = 2,
    CENTER = 3,
    JUSTIFIED = 4,
    DISTRIBUTED = 5
}
export declare enum MTextFlowDirection {
    LEFT_TO_RIGHT = 1,
    TOP_TO_BOTTOM = 3,
    BY_STYLE = 5
}
export declare enum MTextLineAlignment {
    BOTTOM = 0,
    MIDDLE = 1,
    TOP = 2
}
/**
 * IntFlag: combination of flags is supported: UNDERLINE + STRIKE_THROUGH.
 */
export declare enum MTextStroke {
    UNDERLINE = 1,
    STRIKE_THROUGH = 2,
    OVERLINE = 4
}
export declare enum MTextLineSpacing {
    AT_LEAST = 1,
    EXACT = 2
}
export declare enum MTextBackgroundColor {
    OFF = 0,
    COLOR = 1,
    WINDOW = 2,
    CANVAS = 3
}
export declare enum InsertUnits {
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
    USSurveyMile = 24
}
export declare enum Measurement {
    Imperial = 0,
    Metric = 1
}
export declare enum LengthUnits {
    Scientific = 1,
    Decimal = 2,
    Engineering = 3,
    Architectural = 4,
    Fractional = 5
}
export declare enum AngularUnits {
    DecimalDegrees = 0,
    DegreesMinutesSeconds = 1,
    Grad = 2,
    Radians = 3
}
/** IntFlag. */
export declare enum SortEntities {
    DISABLE = 0,
    SELECTION = 1,// 1 = Sorts for object selection
    SNAP = 2,// 2 = Sorts for object snap
    REDRAW = 4,// 4 = Sorts for redraws; obsolete
    MSLIDE = 8,// 8 = Sorts for MSLIDE command slide creation; obsolete
    REGEN = 16,// 16 = Sorts for REGEN commands
    PLOT = 32,// 32 = Sorts for plotting
    POSTSCRIPT = 64
}
/**
 * AutoCAD Color Index.
 *
 * PORT: Python allows aliased members with equal values (`BLACK = WHITE = 7`);
 * a TS numeric enum only reverse-maps 7 → the last one declared ("WHITE"),
 * which matches Python's canonical-member behaviour for aliases.
 */
export declare enum ACI {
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
    LIGHT_GRAY = 9
}
/** Lineweight end caps setting for new objects. */
export declare enum EndCaps {
    NONE = 0,
    ROUND = 1,
    ANGLE = 2,
    SQUARE = 3
}
/** Lineweight joint setting for new objects. */
export declare enum JoinStyle {
    NONE = 0,
    ROUND = 1,
    ANGLE = 2,
    FLAT = 3
}
