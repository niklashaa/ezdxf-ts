// Port of upstream/src/ezdxf/tools/binarydata.py
// Copyright (c) 2014-2022, Manfred Moitzi
// License: MIT License
//
// PORT: Python `struct` (little/big endian) maps to `DataView`; `array("B")` and
// `bytes`/`bytearray`/`memoryview` map to `Uint8Array`. `read_handle` builds a
// 64-bit value via `getBigUint64` and returns a JS `number` (potential precision
// loss above 2^53 — untested code path, kept faithful to upstream arithmetic).
/** Parse a hex string into bytes (like `binascii.unhexlify`). */
function unhexlify(hexstr) {
    const len = hexstr.length;
    if (len % 2 !== 0) {
        throw new Error("Odd-length string");
    }
    const out = new Uint8Array(len / 2);
    for (let i = 0; i < out.length; i++) {
        const byte = Number.parseInt(hexstr.substr(i * 2, 2), 16);
        if (Number.isNaN(byte)) {
            throw new Error("Non-hexadecimal digit found");
        }
        out[i] = byte;
    }
    return out;
}
/** Returns multiple hex strings `data` as bytes. */
export function hexStringsToBytes(data) {
    const chunks = [];
    let total = 0;
    for (const hexstr of data) {
        const bytes = unhexlify(hexstr);
        chunks.push(bytes);
        total += bytes.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.length;
    }
    return out;
}
/** Returns `data` bytes as plain (upper-case) hex string. */
export function bytesToHexstr(data) {
    let s = "";
    for (const b of data) {
        s += b.toString(16).padStart(2, "0");
    }
    return s.toUpperCase();
}
export class EndOfBufferError extends Error {
    constructor(message) {
        super(message);
        this.name = "EndOfBufferError";
    }
}
const STRUCT_CODES = {
    b: { size: 1, read: (v, o) => v.getInt8(o) },
    B: { size: 1, read: (v, o) => v.getUint8(o) },
    h: { size: 2, read: (v, o, le) => v.getInt16(o, le) },
    H: { size: 2, read: (v, o, le) => v.getUint16(o, le) },
    i: { size: 4, read: (v, o, le) => v.getInt32(o, le) },
    I: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
    l: { size: 4, read: (v, o, le) => v.getInt32(o, le) },
    L: { size: 4, read: (v, o, le) => v.getUint32(o, le) },
    q: { size: 8, read: (v, o, le) => v.getBigInt64(o, le) },
    Q: { size: 8, read: (v, o, le) => v.getBigUint64(o, le) },
    f: { size: 4, read: (v, o, le) => v.getFloat32(o, le) },
    d: { size: 8, read: (v, o, le) => v.getFloat64(o, le) },
};
function parseStructFormat(fmt) {
    let little = true; // native assumed little endian
    let i = 0;
    const first = fmt[0];
    if (first === "<") {
        little = true;
        i = 1;
    }
    else if (first === ">" || first === "!") {
        little = false;
        i = 1;
    }
    else if (first === "=" || first === "@") {
        i = 1;
    }
    const fields = [];
    while (i < fmt.length) {
        const ch = fmt[i];
        if (ch >= "0" && ch <= "9") {
            let numStr = "";
            while (i < fmt.length && fmt[i] >= "0" && fmt[i] <= "9") {
                numStr += fmt[i];
                i++;
            }
            const count = Number.parseInt(numStr, 10);
            const code = fmt[i];
            const field = STRUCT_CODES[code];
            if (!field)
                throw new Error(`Unsupported struct format code: ${code}`);
            for (let k = 0; k < count; k++)
                fields.push(field);
            i++;
        }
        else {
            const field = STRUCT_CODES[ch];
            if (!field)
                throw new Error(`Unsupported struct format code: ${ch}`);
            fields.push(field);
            i++;
        }
    }
    return { little, fields };
}
function structCalcsize(fmt) {
    const { fields } = parseStructFormat(fmt);
    return fields.reduce((sum, f) => sum + f.size, 0);
}
function structUnpackFrom(fmt, view, offset) {
    const { little, fields } = parseStructFormat(fmt);
    const result = [];
    let pos = offset;
    for (const field of fields) {
        result.push(field.read(view, pos, little));
        pos += field.size;
    }
    return result;
}
/**
 * Process little endian binary data organized as bytes, data is padded to 4 byte
 * boundaries by default.
 */
