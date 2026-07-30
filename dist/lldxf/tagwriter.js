// Copyright (c) 2018-2026, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/tagwriter.py — DXF tag writers. See CONVENTIONS.md.
//
// Provides the low-level tag writers used for DXF export:
//   - AbstractTagWriter: abstract base (abc.ABC) with the low-level interface.
//   - TagWriter: writes DXF tags into a text stream.
//   - BinaryTagWriter: writes binary-encoded DXF tags into a binary stream.
//   - TagCollector: collects DXFTag() entities for testing.
//   - JSONTagWriter: writes DXF tags in JSON format into a text stream.
import { TAG_STRING_FORMAT, castTagValue, DXFVertex, BYTES, INT16, INT32, INT64, DOUBLE, BINARY_DATA, DXFTag, } from "./types.js";
import { Tags } from "./tags.js";
import { LATEST_DXF_VERSION } from "./const.js";
const CRLF = "\r\n";
/**
 * PORT: an `io.StringIO`-equivalent for the write side — collects written
 * fragments and returns the full text via {@link getValue}. Mirrors how the
 * upstream tests build a `StringIO`, pass it to a `TagWriter`, and assert on
 * `stream.getvalue()`.
 */
export class StringWriter {
    buffer = [];
    write(s) {
        this.buffer.push(s);
    }
    /** PORT: `io.StringIO.getvalue()`. */
    getValue() {
        return this.buffer.join("");
    }
}
/**
 * PORT: an `io.BytesIO`-equivalent for the binary write side — collects written
 * chunks and returns the concatenation via {@link getValue}.
 */
export class BytesWriter {
    chunks = [];
    size = 0;
    write(data) {
        this.chunks.push(data);
        this.size += data.length;
    }
    /** PORT: `io.BytesIO.getvalue()`. */
    getValue() {
        const out = new Uint8Array(this.size);
        let offset = 0;
        for (const chunk of this.chunks) {
            out.set(chunk, offset);
            offset += chunk.length;
        }
        return out;
    }
}
// --- local helpers (PORT: TODO dedupe) --------------------------------------
// PORT: TODO dedupe — `take2` lives in ezdxf.tools (another agent owns tools);
// defined locally until that module is ported.
const SENTINEL = Symbol("sentinel");
function* take2(iterable) {
    let store = SENTINEL;
    for (const item of iterable) {
        if (store === SENTINEL) {
            store = item;
        }
        else {
            yield [store, item];
            store = SENTINEL;
        }
    }
}
// PORT: TODO dedupe — `pad3`/`pyStr`/`pyFloatStr` live unexported in types.ts.
/** PORT: `"%3d" % code` — right-justify to width 3 (sign counts toward width). */
function pad3(code) {
    return String(code).padStart(3, " ");
}
/**
 * PORT: Python `str(value)` as used by `%s` in `TAG_STRING_FORMAT`.
 * JS numbers carry no int/float distinction, so an integral value renders
 * without the trailing ".0" that CPython's `str(float)` would add. The tested
 * `DXFVertex.dxfstr()` path (types.ts) is unaffected; this only surfaces for
 * direct `writeTag2`/`writeVertex` calls with float values.
 */
function pyStrValue(value) {
    if (typeof value === "string")
        return value;
    return String(value);
}
/**
 * PORT: Python `str(float)` — integral floats render with a trailing ".0".
 * Used where the value is known to be a float (vertex components).
 */
