// Port of upstream/src/ezdxf/tools/text.py
// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License
//
// Tools in this module should be as independent of DXF entities as possible!
//
// PORT NOTES
// - `ezdxf.fonts` is not yet ported (phase 6). Everything that upstream imports
//   from `ezdxf.fonts.fonts` / `font_measurements` / `font_face` is represented
//   here by the structural interfaces `AbstractFont` and `FontMeasurements` and
//   the local `FontFace` stub class below (all marked `// PORT: needs fonts`).
//   Once the real fonts module lands these can be replaced by imports.
// - Entity-dependent helpers (`unified_alignment`, `is_text_vertical_stacked`,
//   `estimate_mtext_extents`) are typed structurally / stubbed with a PORT note.
import { fixOneLineText } from "../lldxf/validator.js";
import { TextEntityAlignment, TextHAlign, MTextParagraphAlignment, MTextLineAlignment, MTextStroke, MAP_MTEXT_ALIGN_TO_FLAGS, } from "../enums.js";
import { LEFT, CENTER, RIGHT, BASELINE, MIDDLE, TOP, MAX_STR_LEN, SPECIAL_CHAR_ENCODING, MTEXT_COLOR_INDEX, } from "../lldxf/const.js";
import { Vec3, Vec2 } from "../math/vector.js";
import { rgb2int, RGB, int2rgb } from "../colors.js";
import { pyRound, pyMod } from "../python.js";
export const X_MIDDLE = 4; // special case for overall alignment "MIDDLE"
export const MIN_CAP_HEIGHT = 1e-9;
/**
 * PORT: local stub for `ezdxf.fonts.font_face.FontFace` (a NamedTuple upstream).
 * Immutable; only carries the fields stored in {@link MTextContext}. Replace with
 * the real port in phase 6.
 */
export class FontFace {
    filename;
    family;
    style;
    weight;
    width;
    constructor(filename = "", family = "sans-serif", style = "Regular", weight = 400, width = 5) {
        this.filename = filename;
        this.family = family;
        this.style = style;
        this.weight = weight;
        this.width = width;
    }
    isEqual(other) {
        return (this.filename === other.filename &&
            this.family === other.family &&
            this.style === other.style &&
            this.weight === other.weight &&
            this.width === other.width);
    }
}
export function validTextHeight(textHeight, defaultValue = 2.5) {
    return textHeight > MIN_CAP_HEIGHT ? textHeight : defaultValue;
}
// ---------------------------------------------------------------------------
// TextLine
// ---------------------------------------------------------------------------
/**
 * Helper class which represents a single line text entity (e.g. `Text`).
 */
export class TextLine {
    _font;
    _textWidth;
    _stretchX = 1.0;
    _stretchY = 1.0;
    constructor(text, font) {
        this._font = font;
        this._textWidth = font.textWidth(text);
    }
    /**
     * Set stretch factors for FIT and ALIGNED alignments to fit the text between
     * `p1` and `p2`; only the distance between these points is important. Other
     * `alignment` values are ignored.
     */
    stretch(alignment, p1, p2) {
        let sx = 1.0;
        let sy = 1.0;
        if (alignment === TextEntityAlignment.FIT ||
            alignment === TextEntityAlignment.ALIGNED) {
            const definedLength = p2.sub(p1).magnitude;
            if (this._textWidth > 1e-9) {
                sx = definedLength / this._textWidth;
                if (alignment === TextEntityAlignment.ALIGNED) {
                    sy = sx;
                }
            }
        }
        this._stretchX = sx;
        this._stretchY = sy;
    }
    /** Returns the final (stretched) text width. */
    get width() {
        return this._textWidth * this._stretchX;
    }
    /** Returns the final (stretched) text height. */
    get height() {
        return this._font.measurements.totalHeight * this._stretchY;
    }
    /** Returns the scaled font measurements. */
    fontMeasurements() {
        return this._font.measurements.scale(this._stretchY);
    }
    /**
     * Returns the left and the right baseline vertex of the text line.
     *
     * @param halign horizontal alignment left=0, center=1, right=2
     * @param valign vertical alignment baseline=0, bottom=1, middle=2, top=3
     * @param angle text rotation in radians
     * @param scale scale in x- and y-axis as 2-tuple of float
     */
    baselineVertices(insert, halign = 0, valign = 0, angle = 0, scale = [1, 1]) {
        const fm = this.fontMeasurements();
        const vertices = [new Vec2(0, fm.baseline), new Vec2(this.width, fm.baseline)];
        const shift = this._shiftVector(halign, valign, fm);
        // Oblique angle is deliberately not supported, the baseline should be
        // (near) the y-coordinate=0.
        return TextLine.transform2d(vertices, insert, shift, angle, scale);
    }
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
    cornerVertices(insert, halign = 0, valign = 0, angle = 0, scale = [1, 1], oblique = 0) {
        const fm = this.fontMeasurements();
        const vertices = [
            new Vec2(0, fm.bottom),
            new Vec2(this.width, fm.bottom),
            new Vec2(this.width, fm.capTop),
            new Vec2(0, fm.capTop),
        ];
        const shift = this._shiftVector(halign, valign, fm);
        return TextLine.transform2d(vertices, insert, shift, angle, scale, oblique);
    }
    _shiftVector(halign, valign, fm) {
        return [shiftX(this.width, halign), shiftY(fm, valign)];
    }
    /**
     * Transform any vertices from the text line located at the base location at
     * (0, 0) and alignment LEFT.
     */
    static transform2d(vertices, insert = new Vec3(0, 0, 0), shift = [0, 0], rotation = 0, scale = [1, 1], oblique = 0) {
        // Use 2D vectors:
        let verticesIt = Vec2.generate(vertices);
        // 1. slanting at the original location (very rare):
        if (oblique) {
            const slantX = Math.tan(oblique);
            verticesIt = mapIter(verticesIt, (v) => new Vec2(v.x + v.y * slantX, v.y));
        }
        // 2. apply alignment shifting (frequently):
        const shiftVector = new Vec2(shift);
        if (shiftVector.toBool()) {
            verticesIt = mapIter(verticesIt, (v) => v.add(shiftVector));
        }
        // 3. scale (and mirror) at the aligned location (more often):
        const [scaleX, scaleY] = scale;
        if (scaleX !== 1 || scaleY !== 1) {
            verticesIt = mapIter(verticesIt, (v) => new Vec2(v.x * scaleX, v.y * scaleY));
        }
        // 4. apply rotation (rare):
        if (rotation) {
            verticesIt = mapIter(verticesIt, (v) => v.rotate(rotation));
        }
        // 5. move to insert location in OCS/3D! (every time)
        const insertVec = new Vec3(insert);
        const result = [];
        for (const v of verticesIt) {
            result.push(insertVec.add(v));
        }
        return result;
    }
}
function* mapIter(it, fn) {
    for (const v of it) {
        yield fn(v);
    }
}
function shiftX(totalWidth, halign) {
    if (halign === CENTER) {
        return -totalWidth / 2.0;
    }
    if (halign === RIGHT) {
        return -totalWidth;
    }
    return 0.0; // LEFT
}
function shiftY(fm, valign) {
    if (valign === BASELINE) {
        return fm.baseline;
    }
    if (valign === MIDDLE) {
        return -fm.capTop + fm.capHeight / 2;
    }
    if (valign === X_MIDDLE) {
        return -fm.capTop + fm.totalHeight / 2;
    }
    if (valign === TOP) {
        return -fm.capTop;
    }
    return -fm.bottom;
}
export function unifiedAlignment(entity) {
    const dxftype = entity.dxftype();
    if (dxftype === "TEXT" || dxftype === "ATTRIB" || dxftype === "ATTDEF") {
        let halign = entity.dxf.halign;
        let valign = entity.dxf.valign;
        if (halign === TextHAlign.ALIGNED || halign === TextHAlign.FIT) {
            // For the alignments ALIGNED and FIT the text stretching has to be
            // handled separately.
            halign = CENTER;
            valign = BASELINE;
        }
        else if (halign === TextHAlign.MIDDLE) {
            // MIDDLE is different to MIDDLE/CENTER
            halign = CENTER;
            valign = X_MIDDLE;
        }
        return [halign, valign];
    }
    if (dxftype === "MTEXT") {
        const flags = MAP_MTEXT_ALIGN_TO_FLAGS.get(entity.dxf.attachment_point) ?? [
            LEFT,
            TOP,
        ];
        return [flags[0], flags[1]];
    }
    throw new TypeError(`invalid DXF ${dxftype}`);
}
// ---------------------------------------------------------------------------
// plain_text (TEXT / ATTRIB / ATTDEF)
// ---------------------------------------------------------------------------
/**
 * Returns the plain text for `Text`, `Attrib` and `Attdef` content.
 */
