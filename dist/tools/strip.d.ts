import type { TextIO } from "../lldxf/tagger.js";
export declare class TagWriter {
    protected chunks: string[];
    write(rawCodeStr: string, rawValueStr: string): void;
    /** PORT: the accumulated output text (replaces the wrapped file object). */
    get result(): string;
}
export declare class ThumbnailRemover extends TagWriter {
    private startSection;
    private skipTags;
    private sectionCode;
    private sectionValue;
    removedThumbnailImage: boolean;
    write(rawCodeStr: string, rawValueStr: string): void;
}
/**
 * Removes every tag whose group code is in `codes` from the `infile` text
 * stream, writing the survivors to `tagwriter`. Returns the number of removed
 * tags.
 *
 * @throws DXFStructureError on an invalid group code or premature end of file.
 */
export declare function stripTags(infile: TextIO, tagwriter: TagWriter, codes: readonly number[], verbose?: boolean, name?: string): number;
export declare const DEFAULT_CODES: readonly number[];
/**
 * PORT: string-based replacement for the disk-based `strip()`. Removes the tags
 * with the given group `codes` (default: comments) and, if `thumbnail` is
 * `true`, the THUMBNAILIMAGE section from the DXF `text`, and returns the
 * resulting DXF text. Binary DXF files are not supported.
 *
 * @throws DXFStructureError on invalid DXF structure.
 */
export declare function stripString(text: string, { thumbnail, verbose, codes, name, }?: {
    thumbnail?: boolean;
    verbose?: boolean;
    codes?: readonly number[];
    name?: string;
}): string;
