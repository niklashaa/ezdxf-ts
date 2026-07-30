import { DXFTag } from "./lldxf/types.js";
import { Tags } from "./lldxf/tags.js";
import { Drawing } from "./document.js";
import type { SectionDict } from "./lldxf/loader.js";
import type { Auditor as AuditorType } from "./audit.js";
export declare const __all__: readonly ["read", "readfile"];
/** PORT: `io.BytesIO` limited to `readline()`; empty `Uint8Array` marks EOF. */
declare class ByteStream {
    private readonly data;
    private pos;
    constructor(data: Uint8Array);
    readline(): Uint8Array;
}
/**
 * Emulate the C function `stoll()`, which stops converting strings to integers
 * at the first invalid char without raising an exception, e.g. "42xyz" is a
 * valid integer 42.
 */
export declare function _searchInt(s: string | Uint8Array): number;
/**
 * Emulate the C function `stod()`, which stops converting strings to doubles at
 * the first invalid char without raising an exception, e.g. "47.11xyz" is a
 * valid double 47.11.
 */
export declare function _searchFloat(s: string | Uint8Array): number;
/**
 * Yields `DXFTag` objects from a bytes stream (untrusted external source), skips
 * all comment tags (group code == 999).
 *
 * `DXFTag.code` is always an `int` and `DXFTag.value` is always a raw bytes
 * value (`Uint8Array`) without line endings.
 *
 * @throws DXFStructureError Found invalid group code.
 */
export declare function bytesLoader(stream: Uint8Array | ByteStream): IterableIterator<DXFTag>;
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
export declare function syncedBytesLoader(stream: Uint8Array | ByteStream): IterableIterator<DXFTag>;
/**
 * Detect text encoding from header variables $DWGCODEPAGE and $ACADVER out of a
 * stream of `DXFTag` objects (with raw bytes values).
 *
 * The header variables could reside outside of the HEADER section; an ENDSEC tag
 * is not a reliable fact that no $DWGCODEPAGE or $ACADVER header variable will
 * show up in the remaining tag stream.
 */
export declare function detectEncoding(tags: Iterable<DXFTag>): string;
/**
 * Yields `DXFTag` objects from a bytes `stream` (untrusted external source),
 * skips all comment tags (group code == 999).
 *
 * - Fixes unordered and invalid vertex tags.
 * - Pass `syncedBytesLoader` as `loader` to brute force load invalid tag
 *   structure.
 */
export declare function safeTagLoader(stream: Uint8Array | ByteStream, loader?: (s: Uint8Array | ByteStream) => IterableIterator<DXFTag>, messages?: Array<[number, string]>, errors?: string): IterableIterator<DXFTag>;
/**
 * Compiles DXF tag values imported by `bytesLoader()` into typed values.
 *
 * @throws DXFStructureError Found invalid DXF tag or unexpected coordinate order.
 */
export declare function byteTagCompiler(tags: Iterable<DXFTag>, encoding?: string, messages?: Array<[number, string]>, errors?: string): IterableIterator<DXFTag>;
export declare function _detectDxfVersion(header: Iterable<DXFTag | readonly [number, unknown]>): string;
/** Loose coupled recovering tools. */
export declare class Recover {
    tagLoader: (s: Uint8Array | ByteStream) => IterableIterator<DXFTag>;
    sectionDict: SectionDict;
    errors: Array<[number, string]>;
    fixes: Array<[number, string]>;
    dxfversion: string;
    constructor(loader?: (s: Uint8Array | ByteStream) => IterableIterator<DXFTag>);
    /** Execute the recover process. */
    static run(stream: Uint8Array | ByteStream, loader?: (s: Uint8Array | ByteStream) => IterableIterator<DXFTag>, errors?: string): Recover;
    loadTags(stream: Uint8Array | ByteStream, errors: string): IterableIterator<DXFTag>;
    /**
     * Collect tags between SECTION and ENDSEC or next SECTION tag as list of
     * `DXFTag` objects, collect tags outside of sections as an extra section.
     *
     * Returns list of sections as list of `DXFTag` objects, the last section
     * contains orphaned tags found outside of sections.
     */
    rebuildSections(tags: Iterable<DXFTag>): DXFTag[][];
    /** Merge sections of same type. */
    loadSectionDict(sections: DXFTag[][]): void;
    /** Rebuild TABLES section. */
    rebuildTables(tables: Tags[]): Tags[];
    rescueOrphanedHeaderVars(header: DXFTag[], orphans: Iterable<DXFTag>): void;
    checkEntities(entities: Tags[], isR12: boolean): IterableIterator<Tags>;
    recoverRootdict(): void;
    /**
     * Fixes broken links (block_record_handle) between LAYOUT and BLOCK_RECORD
     * entities. See issue #997 for more information.
     */
    fixBrokenLayoutLinks(): void;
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
export declare function read(data: Uint8Array, errors?: string): [Drawing, AuditorType];
/**
 * PORT: `readfile(filename)` — the browser has no filesystem. Read the file
 * bytes yourself and pass the `Uint8Array` to `read`.
 */
export declare function readfile(): never;
/**
 * Read a DXF document using the brute-force `syncedBytesLoader`, which tries to
 * recover the tag stream if invalid tags occur. Intended to load corrupted DXF
 * files for exploration only; data loss is very likely.
 *
 * @throws DXFStructureError for invalid or corrupted DXF structures
 */
export declare function explore(data: Uint8Array, errors?: string): [Drawing, AuditorType];
export {};