export function plainText(text) {
    // TEXT, ATTRIB and ATTDEF are short strings <= 255 in R12.
    let result = "";
    const scanner = new TextScanner(fixOneLineText(caretDecode(text)));
    while (scanner.hasData) {
        const char = scanner.peek();
        if (char === "%") {
            // special characters
            if (scanner.peek(1) === "%") {
                const code = scanner.peek(2).toLowerCase();
                const letter = SPECIAL_CHAR_ENCODING[code];
                if (letter) {
                    scanner.consume(3); // %%?
                    result += letter;
                    continue;
                }
                if (code === "k" || code === "o" || code === "u") {
                    // formatting codes (%%k, %%o, %%u) are ignored in TEXT/ATTRIB/ATTDEF:
                    scanner.consume(3);
                    continue;
                }
            }
        }
        scanner.consume(1);
        result += char;
    }
    return result;
}
export const ONE_CHAR_COMMANDS = "PNLlOoKkX";
export function fastPlainMtext(text, split = false) {
    const chars = [];
    // split text into chars, in reversed order for efficient pop()
    let rawChars = [...caretDecode(text)].reverse();
    while (rawChars.length) {
        let char = rawChars.pop();
        if (char === "\\") {
            // is a formatting command
            const next = rawChars.pop();
            if (next === undefined) {
                break; // premature end of text - just ignore
            }
            char = next;
            if (char === "\\" || char === "{" || char === "}") {
                chars.push(char);
            }
            else if (ONE_CHAR_COMMANDS.includes(char)) {
                if (char === "P") {
                    // new line
                    chars.push("\n");
                }
                else if (char === "N") {
                    // new column: until columns are supported, at least remove the
                    // escape character
                    chars.push(" ");
                }
                // else: discard other commands
            }
            else {
                // multiple character commands are terminated by ';'
                const stacking = char === "S"; // stacking command surrounds user data
                const firstChar = char;
                const searchChars = [...rawChars];
                let indexError = false;
                while (char !== ";") {
                    // end of format marker
                    const popped = searchChars.pop();
                    if (popped === undefined) {
                        indexError = true;
                        break;
                    }
                    char = popped;
                    if (stacking && char !== ";") {
                        // append user data of stacking command
                        chars.push(char);
                    }
                }
                if (indexError) {
                    // premature end of text - just ignore
                    chars.push("\\");
                    chars.push(firstChar);
                }
                else {
                    rawChars = searchChars;
                }
            }
        }
        else if (char === "{" || char === "}") {
            // grouping: discard group markers
        }
        else if (char === "%") {
            // special characters
            if (rawChars.length && rawChars[rawChars.length - 1] === "%") {
                rawChars.pop(); // discard next '%'
                if (rawChars.length) {
                    const code = rawChars.pop();
                    const letter = SPECIAL_CHAR_ENCODING[code.toLowerCase()];
                    if (letter) {
                        chars.push(letter);
                    }
                    else {
                        chars.push("%", "%", code);
                    }
                }
            }
            else {
                // char is just a single '%'
                chars.push(char);
            }
        }
        else {
            // char is what it is, a character
            chars.push(char);
        }
    }
    const result = chars.join("");
    return split ? result.split("\n") : result;
}
/**
 * DXF stores some special characters using caret notation. This function decodes
 * this notation to normalize the representation of special characters.
 *
 * see: https://en.wikipedia.org/wiki/Caret_notation
 */