function floatStr(x) {
    if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
        return `${x}.0`;
    }
    return String(x);
}
/** PORT: `TAG_STRING_FORMAT % (code, value)` — see {@link TAG_STRING_FORMAT}. */
function tagString(code, value) {
    void TAG_STRING_FORMAT; // keep the imported format constant referenced
    return `${pad3(code)}\n${pyStrValue(value)}\n`;
}
// --- binary packing helpers --------------------------------------------------
function packUintLE(value, length) {
    const buf = new Uint8Array(length);
    const dv = new DataView(buf.buffer);
    if (length === 1)
        dv.setUint8(0, value & 0xff);
    else if (length === 2)
        dv.setUint16(0, value & 0xffff, true);
    else
        throw new Error(`unsupported unsigned length ${length}`);
    return buf;
}
function packUint8(value) {
    return new Uint8Array([value & 0xff]);
}
function packInt16LE(value) {
    const buf = new Uint8Array(2);
    new DataView(buf.buffer).setInt16(0, value, true);
    return buf;
}
function packInt32LE(value) {
    const buf = new Uint8Array(4);
    new DataView(buf.buffer).setInt32(0, value, true);
    return buf;
}
function packInt64LE(value) {
    const buf = new Uint8Array(8);
    new DataView(buf.buffer).setBigInt64(0, BigInt(value), true);
    return buf;
}
function packDoubleLE(value) {
    const buf = new Uint8Array(8);
    new DataView(buf.buffer).setFloat64(0, value, true);
    return buf;
}
/** PORT: `int(value)` truncation toward zero, used before binary packing. */
function pyInt(value) {
    return Math.trunc(Number(value));
}
// -----------------------------------------------------------------------------
/**
 * Abstract base for all tag writers (`abc.ABC`).
 *
 * The class attributes are options for functions using an inherited class for
 * DXF export.
 */
export class AbstractTagWriter {
    dxfversion = LATEST_DXF_VERSION;
    writeHandles = true;
    // Force writing optional values if equal to default value when True.
    // True is only used for testing scenarios!
    forceOptional = false;
    // End of low level interface
    // Tag export based on low level tag export:
    writeTags(tags) {
        for (const tag of tags) {
            this.writeTag(tag);
        }
    }
    writeVertex(code, vertex) {
        let index = 0;
        for (const value of vertex) {
            this.writeTag2(code + index * 10, value);
            index += 1;
        }
    }
}
/** Writes DXF tags into a text stream. */
export class TagWriter extends AbstractTagWriter {
    _stream;
    constructor(stream, dxfversion = LATEST_DXF_VERSION, writeHandles = true) {
        super();
        this._stream = stream;
        this.dxfversion = dxfversion;
        this.writeHandles = writeHandles;
        this.forceOptional = false;
    }
    // Start of low level interface:
    writeTag(tag) {
        this._stream.write(tag.dxfstr());
    }
    writeTag2(code, value) {
        this._stream.write(tagString(code, value));
    }
    writeStr(s) {
        this._stream.write(s);
    }
    // End of low level interface
    /** Optimized vertex export. */
    writeVertex(code, vertex) {
        let index = 0;
        for (const value of vertex) {
            // PORT: vertex components are floats; render with trailing ".0" like
            // CPython's `str(float)` in `TAG_STRING_FORMAT % (...)`.
            this._stream.write(`${pad3(code + index * 10)}\n${floatStr(value)}\n`);
            index += 1;
        }
    }
}
/**
 * Write binary encoded DXF tags into a binary stream.
 *
 * .. warning::
 *
 *     DXF files containing ``ACSH_SWEEP_CLASS`` entities and saved as Binary
 *     DXF by `ezdxf` can not be opened with AutoCAD, this is maybe also true
 *     for other 3rd party entities. BricsCAD opens this binary DXF files
 *     without complaining, but saves the ``ACSH_SWEEP_CLASS`` entities as
 *     ``ACAD_PROXY_OBJECT`` when writing back, so error analyzing is not
 *     possible without the full version of AutoCAD.
 */
