// Port of upstream/src/ezdxf/fonts/shapefile.py
// Copyright (c) 2022-2026, Manfred Moitzi
// License: MIT License
//
// Support for fonts stored as SHX and SHP files (SHP is NOT the GIS format).
// SHP format docs: https://help.autodesk.com/view/OARX/2018/ENU/?guid=GUID-DE941DB5-7044-433C-AA68-2A9AE98A5713
//
// PORT SCOPE / DEVIATIONS
// -----------------------
// - Python `bytes` -> `Uint8Array`. Because shape-files carry no defined text
//   encoding, upstream keeps everything as bytes; we do the same via the
//   `Bytes = Uint8Array` alias and the small byte-string helpers below
//   (`bstr`, `bEqual`, `bStartsWith`, `bStrip`, `bSplit`, `bDecode`,
//   `bConcat`). Symbol `name`s are therefore `Uint8Array`.
// - `parse_string_records` returns a dict keyed by `bytes`; here a
//   `Map<string, Bytes[]>` keyed by the Latin-1-decoded record name (JS Map
//   preserves insertion order, matching Python dict).
// - `readfile()` reads via node:fs (tests do not use it).
// - `m[3, 0] = x` (numpy element assignment) -> `Matrix44.setRow(3, ...)`.
import { Vec2, ConstructionEllipse, bulgeToArc, BoundingBox2d, Matrix44, Z_AXIS, } from "../math/index.js";
import { Path, tools as pathTools } from "../path/index.js";
import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
export class ShapeFileException extends Error {
}
export class UnsupportedShapeFile extends ShapeFileException {
}
export class UnsupportedShapeNumber extends ShapeFileException {
}
export class InvalidFontDefinition extends ShapeFileException {
}
export class InvalidFontParameters extends ShapeFileException {
}
export class InvalidShapeRecord extends ShapeFileException {
}
export class FileStructureError extends ShapeFileException {
}
export class StackUnderflow extends ShapeFileException {
}
export var FontEmbedding;
(function (FontEmbedding) {
    FontEmbedding[FontEmbedding["ALLOWED"] = 0] = "ALLOWED";
    FontEmbedding[FontEmbedding["DISALLOWED"] = 1] = "DISALLOWED";
    FontEmbedding[FontEmbedding["READONLY"] = 2] = "READONLY";
})(FontEmbedding || (FontEmbedding = {}));
export var FontEncoding;
(function (FontEncoding) {
    FontEncoding[FontEncoding["UNICODE"] = 0] = "UNICODE";
    FontEncoding[FontEncoding["PACKED_MULTIBYTE_1"] = 1] = "PACKED_MULTIBYTE_1";
    FontEncoding[FontEncoding["SHAPE_FILE"] = 2] = "SHAPE_FILE";
})(FontEncoding || (FontEncoding = {}));
export var FontMode;
(function (FontMode) {
    FontMode[FontMode["HORIZONTAL"] = 0] = "HORIZONTAL";
    FontMode[FontMode["BIDIRECT"] = 2] = "BIDIRECT";
})(FontMode || (FontMode = {}));
const ORD_NULL = "0".charCodeAt(0);
const ORD_MINUS = "-".charCodeAt(0);
/** Latin-1 encode a JS string into bytes. */
export function bstr(s) {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) {
        out[i] = s.charCodeAt(i) & 0xff;
    }
    return out;
}
/** Latin-1 decode bytes into a JS string. */
export function bDecode(b) {
    let s = "";
    for (let i = 0; i < b.length; i++) {
        s += String.fromCharCode(b[i]);
    }
    return s;
}
export function bEqual(a, b) {
    if (a.length !== b.length) {
        return false;
    }
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) {
            return false;
        }
    }
    return true;
}
export function bStartsWith(a, prefix) {
    if (prefix.length > a.length) {
        return false;
    }
    for (let i = 0; i < prefix.length; i++) {
        if (a[i] !== prefix[i]) {
            return false;
        }
    }
    return true;
}
export function bEndsWith(a, suffix) {
    if (suffix.length > a.length) {
        return false;
    }
    const off = a.length - suffix.length;
    for (let i = 0; i < suffix.length; i++) {
        if (a[off + i] !== suffix[i]) {
            return false;
        }
    }
    return true;
}
const WS = new Set([0x20, 0x09, 0x0a, 0x0d, 0x0b, 0x0c]);
/** Python bytes.strip(): strips ASCII whitespace both ends by default, or the
 *  given set of byte values. */