export function caretDecode(text) {
    // Python `re.sub(r"\^(.)", ...)`: "." matches any char except newline.
    return text.replace(/\^([^\n])/g, (_m, ch) => {
        const c = ch.charCodeAt(0);
        return String.fromCharCode(pyMod(c - 64, 126));
    });
}
/** Split the MTEXT content string into chunks of max `size`. */
export function splitMtextString(s, size = 250) {
    const chunks = [];
    let pos = 0;
    while (true) {
        let chunk = s.slice(pos, pos + size);
        if (chunk.length) {
            if (chunk.length < size) {
                chunks.push(chunk);
                return chunks;
            }
            pos += size;
            // do not split chunks at '^'
            if (chunk[chunk.length - 1] === "^") {
                chunk = chunk.slice(0, -1);
                pos -= 1;
            }
            chunks.push(chunk);
        }
        else {
            return chunks;
        }
    }
}
export function plainMtext(text, split = false, tabsize = 4) {
    const content = [];
    let paragraph = [];
    const tabReplacement = " ".repeat(tabsize);
    for (const token of new MTextParser(text)) {
        const t = token.type;
        if (t === TokenType.WORD) {
            paragraph.push(token.data);
        }
        else if (t === TokenType.SPACE || t === TokenType.NBSP) {
            paragraph.push(" ");
        }
        else if (t === TokenType.NEW_PARAGRAPH || t === TokenType.NEW_COLUMN) {
            content.push(paragraph.join(""));
            paragraph = [];
        }
        else if (t === TokenType.TABULATOR) {
            paragraph.push(tabReplacement);
        }
        else if (t === TokenType.STACK) {
            const [upr, lwr, divider] = token.data;
            paragraph.push(upr + divider + lwr);
        }
    }
    if (paragraph.length) {
        content.push(paragraph.join(""));
    }
    if (split) {
        return content;
    }
    return content.join("\n");
}
export function escapeDxfLineEndings(text) {
    // replacing '\r\n' and '\n' by '\P' is required when exporting, else an
    // invalid DXF file would be created.
    return text.replaceAll("\r", "").replaceAll("\n", "\\P");
}
export function replaceNonPrintableCharacters(text, replacement = "▯") {
    let result = "";
    for (const c of text) {
        result += isNonPrintableChar(c) ? replacement : c;
    }
    return result;
}
export function isNonPrintableChar(char) {
    const c = char.codePointAt(0) ?? 0;
    return c >= 0 && c < 32 && char !== "\t";
}
/**
 * Wrap text at `\n` and given `boxWidth`. Developed for the MTEXT entity; aims to
 * match the behavior of AutoCAD.
 *
 * @param boxWidth wrapping length, `null` to just wrap at `\n`
 * @param getTextWidth callable which returns the width of the given string
 */
// Copyright (c) 2020-2021, Matthew Broadway; License: MIT License
export function textWrap(text, boxWidth, getTextWidth) {
    if (!text || isspacePy(text)) {
        return [];
    }
    const manualLines = text.split(/(\n)/); // includes \n as its own token
    const tokens = [];
    for (const line of manualLines) {
        for (const t of line.split(/(\s+)/)) {
            if (t) {
                tokens.push(t);
            }
        }
    }
    const lines = [];
    let currentLine = "";
    let lineJustWrapped = false;
    for (const t of tokens) {
        const onFirstLine = lines.length === 0;
        if (t === "\n" && lineJustWrapped) {
            continue;
        }
        lineJustWrapped = false;
        if (t === "\n") {
            lines.push(rstrip(currentLine));
            currentLine = "";
        }
        else if (isspacePy(t)) {
            if (currentLine || onFirstLine) {
                currentLine += t;
            }
        }
        else {
            if (boxWidth !== null && getTextWidth(currentLine + t) > boxWidth) {
                if (!currentLine) {
                    currentLine += t;
                }
                else {
                    lines.push(rstrip(currentLine));
                    currentLine = t;
                    lineJustWrapped = true;
                }
            }
            else {
                currentLine += t;
            }
        }
    }
    if (currentLine && !isspacePy(currentLine)) {
        lines.push(rstrip(currentLine));
    }
    return lines;
}
/** Python `str.isspace()`: non-empty and all characters are whitespace. */
function isspacePy(s) {
    return s.length > 0 && /^\s+$/.test(s);
}
/** Python `str.rstrip()` with no argument: strip trailing whitespace. */
function rstrip(s) {
    return s.replace(/\s+$/, "");
}
export function isTextVerticalStacked(text) {
    if (!text.isSupportedDxfAttrib("style")) {
        throw new TypeError(`${text.dxftype()} does not support the style attribute.`);
    }
    if (text.doc) {
        const style = text.doc.styles.get(text.dxf.style);
        if (style) {
            return style.isVerticalStacked;
        }
    }
    return false;
}
// ---------------------------------------------------------------------------
// ParagraphProperties
// ---------------------------------------------------------------------------
const ALIGNMENT_CHAR = {
    [MTextParagraphAlignment.DEFAULT]: "",
    [MTextParagraphAlignment.LEFT]: "l",
    [MTextParagraphAlignment.RIGHT]: "r",
    [MTextParagraphAlignment.CENTER]: "c",
    [MTextParagraphAlignment.JUSTIFIED]: "j",
    [MTextParagraphAlignment.DISTRIBUTED]: "d",
};
const COMMA = ",";
function rstrip0(s) {
    if (typeof s === "number") {
        return formatG(s, 6);
    }
    return s;
}
/**
 * Stores all known MTEXT paragraph properties. Indentations and tab stops are
 * multiples of the default text height (`MText.dxf.char_height`).
 *
 * Ports upstream's `ParagraphProperties` NamedTuple.
 */
export class ParagraphProperties {
    indent;
    left;
    right;
    align;
    tabStops;
    constructor(indent = 0, // relative to left!
    left = 0, right = 0, align = MTextParagraphAlignment.DEFAULT, tabStops = []) {
        this.indent = indent;
        this.left = left;
        this.right = right;
        this.align = align;
        this.tabStops = tabStops;
    }
    isEqual(other) {
        if (this.indent !== other.indent ||
            this.left !== other.left ||
            this.right !== other.right ||
            this.align !== other.align ||
            this.tabStops.length !== other.tabStops.length) {
            return false;
        }
        for (let i = 0; i < this.tabStops.length; i++) {
            if (this.tabStops[i] !== other.tabStops[i]) {
                return false;
            }
        }
        return true;
    }
    /**
     * Returns the MTEXT paragraph properties as MTEXT inline code e.g. `"\pxi-2,l2;"`.
     */
    tostring() {
        const args = [];
        if (this.indent) {
            args.push(`i${formatG(this.indent, 6)}`);
            args.push(COMMA);
        }
        if (this.left) {
            args.push(`l${formatG(this.left, 6)}`);
            args.push(COMMA);
        }
        if (this.right) {
            args.push(`r${formatG(this.right, 6)}`);
            args.push(COMMA);
        }
        if (this.align) {
            args.push(`q${ALIGNMENT_CHAR[this.align]}`);
            args.push(COMMA);
        }
        if (this.tabStops.length) {
            args.push(`t${this.tabStops.map(rstrip0).join(COMMA)}`);
            args.push(COMMA);
        }
        if (args.length) {
            if (args[args.length - 1] === COMMA) {
                args.pop();
            }
            // exporting always "x" as second letter seems to be safe
            return "\\px" + args.join("") + ";";
        }
        return "";
    }
}
// ---------------------------------------------------------------------------
// MTextEditor
// ---------------------------------------------------------------------------
/**
 * Helper class to build MTEXT content strings with support for inline codes.
 * The result is accessible via {@link text} or {@link toString}.
 */
