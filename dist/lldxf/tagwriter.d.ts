import { DXFTag } from "./types.js";
/**
 * Minimal text output protocol — mirrors Python's `TextIO.write`. `TagWriter`,
 * `TagCollector` and `JSONTagWriter` only ever call `write(s)`.
 */
export interface TextWriter {
    write(s: string): void;
}
/** Minimal binary output protocol — mirrors Python's `BinaryIO.write`. */
export interface BinaryWriter {
    write(data: Uint8Array): void;
}
/**
 * PORT: an `io.StringIO`-equivalent for the write side — collects written
 * fragments and returns the full text via {@link getValue}. Mirrors how the
 * upstream tests build a `StringIO`, pass it to a `TagWriter`, and assert on
 * `stream.getvalue()`.
 */
export declare class StringWriter implements TextWriter {
    private readonly buffer;
    write(s: string): void;
    /** PORT: `io.StringIO.getvalue()`. */
    getValue(): string;
}
/**
 * PORT: an `io.BytesIO`-equivalent for the binary write side — collects written
 * chunks and returns the concatenation via {@link getValue}.
 */
export declare class BytesWriter implements BinaryWriter {
    private readonly chunks;
    private size;
    write(data: Uint8Array): void;
    /** PORT: `io.BytesIO.getvalue()`. */
    getValue(): Uint8Array;
}
/**
 * Abstract base for all tag writers (`abc.ABC`).
 *
 * The class attributes are options for functions using an inherited class for
 * DXF export.
 */
export declare abstract class AbstractTagWriter {
    dxfversion: string;
    writeHandles: boolean;
    forceOptional: boolean;
    abstract writeTag(tag: DXFTag): void;
    abstract writeTag2(code: number, value: unknown): void;
    abstract writeStr(s: string): void;
    writeTags(tags: Iterable<DXFTag>): void;
    writeVertex(code: number, vertex: Iterable<number>): void;
}
/** Writes DXF tags into a text stream. */
export declare class TagWriter extends AbstractTagWriter {
    private readonly _stream;
    constructor(stream: TextWriter, dxfversion?: string, writeHandles?: boolean);
    writeTag(tag: DXFTag): void;
    writeTag2(code: number, value: unknown): void;
    writeStr(s: string): void;
    /** Optimized vertex export. */
    writeVertex(code: number, vertex: Iterable<number>): void;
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
export declare class BinaryTagWriter extends AbstractTagWriter {
    private readonly _stream;
    private readonly _encoding;
    private readonly _r12;
    constructor(stream: BinaryWriter, dxfversion?: string, writeHandles?: boolean, encoding?: string);
    writeSignature(): void;
    writeTag(tag: DXFTag): void;
    writeStr(s: string): void;
    writeTag2(code: number, value: unknown): void;
    /**
     * PORT: `str(value).encode(self._encoding, errors="dxfreplace")`. Only utf-8
     * is supported; legacy codepages plus the custom "dxfreplace" error handler
     * are deferred per CONVENTIONS.md.
     */
    private _encodeString;
    private _writeBinaryChunks;
}
/** Collect DXF tags as DXFTag() entities for testing. */
export declare class TagCollector extends AbstractTagWriter {
    tags: DXFTag[];
    constructor(dxfversion?: string, writeHandles?: boolean, optional?: boolean);
    writeTag(tag: DXFTag): void;
    writeTag2(code: number, value: unknown): void;
    writeStr(s: string): void;
    hasAllTags(other: TagCollector): boolean;
    reset(): void;
}
export declare function basicTagsFromText(text: string): DXFTag[];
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
export declare class JSONTagWriter extends AbstractTagWriter {
    static readonly JSON_HEADER = "[\n";
    static readonly JSON_STRING = "[{0}, \"{1}\"],\n";
    static readonly JSON_NUMBER = "[{0}, {1}],\n";
    static readonly VERTEX_TAG_FORMAT = "[{0}, {1}],\n";
    private readonly _stream;
    compact: boolean;
    constructor(stream: TextWriter, dxfversion?: string, writeHandles?: boolean, compact?: boolean);
    writeTag(tag: DXFTag): void;
    writeTag2(code: number, value: unknown): void;
    writeStr(s: string): void;
}
