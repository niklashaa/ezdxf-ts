export type Bytes = Uint8Array;
/** Returns multiple hex strings `data` as bytes. */
export declare function hexStringsToBytes(data: Iterable<string>): Uint8Array;
/** Returns `data` bytes as plain (upper-case) hex string. */
export declare function bytesToHexstr(data: Uint8Array): string;
export declare class EndOfBufferError extends Error {
    constructor(message?: string);
}
/**
 * Process little endian binary data organized as bytes, data is padded to 4 byte
 * boundaries by default.
 */
export declare class ByteStream {
    readonly buffer: Uint8Array;
    private readonly view;
    index: number;
    private readonly _align;
    constructor(buffer: Bytes, align?: number);
    get hasData(): boolean;
    align(index: number): number;
    /**
     * Read data defined by a struct format string. Insert little endian format
     * character '<' as first character, if machine has native big endian byte
     * order.
     */
    readStruct(fmt: string): Array<number | bigint>;
    readFloat(): number;
    readLong(): number;
    readSignedLong(): number;
    readVertex(): number[];
    /**
     * PS: Padded String. A string terminated with a zero byte. The file's text
     * encoding (code page) is used to encode/decode the bytes into a string.
     */
    readPaddedString(encoding?: string): string;
    /**
     * PUS: Padded Unicode String. Bytes are encoded using Unicode encoding, as
     * byte pairs, terminated by 2 zero bytes.
     */
    readPaddedUnicodeString(): string;
}
/** Process little endian binary data organized as a bit stream. */
export declare class BitStream {
    readonly buffer: Uint8Array;
    bitIndex: number;
    dxfversion: string;
    encoding: string;
    constructor(buffer: Bytes, dxfversion?: string, encoding?: string);
    get hasData(): boolean;
    /** Align to byte border. */
    align(count: number): void;
    /** Skip `count` bits. */
    skip(count: number): void;
    /** Read one bit from buffer. */
    readBit(): number;
    /** Read `count` bits from buffer. */
    readBits(count: number): number;
    /** Read an unsigned byte (8 bit) from buffer. */
    readUnsignedByte(): number;
    /** Read a signed byte (8 bit) from buffer. */
    readSignedByte(): number;
    readAlignedBytes(count: number): Uint8Array;
    /** Read an unsigned short (16 bit) from buffer. */
    readUnsignedShort(): number;
    /** Read a signed short (16 bit) from buffer. */
    readSignedShort(): number;
    /** Read an unsigned long (32 bit) from buffer. */
    readUnsignedLong(): number;
    /** Read a signed long (32 bit) from buffer. */
    readSignedLong(): number;
    readFloat(): number;
    read3Bits(): number;
    readBitShort(): number;
    readBitShort(count: number): number[];
    readBitLong(): number;
    readBitLong(count: number): number[];
    readBitLongLong(): number;
    readRawDouble(): number;
    readRawDouble(count: number): number[];
    readBitDouble(): number;
    readBitDouble(count: number): number[];
    readBitDoubleDefault(): number;
    readBitDoubleDefault(count: number): number[];
    readBitDoubleDefault(count: number, defaultValue: number): number[];
    /**
     * Modular characters store compressed integer values as a stream of bytes,
     * terminating when the high bit (8) of the byte is 0. Negative numbers are
     * indicated by bit 7 set in the last byte.
     */
    readSignedModularChars(): number;
    /**
     * Modular characters store compressed integer values as a stream of bytes,
     * terminating when the high bit (8) of the byte is 0.
     */
    readUnsignedModularChars(): number;
    /**
     * Modular shorts store compressed unsigned integer values. Only 1 or 2 shorts
     * in practical usage (1GB); if the high bit (16) of the first short is set
     * another short follows.
     */
    readModularShorts(): number;
    readBitExtrusion(): number[];
    readBitThickness(dxfversion?: string): number;
    readCmColor(): number;
    readText(): string;
    readTextUnicode(): string;
    readTextVariable(): string;
    /** Returns tuple (rgb, color_name, book_name). */
    readCmColorCms(): [number, string, string];
    /**
     * Returns color index as int or tuple (rgb, color_handle, transparency_type,
     * transparency).
     */
    readCmColorEnc(): number | [number | null, number | null, number | null, number | null];
    readObjectType(): number;
    /** Returns handle as integer value. */
    readHandle(reference?: number): number;
    /** Returns handle as hex string. */
    readHexHandle(reference?: number): string;
    /** Read data from bit stream by data codes defined in the ODA reference. */
    readCode(code: string): number | number[] | string;
}