export function bStrip(a, chars) {
    const drop = chars ? new Set(chars) : WS;
    let start = 0;
    let end = a.length;
    while (start < end && drop.has(a[start]))
        start++;
    while (end > start && drop.has(a[end - 1]))
        end--;
    return a.subarray(start, end);
}
/** Python bytes.split(sep, maxsplit). */
export function bSplit(a, sep, maxsplit = -1) {
    const out = [];
    let start = 0;
    let splits = 0;
    for (let i = 0; i < a.length; i++) {
        if (a[i] === sep && (maxsplit < 0 || splits < maxsplit)) {
            out.push(a.subarray(start, i));
            start = i + 1;
            splits++;
        }
    }
    out.push(a.subarray(start));
    return out;
}
export function bConcat(...parts) {
    let n = 0;
    for (const p of parts)
        n += p.length;
    const out = new Uint8Array(n);
    let off = 0;
    for (const p of parts) {
        out.set(p, off);
        off += p.length;
    }
    return out;
}
/** Parse an integer from a byte slice in the given radix. */
function parseIntBytes(b, radix) {
    const s = bDecode(b).trim();
    const v = parseInt(s, radix);
    if (Number.isNaN(v)) {
        throw new PyValueError(`invalid int literal: '${s}'`);
    }
    return v;
}
/** Marker for Python `int()`/`.split()`-style ValueError. */
class PyValueError extends Error {
}
const NO_DATA = [];
// --- Symbol / ShapeFile -----------------------------------------------------
export class Symbol {
    number;
    byteCount;
    name;
    data;
    constructor(num, byteCount, name, data = NO_DATA) {
        this.number = num;
        this.byteCount = byteCount;
        this.name = name;
        this.data = data;
    }
    exportStr(asNum = 0) {
        const num = asNum ? asNum : this.number;
        const header = bConcat(bstr(`*${num.toString(16).toUpperCase().padStart(5, "0")},${this.byteCount},`), this.name);
        const out = [header];
        out.push(...formatShapeDataString(this.data));
        return out;
    }
}
export function formatShapeDataString(data) {
    const out = [];
    let s = bstr("");
    for (const num of data) {
        const s2 = bConcat(s, bstr(`${num},`));
        if (s2.length < 80) {
            s = s2;
        }
        else {
            out.push(s.subarray(0, s.length - 1));
            s = bstr(`,${num},`);
        }
    }
    if (s.length) {
        out.push(s.subarray(0, s.length - 1));
    }
    return out;
}
export class ShapeFile {
    shapes = new Map();
    name;
    above;
    below;
    mode;
    encoding;
    embed;
    constructor(name, above, below, mode = FontMode.HORIZONTAL, encoding = FontEncoding.UNICODE, embed = FontEmbedding.ALLOWED) {
        this.name = name;
        this.above = above;
        this.below = below;
        this.mode = mode;
        this.encoding = encoding;
        this.embed = embed;
    }
    get capHeight() {
        return this.above;
    }
    get descender() {
        return this.below;
    }
    get isFont() {
        return this.encoding !== FontEncoding.SHAPE_FILE;
    }
    get isShapeFile() {
        return this.encoding === FontEncoding.SHAPE_FILE;
    }
    find(name) {
        for (const symbol of this.shapes.values()) {
            if (bEqual(name, symbol.name)) {
                return symbol;
            }
        }
        return null;
    }
    get length() {
        return this.shapes.size;
    }
    get(item) {
        const s = this.shapes.get(item);
        if (s === undefined) {
            throw new PyKeyError(String(item));
        }
        return s;
    }
    static fromAsciiRecords(records) {
        if (records.length === 2) {
            let encoding = FontEncoding.UNICODE;
            let above = 0;
            let below = 0;
            let embed = FontEmbedding.ALLOWED;
            let mode = FontMode.HORIZONTAL;
            let end = 0;
            const [header, params] = records;
            const headerParts = bSplit(header, COMMA, 2);
            if (headerParts.length < 3) {
                throw new InvalidFontDefinition();
            }
            // ignore second value: defbytes
            const spec = headerParts[0];
            const name = headerParts[2];
            if (bEqual(spec, bstr("*UNIFONT"))) {
                const p = bSplit(params, COMMA);
                if (p.length !== 6) {
                    throw new InvalidFontParameters(bDecode(params));
                }
                [above, below, mode, encoding, embed, end] = p;
            }
            else if (bEqual(spec, bstr("*0"))) {
                const p = bSplit(params, COMMA);
                if (p.length < 3) {
                    throw new InvalidFontParameters(bDecode(params));
                }
                above = p[0];
                below = p[1];
                mode = p[2];
                end = p[p.length - 1];
            }
            else {
                // it's a simple shape file
                encoding = FontEncoding.SHAPE_FILE;
            }
            if (toInt(end) !== 0) {
                throw new Error("assert int(end) == 0");
            }
            return new ShapeFile(bStrip(name), toInt(above), toInt(below), toInt(mode), toInt(encoding), toInt(embed));
        }
        throw new InvalidFontDefinition();
    }
    parseAsciiRecords(records) {
        for (const record of records) {
            if (record.length < 2) {
                throw new InvalidShapeRecord(bDecode(record[0] ?? bstr("")));
            }
            let number;
            let byteCount;
            let name;
            try {
                [number, byteCount, name] = splitDefRecord(record[0]);
            }
            catch {
                throw new FileStructureError(bDecode(record[0]));
            }
            if (number.length <= 1) {
                throw new Error("assert len(number) > 1");
            }
            let intNum;
            if (number[1] === ORD_NULL) {
                // hex if first char is "0" like "*0000A"
                intNum = parseIntBytes(number.subarray(1), 16);
            }
            else {
                // like "*130"
                intNum = parseIntBytes(number.subarray(1), 10);
            }
            const symbol = new Symbol(intNum, toInt(byteCount), name);
            const data = bConcat(...record.slice(1));
            symbol.data = [...parseCodes(splitRecord(data))];
            if (symbol.data[symbol.data.length - 1] === 0) {
                this.shapes.set(intNum, symbol);
            }
            else {
                const s = bDecode(record[0]);
                throw new FileStructureError(`file structure error at symbol <${s}>`);
            }
        }
    }
    getCodes(number) {
        const symbol = this.shapes.get(number);
        if (symbol === undefined) {
            throw new UnsupportedShapeNumber(String(number));
        }
        return symbol.data;
    }
    renderShape(number, stacked = false) {
        return renderShapes([number], (n) => this.getCodes(n), stacked);
    }
    renderShapes(numbers, stacked = false) {
        return renderShapes(numbers, (n) => this.getCodes(n), stacked);
    }
    renderText(text, stacked = false) {
        const numbers = [...text].map((ch) => ch.codePointAt(0));
        return renderShapes(numbers, (n) => this.getCodes(n), stacked, [0, 0], true);
    }
    shapeString(shapeNumber, asNum = 0) {
        return this.get(shapeNumber).exportStr(asNum);
    }
}
class PyKeyError extends Error {
}
const COMMA = ",".charCodeAt(0);
const NEWLINE = "\n".charCodeAt(0);
/** int() of a value that is already a number or a bytes literal. */
function toInt(v) {
    if (typeof v === "number") {
        return v;
    }
    return parseIntBytes(v, 10);
}
/**
 * Load a shape-file from raw `data`; the type is detected by the `filename`
 * extension (".shp" or ".shx").
 *
 * PORT: upstream reads the file from disk. In this browser-oriented port fonts
 * are registered as binary data (see FontManager.registerFont), so the caller
 * passes the already-read bytes together with the original filename.
 */
