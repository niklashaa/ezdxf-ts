// Copyright (c) 2020-2026, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/recover.py — the tolerant DXF loader. It reads a byte stream,
// detects the text encoding, repairs as many flaws as possible, rebuilds the
// section structure, and runs an audit. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * I/O convention: upstream reads a `BinaryIO`. Here the byte loaders take a
//   `Uint8Array` (the `BytesIO` equivalent) and are driven through a tiny
//   `ByteStream.readline()` that returns `Uint8Array` lines, empty at EOF —
//   matching Python `io.BytesIO.readline`. Tag values yielded by the low-level
//   loaders are raw `Uint8Array` (Python `bytes`), exactly like upstream.
// * `int(bytes)` / `float(bytes)` → decode ASCII then Python `int`/`float`
//   semantics (`pyIntStr`/`pyFloatStr`), which accept surrounding whitespace and
//   `_` digit separators and raise on invalid input so the recover paths engage.
// * `_search_int` / `_search_float` keep upstream's exact (quirky) regexes,
//   including the literal `:?` groups — replicated for faithfulness.
// * `itertools.tee` (used by `safe_tag_loader` to feed both the encoding
//   detector and the compiler) has no lazy TS equivalent; the loader output is
//   materialised into an array and reused.
// * The top-level `read` / `readfile` / `explore` and `_load_and_audit_document`
//   build a `Drawing` from the recovered section dict via the (private) Drawing
//   section-dict loader; no ported test exercises this path (test 055 covers the
//   low-level loaders only).
// ============================================================================
import { DXF12, DXF2007, DEFAULT_ENCODING, MANAGED_SECTIONS, TABLE_NAMES_ACAD_ORDER, DXFStructureError, DXFValueError, } from "./lldxf/const.js";
import { tagReorderLayer, filterInvalidPointCodes, filterInvalidHandles, } from "./lldxf/repair.js";
import { hasDxfUnicode, decodeDxfUnicode, hasMifEncoding, decodeMifToUnicode, } from "./lldxf/encoding.js";
import { DXFTag, DXFVertex, DXFBinaryTag, POINT_CODES, BINARY_DATA, TYPE_TABLE, MAX_GROUP_CODE, } from "./lldxf/types.js";
import { groupTags, Tags } from "./lldxf/tags.js";
import { entityStructureValidator } from "./lldxf/validator.js";
import { toencoding } from "./tools/codepage.js";
import { Auditor, AuditError } from "./audit.js";
import { Drawing } from "./document.js";
export const __all__ = ["read", "readfile"];
const EXCLUDE_STRUCTURE_CHECK = new Set([
    "SECTION",
    "ENDSEC",
    "EOF",
    "TABLE",
    "ENDTAB",
    "ENDBLK",
    "SEQEND",
]);
// PORT: `logging.getLogger("ezdxf").warning` — no-op, like the other modules.
const logger = {
    warning(_msg) { },
};
// ---------------------------------------------------------------------------
// Byte-stream helpers (Python bytes / BytesIO equivalents)
// ---------------------------------------------------------------------------
const EMPTY = new Uint8Array(0);
const LF = 0x0a;
const CR = 0x0d;
/** PORT: `io.BytesIO` limited to `readline()`; empty `Uint8Array` marks EOF. */
class ByteStream {
    data;
    pos = 0;
    constructor(data) {
        this.data = data;
    }
    readline() {
        if (this.pos >= this.data.length) {
            return EMPTY;
        }
        const nl = this.data.indexOf(LF, this.pos);
        const end = nl === -1 ? this.data.length : nl + 1;
        const line = this.data.subarray(this.pos, end);
        this.pos = end;
        return line;
    }
}
function toByteStream(source) {
    return source instanceof ByteStream ? source : new ByteStream(source);
}
/** PORT: `bytes.rstrip(b"\r\n")`. */
function rstripCRLF(b) {
    let end = b.length;
    while (end > 0 && (b[end - 1] === CR || b[end - 1] === LF)) {
        end -= 1;
    }
    return b.subarray(0, end);
}
const LATIN1_DECODER = new TextDecoder("latin1");
function decodeLatin1(b) {
    return LATIN1_DECODER.decode(b);
}
function bytesEqual(a, b) {
    if (a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i])
            return false;
    }
    return true;
}
const UTF8_ENCODER = new TextEncoder();
function asciiBytes(s) {
    return UTF8_ENCODER.encode(s);
}
// PORT: Python `int(str)` — base-10, optional sign and `_` separators, strips
// surrounding whitespace, raises for invalid input.
function pyIntStr(s) {
    const t = s.trim();
    if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) {
        throw new Error(`invalid literal for int() with base 10: '${s}'`);
    }
    const n = parseInt(t.replace(/_/g, ""), 10);
    // PORT: Python `int` has no negative zero (`int("-0") == 0`).
    return n === 0 ? 0 : n;
}
// PORT: Python `float(str)` — strips whitespace, allows `_` separators, raises
// for invalid input.
function pyFloatStr(s) {
    const t = s.trim();
    if (t === "") {
        throw new Error(`could not convert string to float: '${s}'`);
    }
    if (/^[+-]?(inf|infinity)$/i.test(t)) {
        return t.startsWith("-") ? -Infinity : Infinity;
    }
    if (/^[+-]?nan$/i.test(t))
        return NaN;
    const cleaned = t.replace(/_/g, "");
    const n = Number(cleaned);
    if (Number.isNaN(n) || cleaned === "") {
        throw new Error(`could not convert string to float: '${s}'`);
    }
    return n;
}
function pyIntBytes(b) {
    return pyIntStr(decodeLatin1(b));
}
function pyFloatBytes(b) {
    return pyFloatStr(decodeLatin1(b));
}
function asStr(s) {
    return typeof s === "string" ? s : decodeLatin1(s);
}
// ---------------------------------------------------------------------------
// stoll()/stod() emulation
// ---------------------------------------------------------------------------
const INT_PATTERN = /[+-]?\d+/;
/**
 * Emulate the C function `stoll()`, which stops converting strings to integers
 * at the first invalid char without raising an exception, e.g. "42xyz" is a
 * valid integer 42.
 */
