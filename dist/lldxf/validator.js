// Copyright (C) 2018-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/validator.py — DXF structure/value validators and fixers.
// See CONVENTIONS.md.
import { DXFStructureError, DXFError, DXFValueError, DXFTypeError, DXFAppDataError, DXFXDataError, APP_DATA_MARKER, HEADER_VAR_MARKER, XDATA_MARKER, INVALID_LAYER_NAME_CHARACTERS, acad_release, VALID_DXF_LINEWEIGHT_VALUES, VALID_DXF_LINEWEIGHTS, LINEWEIGHT_BYLAYER, TRANSPARENCY_BYBLOCK, } from "./const.js";
import { asciiTagsLoader, binaryTagsLoader, } from "./tagger.js";
import { isEmbeddedObjectMarker, NONE_TAG } from "./types.js";
import { toencoding } from "../tools/codepage.js";
import { NULLVEC, Vec3 } from "../math/index.js";
import { isClose } from "../python.js";
// PORT: Python `int(str)` / `float(str)`. Mirror the (module-private) helpers in
// tagger.ts / types.ts — replicated here because they are not exported and this
// module must not modify those files.
// PORT: TODO dedupe
function pyInt(value) {
    if (typeof value === "boolean")
        return value ? 1 : 0;
    if (typeof value === "number") {
        if (!Number.isFinite(value)) {
            throw new Error(`cannot convert ${value} to integer`);
        }
        return Math.trunc(value);
    }
    if (typeof value === "string") {
        const t = value.trim();
        if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) {
            throw new Error(`invalid literal for int() with base 10: '${value}'`);
        }
        return parseInt(t.replace(/_/g, ""), 10);
    }
    throw new TypeError(`int() argument must be a string or a number`);
}
// PORT: TODO dedupe
function pyFloat(value) {
    if (typeof value === "boolean")
        return value ? 1.0 : 0.0;
    if (typeof value === "number")
        return value;
    if (typeof value === "string") {
        const t = value.trim();
        if (t === "") {
            throw new Error(`could not convert string to float: '${value}'`);
        }
        if (/^[+-]?(inf|infinity)$/i.test(t)) {
            return t.startsWith("-") ? -Infinity : Infinity;
        }
        if (/^[+-]?nan$/i.test(t))
            return NaN;
        const n = Number(t.replace(/_/g, ""));
        if (Number.isNaN(n)) {
            throw new Error(`could not convert string to float: '${value}'`);
        }
        return n;
    }
    throw new TypeError(`float() argument must be a string or a number`);
}
// PORT: models Python's `StopIteration` when driving a tag iterator manually.
class StopIteration {
}
function nextTag(it) {
    const r = it.next();
    if (r.done)
        throw new StopIteration();
    return r.value;
}
// PORT: TODO dedupe — mirror of ezdxf.units._unit_spec (units.py not yet ported).
// `None` entries → null. Used only by DXFInfo.dataStrings().
const UNIT_SPEC = [
    null, "in", "ft", "mi", "mm", "cm", "m", "km", "µin", "mil", "yd", "Å", "nm",
    "µm", "dm", "dam", "hm", "gm", "au", "ly", "pc", null, null, null, null,
];
function unitsDecode(enumValue) {
    return UNIT_SPEC[pyInt(enumValue)] ?? null;
}
/** DXF Info Record. */
export class DXFInfo {
    static EXPECTED_COUNT = 5;
    release = "R12";
    version = "AC1009";
    encoding = "cp1252";
    handseed = "0";
    insertUnits = 0; // unitless
    insertBase = NULLVEC;
    toString() {
        return this.dataStrings().join("\n");
    }
    dataStrings() {
        return [
            `release: ${this.release}`,
            `version: ${this.version}`,
            `encoding: ${this.encoding}`,
            `next handle: 0x${this.handseed}`,
            `insert units: ${this.insertUnits} <${unitsDecode(this.insertUnits)}>`,
            `insert base point: ${this.insertBase}`,
        ];
    }
    setHeaderVar(name, value) {
        if (name === "$ACADVER") {
            this.version = String(value);
            this.release = acad_release[value] ?? "R12";
        }
        else if (name === "$DWGCODEPAGE") {
            this.encoding = toencoding(value);
        }
        else if (name === "$HANDSEED") {
            this.handseed = String(value);
        }
        else if (name === "$INSUNITS") {
            try {
                this.insertUnits = pyInt(value);
            }
            catch {
                // ValueError: pass
            }
        }
        else if (name === "$INSBASE") {
            try {
                this.insertBase = new Vec3(value);
            }
            catch {
                // ValueError / TypeError: pass
            }
        }
        else {
            return 0;
        }
        return 1;
    }
}
/**
 * Scans the HEADER section of an ASCII DXF document and returns a `DXFInfo`
 * object, which contains information about the DXF version, text encoding,
 * drawing units and insertion base point.
 */
