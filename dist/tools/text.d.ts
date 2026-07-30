import { TextEntityAlignment, MTextParagraphAlignment, MTextLineAlignment } from "../enums.js";
import { Vec3, type UVec } from "../math/vector.js";
import { RGB } from "../colors.js";
import type { DXFTag } from "../lldxf/types.js";
export declare const X_MIDDLE = 4;
export declare const MIN_CAP_HEIGHT = 1e-9;
/**
 * PORT: structural stand-in for `ezdxf.fonts.font_measurements.FontMeasurements`.
 * Only the members used by this module are declared.
 */
export interface FontMeasurements {
    readonly baseline: number;
    readonly capHeight: number;
    readonly xHeight: number;
    readonly descenderHeight: number;
    scale(factor?: number): FontMeasurements;
    readonly capTop: number;
    readonly bottom: number;
    readonly totalHeight: number;
}
/**
 * PORT: structural stand-in for `ezdxf.fonts.fonts.AbstractFont`. Only the
 * members used by this module are declared.
 */
export interface AbstractFont {
    readonly measurements: FontMeasurements;
    textWidth(text: string): number;
    spaceWidth(): number;
}
/**
 * PORT: local stub for `ezdxf.fonts.font_face.FontFace` (a NamedTuple upstream).
 * Immutable; only carries the fields stored in {@link MTextContext}. Replace with
 * the real port in phase 6.
 */
export declare class FontFace {
    readonly filename: string;
    readonly family: string;
    readonly style: string;
    readonly weight: number;
    readonly width: number;
    constructor(filename?: string, family?: string, style?: string, weight?: number, width?: number);
    isEqual(other: FontFace): boolean;
}
export declare function validTextHeight(textHeight: number, defaultValue?: number): number;
/**
 * Helper class which represents a single line text entity (e.g. `Text`).
 */
export declare class TextLine {
    private _font;
    private _textWidth;
    private _stretchX;
    private _stretchY;
    constructor(text: string, font: AbstractFont);
    /**
     * Set stretch factors for FIT and ALIGNED alignments to fit the text between
     * `p1` and `p2`; only the distance between these points is important. Other
     * `alignment` values are ignored.
     */
    stretch(alignment: TextEntityAlignment, p1: Vec3, p2: Vec3): void;
    /** Returns the final (stretched) text width. */
    get width(): number;
    /** Returns the final (stretched) text height. */
    get height(): number;
    /** Returns the scaled font measurements. */
    fontMeasurements(): FontMeasurements;
    /**
     * Returns the left and the right baseline vertex of the text line.
     *
     * @param halign horizontal alignment left=0, center=1, right=2
     * @param valign vertical alignment baseline=0, bottom=1, middle=2, top=3
     * @param angle text rotation in radians
     * @param scale scale in x- and y-axis as 2-tuple of float
     */
    baselineVertices(insert: UVec, halign?: number, valign?: number, angle?: number, scale?: readonly [number, number]): Vec3[];
    /**
     * Returns the corner vertices of the text line in the order bottom left,
     * bottom right, top right, top left.
     *
     * @param halign horizontal alignment left=0, center=1, right=2
     * @param valign vertical alignment baseline=0, bottom=1, middle=2, top=3
     * @param angle text rotation in radians
     * @param scale scale in x- and y-axis as 2-tuple of float
     * @param oblique shear angle (slanting) in x-direction in radians
     */
    cornerVertices(insert: UVec, halign?: number, valign?: number, angle?: number, scale?: readonly [number, number], oblique?: number): Vec3[];
    private _shiftVector;
    /**
     * Transform any vertices from the text line located at the base location at
     * (0, 0) and alignment LEFT.
     */
    static transform2d(vertices: Iterable<UVec>, insert?: UVec, shift?: readonly [number, number], rotation?: number, scale?: readonly [number, number], oblique?: number): Vec3[];
}
/**
 * PORT: needs entities (Text/MText). Structural entity type covers the attribute
 * access used here. Return unified horizontal and vertical alignment.
 *
 * horizontal alignment: left=0, center=1, right=2;
 * vertical alignment: baseline=0, bottom=1, middle=2, top=3.
 */
interface UnifiedAlignmentEntity {
    dxftype(): string;
    dxf: {
        halign: number;
        valign: number;
        attachment_point: number;
    };
}
export declare function unifiedAlignment(entity: UnifiedAlignmentEntity): [number, number];
/**
 * Returns the plain text for `Text`, `Attrib` and `Attdef` content.
 */