export class ByteStream {
    buffer;
    view;
    index;
    _align;
    // Created for Proxy Entity Graphic decoding
    constructor(buffer, align = 4) {
        this.buffer = buffer;
        this.view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        this.index = 0;
        this._align = align;
    }
    get hasData() {
        return this.index < this.buffer.length;
    }
    align(index) {
        const modulo = index % this._align;
        return modulo ? index + this._align - modulo : index;
    }
    /**
     * Read data defined by a struct format string. Insert little endian format
     * character '<' as first character, if machine has native big endian byte
     * order.
     */
    readStruct(fmt) {
        if (!this.hasData) {
            throw new EndOfBufferError("Unexpected end of buffer.");
        }
        const result = structUnpackFrom(fmt, this.view, this.index);
        this.index = this.align(this.index + structCalcsize(fmt));
        return result;
    }
    readFloat() {
        return this.readStruct("<d")[0];
    }
    readLong() {
        return this.readStruct("<L")[0];
    }
    readSignedLong() {
        return this.readStruct("<l")[0];
    }
    readVertex() {
        return this.readStruct("<3d");
    }
    /**
     * PS: Padded String. A string terminated with a zero byte. The file's text
     * encoding (code page) is used to encode/decode the bytes into a string.
     */
    readPaddedString(encoding = "utf-8") {
        const buffer = this.buffer;
        for (let endIndex = this.index; endIndex < buffer.length; endIndex++) {
            if (buffer[endIndex] === 0) {
                const startIndex = this.index;
                this.index = this.align(endIndex + 1);
                return new TextDecoder(normalizeEncoding(encoding)).decode(buffer.subarray(startIndex, endIndex));
            }
        }
        throw new EndOfBufferError("Unexpected end of buffer, did not detect terminating zero byte.");
    }
    /**
     * PUS: Padded Unicode String. Bytes are encoded using Unicode encoding, as
     * byte pairs, terminated by 2 zero bytes.
     */
    readPaddedUnicodeString() {
        const buffer = this.buffer;
        for (let endIndex = this.index; endIndex < buffer.length; endIndex += 2) {
            if (buffer[endIndex] === 0 && buffer[endIndex + 1] === 0) {
                const startIndex = this.index;
                this.index = this.align(endIndex + 2);
                return new TextDecoder("utf-16le").decode(buffer.subarray(startIndex, endIndex));
            }
        }
        throw new EndOfBufferError("Unexpected end of buffer, did not detect terminating zero bytes.");
    }
}
function normalizeEncoding(encoding) {
    // Python encoding aliases -> WHATWG/TextDecoder labels.
    const e = encoding.toLowerCase().replace(/_/g, "-");
    if (e === "utf-8" || e === "utf8")
        return "utf-8";
    if (e === "utf-16-le" || e === "utf-16le" || e === "utf16")
        return "utf-16le";
    if (e === "cp1252" || e === "windows-1252")
        return "windows-1252";
    return e;
}
/** Process little endian binary data organized as a bit stream. */
export class BitStream {
    buffer;
    bitIndex;
    dxfversion;
    encoding;
    // Created for Proxy Entity Graphic decoding and DWG bit stream decoding
    constructor(buffer, dxfversion = "AC1015", encoding = "cp1252") {
        this.buffer = buffer;
        this.bitIndex = 0;
        this.dxfversion = dxfversion;
        this.encoding = encoding;
    }
    get hasData() {
        return this.bitIndex >> 3 < this.buffer.length;
    }
    /** Align to byte border. */
    align(count) {
        let byteIndex = (this.bitIndex >> 3) + (this.bitIndex & 7 ? 1 : 0);
        const modulo = byteIndex % count;
        if (modulo) {
            byteIndex += count - modulo;
        }
        this.bitIndex = byteIndex << 3;
    }
    /** Skip `count` bits. */
    skip(count) {
        this.bitIndex += count;
    }
    /** Read one bit from buffer. */
    readBit() {
        const index = this.bitIndex;
        this.bitIndex += 1;
        const byte = this.buffer[index >> 3];
        if (byte === undefined) {
            throw new EndOfBufferError("Unexpected end of buffer.");
        }
        return byte & (0x80 >> (index & 7)) ? 1 : 0;
    }
    /** Read `count` bits from buffer. */
    readBits(count) {
        const index = this.bitIndex;
        const buffer = this.buffer;
        // index of next bit after reading `count` bits
        const nextBitIndex = index + count;
        if ((nextBitIndex - 1) >> 3 > buffer.length) {
            // not enough data to read all bits
            throw new EndOfBufferError("Unexpected end of buffer.");
        }
        this.bitIndex = nextBitIndex;
        let testBit = 0x80 >> (index & 7);
        let testByteIndex = index >> 3;
        let value = 0;
        let testByte = buffer[testByteIndex];
        while (count > 0) {
            value <<= 1;
            if (testByte & testBit) {
                value |= 1;
            }
            count -= 1;
            testBit >>= 1;
            if (!testBit && count) {
                testBit = 0x80;
                testByteIndex += 1;
                testByte = buffer[testByteIndex];
            }
        }
        return value;
    }
    /** Read an unsigned byte (8 bit) from buffer. */
    readUnsignedByte() {
        return this.readBits(8);
    }
    /** Read a signed byte (8 bit) from buffer. */
    readSignedByte() {
        const value = this.readBits(8);
        if (value & 0x80) {
            // 2's complement
            return -((~value & 0xff) + 1);
        }
        return value;
    }
    readAlignedBytes(count) {
        const buffer = this.buffer;
        const startIndex = this.bitIndex >> 3;
        const endIndex = startIndex + count;
        if (endIndex <= buffer.length) {
            this.bitIndex += count << 3;
            return buffer.subarray(startIndex, endIndex);
        }
        throw new EndOfBufferError("Unexpected end of buffer.");
    }
    /** Read an unsigned short (16 bit) from buffer. */
    readUnsignedShort() {
        let s1;
        let s2;
        if (this.bitIndex & 7) {
            s1 = this.readBits(8);
            s2 = this.readBits(8);
        }
        else {
            const aligned = this.readAlignedBytes(2);
            s1 = aligned[0];
            s2 = aligned[1];
        }
        return (s2 << 8) + s1;
    }
    /** Read a signed short (16 bit) from buffer. */
    readSignedShort() {
        const value = this.readUnsignedShort();
        if (value & 0x8000) {
            return -((~value & 0xffff) + 1);
        }
        return value;
    }
    /** Read an unsigned long (32 bit) from buffer. */
    readUnsignedLong() {
        let l1;
        let l2;
        let l3;
        let l4;
        if (this.bitIndex & 7) {
            l1 = this.readBits(8);
            l2 = this.readBits(8);
            l3 = this.readBits(8);
            l4 = this.readBits(8);
        }
        else {
            const aligned = this.readAlignedBytes(4);
            l1 = aligned[0];
            l2 = aligned[1];
            l3 = aligned[2];
            l4 = aligned[3];
        }
        return (l4 * 0x1000000 + (l3 << 16) + (l2 << 8) + l1) >>> 0;
    }
    /** Read a signed long (32 bit) from buffer. */
    readSignedLong() {
        const value = this.readUnsignedLong();
        if (value & 0x80000000) {
            return -((~value & 0xffffffff) + 1);
        }
        return value;
    }
    readFloat() {
        let data;
        if (this.bitIndex & 7) {
            data = new Uint8Array(8);
            for (let i = 0; i < 8; i++)
                data[i] = this.readBits(8);
        }
        else {
            data = this.readAlignedBytes(8);
        }
        const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
        return view.getFloat64(0, true);
    }
    read3Bits() {
        let bit = this.readBit();
        if (bit) {
            // 1
            bit = this.readBit();
            if (bit) {
                // 11
                bit = this.readBit();
                if (bit) {
                    return 7; // 111
                }
                return 6; // 110
            }
            return 2; // 10
        }
        return 0; // 0
    }
    readBitShort(count = 1) {
        const read = () => {
            const bits = this.readBits(2);
            if (bits === 0)
                return this.readSignedShort();
            if (bits === 1)
                return this.readUnsignedByte();
            if (bits === 2)
                return 0;
            return 256;
        };
        if (count === 1)
            return read();
        return Array.from({ length: count }, read);
    }
    readBitLong(count = 1) {
        const read = () => {
            const bits = this.readBits(2);
            if (bits === 0)
                return this.readSignedLong();
            if (bits === 1)
                return this.readUnsignedByte();
            if (bits === 2)
                return 0;
            return 256; // not used! ???
        };
        if (count === 1)
            return read();
        return Array.from({ length: count }, read);
    }
    // LibreDWG: https://github.com/LibreDWG/libredwg/blob/master/src/bits.c
    // Read 1 bitlonglong (compacted uint64_t) for REQUIREDVERSIONS, preview_size.
    readBitLongLong() {
        let value = 0;
        let shifting = 0;
        let length = this.readBits(3); // or read3Bits() ?
        while (length > 0) {
            value += this.readUnsignedByte() * 2 ** shifting;
            length -= 1;
            shifting += 8;
        }
        return value;
    }
    readRawDouble(count = 1) {
        if (count === 1)
            return this.readFloat();
        return Array.from({ length: count }, () => this.readFloat());
    }
    readBitDouble(count = 1) {
        const read = () => {
            const bits = this.readBits(2);
            if (bits === 0)
                return this.readFloat();
            if (bits === 1)
                return 1.0;
            if (bits === 2)
                return 0.0;
            return 0.0; // not used!
        };
        if (count === 1)
            return read();
        return Array.from({ length: count }, read);
    }
    readBitDoubleDefault(count = 1, defaultValue = 0.0) {
        const data = new Uint8Array(8);
        new DataView(data.buffer).setFloat64(0, defaultValue, true);
        const read = () => {
            const bits = this.readBits(2);
            if (bits === 0) {
                return defaultValue;
            }
            else if (bits === 1) {
                const _data = new Uint8Array(8);
                for (let i = 0; i < 4; i++)
                    _data[i] = this.readUnsignedByte();
                _data.set(data.subarray(4), 4);
                return new DataView(_data.buffer).getFloat64(0, true);
            }
            else if (bits === 2) {
                const _data = new Uint8Array(data);
                _data[4] = this.readUnsignedByte();
                _data[5] = this.readUnsignedByte();
                _data[0] = this.readUnsignedByte();
                _data[1] = this.readUnsignedByte();
                _data[2] = this.readUnsignedByte();
                _data[3] = this.readUnsignedByte();
                return new DataView(_data.buffer).getFloat64(0, true);
            }
            else {
                return this.readFloat();
            }
        };
        if (count === 1)
            return read();
        return Array.from({ length: count }, read);
    }
    /**
     * Modular characters store compressed integer values as a stream of bytes,
     * terminating when the high bit (8) of the byte is 0. Negative numbers are
     * indicated by bit 7 set in the last byte.
     */
    readSignedModularChars() {
        let shifting = 0;
        let value = 0;
        for (;;) {
            const char = this.readUnsignedByte();
            if (char & 0x80) {
                // bit 8 set = another char follows
                value |= (char & 0x7f) << shifting;
                shifting += 7;
            }
            else {
                // bit 8 clear = end of modular char; bit 7 set = negative number
                value |= (char & 0x3f) << shifting;
                return char & 0x40 ? -value : value;
            }
        }
    }
    /**
     * Modular characters store compressed integer values as a stream of bytes,
     * terminating when the high bit (8) of the byte is 0.
     */
    readUnsignedModularChars() {
        let shifting = 0;
        let value = 0;
        for (;;) {
            const char = this.readUnsignedByte();
            value |= (char & 0x7f) << shifting;
            shifting += 7;
            // bit 8 set = another char follows
            if (!(char & 0x80)) {
                return value;
            }
        }
    }
    /**
     * Modular shorts store compressed unsigned integer values. Only 1 or 2 shorts
     * in practical usage (1GB); if the high bit (16) of the first short is set
     * another short follows.
     */
    readModularShorts() {
        const short = this.readUnsignedShort();
        if (short & 0x8000) {
            return (this.readUnsignedShort() << 15) | (short & 0x7fff);
        }
        return short;
    }
    readBitExtrusion() {
        if (this.readBit()) {
            return [0.0, 0.0, 1.0];
        }
        return this.readBitDouble(3);
    }
    readBitThickness(dxfversion = "AC1015") {
        if (dxfversion >= "AC1015") {
            if (this.readBit()) {
                return 0.0;
            }
        }
        return this.readBitDouble();
    }
    readCmColor() {
        return this.readBitShort();
    }
    readText() {
        const length = this.readBitShort();
        const data = new Uint8Array(length);
        for (let i = 0; i < length; i++)
            data[i] = this.readUnsignedByte();
        return new TextDecoder(normalizeEncoding(this.encoding)).decode(data);
    }
    readTextUnicode() {
        const length = this.readBitShort();
        const data = new Uint8Array(length * 2);
        for (let i = 0; i < length * 2; i++)
            data[i] = this.readUnsignedByte();
        return new TextDecoder("utf-16le").decode(data);
    }
    readTextVariable() {
        if (this.dxfversion < "AC1018") {
            // R2004
            return this.readText();
        }
        return this.readTextUnicode();
    }
    /** Returns tuple (rgb, color_name, book_name). */
    readCmColorCms() {
        this.readBitShort(); // index always 0
        let colorName = "";
        let bookName = "";
        const rgb = this.readBitLong();
        const rc = this.readUnsignedByte();
        if (rc & 1) {
            colorName = this.readTextVariable();
        }
        if (rc & 2) {
            bookName = this.readTextVariable();
        }
        return [rgb, colorName, bookName];
    }
    /**
     * Returns color index as int or tuple (rgb, color_handle, transparency_type,
     * transparency).
     */
    readCmColorEnc() {
        const flagsAndIndex = this.readBitShort();
        const flags = flagsAndIndex >> 8;
        const index = flagsAndIndex & 0xff;
        if (flags) {
            let rgb = null;
            let colorHandle = null;
            let transparencyType = null;
            let transparency = null;
            if (flags & 0x80) {
                rgb = this.readBitShort() & 0x00ffffff;
            }
            if (flags & 0x40) {
                colorHandle = this.readHandle();
            }
            if (flags & 0x20) {
                const data = this.readBitLong();
                transparencyType = data >> 24;
                transparency = data & 0xff;
            }
            return [rgb, colorHandle, transparencyType, transparency];
        }
        return index;
    }
    readObjectType() {
        const bits = this.readBits(2);
        if (bits === 0)
            return this.readUnsignedByte();
        if (bits === 1)
            return this.readUnsignedByte() + 0x1f0;
        return this.readUnsignedShort();
    }
    /** Returns handle as integer value. */
    readHandle(reference = 0) {
        const code = this.readBits(4);
        const length = this.readBits(4);
        if (code === 6) {
            return reference + 1;
        }
        if (code === 8) {
            return reference - 1;
        }
        const data = new Uint8Array(8);
        for (let index = 0; index < length; index++) {
            data[index] = this.readUnsignedByte();
        }
        // PORT: `struct.unpack("<Q", data)[0]` -> BigInt, then narrowed to Number.
        const offset = new DataView(data.buffer).getBigUint64(0, true);
        if (code < 6) {
            return Number(offset);
        }
        if (code === 10) {
            return Number(BigInt(reference) + offset);
        }
        if (code === 12) {
            return Number(BigInt(reference) - offset);
        }
        return 0;
    }
    /** Returns handle as hex string. */
    readHexHandle(reference = 0) {
        return this.readHandle(reference).toString(16).toUpperCase();
    }
    /** Read data from bit stream by data codes defined in the ODA reference. */
    readCode(code) {
        switch (code) {
            case "B":
                return this.readBit();
            case "RC":
                return this.readUnsignedByte();
            case "RS":
                return this.readSignedShort();
            case "BS":
                return this.readBitShort();
            case "RL":
                return this.readSignedLong();
            case "BL":
                return this.readBitLong();
            case "RD":
                return this.readRawDouble();
            case "2RD":
                return this.readRawDouble(2);
            case "BD":
                return this.readBitDouble();
            case "2BD":
                return this.readBitDouble(2);
            case "3BD":
                return this.readBitDouble(3);
            case "T":
                return this.readText();
            case "TV":
                return this.readTextVariable();
            case "H":
                return this.readHexHandle();
            case "BLL":
                return this.readBitLongLong();
            case "CMC":
                return this.readCmColor();
        }
        throw new Error(`Unknown code: ${code}`);
    }
}