export class BinaryTagWriter extends AbstractTagWriter {
    _stream;
    _encoding;
    _r12;
    constructor(stream, dxfversion = LATEST_DXF_VERSION, writeHandles = true, encoding = "utf8") {
        super();
        this._stream = stream;
        this.dxfversion = dxfversion;
        this.writeHandles = writeHandles;
        this._encoding = encoding; // output encoding
        this._r12 = this.dxfversion <= "AC1009";
    }
    writeSignature() {
        this._stream.write(new TextEncoder().encode("AutoCAD Binary DXF\r\n\x1a\x00"));
    }
    // Start of low level interface:
    writeTag(tag) {
        if (tag instanceof DXFVertex) {
            for (const t of tag.dxftags()) {
                this.writeTag2(t.code, t.value);
            }
        }
        else {
            this.writeTag2(tag.code, tag.value);
        }
    }
    writeStr(s) {
        const data = s.split("\n");
        for (const [code, value] of take2(data)) {
            this.writeTag2(Number.parseInt(code, 10), value);
        }
    }
    writeTag2(code, value) {
        // Binary DXF files do not support comments!
        if (code === 999) {
            throw new Error("AssertionError: code != 999");
        }
        if (BINARY_DATA.has(code)) {
            this._writeBinaryChunks(code, value);
            return;
        }
        const stream = this._stream;
        // write group code
        if (this._r12) {
            // Special group code handling if DXF R12 and older
            if (code >= 1000) {
                // extended data
                stream.write(packUint8(0xff));
                // always 2-byte group code for extended data
                stream.write(packUintLE(code, 2));
            }
            else {
                stream.write(packUintLE(code, 1));
            }
        }
        else {
            // for R2000+ do not need a leading 0xff in front of extended data
            stream.write(packUintLE(code, 2));
        }
        // write tag content
        if (BYTES.has(code)) {
            stream.write(packUint8(pyInt(value)));
        }
        else if (INT16.has(code)) {
            stream.write(packInt16LE(pyInt(value)));
        }
        else if (INT32.has(code)) {
            stream.write(packInt32LE(pyInt(value)));
        }
        else if (INT64.has(code)) {
            stream.write(packInt64LE(pyInt(value)));
        }
        else if (DOUBLE.has(code)) {
            stream.write(packDoubleLE(Number(value)));
        }
        else {
            // write zero terminated string
            stream.write(this._encodeString(String(value)));
            stream.write(packUint8(0x00));
        }
    }
    // End of low level interface
    /**
     * PORT: `str(value).encode(self._encoding, errors="dxfreplace")`. Only utf-8
     * is supported; legacy codepages plus the custom "dxfreplace" error handler
     * are deferred per CONVENTIONS.md.
     */
    _encodeString(value) {
        const enc = this._encoding.toLowerCase();
        if (enc === "utf8" || enc === "utf-8") {
            return new TextEncoder().encode(value);
        }
        throw new Error(`NotImplementedError: output encoding '${this._encoding}' not supported ` +
            "(legacy codepages + 'dxfreplace' error handler are TODO)");
    }
    _writeBinaryChunks(code, data) {
        // Split binary data into small chunks, 127 bytes is the
        // regular size of binary data in ASCII DXF files.
        const CHUNK_SIZE = 127;
        let index = 0;
        const size = data.length;
        const stream = this._stream;
        while (index < size) {
            // write group code
            if (this._r12 && code >= 1000) {
                // extended data, just 1004?
                stream.write(packUint8(0xff)); // extended data marker
            }
            // binary data does not exist in regular R12 entities,
            // only 2-byte group codes required
            stream.write(packUintLE(code, 2));
            // write max CHUNK_SIZE bytes of binary data in one tag
            const chunk = data.slice(index, index + CHUNK_SIZE);
            // write actual chunk size
            stream.write(packUint8(chunk.length));
            stream.write(chunk);
            index += CHUNK_SIZE;
        }
    }
}
/** Collect DXF tags as DXFTag() entities for testing. */
export class TagCollector extends AbstractTagWriter {
    tags = [];
    constructor(dxfversion = LATEST_DXF_VERSION, writeHandles = true, optional = true) {
        super();
        this.tags = [];
        this.dxfversion = dxfversion;
        this.writeHandles = writeHandles;
        this.forceOptional = optional;
    }
    // Start of low level interface:
    writeTag(tag) {
        // PORT: `hasattr(tag, "dxftags")` — only DXFVertex defines `dxftags`.
        if (typeof tag.dxftags === "function") {
            this.tags.push(...tag.dxftags());
        }
        else {
            this.tags.push(tag);
        }
    }
    writeTag2(code, value) {
        this.tags.push(new DXFTag(code, castTagValue(pyInt(code), value)));
    }
    writeStr(s) {
        this.writeTags(Tags.fromText(s));
    }
    // End of low level interface
    hasAllTags(other) {
        return other.tags.every((tag) => this.tags.some((t) => t.isEqual(tag)));
    }
    reset() {
        this.tags = [];
    }
}
export function basicTagsFromText(text) {
    // Returns all tags from `text` as basic DXFTags(). All complex tags are
    // resolved into basic (code, value) tags (e.g. DXFVertex(10, (1, 2, 3)) ->
    // DXFTag(10, 1), DXFTag(20, 2), DXFTag(30, 3).
    const collector = new TagCollector();
    collector.writeTags(Tags.fromText(text));
    return collector.tags;
}
/**
 * Writes DXF tags in JSON format into a text stream.
 *
 * The `compact` format is a list of ``[group-code, value]`` pairs where each
 * pair is a DXF tag. The group-code has to be an integer and the value has to
 * be a string, integer, float or list of floats for vertices.
 *
 * The `verbose` format (`compact` is ``false``) is a list of
 * ``[group-code, value]`` pairs where each pair is a 1:1 representation of a DXF
 * tag. The group-code has to be an integer and the value has to be a string.
 */