export declare function plainText(text: string): string;
export declare const ONE_CHAR_COMMANDS = "PNLlOoKkX";
/**
 * Returns the plain MTEXT content as a single string or a list of strings if
 * `split` is `true`. Replaces `\P` by `\n` and removes other control chars and
 * inline codes.
 *
 * This function is more than 4x faster than {@link plainMtext}, but does not
 * remove single letter inline commands with arguments without a terminating
 * semicolon like `"\C1red text"`.
 */
export declare function fastPlainMtext(text: string, split: true): string[];
export declare function fastPlainMtext(text: string, split?: false): string;
export declare function fastPlainMtext(text: string, split?: boolean): string[] | string;
/**
 * DXF stores some special characters using caret notation. This function decodes
 * this notation to normalize the representation of special characters.
 *
 * see: https://en.wikipedia.org/wiki/Caret_notation
 */
export declare function caretDecode(text: string): string;
/** Split the MTEXT content string into chunks of max `size`. */
export declare function splitMtextString(s: string, size?: number): string[];
/**
 * Returns the plain MTEXT content as a single string or a list of strings if
 * `split` is `true`. Replaces `\P` by `\n` and removes other control chars and
 * inline codes.
 *
 * This function is much slower than {@link fastPlainMtext}, but removes all
 * inline codes.
 *
 * @param tabsize count of replacement spaces for tabulators `^I`
 */
export declare function plainMtext(text: string, split: true, tabsize?: number): string[];
export declare function plainMtext(text: string, split?: false, tabsize?: number): string;
export declare function plainMtext(text: string, split?: boolean, tabsize?: number): string[] | string;
export declare function escapeDxfLineEndings(text: string): string;
export declare function replaceNonPrintableCharacters(text: string, replacement?: string): string;
export declare function isNonPrintableChar(char: string): boolean;
/**
 * Wrap text at `\n` and given `boxWidth`. Developed for the MTEXT entity; aims to
 * match the behavior of AutoCAD.
 *
 * @param boxWidth wrapping length, `null` to just wrap at `\n`
 * @param getTextWidth callable which returns the width of the given string
 */
export declare function textWrap(text: string, boxWidth: number | null, getTextWidth: (s: string) => number): string[];
/**
 * PORT: needs entities (associated Textstyle table entry). Structural entity type
 * covers the attribute access used here. Returns `true` if the associated
 * `Textstyle` is vertical stacked.
 */
interface VerticalStackedEntity {
    isSupportedDxfAttrib(name: string): boolean;
    dxftype(): string;
    doc?: {
        styles: {
            get(name: string): {
                isVerticalStacked: boolean;
            } | undefined;
        };
    } | null;
    dxf: {
        style: string;
    };
}
export declare function isTextVerticalStacked(text: VerticalStackedEntity): boolean;
/** Tab stop: a `number` (left aligned) or a `string` prefixed with "c"/"r". */
export type TabStop = number | string;
/**
 * Stores all known MTEXT paragraph properties. Indentations and tab stops are
 * multiples of the default text height (`MText.dxf.char_height`).
 *
 * Ports upstream's `ParagraphProperties` NamedTuple.
 */
export declare class ParagraphProperties {
    readonly indent: number;
    readonly left: number;
    readonly right: number;
    readonly align: MTextParagraphAlignment;
    readonly tabStops: readonly TabStop[];
    constructor(indent?: number, // relative to left!
    left?: number, right?: number, align?: MTextParagraphAlignment, tabStops?: readonly TabStop[]);
    isEqual(other: ParagraphProperties): boolean;
    /**
     * Returns the MTEXT paragraph properties as MTEXT inline code e.g. `"\pxi-2,l2;"`.
     */
    tostring(): string;
}
/**
 * Helper class to build MTEXT content strings with support for inline codes.
 * The result is accessible via {@link text} or {@link toString}.
 */