export function dxfInfo(stream) {
    return detectDxfInfo(asciiTagsLoader(stream));
}
/**
 * Scans the HEADER section of a binary DXF document and returns a `DXFInfo`
 * object, which contains information about the DXF version, text encoding,
 * drawing units and insertion base point.
 */
export function binaryDxfInfo(data) {
    return detectDxfInfo(binaryTagsLoader(data));
}
function detectDxfInfo(tagger) {
    const info = new DXFInfo();
    // comments will be skipped
    if (!nextTag(tagger).isEqual([0, "SECTION"])) {
        // unexpected or invalid DXF structure
        return info;
    }
    if (!nextTag(tagger).isEqual([2, "HEADER"])) {
        // Without a leading HEADER section the document is processed as DXF R12
        // file with only an ENTITIES section.
        return info;
    }
    let tag = NONE_TAG;
    let undoTag = NONE_TAG;
    let found = 0;
    while (!tag.isEqual([0, "ENDSEC"])) {
        if (undoTag === NONE_TAG) {
            tag = nextTag(tagger);
        }
        else {
            tag = undoTag;
            undoTag = NONE_TAG;
        }
        if (tag.code !== HEADER_VAR_MARKER) {
            continue;
        }
        const varName = String(tag.value);
        const cv = nextTag(tagger);
        const code = cv.code;
        let value = cv.value;
        if (code === 10) {
            const x = pyFloat(value);
            const y = pyFloat(nextTag(tagger).value);
            let z = 0.0;
            tag = nextTag(tagger);
            if (tag.code === 30) {
                z = pyFloat(tag.value);
            }
            else {
                undoTag = tag;
            }
            value = new Vec3(x, y, z);
        }
        found += info.setHeaderVar(varName, value);
        if (found >= DXFInfo.EXPECTED_COUNT) {
            break;
        }
    }
    return info;
}
/**
 * Checks the tag structure of the content of the header section.
 *
 * Do not feed (0, 'SECTION') (2, 'HEADER') and (0, 'ENDSEC') tags!
 *
 * @throws DXFStructureError invalid group codes
 * @throws DXFValueError invalid header variable name
 */
export function* headerValidator(tagger) {
    let variableNameTag = true;
    for (const tag of tagger) {
        const code = tag.code;
        const value = tag.value;
        if (variableNameTag) {
            if (code !== HEADER_VAR_MARKER) {
                throw new DXFStructureError(`Invalid header variable tag ${code}, ${value}).`);
            }
            if (!String(value).startsWith("$")) {
                throw new DXFValueError(`Invalid header variable name "${value}", missing leading "$".`);
            }
            variableNameTag = false;
        }
        else {
            variableNameTag = true;
        }
        yield tag;
    }
}
/**
 * Checks for valid DXF entity tag structure.
 *
 * - APP DATA can not be nested and every opening tag (102, '{...') needs a
 *   closing tag (102, '}')
 * - extended group codes (>=1000) allowed before XDATA section
 * - XDATA section starts with (1001, APPID) and is always at the end of an
 *   entity
 * - XDATA section: only group code >= 1000 is allowed
 * - XDATA control strings (1002, '{') and (1002, '}') have to be balanced
 * - embedded objects may follow XDATA
 *
 * XRECORD entities will not be checked.
 *
 * @throws DXFAppDataError for invalid APP DATA
 * @throws DXFXDataError for invalid XDATA
 */
