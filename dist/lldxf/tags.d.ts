import { DXFTag, type TagTuple } from "./types.js";
import { internalTagCompiler } from "./tagger.js";
export { internalTagCompiler };
export declare const COMMENT_CODE = 999;
/**
 * Collection of {@link DXFTag} as a flat list. Low level tag container, only
 * required for advanced stuff.
 *
 * PORT: upstream subclasses Python's built-in `list`; here we extend
 * `Array<DXFTag>` so ported tests can use `tags[i]`, `tags.length`,
 * `tags.push`, `tags.pop` etc. natively. Two consequences are handled:
 *  - `Symbol.species` is pinned to `Array` so native methods (map/filter/slice/
 *    splice) return plain arrays and never re-enter this iterable constructor
 *    with a numeric length argument.
 *  - upstream's `Tags.filter(codes)` method would clash with the incompatible
 *    signature of `Array.prototype.filter`; it is ported as {@link Tags.filterTags}.
 */
export declare class Tags extends Array<DXFTag> {
    static get [Symbol.species](): ArrayConstructor;
    constructor(iterable?: Iterable<DXFTag>);
    /** Constructor from DXF string. */
    static fromText(text: string): Tags;
    static fromTuples(tags: Iterable<TagTuple>): Tags;
    /** PORT: `__copy__` / `clone` — a shallow copy cloning each tag. */
    clone(): Tags;
    /** Replace the entire contents in place — models Python `self[:] = items`. */
    private replaceAll;
    /** Iterate and collect tags matching `pred` into a plain array. */
    private select;
    /**
     * Get DXF handle. Raises {@link DXFValueError} if handle does not exist.
     *
     * @returns handle as plain hex string like `'FF00'`
     */
    getHandle(): string;
    /** Replace existing handle. */
    replaceHandle(newHandle: string): void;
    /** Returns DXF type of entity, e.g. `'LINE'`. */
    dxftype(): string;
    /** Returns `true` if a DXFTag with given group `code` is present. */
    hasTag(code: number): boolean;
    /**
     * Returns value of first DXFTag with given group code or `def` if
     * `def !== DXFValueError`, else raises {@link DXFValueError}.
     *
     * PORT: upstream's sentinel default IS the `DXFValueError` class itself.
     */
    getFirstValue(code: number, def?: unknown): unknown;
    /**
     * Returns first DXFTag with given group code or `def` if
     * `def !== DXFValueError`, else raises {@link DXFValueError}.
     */
    getFirstTag(code: number, def?: unknown): DXFTag;
    /** Returns a Tags list of all DXFTag with given group code. */
    findAll(code: number): Tags;
    /** Return index of first DXFTag with given group code. */
    tagIndex(code: number, start?: number, end?: number): number;
    /**
     * Update first existing tag with same group code as `tag`, raises
     * {@link DXFValueError} if tag does not exist.
     */
    update(tag: DXFTag): void;
    /** Update first existing tag with group code `tag.code` or append tag. */
    setFirst(tag: DXFTag): void;
    /** Remove all tags in place with group codes specified in `codes`. */
    removeTags(codes: Iterable<number>): void;
    /** Pop tags with group codes specified in `codes`. */
    popTags(codes: Iterable<number>): IterableIterator<DXFTag>;
    /** Remove all tags in place except those with group codes in `codes`. */
    removeTagsExcept(codes: Iterable<number>): void;
    /**
     * Iterate and filter tags by group `codes` (yields tags whose code is NOT in
     * `codes`).
     *
     * PORT: named `filter` upstream; renamed to avoid clashing with the
     * incompatible `Array.prototype.filter` signature.
     */
    filterTags(codes: Iterable<number>): IterableIterator<DXFTag>;
    /**
     * Collect all consecutive tags with group code in `codes`, `start` and `end`
     * delimit the search range. A tag code not in codes ends the process.
     */
    collectConsecutiveTags(codes: Iterable<number>, start?: number, end?: number): Tags;
    hasEmbeddedObjects(): boolean;
    /** Constructor from `tags`, strips all tags with group codes in `codes`. */
    static strip(tags: Iterable<DXFTag>, codes: Iterable<number>): Tags;
    /** Returns all soft-pointer handles in group code range 330-339. */
    getSoftPointers(): Tags;
    /**
     * Returns all hard-pointer handles in group code range 340-349, 390-399 and
     * 480-481. Hard pointers protect an object from being purged.
     */
    getHardPointers(): Tags;
    /** Returns all soft-owner handles in group code range 350-359. */
    getSoftOwnerHandles(): Tags;
    /** Returns all hard-owner handles in group code range 360-369. */
    getHardOwnerHandles(): Tags;
    /**
     * Returns `true` if any pointer handle has to be translated during INSERT and
     * XREF operations.
     */
    hasTranslatablePointers(): boolean;
    /**
     * Returns all pointer handles which should be translated during INSERT and
     * XREF operations.
     */
    getTranslatablePointers(): Tags;
}
export declare function text2tags(text: string): Tags;
/**
 * Group of tags starts with a SplitTag and ends before the next SplitTag. A
 * SplitTag is a tag with code == splitcode, like (0, 'SECTION') for
 * splitcode == 0.
 */
export declare function groupTags(tags: Iterable<DXFTag>, splitcode?: number): IterableIterator<Tags>;
export declare function textToMultiTags(text: string, code?: number, size?: number, lineEnding?: string): Tags;
export declare function multiTagsToText(tags: Tags, lineEnding?: string): string;
export declare function xdataList(name: string, xdataTags: Iterable<DXFTag | TagTuple>): Tags;
export declare function removeNamedListFromXdata(name: string, tags: Tags): Tags;
export declare function getNamedListFromXdata(name: string, tags: Tags): Tags;
export declare class NotFoundException extends Error {
}
export declare function getStartAndEndOfNamedListInXdata(name: string, tags: Tags): [number, number];
/**
 * Find encoded XDATA tags, surrounded by group code 1000 tags name_BEGIN and
 * name_END (e.g. MTEXT column specification).
 *
 * @throws NotFoundException tag group not found
 * @throws DXFStructureError missing begin- or end tag
 */
export declare function findBeginAndEndOfEncodedXdataTags(name: string, tags: Tags): [number, number];
/** Convert binary data to DXF tags. */
export declare function binaryDataToDxfTags(data: Uint8Array, lengthGroupCode?: number, valueGroupCode?: number, valueSize?: number): Tags;
