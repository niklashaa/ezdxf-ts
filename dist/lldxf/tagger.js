// Copyright (c) 2016-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/tagger.py — low level tag loaders/compilers.
// See CONVENTIONS.md.
import { DXFTag, DXFVertex, DXFBinaryTag, BINARY_DATA, INT16, INT32, INT64, DOUBLE, BYTES, POINT_CODES, castTagValue, tagType, isPointCode, } from "./types.js";
import { DXFStructureError } from "./const.js";
import { toencoding } from "../tools/codepage.js";
// Re-export so callers can `import { DXFStructureError } from ".../tagger.js"`
// exactly like upstream (`from ezdxf.lldxf.tagger import DXFStructureError`).
export { DXFStructureError };
// PORT: Python `int(str)` / `float(str)`. These mirror the (module-private)
// helpers in types.ts (`pyInt`/`pyFloat`) — replicated here because they are not
// exported and tagger must not modify types.ts.
function pyInt(s) {
    const t = s.trim();
    if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) {
        throw new Error(`invalid literal for int() with base 10: '${s}'`);
    }
    return parseInt(t.replace(/_/g, ""), 10);
}
function pyFloat(s) {
    const t = s.trim();
    if (t === "") {
        throw new Error(`could not convert string to float: '${s}'`);
    }
    if (/^[+-]?(inf|infinity)$/i.test(t)) {
        return t.startsWith("-") ? -Infinity : Infinity;
    }
    if (/^[+-]?nan$/i.test(t))
        return NaN;
    const n = Number(t.replace(/_/g, ""));
    if (Number.isNaN(n)) {
        throw new Error(`could not convert string to float: '${s}'`);
    }
    return n;
}
/**
 * Yields DXFTag from a trusted (internal) source — relies on a well-formed and
 * error free DXF format. Does not skip comment tags (group code == 999).
 *
 * @param s DXF unicode string, lines separated by universal line endings '\n'
 */
export function* internalTagCompiler(s) {
    const lines = s.split("\n");
    // split() creates an extra item, if s ends with '\n',
    // but lines[-1] can be an empty string!!!
    if (s.endsWith("\n")) {
        lines.pop();
    }
    let pos = 0;
    const count = lines.length;
    while (pos < count) {
        const code = pyInt(lines[pos]);
        const value = lines[pos + 1];
        pos += 2;
        if (POINT_CODES.has(code)) {
            // next tag; y-axis is mandatory - internalTagCompiler relies on
            // well formed DXF strings:
            const y = lines[pos + 1];
            pos += 2;
            let zCode;
            let z;
            if (pos < count) {
                // next tag; z coordinate just for 3d points
                zCode = pyInt(lines[pos]);
                z = lines[pos + 1];
            }
            else {
                // if string s ends with a 2d point
                zCode = -1;
                z = "";
            }
            let point;
            if (zCode === code + 20) {
                // 3d point
                pos += 2;
                point = [pyFloat(value), pyFloat(y), pyFloat(z)];
            }
            else {
                // 2d point
                point = [pyFloat(value), pyFloat(y)];
            }
            yield new DXFVertex(code, point); // 2d/3d point
        }
        else if (BINARY_DATA.has(code)) {
            yield DXFBinaryTag.fromString(code, value);
        }
        else {
            // single value tag: int, float or string
            yield new DXFTag(code, castTagValue(code, value));
        }
    }
}
/**
 * PORT: a tiny `io.StringIO`-equivalent — `readline()` returns each line with
 * its trailing '\n', and an empty string at EOF (never raises), matching the
 * semantics `asciiTagsLoader` relies on.
 */