export class MTextEditor {
    text;
    constructor(text = "") {
        this.text = String(text);
    }
    static NEW_LINE = "\\P";
    static NEW_PARAGRAPH = "\\P";
    static NEW_COLUMN = "\\N";
    static UNDERLINE_START = "\\L";
    static UNDERLINE_STOP = "\\l";
    static OVERSTRIKE_START = "\\O";
    static OVERSTRIKE_STOP = "\\o";
    static STRIKE_START = "\\K";
    static STRIKE_STOP = "\\k";
    static GROUP_START = "{";
    static GROUP_END = "}";
    static ALIGN_BOTTOM = "\\A0;";
    static ALIGN_MIDDLE = "\\A1;";
    static ALIGN_TOP = "\\A2;";
    static NBSP = "\\~"; // non-breaking space
    static TAB = "^I";
    /** Append `text`. */
    append(text) {
        this.text += text;
        return this;
    }
    /** Returns the MTEXT content attribute {@link text}. */
    toString() {
        return this.text;
    }
    /** Reset the content to an empty string. */
    clear() {
        this.text = "";
    }
    /** Set the text font by the font family name. */
    font(name, bold = false, italic = false) {
        return this.append(`\\f${name}|b${bold ? 1 : 0}|i${italic ? 1 : 0};`);
    }
    /** Scale the text height by a `factor`. This scaling will accumulate. */
    scaleHeight(factor) {
        return this.append(`\\H${pyRoundStr(factor, 3)}x;`);
    }
    /** Set the absolute text height in drawing units. */
    height(height) {
        return this.append(`\\H${pyRoundStr(height, 3)};`);
    }
    /** Set the absolute text width factor. */
    widthFactor(factor) {
        return this.append(`\\W${pyRoundStr(factor, 3)};`);
    }
    /** Set the absolute character tracking factor. */
    charTrackingFactor(factor) {
        return this.append(`\\T${pyRoundStr(factor, 3)};`);
    }
    /** Set the text oblique angle in degrees, vertical is 0. */
    oblique(angle) {
        return this.append(`\\Q${Math.trunc(angle)};`);
    }
    /** Set the text color by color name. */
    color(name) {
        return this.aci(MTEXT_COLOR_INDEX[name.toLowerCase()]);
    }
    /** Set the text color by ACI in range [0, 256]. */
    aci(aci) {
        if (aci >= 0 && aci <= 256) {
            return this.append(`\\C${aci};`);
        }
        throw new Error("aci not in range [0, 256]");
    }
    /** Set the text color as RGB value. */
    rgb(rgb) {
        const [r, g, b] = rgb;
        return this.append(`\\c${rgb2int([b, g, r])};`);
    }
    /**
     * Append stacked text `upr` over `lwr`. Argument `t` defines the kind of
     * stacking; the space " " after "^" is added automatically to avoid caret
     * decoding.
     */
    stack(upr, lwr, t = "^") {
        if (!"^/#".includes(t)) {
            throw new Error(`invalid type symbol: ${t}`);
        }
        // space " " after "^" is required to avoid caret decoding
        if (t === "^") {
            t += " ";
        }
        return this.append(`\\S${upr}${t}${lwr};`);
    }
    /** Group `text`; properties changed inside a group are reverted at its end. */
    group(text) {
        return this.append(`{${text}}`);
    }
    /** Append `text` with a line below the text. */
    underline(text) {
        return this.append(`\\L${text}\\l`);
    }
    /** Append `text` with a line above the text. */
    overline(text) {
        return this.append(`\\O${text}\\o`);
    }
    /** Append `text` with a line through the text. */
    strikeThrough(text) {
        return this.append(`\\K${text}\\k`);
    }
    /** Set paragraph properties by a {@link ParagraphProperties} object. */
    paragraph(props) {
        return this.append(props.tostring());
    }
    /** Build bulleted lists by utilizing paragraph indentation and a tab stop. */
    bulletList(indent, bullets, content) {
        const items = new MTextEditor().paragraph(new ParagraphProperties(-indent * 0.75, // like BricsCAD
        indent, 0, MTextParagraphAlignment.DEFAULT, [indent]));
        const bulletArr = [...bullets];
        const contentArr = [...content];
        const n = Math.min(bulletArr.length, contentArr.length);
        let joined = "";
        for (let i = 0; i < n; i++) {
            joined +=
                bulletArr[i] + MTextEditor.TAB + contentArr[i] + MTextEditor.NEW_PARAGRAPH;
        }
        items.append(joined);
        return this.group(items.toString());
    }
}
// ---------------------------------------------------------------------------
// MTextContext
// ---------------------------------------------------------------------------
export class UnknownCommand extends Error {
}
/** Internal class to store the MTEXT context state. */
export class MTextContext {
    _stroke = 0;
    continueStroke = false;
    _aci = 7; // used if rgb is null
    rgb = null; // overrules aci
    align = MTextLineAlignment.BOTTOM;
    fontFace = new FontFace(); // is immutable
    capHeight = 1.0;
    widthFactor = 1.0;
    charTrackingFactor = 1.0;
    oblique = 0.0; // in degrees, where 0 is vertical (TEXT entity)
    paragraph = new ParagraphProperties();
    copy() {
        const p = new MTextContext();
        p._stroke = this._stroke;
        p.continueStroke = this.continueStroke;
        p._aci = this._aci;
        p.rgb = this.rgb;
        p.align = this.align;
        p.fontFace = this.fontFace; // is immutable
        p.capHeight = this.capHeight;
        p.widthFactor = this.widthFactor;
        p.charTrackingFactor = this.charTrackingFactor;
        p.oblique = this.oblique;
        p.paragraph = this.paragraph; // is immutable
        return p;
    }
    // PORT: upstream defines __hash__/__eq__ via a tuple hash; replicated here as a
    // structural field-by-field comparison.
    isEqual(other) {
        return (this._stroke === other._stroke &&
            this.continueStroke === other.continueStroke &&
            this._aci === other._aci &&
            rgbEqual(this.rgb, other.rgb) &&
            this.align === other.align &&
            this.fontFace.isEqual(other.fontFace) &&
            this.capHeight === other.capHeight &&
            this.widthFactor === other.widthFactor &&
            this.charTrackingFactor === other.charTrackingFactor &&
            this.oblique === other.oblique &&
            this.paragraph.isEqual(other.paragraph));
    }
    get aci() {
        return this._aci;
    }
    set aci(aci) {
        if (aci >= 0 && aci <= 256) {
            this._aci = aci;
            this.rgb = null; // clear rgb
        }
        else {
            throw new Error("aci not in range[0,256]");
        }
    }
    _setStrokeState(stroke, state = true) {
        if (state) {
            this._stroke |= stroke;
        }
        else {
            this._stroke &= ~stroke;
        }
    }
    get underline() {
        return Boolean(this._stroke & MTextStroke.UNDERLINE);
    }
    set underline(value) {
        this._setStrokeState(MTextStroke.UNDERLINE, value);
    }
    get strikeThrough() {
        return Boolean(this._stroke & MTextStroke.STRIKE_THROUGH);
    }
    set strikeThrough(value) {
        this._setStrokeState(MTextStroke.STRIKE_THROUGH, value);
    }
    get overline() {
        return Boolean(this._stroke & MTextStroke.OVERLINE);
    }
    set overline(value) {
        this._setStrokeState(MTextStroke.OVERLINE, value);
    }
    get hasAnyStroke() {
        return Boolean(this._stroke);
    }
}
function rgbEqual(a, b) {
    if (a === null || b === null) {
        return a === b;
    }
    return a.r === b.r && a.g === b.g && a.b === b.b;
}
// ---------------------------------------------------------------------------
// TextScanner
// ---------------------------------------------------------------------------
export class TextScanner {
    _text;
    _textLen;
    _index = 0;
    constructor(text) {
        this._text = String(text);
        this._textLen = this._text.length;
    }
    get isEmpty() {
        return this._index >= this._textLen;
    }
    get hasData() {
        return this._index < this._textLen;
    }
    get() {
        if (this._index < this._textLen) {
            const char = this._text[this._index];
            this._index += 1;
            return char;
        }
        return "";
    }
    consume(count = 1) {
        if (count < 1) {
            throw new Error(String(count)); // ValueError
        }
        this._index += count;
    }
    /** consume() without safety check */
    fastConsume(count = 1) {
        this._index += count;
    }
    peek(offset = 0) {
        if (offset < 0) {
            throw new Error(String(offset)); // ValueError
        }
        const pos = this._index + offset;
        if (pos < this._textLen) {
            return this._text[pos];
        }
        return "";
    }
    /** peek() without safety check */
    fastPeek(offset = 0) {
        const pos = this._index + offset;
        if (pos >= 0 && pos < this._textLen) {
            return this._text[pos];
        }
        return "";
    }
    /**
     * Return the index of the next `char`. If `escape` is true, backslash escaped
     * chars are ignored. Returns -1 if `char` was not found.
     */
    find(char, escape = false) {
        const scanner = new TextScanner(this._text.slice(this._index));
        while (scanner.hasData) {
            const c = scanner.peek();
            if (escape && c === "\\" && scanner.peek(1) === char) {
                scanner.consume(2);
                continue;
            }
            if (c === char) {
                return this._index + scanner._index;
            }
            scanner.consume(1);
        }
        return -1;
    }
    /** Returns the substring from the current location until index < stop. */
    substr(stop) {
        if (stop < this._index) {
            throw new RangeError(String(stop)); // IndexError
        }
        return this._text.slice(this._index, stop);
    }
    /** Returns the unprocessed part of the content. */
    tail() {
        return this._text.slice(this._index);
    }
    index() {
        return this._index;
    }
    substr2(start, stop) {
        return this._text.slice(start, stop);
    }
}
// ---------------------------------------------------------------------------
// MTextParser
// ---------------------------------------------------------------------------
export var TokenType;
(function (TokenType) {
    TokenType[TokenType["NONE"] = 0] = "NONE";
    TokenType[TokenType["WORD"] = 1] = "WORD";
    TokenType[TokenType["STACK"] = 2] = "STACK";
    TokenType[TokenType["SPACE"] = 3] = "SPACE";
    TokenType[TokenType["NBSP"] = 4] = "NBSP";
    TokenType[TokenType["TABULATOR"] = 5] = "TABULATOR";
    TokenType[TokenType["NEW_PARAGRAPH"] = 6] = "NEW_PARAGRAPH";
    TokenType[TokenType["NEW_COLUMN"] = 7] = "NEW_COLUMN";
    TokenType[TokenType["WRAP_AT_DIMLINE"] = 8] = "WRAP_AT_DIMLINE";
    TokenType[TokenType["PROPERTIES_CHANGED"] = 9] = "PROPERTIES_CHANGED";
})(TokenType || (TokenType = {}));
export class MTextToken {
    type;
    ctx;
    data;
    constructor(type, ctx, data = null) {
        this.type = type;
        this.ctx = ctx;
        this.data = data;
    }
}
// Anchored at start (Python re.match). RE_FLOAT_X captures a trailing "x".
const RE_FLOAT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const RE_FLOAT_X = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?(x?)/;
const RE_DIGITS = /^\d+/;
const CHAR_TO_ALIGN = {
    l: MTextParagraphAlignment.LEFT,
    r: MTextParagraphAlignment.RIGHT,
    c: MTextParagraphAlignment.CENTER,
    j: MTextParagraphAlignment.JUSTIFIED,
    d: MTextParagraphAlignment.DISTRIBUTED,
};
/**
 * Parses the MText content string and yields the content as tokens and the
 * current MText properties as {@link MTextContext} object. The context object is
 * treated internally as immutable and should be treated the same way by clients.
 *
 * Iterable: yields {@link MTextToken} objects.
 */