export function _searchInt(s) {
    const str = asStr(s);
    const res = str.match(INT_PATTERN);
    return pyIntStr(res ? res[0] : str);
}
// PORT: kept EXACTLY as upstream, including the literal `:?` groups (an upstream
// quirk — `:?` is an optional colon, not a non-capturing group).
const FLOAT_PATTERN = /[+-]?\d+(:?\.\d*)?(:?[eE][+-]?\d+)?/;
/**
 * Emulate the C function `stod()`, which stops converting strings to doubles at
 * the first invalid char without raising an exception, e.g. "47.11xyz" is a
 * valid double 47.11.
 */
export function _searchFloat(s) {
    const str = asStr(s);
    const res = str.match(FLOAT_PATTERN);
    return pyFloatStr(res ? res[0] : str);
}
// ---------------------------------------------------------------------------
// Low level byte loaders
// ---------------------------------------------------------------------------
/**
 * Yields `DXFTag` objects from a bytes stream (untrusted external source), skips
 * all comment tags (group code == 999).
 *
 * `DXFTag.code` is always an `int` and `DXFTag.value` is always a raw bytes
 * value (`Uint8Array`) without line endings.
 *
 * @throws DXFStructureError Found invalid group code.
 */
export function* bytesLoader(stream) {
    const s = toByteStream(stream);
    let eof = false;
    let line = 1;
    while (!eof) {
        const codeLine = s.readline();
        // Empty line indicates EOF - does not raise an exception:
        let code;
        if (codeLine.length) {
            try {
                code = pyIntBytes(codeLine);
            }
            catch {
                try {
                    // harder to find an int
                    code = _searchInt(codeLine);
                }
                catch {
                    const decoded = decodeLatin1(codeLine).replace(/[\r\n]+$/, "");
                    throw new DXFStructureError(`Invalid group code "${decoded}" at line ${line}.`);
                }
            }
        }
        else {
            return;
        }
        const valueLine = s.readline();
        if (valueLine.length) {
            const value = rstripCRLF(valueLine);
            if (code === 0 && bytesEqual(value, asciiBytes("EOF"))) {
                eof = true;
            }
            if (code !== 999) {
                yield new DXFTag(code, value);
            }
            line += 2;
        }
        else {
            return;
        }
    }
}
/**
 * Yields `DXFTag` objects from a bytes stream (untrusted external source), skips
 * all comment tags (group code == 999).
 *
 * Does not raise `DXFStructureError` on invalid group codes, instead skips lines
 * until a valid group code or EOF is found.
 *
 * This can remove invalid lines before group codes, but can not detect invalid
 * lines between group code and tag value.
 */