export class StringIO {
    lines;
    pos = 0;
    constructor(text = "") {
        this.lines = splitKeepEnds(text);
    }
    readline() {
        if (this.pos >= this.lines.length)
            return "";
        return this.lines[this.pos++];
    }
}
/** Split text into lines, keeping the trailing '\n' on each (like readline). */
function splitKeepEnds(text) {
    const out = [];
    let start = 0;
    let idx = text.indexOf("\n", start);
    while (idx !== -1) {
        out.push(text.slice(start, idx + 1));
        start = idx + 1;
        idx = text.indexOf("\n", start);
    }
    if (start < text.length) {
        out.push(text.slice(start));
    }
    return out;
}
// PORT: upstream takes a `TextIO` (needs only `readline`). To also honour the
// team-lead's contract, this accepts a whole DXF string or an Iterable<string>
// of lines. All three normalise to a `readline`-style closure.
function toReadline(source) {
    if (typeof source === "string") {
        // PORT: a whole-string source stands in for reading a file in Python text
        // mode, which applies universal-newline translation ("\r\n"/"\r" → "\n").
        // Without this, CRLF files leave a trailing "\r" on every tag value.
        const io = new StringIO(source.replace(/\r\n?/g, "\n"));
        return () => io.readline();
    }
    if (typeof source.readline === "function") {
        const io = source;
        return () => io.readline();
    }
    const it = source[Symbol.iterator]();
    return () => {
        const r = it.next();
        if (r.done)
            return "";
        // ensure a newline terminator so a blank line is not mistaken for EOF
        return r.value.endsWith("\n") ? r.value : r.value + "\n";
    };
}
/**
 * Yields DXFTag objects from a text `stream` (untrusted external source) and
 * does not optimize coordinates. Comment tags (group code == 999) will be
 * skipped if argument `skipComments` is `true`. `code` is always an int and
 * `value` is always a unicode string without a trailing '\n'.
 *
 * @throws DXFStructureError Found invalid group code.
 */
export function* asciiTagsLoader(stream, skipComments = true) {
    let line = 1;
    let eof = false;
    const yieldComments = !skipComments;
    const readline = toReadline(stream);
    // readline() returns an empty string at EOF, no exception will be raised!
    while (!eof) {
        const code = readline();
        let groupCode;
        if (code) {
            // empty string indicates EOF
            try {
                groupCode = pyInt(code);
            }
            catch {
                throw new DXFStructureError(`Invalid group code "${code}" at line ${line}.`);
            }
        }
        else {
            return;
        }
        let value = readline();
        if (value) {
            // empty string indicates EOF
            value = value.replace(/\n+$/, "");
            if (groupCode === 0 && value === "EOF") {
                eof = true; // yield EOF tag but ignore any data beyond EOF
            }
            if (groupCode !== 999 || yieldComments) {
                yield new DXFTag(groupCode, value);
            }
            line += 2;
        }
        else {
            return;
        }
    }
}
/** Search for `needle` in `data[start:end]`; returns absolute index or -1. */
function bytesIndex(data, needle, start = 0, end = data.length) {
    const hi = Math.min(end, data.length);
    outer: for (let i = start; i + needle.length <= hi; i++) {
        for (let j = 0; j < needle.length; j++) {
            if (data[i + j] !== needle[j])
                continue outer;
        }
        return i;
    }
    return -1;
}
const ASCII_ENCODER = new TextEncoder();
function ascii(s) {
    return ASCII_ENCODER.encode(s);
}
/** PORT: `bytes.decode(encoding, errors=...)` — best effort via TextDecoder. */
function decodeBytes(bytes, encoding, errors) {
    const label = encoding === "utf8"
        ? "utf-8"
        : encoding === "cp1252"
            ? "windows-1252"
            : encoding;
    // PORT: Python's "surrogateescape" / "ignore" error handlers have no direct
    // TextDecoder equivalent. "strict" maps to a fatal decoder; otherwise a
    // non-fatal decode (replacement chars) is used. Not exercised by the upstream
    // test suite.
    try {
        return new TextDecoder(label, { fatal: errors === "strict" }).decode(bytes);
    }
    catch {
        return new TextDecoder("windows-1252").decode(bytes);
    }
}
/**
 * Yields DXFTag or DXFBinaryTag objects from binary DXF `data` (untrusted
 * external source) and does not optimize coordinates.
 *
 * @throws DXFStructureError Not a binary DXF file
 */