export class MTextParser {
    ctx;
    scanner;
    _ctxStack = [];
    _continueStroke = false;
    _yieldPropertyCommands;
    constructor(content, ctx = null, yieldPropertyCommands = false) {
        if (ctx === null) {
            ctx = new MTextContext();
        }
        this.ctx = ctx;
        this.scanner = new TextScanner(caretDecode(content));
        this._yieldPropertyCommands = Boolean(yieldPropertyCommands);
    }
    [Symbol.iterator]() {
        return this.parse();
    }
    pushCtx() {
        this._ctxStack.push(this.ctx);
    }
    popCtx() {
        const ctx = this._ctxStack.pop();
        if (ctx !== undefined) {
            this.ctx = ctx;
        }
    }
    *parse() {
        const scanner = this.scanner;
        const consume = (n = 1) => scanner.fastConsume(n);
        const peek = (o = 0) => scanner.fastPeek(o);
        let followupToken = null;
        const spaceToken = TokenType.SPACE;
        const wordToken = TokenType.WORD;
        const wordAndToken = (word, token) => {
            consume();
            if (word) {
                followupToken = token;
                return [wordToken, word];
            }
            return [token, null];
        };
        const nextToken = () => {
            let word = "";
            while (scanner.hasData) {
                let escape = false;
                let letter = peek();
                const cmdStartIndex = scanner.index();
                if (letter === "\\") {
                    // known escape sequences: "\\", "\{", "\}"
                    if ("\\{}".includes(peek(1))) {
                        escape = true;
                        consume(); // leading backslash
                        letter = peek();
                    }
                    else {
                        // A non escaped backslash is always the end of a word.
                        if (word) {
                            // Do not consume backslash!
                            return [wordToken, word];
                        }
                        consume(); // leading backslash
                        const cmd = scanner.get();
                        if (cmd === "~") {
                            return [TokenType.NBSP, null];
                        }
                        if (cmd === "P") {
                            return [TokenType.NEW_PARAGRAPH, null];
                        }
                        if (cmd === "N") {
                            return [TokenType.NEW_COLUMN, null];
                        }
                        if (cmd === "X") {
                            return [TokenType.WRAP_AT_DIMLINE, null];
                        }
                        if (cmd === "S") {
                            return this.parseStacking();
                        }
                        if (cmd) {
                            try {
                                this.parseProperties(cmd);
                                if (this._yieldPropertyCommands) {
                                    return [
                                        TokenType.PROPERTIES_CHANGED,
                                        scanner.substr2(cmdStartIndex, scanner.index()),
                                    ];
                                }
                            }
                            catch (e) {
                                if (e instanceof UnknownCommand) {
                                    // print invalid escaped letters verbatim
                                    word += letter + cmd;
                                }
                                else {
                                    throw e;
                                }
                            }
                        }
                        continue;
                    }
                }
                // process control chars, caret decoding is already done!
                if (letter < " ") {
                    if (letter === "\t") {
                        return wordAndToken(word, TokenType.TABULATOR);
                    }
                    if (letter === "\n") {
                        // LF
                        return wordAndToken(word, TokenType.NEW_PARAGRAPH);
                    }
                    // replace other control chars by a space
                    letter = " ";
                }
                else if (letter === "%" && peek(1) === "%") {
                    const code = peek(2).toLowerCase();
                    const specialChar = SPECIAL_CHAR_ENCODING[code];
                    if (specialChar) {
                        consume(2); // %%
                        letter = specialChar;
                    }
                }
                if (letter === " ") {
                    return wordAndToken(word, spaceToken);
                }
                if (!escape) {
                    if (letter === "{") {
                        if (word) {
                            return [wordToken, word];
                        }
                        else {
                            consume(1);
                            this.pushCtx();
                            continue;
                        }
                    }
                    else if (letter === "}") {
                        if (word) {
                            return [wordToken, word];
                        }
                        else {
                            consume(1);
                            this.popCtx();
                            continue;
                        }
                    }
                }
                // any unparsed unicode letter can be used in a word
                consume();
                if (letter >= " ") {
                    word += letter;
                }
            }
            if (word) {
                return [wordToken, word];
            }
            return [TokenType.NONE, null];
        };
        while (true) {
            const [type_, data] = nextToken();
            if (type_) {
                yield new MTextToken(type_, this.ctx, data);
                if (followupToken) {
                    yield new MTextToken(followupToken, this.ctx, null);
                    followupToken = null;
                }
            }
            else {
                break;
            }
        }
    }
    /**
     * Returns a tuple of strings: (numerator, denominator, type). The type string
     * is "^" for a limit style fraction without a line, "/" for a horizontal
     * fraction and "#" for a diagonal fraction. If the expression contains no
     * stacking type char, the type and denominator string are empty "".
     */
    parseStacking() {
        const stackingScanner = new TextScanner(this.extractExpression(true));
        const peekChar = () => {
            let c = stackingScanner.peek();
            if (c !== "" && c.charCodeAt(0) < 32) {
                // replace all control chars by space
                c = " ";
            }
            return c;
        };
        const getNextChar = () => {
            let escape = false;
            let c = peekChar();
            // escape sequences: remove backslash and return next char
            if (c === "\\") {
                escape = true;
                stackingScanner.consume(1);
                c = peekChar();
            }
            stackingScanner.consume(1);
            return [c, escape];
        };
        const parseNumerator = () => {
            let word = "";
            while (stackingScanner.hasData) {
                const [c, escape] = getNextChar();
                if (!escape && "^/#".includes(c)) {
                    // scan until stacking type char
                    return [word, c];
                }
                word += c;
            }
            return [word, ""];
        };
        const parseDenominator = () => {
            let word = "";
            while (stackingScanner.hasData) {
                word += getNextChar()[0];
            }
            return word;
        };
        const [numerator, stackingType] = parseNumerator();
        const denominator = stackingType ? parseDenominator() : "";
        return [TokenType.STACK, [numerator, denominator, stackingType]];
    }
    parseProperties(cmd) {
        // Treat the existing context as immutable, create a new one:
        const newCtx = this.ctx.copy();
        if (cmd === "L") {
            newCtx.underline = true;
            this._continueStroke = true;
        }
        else if (cmd === "l") {
            newCtx.underline = false;
            if (!newCtx.hasAnyStroke) {
                this._continueStroke = false;
            }
        }
        else if (cmd === "O") {
            newCtx.overline = true;
            this._continueStroke = true;
        }
        else if (cmd === "o") {
            newCtx.overline = false;
            if (!newCtx.hasAnyStroke) {
                this._continueStroke = false;
            }
        }
        else if (cmd === "K") {
            newCtx.strikeThrough = true;
            this._continueStroke = true;
        }
        else if (cmd === "k") {
            newCtx.strikeThrough = false;
            if (!newCtx.hasAnyStroke) {
                this._continueStroke = false;
            }
        }
        else if (cmd === "A") {
            this.parseAlign(newCtx);
        }
        else if (cmd === "C") {
            this.parseAciColor(newCtx);
        }
        else if (cmd === "c") {
            this.parseRgbColor(newCtx);
        }
        else if (cmd === "H") {
            this.parseHeight(newCtx);
        }
        else if (cmd === "W") {
            this.parseWidth(newCtx);
        }
        else if (cmd === "Q") {
            this.parseOblique(newCtx);
        }
        else if (cmd === "T") {
            this.parseCharTracking(newCtx);
        }
        else if (cmd === "p") {
            this.parseParagraphProperties(newCtx);
        }
        else if (cmd === "f" || cmd === "F") {
            this.parseFontProperties(newCtx);
        }
        else {
            throw new UnknownCommand(`unknown command: ${cmd}`);
        }
        newCtx.continueStroke = this._continueStroke;
        this.ctx = newCtx;
    }
    parseAlign(ctx) {
        const char = this.scanner.get(); // always consume next char
        // PORT: upstream `char in "012"` treats "" (EOF) as a match and then raises
        // on int(""); here a bare "\A" at EOF falls back to BOTTOM instead.
        if (char === "0" || char === "1" || char === "2") {
            ctx.align = Number(char);
        }
        else {
            ctx.align = MTextLineAlignment.BOTTOM;
        }
        this.consumeOptionalTerminator();
    }
    parseHeight(ctx) {
        ctx.capHeight = this.parseFloatValueOrFactor(ctx.capHeight);
        this.consumeOptionalTerminator();
    }
    parseWidth(ctx) {
        ctx.widthFactor = this.parseFloatValueOrFactor(ctx.widthFactor);
        this.consumeOptionalTerminator();
    }
    parseCharTracking(ctx) {
        ctx.charTrackingFactor = this.parseFloatValueOrFactor(ctx.charTrackingFactor);
        this.consumeOptionalTerminator();
    }
    parseFloatValueOrFactor(value) {
        const expr = this.extractFloatExpression(true);
        if (expr) {
            if (expr.endsWith("x")) {
                const factor = Number(expr.slice(0, -1));
                value *= Math.abs(factor);
            }
            else {
                value = Math.abs(Number(expr));
            }
        }
        return value;
    }
    parseOblique(ctx) {
        const obliqueExpr = this.extractFloatExpression(false);
        if (obliqueExpr) {
            ctx.oblique = Number(obliqueExpr);
        }
        this.consumeOptionalTerminator();
    }
    parseAciColor(ctx) {
        const aciExpr = this.extractIntExpression();
        if (aciExpr) {
            const aci = Number(aciExpr);
            if (aci < 257) {
                ctx.aci = aci;
                ctx.rgb = null;
            }
        }
        this.consumeOptionalTerminator();
    }
    parseRgbColor(ctx) {
        const rgbExpr = this.extractIntExpression();
        if (rgbExpr) {
            // in reversed order!
            const c = int2rgb(Number(rgbExpr) & 0xffffff);
            ctx.rgb = new RGB(c.b, c.g, c.r);
        }
        this.consumeOptionalTerminator();
    }
    extractFloatExpression(relative = false) {
        let result = "";
        const tail = this.scanner.tail();
        const pattern = relative ? RE_FLOAT_X : RE_FLOAT;
        const match = pattern.exec(tail);
        if (match) {
            result = match[0];
            this.scanner.consume(match[0].length);
        }
        if (result.startsWith(".")) {
            return "0" + result;
        }
        return result;
    }
    extractIntExpression() {
        let result = "";
        const tail = this.scanner.tail();
        const match = RE_DIGITS.exec(tail);
        if (match) {
            result = match[0];
            this.scanner.consume(match[0].length);
        }
        return result;
    }
    /**
     * Returns the next expression from the current location until the terminating
     * ";". The terminating semicolon is not included. Skips escaped "\;"
     * semicolons if `escape` is true.
     */
    extractExpression(escape = false) {
        const stop = this.scanner.find(";", escape);
        let expr;
        if (stop < 0) {
            // ";" not found
            expr = this.scanner.tail(); // scan until end of content
        }
        else {
            expr = this.scanner.substr(stop); // exclude ";"
        }
        // skip the expression in the main scanner
        this.scanner.consume(expr.length + 1); // include ";"
        return expr;
    }
    parseParagraphProperties(ctx) {
        const paragraphScanner = new TextScanner(this.extractExpression());
        const skipCommas = () => {
            while (paragraphScanner.peek() === ",") {
                paragraphScanner.consume(1);
            }
        };
        const parseFloatExpr = () => {
            let expr = "";
            const tail = paragraphScanner.tail();
            const match = RE_FLOAT.exec(tail);
            if (match) {
                expr = match[0];
                paragraphScanner.consume(match[0].length);
                skipCommas();
            }
            return expr;
        };
        const parseFloat_ = () => {
            let value = 0.0;
            const expr = parseFloatExpr();
            if (expr) {
                value = Number(expr);
            }
            return value;
        };
        let { indent, left, right, align } = ctx.paragraph;
        let tabStops = ctx.paragraph.tabStops;
        let tabStopsList = null;
        while (paragraphScanner.hasData) {
            const cmd = paragraphScanner.get();
            if (cmd === "i") {
                indent = parseFloat_();
            }
            else if (cmd === "l") {
                left = parseFloat_();
            }
            else if (cmd === "r") {
                right = parseFloat_();
            }
            else if (cmd === "x") {
                // ignore
            }
            else if (cmd === "q") {
                const adjustment = paragraphScanner.get();
                align = CHAR_TO_ALIGN[adjustment] ?? MTextParagraphAlignment.DEFAULT;
                skipCommas();
            }
            else if (cmd === "t") {
                tabStopsList = []; // parse to end
                while (paragraphScanner.hasData) {
                    const type_ = paragraphScanner.peek();
                    if (type_ === "r" || type_ === "c") {
                        paragraphScanner.consume();
                        tabStopsList.push(type_ + parseFloatExpr());
                    }
                    else {
                        const floatExpr = parseFloatExpr();
                        if (floatExpr) {
                            tabStopsList.push(Number(floatExpr));
                        }
                        else {
                            // invalid float expression, consume invalid letter and try again:
                            paragraphScanner.consume();
                        }
                    }
                }
            }
        }
        if (tabStopsList !== null) {
            tabStops = tabStopsList;
        }
        ctx.paragraph = new ParagraphProperties(indent, left, right, align, tabStops);
    }
    parseFontProperties(ctx) {
        const parts = this.extractExpression().split("|");
        // an empty font family name does not change the font properties
        if (parts.length && parts[0]) {
            const name = parts[0];
            let style = "Regular";
            let weight = 400;
            // ignore codepage and pitch
            for (const part of parts.slice(1)) {
                if (part.startsWith("b1")) {
                    weight = 700;
                }
                else if (part.startsWith("i1")) {
                    style = "Italic";
                }
            }
            ctx.fontFace = new FontFace("", name, style, weight);
        }
    }
    consumeOptionalTerminator() {
        if (this.scanner.peek() === ";") {
            this.scanner.consume(1);
        }
    }
}
// ---------------------------------------------------------------------------
// Misc content helpers
// ---------------------------------------------------------------------------
export function loadMtextContent(tags) {
    let tail = "";
    let content = "";
    for (const tag of tags) {
        if (tag.code === 1) {
            tail = tag.value;
        }
        else if (tag.code === 3) {
            content += tag.value;
        }
    }
    return escapeDxfLineEndings(content + tail);
}
/** Returns `true` if `text` contains any MTEXT inline formatting codes. */
export function hasInlineFormattingCodes(text) {
    // Each inline formatting code starts with a backslash "\". Remove all special
    // chars starting with a "\" and test if any backslashes remain. Escaped
    // backslashes "\\" may return a false positive, but they are rare.
    return text
        .replaceAll("\\P", "") // line breaks
        .replaceAll("\\~", "") // non breaking spaces
        .includes("\\");
}
/**
 * Returns `true` if the given text `angle` in degrees causes an upside down text
 * in the WCS. The strict flip range is 90° < angle < 270°, the tolerance angle
 * `tol` extends this range to: 90+tol < angle < 270-tol. The angle is normalized
 * to [0, 360).
 */