export declare class MTextEditor {
    text: string;
    constructor(text?: string);
    static readonly NEW_LINE = "\\P";
    static readonly NEW_PARAGRAPH = "\\P";
    static readonly NEW_COLUMN = "\\N";
    static readonly UNDERLINE_START = "\\L";
    static readonly UNDERLINE_STOP = "\\l";
    static readonly OVERSTRIKE_START = "\\O";
    static readonly OVERSTRIKE_STOP = "\\o";
    static readonly STRIKE_START = "\\K";
    static readonly STRIKE_STOP = "\\k";
    static readonly GROUP_START = "{";
    static readonly GROUP_END = "}";
    static readonly ALIGN_BOTTOM = "\\A0;";
    static readonly ALIGN_MIDDLE = "\\A1;";
    static readonly ALIGN_TOP = "\\A2;";
    static readonly NBSP = "\\~";
    static readonly TAB = "^I";
    /** Append `text`. */
    append(text: string): MTextEditor;
    /** Returns the MTEXT content attribute {@link text}. */
    toString(): string;
    /** Reset the content to an empty string. */
    clear(): void;
    /** Set the text font by the font family name. */
    font(name: string, bold?: boolean, italic?: boolean): MTextEditor;
    /** Scale the text height by a `factor`. This scaling will accumulate. */
    scaleHeight(factor: number): MTextEditor;
    /** Set the absolute text height in drawing units. */
    height(height: number): MTextEditor;
    /** Set the absolute text width factor. */
    widthFactor(factor: number): MTextEditor;
    /** Set the absolute character tracking factor. */
    charTrackingFactor(factor: number): MTextEditor;
    /** Set the text oblique angle in degrees, vertical is 0. */
    oblique(angle: number): MTextEditor;
    /** Set the text color by color name. */
    color(name: string): MTextEditor;
    /** Set the text color by ACI in range [0, 256]. */
    aci(aci: number): MTextEditor;
    /** Set the text color as RGB value. */
    rgb(rgb: RGB | readonly [number, number, number]): MTextEditor;
    /**
     * Append stacked text `upr` over `lwr`. Argument `t` defines the kind of
     * stacking; the space " " after "^" is added automatically to avoid caret
     * decoding.
     */
    stack(upr: string, lwr: string, t?: string): MTextEditor;
    /** Group `text`; properties changed inside a group are reverted at its end. */
    group(text: string): MTextEditor;
    /** Append `text` with a line below the text. */
    underline(text: string): MTextEditor;
    /** Append `text` with a line above the text. */
    overline(text: string): MTextEditor;
    /** Append `text` with a line through the text. */
    strikeThrough(text: string): MTextEditor;
    /** Set paragraph properties by a {@link ParagraphProperties} object. */
    paragraph(props: ParagraphProperties): MTextEditor;
    /** Build bulleted lists by utilizing paragraph indentation and a tab stop. */
    bulletList(indent: number, bullets: Iterable<string>, content: Iterable<string>): MTextEditor;
}
export declare class UnknownCommand extends Error {
}
/** Internal class to store the MTEXT context state. */
export declare class MTextContext {
    private _stroke;
    continueStroke: boolean;
    private _aci;
    rgb: RGB | null;
    align: MTextLineAlignment;
    fontFace: FontFace;
    capHeight: number;
    widthFactor: number;
    charTrackingFactor: number;
    oblique: number;
    paragraph: ParagraphProperties;
    copy(): MTextContext;
    isEqual(other: MTextContext): boolean;
    get aci(): number;
    set aci(aci: number);
    private _setStrokeState;
    get underline(): boolean;
    set underline(value: boolean);
    get strikeThrough(): boolean;
    set strikeThrough(value: boolean);
    get overline(): boolean;
    set overline(value: boolean);
    get hasAnyStroke(): boolean;
}
export declare class TextScanner {
    private _text;
    private _textLen;
    private _index;
    constructor(text: string);
    get isEmpty(): boolean;
    get hasData(): boolean;
    get(): string;
    consume(count?: number): void;
    /** consume() without safety check */
    fastConsume(count?: number): void;
    peek(offset?: number): string;
    /** peek() without safety check */
    fastPeek(offset?: number): string;
    /**
     * Return the index of the next `char`. If `escape` is true, backslash escaped
     * chars are ignored. Returns -1 if `char` was not found.
     */
    find(char: string, escape?: boolean): number;
    /** Returns the substring from the current location until index < stop. */
    substr(stop: number): string;
    /** Returns the unprocessed part of the content. */
    tail(): string;
    index(): number;
    substr2(start: number, stop: number): string;
}
export declare enum TokenType {
    NONE = 0,
    WORD = 1,// data = str
    STACK = 2,// data = [upr: str, lwr: str, type: str]
    SPACE = 3,// data = null
    NBSP = 4,// data = null
    TABULATOR = 5,// data = null
    NEW_PARAGRAPH = 6,// data = null
    NEW_COLUMN = 7,// data = null
    WRAP_AT_DIMLINE = 8,// data = null
    PROPERTIES_CHANGED = 9
}
export type MTextTokenData = string | readonly [string, string, string] | null;
export declare class MTextToken {
    readonly type: TokenType;
    readonly ctx: MTextContext;
    readonly data: MTextTokenData;
    constructor(type: TokenType, ctx: MTextContext, data?: MTextTokenData);
}
/**
 * Parses the MText content string and yields the content as tokens and the
 * current MText properties as {@link MTextContext} object. The context object is
 * treated internally as immutable and should be treated the same way by clients.
 *
 * Iterable: yields {@link MTextToken} objects.
 */