export function* entityStructureValidator(tags) {
    // PORT: Python `assert isinstance(tags, list)`.
    if (!Array.isArray(tags)) {
        throw new Error("tags has to be a list");
    }
    let dxftype = tags[0].value;
    const isXrecord = dxftype === "XRECORD";
    let handle = "???";
    let appData = false;
    let xdata = false;
    let xdataListLevel = 0;
    let appDataClosingTag = "}";
    let embeddedObject = false;
    for (const tag of tags) {
        if (tag.code === 5 && handle === "???") {
            handle = tag.value;
        }
        if (isEmbeddedObjectMarker(tag)) {
            embeddedObject = true;
        }
        if (embeddedObject) {
            // no further validation
            yield tag;
            continue; // with next tag
        }
        if (xdata && !embeddedObject) {
            if (tag.code < 1000) {
                dxftype = tags[0].value;
                throw new DXFXDataError(`Invalid XDATA structure in entity ${dxftype}(#${handle}), ` +
                    `only group code >=1000 allowed in XDATA section`);
            }
            if (tag.code === 1002) {
                const value = tag.value;
                if (value === "{") {
                    xdataListLevel += 1;
                }
                else if (value === "}") {
                    xdataListLevel -= 1;
                }
                else {
                    throw new DXFXDataError(`Invalid XDATA control string (1002, "${value}") entity` +
                        ` ${dxftype}(#${handle}).`);
                }
                if (xdataListLevel < 0) {
                    // more closing than opening tags
                    throw new DXFXDataError(`Invalid XDATA structure in entity ${dxftype}(#${handle}), ` +
                        `unbalanced list markers, missing  (1002, "{").`);
                }
            }
        }
        if (tag.code === APP_DATA_MARKER && !isXrecord) {
            // Ignore control tags (102, ...) tags in XRECORD
            const value = tag.value;
            if (value.startsWith("{")) {
                if (appData) {
                    // already in app data mode
                    throw new DXFAppDataError(`Invalid APP DATA structure in entity ${dxftype}` +
                        `(#${handle}), APP DATA can not be nested.`);
                }
                appData = true;
                // 'APPID}' is also a valid closing tag
                appDataClosingTag = value.slice(1) + "}";
            }
            else if (value === "}" || value === appDataClosingTag) {
                if (!appData) {
                    throw new DXFAppDataError(`Invalid APP DATA structure in entity ${dxftype}` +
                        `(#${handle}), found (102, "}") tag without opening tag.`);
                }
                appData = false;
                appDataClosingTag = "}";
            }
            else {
                throw new DXFAppDataError(`Invalid APP DATA structure tag (102, "${value}") in ` +
                    `entity ${dxftype}(#${handle}).`);
            }
        }
        // XDATA section starts with (1001, APPID) and is always at the end of
        // an entity.
        if (tag.code === XDATA_MARKER && xdata === false) {
            xdata = true;
            if (appData) {
                throw new DXFAppDataError(`Invalid APP DATA structure in entity ${dxftype}` +
                    `(#${handle}), missing closing tag (102, "}").`);
            }
        }
        yield tag;
    }
    if (appData) {
        throw new DXFAppDataError(`Invalid APP DATA structure in entity ${dxftype}(#${handle}), ` +
            `missing closing tag (102, "}").`);
    }
    if (xdata) {
        if (xdataListLevel < 0) {
            throw new DXFXDataError(`Invalid XDATA structure in entity ${dxftype}(#${handle}), ` +
                `unbalanced list markers, missing  (1002, "{").`);
        }
        else if (xdataListLevel > 0) {
            throw new DXFXDataError(`Invalid XDATA structure in entity ${dxftype}(#${handle}), ` +
                `unbalanced list markers, missing  (1002, "}").`);
        }
    }
}
// PORT: upstream `is_dxf_file(filename)` opens the file in text mode and passes
// the stream to `is_dxf_stream`. Here the content is passed directly (string,
// TextIO or line-iterable), matching the team-lead's content-instead-of-path
// contract.
export function isDxfFile(content) {
    return isDxfStream(content);
}
// PORT: upstream `is_binary_dxf_file(filename)` reads the first 22 bytes of the
// file; here the raw `data` is passed directly.
export function isBinaryDxfFile(data) {
    const sentinel = new TextEncoder().encode("AutoCAD Binary DXF\r\n\x1a\x00");
    if (data.length < sentinel.length)
        return false;
    for (let i = 0; i < sentinel.length; i++) {
        if (data[i] !== sentinel[i])
            return false;
    }
    return true;
}
// PORT: upstream `is_dwg_file(filename)` reads the file; here the raw `data` is
// passed directly.
export function isDwgFile(data) {
    return dwgVersion(data) !== null;
}
// PORT: upstream `dwg_version(filename)` reads the first 6 bytes of the file;
// here the raw `data` is passed directly.
export function dwgVersion(data) {
    // decode(errors="ignore") — best effort latin-1/ascii of the first 6 bytes.
    const version = new TextDecoder("windows-1252").decode(data.subarray(0, 6));
    if (!(version in acad_release)) {
        return null;
    }
    return version;
}
export function isDxfStream(stream) {
    let reader;
    try {
        reader = asciiTagsLoader(stream);
    }
    catch (e) {
        if (e instanceof DXFError)
            return false;
        throw e;
    }
    try {
        for (const tag of reader) {
            // The common case for well formed DXF files
            if (tag.isEqual([0, "SECTION"])) {
                return true;
            }
            // Accept/Ignore tags in front of first SECTION - like AutoCAD and
            // BricsCAD, but group code should be < 1000, until reality proofs
            // otherwise.
            if (tag.code > 999) {
                return false;
            }
        }
    }
    catch (e) {
        if (!(e instanceof DXFStructureError))
            throw e;
        // pass
    }
    return false;
}
// Names used in symbol table records and in dictionaries must follow these
// rules:
//
// - Names can be any length in ObjectARX, but symbol names entered by users in
//   AutoCAD are limited to 255 characters.
// - AutoCAD preserves the case of names but does not use the case in
//   comparisons. For example, AutoCAD considers "Floor" to be the same symbol
//   as "FLOOR."
// - Names can be composed of all characters allowed by Windows or Mac OS for
//   filenames, except comma (,), backquote (`), semi-colon (;), and equal
//   sign (=).
// http://help.autodesk.com/view/OARX/2018/ENU/?guid=GUID-83ABF20A-57D4-4AB3-8A49-D91E0F70DBFF
export function isValidTableName(name) {
    // remove backslash of special DXF string encodings
    if (name.includes("\\")) {
        // remove prefix of special DXF unicode encoding
        name = name.replaceAll("\\U+", "");
        // remove prefix of special DXF encoding M+xxxxx
        // I don't know the real name of this encoding, so I call it "mplus" encoding
        name = name.replaceAll("\\M+", "");
    }
    // PORT: `set(name).intersection(INVALID_LAYER_NAME_CHARACTERS)` — true iff no
    // character of `name` is an invalid character.
    for (const ch of new Set(name)) {
        if (INVALID_LAYER_NAME_CHARACTERS.has(ch)) {
            return false;
        }
    }
    return true;
}
/** Make unified table entry key. */
export function makeTableKey(name) {
    if (typeof name !== "string") {
        throw new DXFTypeError(`name has to be a string, got ${typeof name}`);
    }
    return name.toLowerCase();
}
export function isValidLayerName(name) {
    if (isAdskSpecialLayer(name)) {
        return true;
    }
    return isValidTableName(name);
}
export function isAdskSpecialLayer(name) {
    if (name.startsWith("*") && name.length > 1) {
        // Special Autodesk layers starts with the otherwise invalid character *
        // These layers do not show up in the layer panel.
        // Only the first letter can be an asterisk.
        return isValidTableName(name.slice(1));
    }
    return false;
}
export function isValidBlockName(name) {
    if (name.startsWith("*")) {
        return isValidTableName(name.slice(1));
    }
    else {
        return isValidTableName(name);
    }
}
export function isValidVportName(name) {
    if (name.startsWith("*")) {
        return name.toUpperCase() === "*ACTIVE";
    }
    else {
        return isValidTableName(name);
    }
}
export function isValidLineweight(lineweight) {
    return VALID_DXF_LINEWEIGHT_VALUES.has(lineweight);
}
// PORT: `bisect.bisect` (bisect_right) — insertion index keeping `a` sorted,
// to the right of any equal entries.
function bisectRight(a, x) {
    let lo = 0;
    let hi = a.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (x < a[mid]) {
            hi = mid;
        }
        else {
            lo = mid + 1;
        }
    }
    return lo;
}
export function fixLineweight(lineweight) {
    if (VALID_DXF_LINEWEIGHT_VALUES.has(lineweight)) {
        return lineweight;
    }
    if (lineweight < -3) {
        return LINEWEIGHT_BYLAYER;
    }
    if (lineweight > 211) {
        return 211;
    }
    const index = bisectRight(VALID_DXF_LINEWEIGHTS, lineweight);
    return VALID_DXF_LINEWEIGHTS[index];
}
export function isValidAciColor(aci) {
    return 0 <= aci && aci <= 257;
}
export function isValidRgb(rgb) {
    // PORT: `isinstance(rgb, Sequence)`. Python's Sequence also matches `str`, but
    // string characters are never `int`, so those inputs fail the per-value check
    // below anyway — restricting to arrays here yields identical results.
    if (!Array.isArray(rgb)) {
        return false;
    }
    if (rgb.length !== 3) {
        return false;
    }
    for (const value of rgb) {
        // PORT: `isinstance(value, int)` — excludes booleans and floats. JavaScript
        // cannot distinguish `0.0` from `0`; upstream's "no floats!" case is
        // therefore untestable here (see test note).
        if (typeof value !== "number" ||
            typeof value === "boolean" ||
            !Number.isInteger(value) ||
            value < 0 ||
            value > 255) {
            return false;
        }
    }
    return true;
}
/** Range of integer values, excluding the `end` value. */
export function isInIntegerRange(start, end) {
    return (value) => start <= value && value < end;
}
export function fitIntoIntegerRange(start, end) {
    return (value) => Math.min(Math.max(value, start), end - 1);
}
export function fitIntoFloatRange(start, end) {
    return (value) => Math.min(Math.max(value, start), end);
}
/** Range of float values, including the `end` value. */
export function isInFloatRange(start, end) {
    return (value) => start <= value && value <= end;
}
export function isNotNullVector(v) {
    return !NULLVEC.isclose(v);
}
export function isNotZero(v) {
    return !isClose(v, 0.0, 1e-9, 1e-12);
}
export function isNotNegative(v) {
    return v >= 0;
}
export const isGreaterOrEqualZero = isNotNegative;
export function isPositive(v) {
    return v > 0;
}
export const isGreaterZero = isPositive;
export function isValidBitmask(mask) {
    return (value) => !(~mask & value);
}
export function fixBitmask(mask) {
    return (value) => mask & value;
}
export function isIntegerBool(v) {
    return v === 0 || v === 1;
}
export function fixIntegerBool(v) {
    return v ? 1 : 0;
}
export function isOneOf(values) {
    return (v) => values.has(v);
}
export function isValidOneLineText(text) {
    const hasLineBreaks = text.includes("\n") || text.includes("\r");
    return !hasLineBreaks && !text.endsWith("^");
}
export function fixOneLineText(text) {
    const t = text.replaceAll("\n", "").replaceAll("\r", "");
    // PORT: Python `str.rstrip("^")` — strip all trailing '^' characters.
    let end = t.length;
    while (end > 0 && t[end - 1] === "^") {
        end -= 1;
    }
    return t.slice(0, end);
}
export function isValidAttribTag(tag) {
    return isValidOneLineText(tag);
}
export function fixAttribTag(tag) {
    return fixOneLineText(tag);
}
export function isHandle(handle) {
    // PORT: Python `int(handle, 16)` — raises TypeError for non-strings and
    // ValueError for non-hex strings, so only valid base-16 string literals pass.
    if (typeof handle !== "string") {
        return false;
    }
    const t = handle.trim();
    return /^[+-]?(0x|0X)?[0-9a-fA-F](_?[0-9a-fA-F])*$/.test(t);
}
export function isTransparency(value) {
    // PORT: `isinstance(value, int)` — booleans excluded, integers only.
    if (typeof value === "number" && Number.isInteger(value)) {
        return value === TRANSPARENCY_BYBLOCK || Boolean(value & 0x02000000);
    }
    return false;
}