export function* binaryTagsLoader(data, errors = "surrogateescape") {
    const header = ascii("AutoCAD Binary DXF\r\n\x1a\x00");
    if (bytesIndex(data, header, 0, 22) !== 0 || data.length < 22) {
        throw new DXFStructureError("Not a binary DXF data structure.");
    }
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    function scanParams() {
        let dxfversion = "AC1009";
        let encoding = "cp1252";
        // Limit search to first 1024 bytes - an arbitrary number
        // start index for 1-byte group code
        let start = bytesIndex(data, ascii("$ACADVER"), 22, 1024);
        if (start !== -1) {
            start += 10;
            if (data[start] !== 65) {
                // not 'A' = 2-byte group code
                start += 1;
            }
            dxfversion = decodeBytes(data.subarray(start, start + 6), "utf8", "strict");
        }
        if (dxfversion >= "AC1021") {
            encoding = "utf8";
        }
        else {
            let s = bytesIndex(data, ascii("$DWGCODEPAGE"), 22, 1024);
            if (s !== -1) {
                // name schema is 'ANSI_xxxx'
                s += 14;
                if (data[s] !== 65) {
                    // not 'A' = 2-byte group code
                    s += 1;
                }
                let end = s + 5;
                while (data[end] !== 0) {
                    end += 1;
                }
                const codepage = decodeBytes(data.subarray(s, end), "utf8", "strict");
                encoding = toencoding(codepage);
            }
        }
        return [encoding, dxfversion];
    }
    const [encoding, dxfversion] = scanParams();
    const r12 = dxfversion <= "AC1009";
    let index = 22;
    const dataLength = data.length;
    while (index < dataLength) {
        // decode next group code
        let code = data[index];
        if (r12) {
            if (code === 255) {
                // extended data
                code = (data[index + 2] << 8) | data[index + 1];
                index += 3;
            }
            else {
                index += 1;
            }
        }
        else {
            // 2-byte group code
            code = (data[index + 1] << 8) | code;
            index += 2;
        }
        // decode next value
        if (BINARY_DATA.has(code)) {
            const length = data[index];
            index += 1;
            const value = data.slice(index, index + length);
            index += length;
            yield new DXFBinaryTag(code, value);
        }
        else {
            let value;
            if (INT16.has(code)) {
                value = dv.getInt16(index, true);
                index += 2;
            }
            else if (DOUBLE.has(code)) {
                value = dv.getFloat64(index, true);
                index += 8;
            }
            else if (INT32.has(code)) {
                value = dv.getInt32(index, true);
                index += 4;
            }
            else if (INT64.has(code)) {
                // PORT: struct '<q' → getBigInt64; narrowed to number to match the JS
                // `number` tag-value convention used elsewhere in the port.
                value = Number(dv.getBigInt64(index, true));
                index += 8;
            }
            else if (BYTES.has(code)) {
                value = data[index];
                index += 1;
            }
            else {
                // zero terminated string
                const startIndex = index;
                const endIndex = bytesIndex(data, ascii("\x00"), startIndex);
                const s = data.subarray(startIndex, endIndex);
                index = endIndex + 1;
                value = decodeBytes(s, encoding, errors);
            }
            yield new DXFTag(code, value);
        }
    }
}
// invalid point codes if not part of a point started with 1010, 1011, 1012, 1013
// PORT: defined in upstream but unused by tag_compiler in the pinned revision.
const INVALID_POINT_CODES = new Set([
    1020, 1021, 1022, 1023, 1030, 1031, 1032, 1033,
]);
void INVALID_POINT_CODES;
// Sentinel used to model Python's `StopIteration` when driving the tag iterator
// manually inside tagCompiler.
const STOP = Symbol("StopIteration");
/**
 * Compiles DXF tag values imported by asciiTagsLoader() into typed values.
 *
 * Expects DXF coordinates written in x, y[, z] order.
 *
 * @throws DXFStructureError Found invalid DXF tag or unexpected coordinate order.
 */