export class JSONTagWriter extends AbstractTagWriter {
    static JSON_HEADER = "[\n";
    static JSON_STRING = '[{0}, "{1}"],\n';
    static JSON_NUMBER = "[{0}, {1}],\n";
    static VERTEX_TAG_FORMAT = "[{0}, {1}],\n";
    _stream;
    compact;
    constructor(stream, dxfversion = LATEST_DXF_VERSION, writeHandles = true, compact = true) {
        super();
        this._stream = stream;
        this.dxfversion = String(dxfversion);
        this.writeHandles = Boolean(writeHandles);
        this.forceOptional = false;
        this.compact = Boolean(compact);
        this._stream.write(JSONTagWriter.JSON_HEADER);
    }
    writeTag(tag) {
        if (tag instanceof DXFVertex) {
            if (this.compact) {
                const vertex = [...tag.dxftags()]
                    .map((t) => floatStr(t.value))
                    .join(",");
                this._stream.write(JSONTagWriter.VERTEX_TAG_FORMAT.replace("{0}", String(tag.code)).replace("{1}", `[${vertex}]`));
            }
            else {
                for (const t of tag.dxftags()) {
                    this.writeTag2(t.code, t.value);
                }
            }
        }
        else {
            this.writeTag2(tag.code, tag.value);
        }
    }
    writeTag2(code, value) {
        if (code === 0 && value === "EOF") {
            this._stream.write('[0, "EOF"]\n]\n'); // no trailing comma!
            return;
        }
        // PORT: `isinstance(value, (float, int))`. Python bool is a subtype of int;
        // JS booleans are excluded here (group values are strings or numbers).
        if (this.compact && typeof value === "number") {
            this._stream.write(JSONTagWriter.JSON_NUMBER.replace("{0}", String(code)).replace("{1}", pyStrValue(value)));
            return;
        }
        this._stream.write(JSONTagWriter.JSON_STRING.replace("{0}", String(code)).replace("{1}", pyStrValue(value)));
    }
    writeStr(s) {
        this.writeTags(Tags.fromText(s));
    }
}
// PORT: `CRLF` (b"\r\n") is defined upstream but unused within this module;
// retained for reference.
void CRLF;