export function* syncedBytesLoader(stream) {
    const s = toByteStream(stream);
    const upperBoundary = MAX_GROUP_CODE + 1;
    let code = 999;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        let seekingValidGroupCode = true;
        while (seekingValidGroupCode) {
            const codeLine = s.readline();
            if (codeLine.length) {
                let parsed = null;
                try {
                    // hard to find an int
                    parsed = _searchInt(codeLine);
                }
                catch {
                    parsed = null;
                }
                // PORT: only accept the code (and stop seeking) when a valid in-range
                // int was found — mirrors upstream's `try/else`.
                if (parsed !== null && 0 <= parsed && parsed < upperBoundary) {
                    code = parsed;
                    seekingValidGroupCode = false;
                }
            }
            else {
                return; // empty string is EOF
            }
        }
        const value = s.readline();
        if (value.length) {
            if (code !== 999) {
                yield new DXFTag(code, rstripCRLF(value));
            }
        }
        else {
            return; // empty string is EOF
        }
    }
}
const DWGCODEPAGE = asciiBytes("$DWGCODEPAGE");
const ACADVER = asciiBytes("$ACADVER");
const WHITESPACE = new Set([..." \t\n\r\v\f"]);
function stripWhitespace(s) {
    let out = "";
    for (const c of s) {
        if (!WHITESPACE.has(c))
            out += c;
    }
    return out;
}
/**
 * Detect text encoding from header variables $DWGCODEPAGE and $ACADVER out of a
 * stream of `DXFTag` objects (with raw bytes values).
 *
 * The header variables could reside outside of the HEADER section; an ENDSEC tag
 * is not a reliable fact that no $DWGCODEPAGE or $ACADVER header variable will
 * show up in the remaining tag stream.
 */
export function detectEncoding(tags) {
    let encoding = null;
    let dxfversion = null;
    let nextTag = null;
    for (const tag of tags) {
        const code = tag.code;
        const value = tag.value;
        if (code === 9) {
            if (bytesEqual(value, DWGCODEPAGE)) {
                nextTag = DWGCODEPAGE; // e.g. (3, "ANSI_1252")
            }
            else if (bytesEqual(value, ACADVER)) {
                nextTag = ACADVER; // e.g. (1, "AC1012")
            }
        }
        else if (code === 3 && nextTag === DWGCODEPAGE) {
            encoding = toencoding(decodeDefault(value));
            nextTag = null;
        }
        else if (code === 1 && nextTag === ACADVER) {
            dxfversion = decodeDefault(value);
            nextTag = null;
        }
        if (encoding && dxfversion) {
            return dxfversion >= DXF2007 ? "utf8" : encoding;
        }
    }
    return DEFAULT_ENCODING;
}
const CP1252_DECODER = new TextDecoder("windows-1252");
function decodeDefault(b) {
    // PORT: `value.decode(const.DEFAULT_ENCODING)` (cp1252).
    return CP1252_DECODER.decode(b);
}
function decode(b, encoding, fatal) {
    const label = encoding === "utf8"
        ? "utf-8"
        : encoding === "cp1252"
            ? "windows-1252"
            : encoding;
    try {
        return new TextDecoder(label, { fatal }).decode(b);
    }
    catch (e) {
        if (fatal)
            throw e;
        return CP1252_DECODER.decode(b);
    }
}
/**
 * Yields `DXFTag` objects from a bytes `stream` (untrusted external source),
 * skips all comment tags (group code == 999).
 *
 * - Fixes unordered and invalid vertex tags.
 * - Pass `syncedBytesLoader` as `loader` to brute force load invalid tag
 *   structure.
 */