export function readfile(filename, data) {
    const lower = filename.toLowerCase();
    if (lower.endsWith(".shp")) {
        return shpLoad(data);
    }
    else if (lower.endsWith(".shx")) {
        return shxLoad(data);
    }
    throw new UnsupportedShapeFile("unknown filetype");
}
export function splitDefRecord(record) {
    return bSplit(record, COMMA, 2).map((s) => bStrip(s));
}
export function splitRecord(record) {
    return bSplit(record, COMMA).map((s) => bStrip(s));
}
const PAREN_OPEN = "(".charCodeAt(0);
const PAREN_CLOSE = ")".charCodeAt(0);
export function* parseCodes(codes) {
    for (let code of codes) {
        code = bStrip(code, new Uint8Array([PAREN_OPEN, PAREN_CLOSE]));
        if (code.length === 0) {
            continue;
        }
        if (code[0] === ORD_NULL) {
            yield parseIntBytes(code, 16);
        }
        else if (code[0] === ORD_MINUS && code[1] === ORD_NULL) {
            yield parseIntBytes(code, 16);
        }
        else {
            yield parseIntBytes(code, 10);
        }
    }
}
export function shpLoad(data) {
    const records = parseStringRecords(mergeLines(filterNoise(bSplit(data, NEWLINE))));
    let fontDefinition;
    if (records.has("*UNIFONT")) {
        fontDefinition = records.get("*UNIFONT");
        records.delete("*UNIFONT");
    }
    else if (records.has("*0")) {
        fontDefinition = records.get("*0");
        records.delete("*0");
    }
    else {
        // a common shape file without a name; symbol numbers are decimal!!!
        fontDefinition = [bstr("_,_,_"), bstr("")];
    }
    const shp = ShapeFile.fromAsciiRecords(fontDefinition);
    shp.parseAsciiRecords(records.values());
    return shp;
}
export function shxLoad(data) {
    if (bStartsWith(data, bstr("AutoCAD-86 shapes 1.0"))) {
        return loadShxShapeFile10(data);
    }
    else if (bStartsWith(data, bstr("AutoCAD-86 shapes 1.1"))) {
        return loadShxShapeFile11(data);
    }
    else if (bStartsWith(data, bstr("AutoCAD-86 unifont 1.0"))) {
        return loadShxUnifontFile10(data);
    }
    else if (bStartsWith(data, bstr("AutoCAD-86 bigfont 1.0"))) {
        throw new UnsupportedShapeFile("BIGFONT shapes are not supported yet");
    }
    throw new UnsupportedShapeFile("unknown shape file format");
}
function loadShxShapeFile10(data) {
    let above = 0;
    let below = 0;
    let mode = FontMode.HORIZONTAL;
    const name = bstr("");
    const shapes = parseShxShapes(data);
    const fontDefinition = shapes.get(0);
    if (fontDefinition) {
        shapes.delete(0);
        const shapeData = fontDefinition.data;
        above = shapeData[0];
        below = shapeData[1];
        mode = shapeData[2];
    }
    const shapeFile = new ShapeFile(name, above, below, mode);
    shapeFile.shapes = shapes;
    return shapeFile;
}
function loadShxShapeFile11(data) {
    // seems to be the same as v1.0:
    return loadShxShapeFile10(data);
}
class DataReader {
    data;
    index;
    constructor(data, index = 0) {
        this.data = data;
        this.index = index;
    }
    get hasData() {
        return this.index < this.data.length;
    }
    skip(n) {
        this.index += n;
    }
    u8() {
        const index = this.index;
        this.index += 1;
        return this.data[index];
    }
    i8() {
        const value = this.data[this.index];
        this.index += 1;
        if (value > 127) {
            return (value & 127) - 128;
        }
        return value;
    }
    octant() {
        const value = this.data[this.index];
        this.index += 1;
        if (value & 128) {
            return -(value & 127);
        }
        return value;
    }
    readStr() {
        const out = [];
        for (;;) {
            const char = this.u8();
            if (char) {
                out.push(char);
            }
            else {
                return new Uint8Array(out);
            }
        }
    }
    readBytes(n) {
        const index = this.index;
        this.index += n;
        return this.data.subarray(index, index + n);
    }
    u16() {
        const index = this.index;
        this.index += 2;
        return this.data[index] + (this.data[index + 1] << 8);
    }
}
const SHX_SHAPES_START_INDEX = 0x17;
function parseShxShapes(data) {
    const shapes = new Map();
    const reader = new DataReader(data, SHX_SHAPES_START_INDEX);
    if (reader.u8() !== 0x1a) {
        throw new FileStructureError("signature byte 0x1A not found");
    }
    const firstNumber = reader.u16();
    const lastNumber = reader.u16();
    const shapeCount = reader.u16();
    const indexTable = [];
    for (let i = 0; i < shapeCount; i++) {
        const shapeNumber = reader.u16();
        const dataSize = reader.u16();
        indexTable.push([shapeNumber, dataSize]);
    }
    if (indexTable[0][0] !== firstNumber) {
        throw new FileStructureError("invalid first entry in index table");
    }
    if (indexTable[indexTable.length - 1][0] !== lastNumber) {
        throw new FileStructureError("invalid last entry in index table");
    }
    for (const [shapeNumber, length] of indexTable) {
        const record = reader.readBytes(length);
        let name;
        let shapeData;
        try {
            [name, shapeData] = parseShxDataRecord(record);
        }
        catch {
            throw new FileStructureError(`SHX parsing error shape *${shapeNumber.toString(16).toUpperCase().padStart(5, "0")}: ${bDecode(record)}`);
        }
        const byteCount = length - name.length - 1;
        shapes.set(shapeNumber, new Symbol(shapeNumber, byteCount, name, shapeData));
    }
    if (!bEqual(reader.readBytes(3), bstr("EOF"))) {
        throw new FileStructureError("EOF marker not found");
    }
    return shapes;
}
function parseShxDataRecord(data) {
    const reader = new DataReader(data);
    const name = reader.readStr();
    const codes = parseShapeCodes(reader);
    return [name, codes];
}
const SHX_UNIFONT_START_INDEX = 0x18;
function loadShxUnifontFile10(data) {
    const reader = new DataReader(data, SHX_UNIFONT_START_INDEX);
    const [name, above, below, mode, encoding, embed] = parseShxUnifontDefinition(reader);
    const shapeFile = new ShapeFile(name, above, below, mode, encoding, embed);
    try {
        shapeFile.shapes = parseShxUnifontShapes(reader);
    }
    catch (e) {
        if (e instanceof RangeError || e instanceof TypeError) {
            throw new FileStructureError("pre-mature end of file");
        }
        throw e;
    }
    return shapeFile;
}
function parseShxUnifontDefinition(reader) {
    if (reader.u8() !== 0x1a) {
        throw new FileStructureError("signature byte 0x1A not found");
    }
    reader.skip(6);
    const name = reader.readStr();
    const above = reader.u8();
    const below = reader.u8();
    const mode = reader.u8();
    const encoding = reader.u8();
    const embed = reader.u8();
    reader.skip(1); // <00> byte - end of font definition
    return [name, above, below, mode, encoding, embed];
}
function parseShxUnifontShapes(reader) {
    const shapes = new Map();
    while (reader.hasData) {
        const shapeNumber = reader.u16();
        let byteCount = reader.u16();
        const name = reader.readStr();
        byteCount = byteCount - name.length - 1;
        const dataRecord = reader.readBytes(byteCount);
        const codes = parseShapeCodes(new DataReader(dataRecord), true);
        shapes.set(shapeNumber, new Symbol(shapeNumber, byteCount, name, codes));
    }
    return shapes;
}
const SINGLE_CODES = new Set([1, 2, 5, 6, 14]);
function parseShapeCodes(reader, unifont = false) {
    const codes = [];
    for (;;) {
        const code = reader.u8();
        codes.push(code);
        if (code === 0) {
            return codes;
        }
        else if (SINGLE_CODES.has(code) || code > 14) {
            continue;
        }
        else if (code === 3 || code === 4) {
            // size control
            codes.push(reader.u8());
        }
        else if (code === 7) {
            // sub shape
            if (unifont) {
                codes.push(reader.u16());
            }
            else {
                codes.push(reader.u8());
            }
        }
        else if (code === 8) {
            // displacement
            codes.push(reader.i8());
            codes.push(reader.i8());
        }
        else if (code === 9) {
            // multiple displacement
            let x = 1;
            let y = 1;
            while (x || y) {
                x = reader.i8();
                y = reader.i8();
                codes.push(x);
                codes.push(y);
            }
        }
        else if (code === 10) {
            // octant arc
            codes.push(reader.u8()); // radius
            codes.push(reader.octant()); // octant specs
        }
        else if (code === 11) {
            // fractional arc
            codes.push(reader.u8()); // start offset
            codes.push(reader.u8()); // end offset
            codes.push(reader.u8()); // radius hi
            codes.push(reader.u8()); // radius lo
            codes.push(reader.octant()); // octant specs
        }
        else if (code === 12) {
            // bulge arcs
            codes.push(reader.i8()); // x
            codes.push(reader.i8()); // y
            codes.push(reader.i8()); // bulge
        }
        else if (code === 13) {
            // multiple bulge arcs
            let x = 1;
            let y = 1;
            while (x || y) {
                x = reader.i8();
                y = reader.i8();
                codes.push(x);
                codes.push(y);
                if (x || y) {
                    codes.push(reader.i8());
                }
            }
        }
    }
}
const SEMICOLON = ";".charCodeAt(0);
const STAR = "*".charCodeAt(0);
const CR = "\r".charCodeAt(0);
const LF = "\n".charCodeAt(0);
export function* filterNoise(lines) {
    for (let line of lines) {
        // upstream calls line.rstrip(b"\r\n") but discards the result (no-op)
        line = bStrip(line);
        if (line.length) {
            line = bSplit(line, SEMICOLON)[0];
            line = bStrip(line);
            if (line.length) {
                yield line;
            }
        }
    }
}
export function* mergeLines(lines) {
    let current = bstr("");
    for (const nextLine of lines) {
        if (current.length === 0) {
            current = nextLine;
        }
        else if (bStartsWith(current, bstr("*"))) {
            if (nextLine.length && nextLine[0] === COMMA) {
                // wrapped specification line?
                current = bConcat(current, nextLine);
            }
            else {
                yield current;
                current = nextLine;
            }
        }
        else if (current.length && current[current.length - 1] === COMMA) {
            current = bConcat(current, nextLine);
        }
        else if (nextLine.length && nextLine[0] === COMMA) {
            current = bConcat(current, nextLine);
        }
        else {
            yield current;
            current = nextLine;
        }
    }
    if (current.length) {
        yield current;
    }
}
export function parseStringRecords(lines) {
    const records = new Map();
    let name = null;
    let record = [];
    for (const line of lines) {
        if (bStartsWith(line, bstr("*BIGFONT"))) {
            throw new UnsupportedShapeFile("BIGFONT shape files are not supported yet");
        }
        if (line.length && line[0] === STAR) {
            if (name !== null) {
                records.set(name, record);
            }
            name = bDecode(bStrip(bSplit(line, COMMA)[0]));
            record = [line];
        }
        else {
            record.push(line);
        }
    }
    if (name !== null) {
        records.set(name, record);
    }
    return records;
}
export function renderShapes(shapeNumbers, getCodes, stacked, start = [0, 0], resetToBaseline = false) {
    const ctx = new ShapeRenderer(new Path(start), getCodes, {
        penDown: true,
        stacked,
    });
    for (const shapeNumber of shapeNumbers) {
        try {
            ctx.render(shapeNumber, resetToBaseline);
        }
        catch (e) {
            if (e instanceof UnsupportedShapeNumber) {
                // ignore
            }
            else if (e instanceof StackUnderflow) {
                throw new StackUnderflow(`stack underflow while rendering shape number ${shapeNumber}`);
            }
            else {
                throw e;
            }
        }
    }
    return new GlyphPath(ctx.p);
}
//              0, 1, 2,   3, 4,    5,  6,  7,  8,  9,  A,    B, C,   D, E, F
const VEC_X = [1, 1, 1, 0.5, 0, -0.5, -1, -1, -1, -1, -1, -0.5, 0, 0.5, 1, 1];
//              0,   1, 2, 3, 4, 5, 6,   7, 8,    9,  A,  B,  C,  D,  E,    F
const VEC_Y = [0, 0.5, 1, 1, 1, 1, 1, 0.5, 0, -0.5, -1, -1, -1, -1, -1, -0.5];
const radians = (deg) => (deg * Math.PI) / 180.0;
export class ShapeRenderer {
    p;
    vectorLength;
    penDown;
    stacked;
    _locationStack = [];
    _getCodes;
    _baselineY;
    constructor(p, getCodes, opts = {}) {
        this.p = p;
        this.vectorLength = opts.vectorLength ?? 1.0;
        this.penDown = opts.penDown ?? true;
        this.stacked = opts.stacked ?? false;
        this._getCodes = getCodes;
        this._baselineY = this.p.start.y;
    }
    get currentLocation() {
        return new Vec2(this.p.end);
    }
    push() {
        this._locationStack.push(this.currentLocation);
    }
    pop() {
        const loc = this._locationStack.pop();
        if (loc === undefined) {
            throw new PyIndexError("pop from empty list");
        }
        this.p.moveTo(loc);
    }
    render(shapeNumber, resetToBaseline = false) {
        this.penDown = true;
        const codes = this._getCodes(shapeNumber);
        let index = 0;
        let skipNext = false;
        while (index < codes.length) {
            const code = codes[index];
            index += 1;
            if (code > 15 && !skipNext) {
                this.drawVector(code);
            }
            else if (code === 0) {
                break;
            }
            else if (code === 1 && !skipNext) {
                // pen down
                this.penDown = true;
            }
            else if (code === 2 && !skipNext) {
                // pen up
                this.penDown = false;
            }
            else if (code === 3 || code === 4) {
                // scale size
                const factor = codes[index];
                index += 1;
                if (!skipNext) {
                    if (code === 3) {
                        this.vectorLength /= factor;
                    }
                    else if (code === 4) {
                        this.vectorLength *= factor;
                    }
                    continue;
                }
            }
            else if (code === 5 && !skipNext) {
                // push location state
                this.push();
            }
            else if (code === 6 && !skipNext) {
                // pop location state
                try {
                    this.pop();
                }
                catch (e) {
                    if (e instanceof PyIndexError) {
                        throw new StackUnderflow();
                    }
                    throw e;
                }
            }
            else if (code === 7) {
                // sub-shape
                const subShapeNumber = codes[index];
                index += 1;
                if (!skipNext) {
                    // Use current state of pen and location!
                    this.render(subShapeNumber);
                    // resume with current state of pen and location!
                }
            }
            else if (code === 8) {
                // displacement vector
                const x = codes[index];
                const y = codes[index + 1];
                index += 2;
                if (!skipNext) {
                    this.drawDisplacement(x, y);
                }
            }
            else if (code === 9) {
                // multiple displacement vectors
                for (;;) {
                    const x = codes[index];
                    const y = codes[index + 1];
                    index += 2;
                    if (x === 0 && y === 0) {
                        break;
                    }
                    if (!skipNext) {
                        this.drawDisplacement(x, y);
                    }
                }
            }
            else if (code === 10) {
                // octant arc
                const radius = codes[index];
                const [startOctant, octantSpan0, ccw] = decodeOctantSpecs(codes[index + 1]);
                let octantSpan = octantSpan0;
                if (octantSpan === 0) {
                    // full circle
                    octantSpan = 8;
                }
                index += 2;
                if (!skipNext) {
                    this.drawArcSpan(radius * this.vectorLength, radians(startOctant * 45), radians(octantSpan * 45), ccw);
                }
            }
            else if (code === 11) {
                // fractional arc
                const startOffset = codes[index];
                let endOffset = codes[index + 1];
                const radius = (codes[index + 2] << 8) + codes[index + 3];
                const [startOctant, octantSpan, ccw] = decodeOctantSpecs(codes[index + 4]);
                index += 5;
                if (endOffset === 0) {
                    endOffset = 256;
                }
                const binaryDeg = 45.0 / 256.0;
                const startOffsetAngle = startOffset * binaryDeg;
                const endOffsetAngle = endOffset * binaryDeg;
                let startAngle;
                let endAngle;
                if (ccw) {
                    const endOctant = startOctant + octantSpan - 1;
                    startAngle = startOctant * 45.0 + startOffsetAngle;
                    endAngle = endOctant * 45.0 + endOffsetAngle;
                }
                else {
                    const endOctant = startOctant - octantSpan + 1;
                    startAngle = startOctant * 45.0 - startOffsetAngle;
                    endAngle = endOctant * 45.0 - endOffsetAngle;
                }
                if (!skipNext) {
                    this.drawArcStartToEnd(radius * this.vectorLength, radians(startAngle), radians(endAngle), ccw);
                }
            }
            else if (code === 12) {
                // bulge arc
                const x = codes[index];
                const y = codes[index + 1];
                const bulge = codes[index + 2];
                index += 3;
                if (!skipNext) {
                    this.drawBulge(x, y, bulge);
                }
            }
            else if (code === 13) {
                // multiple bulge arcs
                for (;;) {
                    const x = codes[index];
                    const y = codes[index + 1];
                    if (x === 0 && y === 0) {
                        index += 2;
                        break;
                    }
                    const bulge = codes[index + 2];
                    index += 3;
                    if (!skipNext) {
                        this.drawBulge(x, y, bulge);
                    }
                }
            }
            else if (code === 14) {
                // flag vertical text
                if (!this.stacked) {
                    skipNext = true;
                    continue;
                }
            }
            skipNext = false;
        }
        if (resetToBaseline) {
            // HACK: because of invalid fractional arc rendering!
            if (!isCloseValue(this.p.end.y, this._baselineY)) {
                this.p.moveTo([this.p.end.x, this._baselineY]);
            }
        }
    }
    drawVector(code) {
        const angle = code & 0xf;
        const length = (code >> 4) & 0xf;
        this.drawDisplacement(VEC_X[angle] * length, VEC_Y[angle] * length);
    }
    drawDisplacement(x, y) {
        const scale = this.vectorLength;
        const target = this.currentLocation.add(new Vec2(x * scale, y * scale));
        if (this.penDown) {
            this.p.lineTo(target);
        }
        else {
            this.p.moveTo(target);
        }
    }
    drawArcSpan(radius, startAngle, spanAngle, ccw) {
        // IMPORTANT: radius has to be scaled by self.vector_length!
        const endAngle = startAngle + (ccw ? spanAngle : -spanAngle);
        this.drawArcStartToEnd(radius, startAngle, endAngle, ccw);
    }
    drawArcStartToEnd(radius, startAngle, endAngle, ccw) {
        // IMPORTANT: radius has to be scaled by self.vector_length!
        if (!(radius > 0.0)) {
            throw new Error("assert radius > 0.0");
        }
        const arc = new ConstructionEllipse([0, 0, 0], [radius, 0], Z_AXIS, 1, startAngle, endAngle, ccw);
        // arc goes start -> end if ccw otherwise end -> start
        // move arc start-point to the end-point of current path
        const anchor = new Vec2(ccw ? arc.startPoint : arc.endPoint);
        arc.center = arc.center.add(this.currentLocation.sub(anchor));
        if (this.penDown) {
            pathTools.addEllipse(this.p, arc, 1, false);
        }
        else {
            this.p.moveTo(ccw ? arc.endPoint : arc.startPoint);
        }
    }
    drawArc(center, radius, startParam, endParam, ccw) {
        // IMPORTANT: radius has to be scaled by self.vector_length!
        const arc = new ConstructionEllipse(center, [radius, 0], Z_AXIS, 1, startParam, endParam, ccw);
        if (this.penDown) {
            pathTools.addEllipse(this.p, arc, 1, false);
        }
        else {
            this.p.moveTo(ccw ? arc.endPoint : arc.startPoint);
        }
    }
    drawBulge(x, y, bulge) {
        if (this.penDown && bulge) {
            const startPoint = this.currentLocation;
            const scale = this.vectorLength;
            const ccw = bulge > 0;
            const endPoint = startPoint.add(new Vec2(x * scale, y * scale));
            const absBulge = Math.abs(bulge) / 127.0;
            let center;
            let startAngle;
            let endAngle;
            let radius;
            if (ccw) {
                // counter-clockwise
                [center, startAngle, endAngle, radius] = bulgeToArc(startPoint, endPoint, absBulge);
            }
            else {
                // clockwise
                [center, startAngle, endAngle, radius] = bulgeToArc(endPoint, startPoint, absBulge);
            }
            this.drawArc(center, radius, startAngle, endAngle, true);
        }
        else {
            this.drawDisplacement(x, y);
        }
    }
}
class PyIndexError extends Error {
}
function isCloseValue(a, b) {
    // math.isclose default: rel_tol=1e-9, abs_tol=0.0
    return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}