export function isUpsideDownTextAngle(angle, tol = 3.0) {
    angle = pyMod(angle, 360.0);
    return 90.0 + tol < angle && angle < 270.0 - tol;
}
/**
 * Returns a readable (upright) text angle in the range angle <= 90+tol or
 * angle >= 270-tol. The angle is normalized to [0, 360).
 */
export function uprightTextAngle(angle, tol = 3.0) {
    if (isUpsideDownTextAngle(angle, tol)) {
        angle += 180.0;
    }
    return pyMod(angle, 360.0);
}
/**
 * Returns the distance from baseline to baseline.
 *
 * @param lineSpacing line spacing factor as percentage of 3-on-5 spacing
 */
export function leading(capHeight, lineSpacing = 1.0) {
    // method "exact": 3-on-5 line spacing = 5/3 = 1.667
    return capHeight * 1.667 * lineSpacing;
}
/**
 * PORT: needs fonts + entities (phase 6). Estimate the width and height of a
 * single column `MText` entity. Stubbed until the MText entity and `ezdxf.fonts`
 * are ported.
 */
export function estimateMtextExtents(_mtext) {
    throw new Error("estimateMtextExtents: needs fonts + entities (phase 6)");
}
let _SAFETY_FACTOR = 1.01;
/** Set the global safety factor for MTEXT size estimation. */
export function setEstimationSafetyFactor(factor) {
    _SAFETY_FACTOR = factor;
}
/** Reset the global safety factor for MTEXT size estimation to the default. */
export function resetEstimationSafetyFactor() {
    _SAFETY_FACTOR = 1.01;
}
/**
 * Estimate the width and height of the `MText` content string. The result is
 * very inaccurate if inline codes are used or line wrapping at the column border
 * is involved. Column breaks `\N` are ignored.
 *
 * @returns [width, height]
 */