export function safeTagLoader(stream, loader = bytesLoader, messages = [], errors = "surrogateescape") {
    // PORT: `itertools.tee` — materialise once, feed detector and compiler.
    const rawTags = [...loader(stream)];
    const encoding = detectEncoding(rawTags[Symbol.iterator]());
    // Apply repair filter:
    let tags = tagReorderLayer(rawTags[Symbol.iterator]());
    tags = filterInvalidPointCodes(tags);
    tags = filterInvalidHandles(tags);
    return byteTagCompiler(tags, encoding, messages, errors);
}
/**
 * Compiles DXF tag values imported by `bytesLoader()` into typed values.
 *
 * @throws DXFStructureError Found invalid DXF tag or unexpected coordinate order.
 */
export function* byteTagCompiler(tags, encoding = DEFAULT_ENCODING, messages = [], errors = "surrogateescape") {
    const errorMsg = (tag) => {
        const code = tag.code;
        const value = decode(tag.value, encoding, false);
        return `Invalid tag (${code}, "${value}") near line: ${line}.`;
    };
    const recoverInt = (s) => {
        const str = typeof s === "string" ? s : decode(s, "utf8", false);
        const value = _searchInt(str);
        const msg = `recovered invalid integer value "${str}" near line ${line} as "${value}"`;
        messages.push([AuditError.INVALID_INTEGER_VALUE, msg]);
        logger.warning(msg);
        return value;
    };
    const recoverFloat = (s) => {
        let str = typeof s === "string" ? s : decode(s, "utf8", false);
        str = stripWhitespace(str);
        const value = _searchFloat(str);
        const msg = `recovered invalid floating point value "${str}" near line ${line} as "${value}"`;
        messages.push([AuditError.INVALID_FLOATING_POINT_VALUE, msg]);
        logger.warning(msg);
        return value;
    };
    const it = tags[Symbol.iterator]();
    let undoTag = null;
    let line = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        let x;
        if (undoTag !== null) {
            x = undoTag;
            undoTag = null;
        }
        else {
            const next = it.next();
            if (next.done)
                return;
            x = next.value;
            line += 2;
        }
        const code = x.code;
        if (POINT_CODES.has(code)) {
            const yNext = it.next(); // y coordinate is mandatory
            if (yNext.done)
                return;
            const y = yNext.value;
            line += 2;
            // e.g. y-code for x-code=10 is 20
            if (y.code !== code + 10) {
                throw new DXFStructureError(`Missing required y-coordinate near line: ${line}.`);
            }
            // optional z coordinate
            const zNext = it.next();
            if (zNext.done)
                return;
            const z = zNext.value;
            line += 2;
            let point;
            try {
                // is it a z-coordinate like (30, 0.0) for base x-code=10
                if (z.code === code + 20) {
                    try {
                        point = [
                            pyFloatBytes(x.value),
                            pyFloatBytes(y.value),
                            pyFloatBytes(z.value),
                        ];
                    }
                    catch {
                        // search for any float values
                        point = [
                            recoverFloat(x.value),
                            recoverFloat(y.value),
                            recoverFloat(z.value),
                        ];
                    }
                }
                else {
                    try {
                        point = [
                            pyFloatBytes(x.value),
                            pyFloatBytes(y.value),
                        ];
                    }
                    catch {
                        // search for any float values
                        point = [
                            recoverFloat(x.value),
                            recoverFloat(y.value),
                        ];
                    }
                    undoTag = z;
                }
            }
            catch {
                throw new DXFStructureError(`Invalid floating point values near line: ${line}.`);
            }
            yield new DXFVertex(code, point);
        }
        else if (BINARY_DATA.has(code)) {
            // maybe pre compiled in low level tagger (binary DXF)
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
            // just a single tag
            const type_ = TYPE_TABLE.get(code) ?? "str";
            const raw = x.value;
            if (type_ === "str") {
                let value = raw;
                if (code === 0) {
                    // remove white space from structure tags
                    value = trimAsciiUpper(raw);
                }
                let str;
                try {
                    // 2 stages to document decoding errors
                    str = decode(value, encoding, true);
                }
                catch {
                    str = decode(value, encoding, false);
                    messages.push([
                        AuditError.DECODING_ERROR,
                        `Fixed unicode decoding error near line ${line}`,
                    ]);
                }
                // exclude structure tags (code == 0):
                if (code) {
                    // Convert DXF-Unicode notation "\\U+xxxx" to unicode
                    if (hasDxfUnicode(str)) {
                        str = decodeDxfUnicode(str);
                    }
                    else if (hasMifEncoding(str)) {
                        // Convert MIF notation "\\M+cxxxx" to unicode
                        str = decodeMifToUnicode(str);
                    }
                }
                yield new DXFTag(code, str);
            }
            else {
                try {
                    // fast path for int and float
                    const v = type_ === "int" ? pyIntBytes(raw) : pyFloatBytes(raw);
                    yield new DXFTag(code, v);
                }
                catch {
                    // slow path - e.g. ProE stores int values as floats :((
                    if (type_ === "int") {
                        try {
                            yield new DXFTag(code, recoverInt(raw));
                        }
                        catch {
                            throw new DXFStructureError(errorMsg(x));
                        }
                    }
                    else {
                        // type_ === "float"
                        try {
                            yield new DXFTag(code, recoverFloat(raw));
                        }
                        catch {
                            throw new DXFStructureError(errorMsg(x));
                        }
                    }
                }
            }
        }
    }
}
/** PORT: `x.value.strip().upper()` for code-0 structure tags (ASCII). */
function trimAsciiUpper(b) {
    let start = 0;
    let end = b.length;
    const isWs = (c) => c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0x0b || c === 0x0c;
    while (start < end && isWs(b[start]))
        start += 1;
    while (end > start && isWs(b[end - 1]))
        end -= 1;
    const out = b.slice(start, end);
    for (let i = 0; i < out.length; i++) {
        const c = out[i];
        if (c >= 0x61 && c <= 0x7a)
            out[i] = c - 32; // a-z → A-Z
    }
    return out;
}
// ---------------------------------------------------------------------------
// Recover pipeline
// ---------------------------------------------------------------------------
/** PORT: `str(tag[1]).strip()` version detection over header tags. */
function tagCodeValue(tag) {
    if (tag instanceof DXFTag) {
        return [tag.code, tag.value];
    }
    return [tag[0], tag[1]];
}
export function _detectDxfVersion(header) {
    let nextIsDxfVersion = false;
    for (const tag of header) {
        const [code, value] = tagCodeValue(tag);
        if (nextIsDxfVersion) {
            const dxfversion = String(value).trim();
            if (/^AC[0-9]{4}$/.test(dxfversion)) {
                return dxfversion;
            }
            else {
                break;
            }
        }
        if (code === 9 && value === "$ACADVER") {
            nextIsDxfVersion = true;
        }
    }
    return DXF12;
}
function _isRootdict(entity) {
    if (!entity[0].isEqual([0, "DICTIONARY"])) {
        return false;
    }
    // The entry "ACAD_GROUP" in the rootdict is absolutely necessary!
    return entity.some((tag) => tag.isEqual([3, "ACAD_GROUP"]));
}
function _findRootdict(objects) {
    for (let index = 0; index < objects.length; index++) {
        if (_isRootdict(objects[index])) {
            return [index, objects[index]];
        }
    }
    return [0, new Tags()];
}
/** Loose coupled recovering tools. */
export class Recover {
    tagLoader;
    // A Drawing compatible dict of sections:
    sectionDict = new Map();
    // Error messages from low level processes:
    errors = [];
    fixes = [];
    // Detected DXF version:
    dxfversion = DXF12;
    constructor(loader) {
        // different tag loading strategies can be used:
        //  - bytesLoader(): expects a valid low level structure
        //  - syncedBytesLoader(): loads everything which looks like a tag and skips
        //    other content (dangerous!)
        this.tagLoader = loader ?? bytesLoader;
    }
    /** Execute the recover process. */
    static run(stream, loader, errors = "surrogateescape") {
        const recoverTool = new Recover(loader);
        const tags = recoverTool.loadTags(stream, errors);
        const sections = recoverTool.rebuildSections(tags);
        recoverTool.loadSectionDict(sections);
        const tables = recoverTool.sectionDict.get("TABLES");
        if (tables) {
            recoverTool.sectionDict.set("TABLES", recoverTool.rebuildTables(tables));
        }
        if (recoverTool.dxfversion > "AC1009") {
            recoverTool.recoverRootdict();
            recoverTool.fixBrokenLayoutLinks();
        }
        const sectionDict = recoverTool.sectionDict;
        const isR12 = recoverTool.dxfversion <= "AC1009";
        for (const [name, entities] of sectionDict) {
            if (name === "TABLES" ||
                name === "BLOCKS" ||
                name === "OBJECTS" ||
                name === "ENTITIES") {
                sectionDict.set(name, [
                    ...recoverTool.checkEntities(entities, isR12),
                ]);
            }
        }
        return recoverTool;
    }
    loadTags(stream, errors) {
        return safeTagLoader(stream, this.tagLoader, this.errors, errors);
    }
    /**
     * Collect tags between SECTION and ENDSEC or next SECTION tag as list of
     * `DXFTag` objects, collect tags outside of sections as an extra section.
     *
     * Returns list of sections as list of `DXFTag` objects, the last section
     * contains orphaned tags found outside of sections.
     */
    rebuildSections(tags) {
        const orphans = [];
        const sections = [];
        let collector = [];
        let insideSection = false;
        // Invalid placed DXF entities are removed in the audit process!
        const closeSection = () => {
            // ENDSEC tag is not collected
            if (insideSection) {
                sections.push(collector);
            }
            else {
                // missing SECTION: ignore this tag, it is even not an orphan
                this.fixes.push([
                    AuditError.MISSING_SECTION_TAG,
                    "DXF structure error: missing SECTION tag.",
                ]);
            }
            collector = [];
            insideSection = false;
        };
        const openSection = (tag) => {
            if (insideSection) {
                // missing ENDSEC
                this.fixes.push([
                    AuditError.MISSING_ENDSEC_TAG,
                    "DXF structure error: missing ENDSEC tag.",
                ]);
                closeSection();
            }
            collector.push(tag);
            insideSection = true;
        };
        const collect = (tag) => {
            if (insideSection) {
                collector.push(tag);
            }
            else {
                this.fixes.push([
                    AuditError.FOUND_TAG_OUTSIDE_SECTION,
                    `DXF structure error: found tag outside section: ` +
                        `(${tag.code}, ${String(tag.value)})`,
                ]);
                orphans.push(tag);
            }
        };
        for (const tag of tags) {
            const code = tag.code;
            const value = tag.value;
            if (code === 0) {
                if (value === "SECTION") {
                    openSection(tag);
                }
                else if (value === "ENDSEC") {
                    closeSection();
                }
                else if (value === "EOF") {
                    if (insideSection) {
                        this.fixes.push([
                            AuditError.MISSING_ENDSEC_TAG,
                            "DXF structure error: missing ENDSEC tag.",
                        ]);
                        closeSection();
                    }
                }
                else {
                    collect(tag);
                }
            }
            else {
                collect(tag);
            }
        }
        sections.push(orphans);
        return sections;
    }
    /** Merge sections of same type. */
    loadSectionDict(sections) {
        // PORT: upstream builds a LOCAL `section_dict` of merged sections, then
        // `_build_section_dict` groups the managed ones into `self.section_dict`.
        const localDict = new Map();
        const addSection = (name, tags) => {
            const existing = localDict.get(name);
            if (existing) {
                existing.push(...tags.slice(2));
            }
            else {
                localDict.set(name, tags);
            }
        };
        const removeUnsupportedSections = () => {
            for (const name of ["CLASSES", "OBJECTS", "ACDSDATA"]) {
                if (localDict.has(name)) {
                    localDict.delete(name);
                    this.fixes.push([
                        AuditError.REMOVED_UNSUPPORTED_SECTION,
                        `Removed unsupported ${name} section for DXF R12.`,
                    ]);
                }
            }
        };
        // Last section could be orphaned tags:
        let orphans = sections.pop() ?? [];
        if (orphans.length && orphans[0].isEqual([0, "SECTION"])) {
            // The last section contains not the orphaned tags:
            sections.push(orphans);
            orphans = [];
        }
        for (const section of sections) {
            const code = section[1].code;
            const name = section[1].value;
            if (code === 2) {
                addSection(name, section);
            }
            else {
                // invalid section name tag e.g. (2, "HEADER")
                this.fixes.push([
                    AuditError.MISSING_SECTION_NAME_TAG,
                    "DXF structure error: missing section name tag, ignore section.",
                ]);
            }
        }
        let header = localDict.get("HEADER");
        if (header === undefined) {
            header = [new DXFTag(0, "SECTION"), new DXFTag(2, "HEADER")];
            localDict.set("HEADER", header);
        }
        this.rescueOrphanedHeaderVars(header, orphans);
        this.dxfversion = _detectDxfVersion(header);
        if (this.dxfversion <= DXF12) {
            removeUnsupportedSections();
        }
        // PORT: `_build_section_dict` — group managed sections by code 0.
        for (const [name, section] of localDict) {
            if (MANAGED_SECTIONS.has(name)) {
                this.sectionDict.set(name, [...groupTags(section, 0)]);
            }
        }
    }
    /** Rebuild TABLES section. */
    rebuildTables(tables) {
        // Note: the recover module does not report invalid placed table entries, it
        // just recovers them. The "normal" loading process ignores these misplaced
        // table entries and logs a warning.
        const heads = new Map();
        const content = new Map();
        const validTables = new Set(TABLE_NAMES_ACAD_ORDER);
        for (const entry of tables) {
            const name = String(entry[0].value).toUpperCase();
            if (name === "TABLE") {
                let tableName;
                try {
                    tableName = String(entry[1].value).toUpperCase();
                }
                catch {
                    tableName = undefined;
                }
                if (tableName !== undefined) {
                    heads.set(tableName, entry);
                }
            }
            else if (validTables.has(name)) {
                const list = content.get(name) ?? [];
                list.push(entry);
                content.set(name, list);
            }
        }
        const result = [
            new Tags([new DXFTag(0, "SECTION"), new DXFTag(2, "TABLES")]),
        ];
        const appendTable = (name) => {
            if (!content.has(name)) {
                return;
            }
            const head = heads.get(name);
            if (head) {
                result.push(head);
            }
            else {
                // The new table head gets a valid handle from Auditor.
                result.push(new Tags([new DXFTag(0, "TABLE"), new DXFTag(2, name)]));
            }
            result.push(...content.get(name));
            result.push(new Tags([new DXFTag(0, "ENDTAB")]));
        };
        const names = [...TABLE_NAMES_ACAD_ORDER];
        if (this.dxfversion <= DXF12) {
            // Ignore BLOCK_RECORD table
            const idx = names.indexOf("BLOCK_RECORD");
            if (idx !== -1)
                names.splice(idx, 1);
            if (content.has("BLOCK_RECORD")) {
                this.fixes.push([
                    AuditError.REMOVED_UNSUPPORTED_TABLE,
                    `Removed unsupported BLOCK_RECORD table for DXF R12.`,
                ]);
            }
        }
        for (const name of names) {
            appendTable(name);
        }
        return result;
    }
    rescueOrphanedHeaderVars(header, orphans) {
        let varName = null;
        for (const tag of orphans) {
            const code = tag.code;
            if (code === 9) {
                varName = tag;
            }
            else if (varName !== null) {
                header.push(varName);
                header.push(tag);
                varName = null;
            }
        }
    }
    *checkEntities(entities, isR12) {
        const subclassMarkers = [100];
        for (const entity of entities) {
            const dxftype = entity[0].value;
            if (EXCLUDE_STRUCTURE_CHECK.has(dxftype)) {
                yield entity;
            }
            else {
                // raises DXFStructureError() for invalid entities
                const tags = new Tags(entityStructureValidator(entity));
                if (isR12) {
                    // subclass markers (100, ...) in DXF R12 files confuse the ezdxf
                    // parser #1106
                    tags.removeTags(subclassMarkers);
                }
                yield tags;
            }
        }
    }
    recoverRootdict() {
        const objects = this.sectionDict.get("OBJECTS");
        if (!objects || objects.length < 2) {
            return; // empty OBJECTS section
        }
        // index 0 is [DXFTag(0, 'SECTION'), DXFTag(2, 'OBJECTS')], this is a
        // requirement to be stored in the sectionDict!
        if (_isRootdict(objects[1])) {
            return; // everything is fine
        }
        const [index, rootdict] = _findRootdict(objects);
        if (index) {
            // make rootdict the first entity in OBJECTS section
            objects[index] = objects[1];
            objects[1] = rootdict;
            let handle;
            try {
                handle = rootdict.getHandle();
            }
            catch (e) {
                if (e instanceof DXFValueError) {
                    handle = "None";
                }
                else {
                    throw e;
                }
            }
            this.fixes.push([
                AuditError.MISPLACED_ROOT_DICT,
                `Recovered misplaced root DICTIONARY(#${handle}).`,
            ]);
        }
    }
    /**
     * Fixes broken links (block_record_handle) between LAYOUT and BLOCK_RECORD
     * entities. See issue #997 for more information.
     */
    fixBrokenLayoutLinks() {
        // PORT: upstream body is `pass`.
    }
}
// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
function loadAndAuditDocument(recoverTool) {
    const doc = new Drawing();
    doc._loadSectionDict(recoverTool.sectionDict);
    const auditor = new Auditor(doc);
    for (const [code, msg] of recoverTool.errors) {
        auditor.addError(code, msg);
    }
    for (const [code, msg] of recoverTool.fixes) {
        auditor.fixedError(code, msg);
    }
    auditor.run();
    return [doc, auditor];
}
/**
 * Read a DXF document from binary DXF data, similar to `readBinary`, but detect
 * the text encoding automatically and repair as many flaws as possible, then run
 * the required audit process afterwards; returns the DXF document and the
 * `Auditor`.
 *
 * @param data binary DXF data (a `Uint8Array`)
 * @param errors decoding error handler ("surrogateescape" | "ignore" | "strict")
 *
 * @throws DXFStructureError for invalid or corrupted DXF structures
 */
export function read(data, errors = "surrogateescape") {
    const recoverTool = Recover.run(data, undefined, errors);
    return loadAndAuditDocument(recoverTool);
}
/**
 * PORT: `readfile(filename)` — the browser has no filesystem. Read the file
 * bytes yourself and pass the `Uint8Array` to `read`.
 */
export function readfile() {
    throw new Error("PORT: no filesystem in the browser; use read(bytes)");
}
/**
 * Read a DXF document using the brute-force `syncedBytesLoader`, which tries to
 * recover the tag stream if invalid tags occur. Intended to load corrupted DXF
 * files for exploration only; data loss is very likely.
 *
 * @throws DXFStructureError for invalid or corrupted DXF structures
 */
export function explore(data, errors = "ignore") {
    const recoverTool = Recover.run(data, syncedBytesLoader, errors);
    return loadAndAuditDocument(recoverTool);
}