export function decodeOctantSpecs(specs) {
    let ccw = true;
    if (specs < 0) {
        ccw = false;
        specs = -specs;
    }
    const startOctant = (specs >> 4) & 0xf;
    const octantSpan = specs & 0xf;
    return [startOctant, octantSpan, ccw];
}
// --- GlyphCache -------------------------------------------------------------
export class GlyphCache extends Glyphs {
    font;
    _glyphCache = new Map();
    _advanceWidthCache = new Map();
    spaceWidth;
    emptyBox;
    fontMeasurements;
    constructor(font) {
        super();
        this.font = font;
        this.spaceWidth = this.detectSpaceWidth(font.capHeight);
        this.emptyBox = this.getEmptyBox();
        this.fontMeasurements = this._getFontMeasurements();
    }
    getScalingFactor(capHeight) {
        const ch = this.fontMeasurements.capHeight;
        if (ch === 0) {
            return 1.0;
        }
        return capHeight / ch;
    }
    detectSpaceWidth(defaultWidth) {
        // space (32) or "A" (65) may not be present!
        if (this.font.shapes.has(32)) {
            return this.getShape(32).end.x; // width of space
        }
        if (this.font.shapes.has(65)) {
            return this.getShape(65).end.x; // width of "A"
        }
        return defaultWidth;
    }
    getEmptyBox(char = 65) {
        // default box parameters
        const font = this.font;
        let height = font.capHeight;
        let width = this.spaceWidth;
        let start = new Vec2(0, 0);
        let end = new Vec2(width, 0);
        if (font.shapes.has(char)) {
            // box parameters based on the glyph size
            const glyph = this.getShape(char);
            const box = new BoundingBox2d(glyph.controlVertices());
            height = box.size.y;
            width = box.size.x;
            start = glyph.start;
            end = glyph.end;
        }
        const p = new Path(start);
        p.lineTo(start.add(new Vec2(width, 0)));
        p.lineTo(start.add(new Vec2(width, height)));
        p.lineTo(start.add(new Vec2(0, height)));
        p.close();
        p.moveTo(end);
        return new GlyphPath(p);
    }
    _renderShape(shapeNumber) {
        const ctx = new ShapeRenderer(new Path(), (n) => this.font.getCodes(n), {
            penDown: true,
            stacked: false,
        });
        try {
            ctx.render(shapeNumber, false);
        }
        catch (e) {
            if (!(e instanceof StackUnderflow)) {
                throw e;
            }
        }
        return new GlyphPath(ctx.p);
    }
    getShape(shapeNumber) {
        const cached = this._glyphCache.get(shapeNumber);
        if (cached !== undefined) {
            return cached.clone();
        }
        let glyph;
        try {
            glyph = this._renderShape(shapeNumber);
        }
        catch (e) {
            if (e instanceof UnsupportedShapeNumber) {
                if (shapeNumber < 32) {
                    glyph = new GlyphPath(null);
                }
                else {
                    glyph = this.emptyBox;
                }
            }
            else {
                throw e;
            }
        }
        this._glyphCache.set(shapeNumber, glyph);
        let width;
        try {
            width = glyph.end.x;
        }
        catch {
            width = this.spaceWidth;
        }
        this._advanceWidthCache.set(shapeNumber, width);
        return glyph.clone();
    }
    getAdvanceWidth(shapeNumber) {
        if (shapeNumber === 32) {
            return this.spaceWidth;
        }
        const cached = this._advanceWidthCache.get(shapeNumber);
        if (cached !== undefined) {
            return cached;
        }
        return this.getShape(shapeNumber).end.x;
    }
    _getFontMeasurements() {
        // ignore last move_to command, which places the pen at the start of the
        // following glyph
        let bbox = new BoundingBox2d(this.getShape("x".charCodeAt(0)).controlVertices().slice(0, -1));
        const baseline = bbox.extmin.y;
        const xHeight = bbox.extmax.y - baseline;
        let capHeight = this.font.above;
        if (capHeight === 0) {
            bbox = new BoundingBox2d(this.getShape("A".charCodeAt(0)).controlVertices().slice(0, -1));
            capHeight = bbox.extmax.y - baseline;
        }
        let descenderHeight = this.font.below;
        if (descenderHeight === 0) {
            bbox = new BoundingBox2d(this.getShape("p".charCodeAt(0)).controlVertices().slice(0, -1));
            descenderHeight = baseline - bbox.extmin.y;
        }
        return new FontMeasurements(baseline, capHeight, xHeight, descenderHeight);
    }
    getTextLength(text, capHeight, widthFactor = 1.0) {
        const scalingFactor = this.getScalingFactor(capHeight) * widthFactor;
        let total = 0;
        for (const c of text) {
            total += this.getAdvanceWidth(c.codePointAt(0));
        }
        return total * scalingFactor;
    }
    getTextGlyphPaths(text, capHeight = 1.0, widthFactor = 1.0) {
        const glyphPaths = [];
        const sy = this.getScalingFactor(capHeight);
        const sx = sy * widthFactor;
        const m = Matrix44.scale(sx, sy, 1);
        let currentLocation = 0.0;
        for (const c of text) {
            const shapeNumber = c.codePointAt(0);
            if (shapeNumber > 32) {
                const glyph = this.getShape(shapeNumber);
                const r = m.getRow(3);
                m.setRow(3, [currentLocation, r[1], r[2], r[3]]);
                glyph.transformInplace(m);
                glyphPaths.push(glyph);
            }
            currentLocation += this.getAdvanceWidth(shapeNumber) * sx;
        }
        return glyphPaths;
    }
}
