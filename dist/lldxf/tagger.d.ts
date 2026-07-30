import { DXFTag } from "./types.js";
import { DXFStructureError } from "./const.js";
export { DXFStructureError };
/**
 * Yields DXFTag from a trusted (internal) source — relies on a well-formed and
 * error free DXF format. Does not skip comment tags (group code == 999).
 *
 * @param s DXF unicode string, lines separated by universal line endings '\n'
 */
export declare function internalTagCompiler(s: string): IterableIterator<DXFTag>;
/** Minimal `TextIO` protocol: only the `readline` method is required. */
export interface TextIO {
    readline(): string;
}
/**
 * PORT: a tiny `io.StringIO`-equivalent — `readline()` returns each line with
 * its trailing '\n', and an empty string at EOF (never raises), matching the
 * semantics `asciiTagsLoader` relies on.
 */
export declare class StringIO implements TextIO {
    private readonly lines;
    private pos;
    constructor(text?: string);
    readline(): string;
}
/**
 * Yields DXFTag objects from a text `stream` (untrusted external source) and
 * does not optimize coordinates. Comment tags (group code == 999) will be
 * skipped if argument `skipComments` is `true`. `code` is always an int and
 * `value` is always a unicode string without a trailing '\n'.
 *
 * @throws DXFStructureError Found invalid group code.
 */
export declare function asciiTagsLoader(stream: string | TextIO | Iterable<string>, skipComments?: boolean): IterableIterator<DXFTag>;
/**
 * Yields DXFTag or DXFBinaryTag objects from binary DXF `data` (untrusted
 * external source) and does not optimize coordinates.
 *
 * @throws DXFStructureError Not a binary DXF file
 */
export declare function binaryTagsLoader(data: Uint8Array, errors?: string): IterableIterator<DXFTag>;
/**
 * Compiles DXF tag values imported by asciiTagsLoader() into typed values.
 *
 * Expects DXF coordinates written in x, y[, z] order.
 *
 * @throws DXFStructureError Found invalid DXF tag or unexpected coordinate order.
 */
export declare function tagCompiler(tags: Iterable<DXFTag>): IterableIterator<DXFTag>;
/**
 * Yields DXFTag objects from a JSON data structure (untrusted external source)
 * and does not optimize coordinates. Comment tags (group code == 999) are
 * skipped if `skipComments` is `true`.
 *
 * The expected JSON format is a list of [group-code, value] pairs.
 *
 * @throws DXFStructureError Found invalid group code or value type.
 */
export declare function jsonTagLoader(data: ReadonlyArray<readonly [unknown, unknown]>, skipComments?: boolean): IterableIterator<DXFTag>;