export declare class MTextParser implements Iterable<MTextToken> {
    ctx: MTextContext;
    scanner: TextScanner;
    private _ctxStack;
    private _continueStroke;
    private _yieldPropertyCommands;
    constructor(content: string, ctx?: MTextContext | null, yieldPropertyCommands?: boolean);
    [Symbol.iterator](): Iterator<MTextToken>;
    pushCtx(): void;
    popCtx(): void;
    parse(): Generator<MTextToken>;
    /**
     * Returns a tuple of strings: (numerator, denominator, type). The type string
     * is "^" for a limit style fraction without a line, "/" for a horizontal
     * fraction and "#" for a diagonal fraction. If the expression contains no
     * stacking type char, the type and denominator string are empty "".
     */
    parseStacking(): [TokenType, MTextTokenData];
    parseProperties(cmd: string): void;
    parseAlign(ctx: MTextContext): void;
    parseHeight(ctx: MTextContext): void;
    parseWidth(ctx: MTextContext): void;
    parseCharTracking(ctx: MTextContext): void;
    parseFloatValueOrFactor(value: number): number;
    parseOblique(ctx: MTextContext): void;
    parseAciColor(ctx: MTextContext): void;
    parseRgbColor(ctx: MTextContext): void;
    extractFloatExpression(relative?: boolean): string;
    extractIntExpression(): string;
    /**
     * Returns the next expression from the current location until the terminating
     * ";". The terminating semicolon is not included. Skips escaped "\;"
     * semicolons if `escape` is true.
     */
    extractExpression(escape?: boolean): string;
    parseParagraphProperties(ctx: MTextContext): void;
    parseFontProperties(ctx: MTextContext): void;
    consumeOptionalTerminator(): void;
}
export declare function loadMtextContent(tags: Iterable<DXFTag>): string;
/** Returns `true` if `text` contains any MTEXT inline formatting codes. */
export declare function hasInlineFormattingCodes(text: string): boolean;
/**
 * Returns `true` if the given text `angle` in degrees causes an upside down text
 * in the WCS. The strict flip range is 90° < angle < 270°, the tolerance angle
 * `tol` extends this range to: 90+tol < angle < 270-tol. The angle is normalized
 * to [0, 360).
 */
export declare function isUpsideDownTextAngle(angle: number, tol?: number): boolean;
/**
 * Returns a readable (upright) text angle in the range angle <= 90+tol or
 * angle >= 270-tol. The angle is normalized to [0, 360).
 */
export declare function uprightTextAngle(angle: number, tol?: number): number;
/**
 * Returns the distance from baseline to baseline.
 *
 * @param lineSpacing line spacing factor as percentage of 3-on-5 spacing
 */
export declare function leading(capHeight: number, lineSpacing?: number): number;
/**
 * PORT: needs fonts + entities (phase 6). Estimate the width and height of a
 * single column `MText` entity. Stubbed until the MText entity and `ezdxf.fonts`
 * are ported.
 */
export declare function estimateMtextExtents(_mtext: unknown): [number, number];
/** Set the global safety factor for MTEXT size estimation. */
export declare function setEstimationSafetyFactor(factor: number): void;
/** Reset the global safety factor for MTEXT size estimation to the default. */
export declare function resetEstimationSafetyFactor(): void;
/**
 * Estimate the width and height of the `MText` content string. The result is
 * very inaccurate if inline codes are used or line wrapping at the column border
 * is involved. Column breaks `\N` are ignored.
 *
 * @returns [width, height]
 */
export declare function estimateMtextContentExtents(content: string, font: AbstractFont, columnWidth?: number, lineSpacingFactor?: number): [number, number];
/**
 * Returns a string with line breaks `\n` replaced by `\P` and the length limited
 * to `maxLen`.
 */
export declare function safeString(s: string | null | undefined, maxLen?: number): string;
/** Scale all inline commands which define an absolute value by a `factor`. */
export declare function scaleMtextInlineCommands(content: string, factor: number): string;
export {};