export function estimateMtextContentExtents(content, font, columnWidth = 0.0, lineSpacingFactor = 1.0) {
    let maxWidth = 0.0;
    let height = 0.0;
    const capHeight = font.measurements.capHeight;
    const hasColumnWidth = columnWidth > 0.0;
    const lines = fastPlainMtext(content, true);
    if (lines.some((l) => l.length > 0)) {
        // has any non-empty lines
        let lineCount = 0;
        for (const line of lines) {
            let lineWidth = font.textWidth(line);
            if (lineWidth === 0 && line) {
                // line contains only white space and textWidth() returns 0
                lineWidth = line.length * font.spaceWidth();
            }
            if (hasColumnWidth) {
                // naive line wrapping, does not care about line content
                lineCount += Math.ceil(lineWidth / columnWidth);
                lineWidth = Math.min(lineWidth, columnWidth);
            }
            else {
                lineCount += 1;
            }
            // Note: maxWidth can be smaller than the columnWidth if all lines are
            // shorter than columnWidth!
            maxWidth = Math.max(maxWidth, lineWidth);
        }
        const spacing = leading(capHeight, lineSpacingFactor) - capHeight;
        height = capHeight * lineCount + spacing * (lineCount - 1);
    }
    return [maxWidth * _SAFETY_FACTOR, height];
}
/**
 * Returns a string with line breaks `\n` replaced by `\P` and the length limited
 * to `maxLen`.
 */