export function* tagCompiler(tags) {
    function errorMsg(tag) {
        return `Invalid tag (code=${tag.code}, value="${tag.value}") near line: ${line}.`;
    }
    const it = tags[Symbol.iterator]();
    function nextTag() {
        const r = it.next();
        if (r.done)
            throw STOP;
        return r.value;
    }
    let undoTag = null;
    let line = 0;
    while (true) {
        try {
            let x;
            if (undoTag !== null) {
                x = undoTag;
                undoTag = null;
            }
            else {
                x = nextTag();
                line += 2;
            }
            const code = x.code;
            if (POINT_CODES.has(code)) {
                // y-axis is mandatory
                const y = nextTag();
                line += 2;
                if (y.code !== code + 10) {
                    // like 20 for base x-code 10
                    throw new DXFStructureError(`Missing required y coordinate near line: ${line}.`);
                }
                // z-axis just for 3d points
                const z = nextTag();
                line += 2;
                let point;
                try {
                    // z-axis like (30, 0.0) for base x-code 10
                    if (z.code === code + 20) {
                        point = [
                            pyFloat(String(x.value)),
                            pyFloat(String(y.value)),
                            pyFloat(String(z.value)),
                        ];
                    }
                    else {
                        point = [pyFloat(String(x.value)), pyFloat(String(y.value))];
                        undoTag = z;
                    }
                }
                catch (e) {
                    if (e === STOP)
                        throw e;
                    throw new DXFStructureError(`Invalid floating point values near line: ${line}.`);
                }
                yield new DXFVertex(code, point);
            }
            else if (BINARY_DATA.has(code)) {
                // Maybe pre compiled in low level tagger (binary DXF):
                let tag;
                if (x instanceof DXFBinaryTag) {
                    tag = x;
                }
                else {
                    try {
                        tag = DXFBinaryTag.fromString(code, x.value);
                    }
                    catch {
                        throw new DXFStructureError(`Invalid binary data near line: ${line}.`);
                    }
                }
                yield tag;
            }
            else {
                // Just a single tag
                // Fast path!
                const value = code === 0 ? String(x.value).trim() : x.value;
                try {
                    yield new DXFTag(code, castTagValue(code, value));
                }
                catch (e) {
                    if (e === STOP)
                        throw e;
                    // ProE stores int values as floats :((
                    if (tagType(code) === "int") {
                        try {
                            yield new DXFTag(code, Math.trunc(pyFloat(String(x.value))));
                        }
                        catch {
                            throw new DXFStructureError(errorMsg(x));
                        }
                    }
                    else {
                        throw new DXFStructureError(errorMsg(x));
                    }
                }
            }
        }
        catch (e) {
            if (e === STOP)
                return;
            throw e;
        }
    }
}
/**
 * Yields DXFTag objects from a JSON data structure (untrusted external source)
 * and does not optimize coordinates. Comment tags (group code == 999) are
 * skipped if `skipComments` is `true`.
 *
 * The expected JSON format is a list of [group-code, value] pairs.
 *
 * @throws DXFStructureError Found invalid group code or value type.
 */
export function* jsonTagLoader(data, skipComments = true) {
    const yieldComments = !skipComments;
    for (let tagNumber = 0; tagNumber < data.length; tagNumber++) {
        const [code, value] = data[tagNumber];
        // PORT: `isinstance(code, int)`. In Python `bool` is a subtype of `int`;
        // JS booleans are excluded here, matching the practical intent (group codes
        // are integers).
        if (typeof code !== "number" || !Number.isInteger(code)) {
            throw new DXFStructureError(`Invalid group code "${code}" in tag number ${tagNumber}.`);
        }
        if (isPointCode(code) && Array.isArray(value)) {
            // yield coordinates as single tags
            for (let index = 0; index < value.length; index++) {
                yield new DXFTag(code + index * 10, value[index]);
            }
            continue;
        }
        if (code !== 999 || yieldComments) {
            yield new DXFTag(code, value);
        }
        if (code === 0 && value === "EOF") {
            return;
        }
    }
}