export function safeString(s, maxLen = MAX_STR_LEN) {
    if (typeof s === "string") {
        return escapeDxfLineEndings(s).slice(0, maxLen);
    }
    return "";
}
const VALID_HEIGHT_CHARS = new Set([..."0123456789."]);
/** Scale all inline commands which define an absolute value by a `factor`. */
export function scaleMtextInlineCommands(content, factor) {
    const scaleLeadingNumber = (substr, prefix) => {
        let index = 0;
        // scan the leading number
        while (index < substr.length && VALID_HEIGHT_CHARS.has(substr[index])) {
            index += 1;
        }
        if (index < substr.length && substr[index] === "x") {
            // relative factor
            return `${prefix}${substr}`;
        }
        let value;
        const num = Number(substr.slice(0, index));
        // Python float("") / float(".") raise ValueError -> empty value.
        if (substr.slice(0, index) === "" || Number.isNaN(num)) {
            value = ""; // return a valid construct
        }
        else {
            const newSize = num * factor;
            value = formatG(newSize, 3);
        }
        return `${prefix}${value}${substr.slice(index)}`;
    };
    // So far only the "\H<value>;" command will be scaled.
    // Fast check if scaling is required:
    if (!content.includes("\\H")) {
        return content;
    }
    factor = Math.abs(factor);
    const oldParts = content.split("\\H");
    const newParts = [oldParts[0]];
    for (const part of oldParts.slice(1)) {
        newParts.push(scaleLeadingNumber(part, "\\H"));
    }
    return newParts.join("");
}
// ---------------------------------------------------------------------------
// Number formatting helpers (Python str-formatting equivalents)
// ---------------------------------------------------------------------------
/**
 * Python `f"{value:.{precision}g}"` — general float format with `precision`
 * significant digits, trailing zeros stripped.
 */
function formatG(value, precision = 6) {
    if (!Number.isFinite(value)) {
        return String(value);
    }
    if (value === 0) {
        return "0";
    }
    const exp = Math.floor(Math.log10(Math.abs(value)));
    let s;
    if (exp < -4 || exp >= precision) {
        s = value.toExponential(Math.max(0, precision - 1));
        // strip trailing zeros in the mantissa
        s = s.replace(/\.?0+e/, "e");
        // Python uses at least two exponent digits: e+05, e-05
        s = s.replace(/e([+-])(\d)$/, "e$10$2");
    }
    else {
        s = value.toFixed(Math.max(0, precision - 1 - exp));
        if (s.includes(".")) {
            s = s.replace(/\.?0+$/, "");
        }
    }
    return s;
}
/** Python `str(round(value, ndigits))` for the values MTextEditor emits. */
function pyRoundStr(value, ndigits) {
    // PORT: TS cannot distinguish int 2 from float 2.0; Python str(round(2, 3))
    // is "2" and str(round(2.0, 3)) is "2.0". Callers pass numbers, so an integral
    // result renders without a decimal point (matching the int-input tests).
    return String(pyRound(value, ndigits));
}
