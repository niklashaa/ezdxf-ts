export declare const TAG_STRING_FORMAT = "%3d\n%s\n";
export declare const POINT_CODES: ReadonlySet<number>;
export declare const MAX_GROUP_CODE = 1071;
export declare const GENERAL_MARKER = 0;
export declare const SUBCLASS_MARKER = 100;
export declare const XDATA_MARKER = 1001;
export declare const EMBEDDED_OBJ_MARKER = 101;
export declare const APP_DATA_MARKER = 102;
export declare const EXT_DATA_MARKER = 1001;
export declare const GROUP_MARKERS: ReadonlySet<number>;
export declare const BINARY_FLAGS: ReadonlySet<number>;
export declare const HANDLE_CODES: ReadonlySet<number>;
export declare const POINTER_CODES: ReadonlySet<number>;
export declare const TRANSLATABLE_POINTER_CODES: ReadonlySet<number>;
export declare const HEX_HANDLE_CODES: ReadonlySet<number>;
export declare const BINARY_DATA: ReadonlySet<number>;
export declare const EMBEDDED_OBJ_STR = "Embedded Object";
export declare const BYTES: ReadonlySet<number>;
export declare const INT16: ReadonlySet<number>;
export declare const INT32: ReadonlySet<number>;
export declare const INT64: ReadonlySet<number>;
export declare const DOUBLE: ReadonlySet<number>;
export declare const VALID_XDATA_GROUP_CODES: ReadonlySet<number>;
export type TagType = "int" | "float" | "str";
export declare const TYPE_TABLE: ReadonlyMap<number, TagType>;
/** A (code, value) pair — the tuple form a DXFTag compares against. */
export type TagTuple = readonly [number, unknown];
/**
 * Immutable DXFTag class.
 *
 * @param code group code as int
 * @param value tag value, type depends on group code
 */
export declare class DXFTag {
    protected readonly _code: number;
    protected readonly _value: unknown;
    constructor(code: number, value: unknown);
    get code(): number;
    get value(): unknown;
    /** Returns content string `'(code, value)'`. */
    toString(): string;
    /**
     * PORT: `__getitem__` — returns `code` for index 0 and `value` for index 1,
     * emulating a tuple. Negative indices work like Python's.
     */
    at(index: number): number | unknown;
    /** PORT: `__iter__` — yields `code` then `value`. */
    [Symbol.iterator](): IterableIterator<number | unknown>;
    /**
     * PORT: `__eq__` — `true` if `other` has the same `code` and `value`. Accepts
     * another DXFTag or a `[code, value]` tuple.
     */
    isEqual(other: DXFTag | TagTuple): boolean;
    /** Returns the DXF string e.g. `'  0\nLINE\n'`. */
    dxfstr(): string;
    /**
     * Returns a clone of itself. This method is necessary for the more complex
     * (and not immutable) DXF tag types.
     */
    clone(): DXFTag;
}
export declare const NONE_TAG: DXFTag;
export declare function uniformAppid(appid: string): string;
export declare function isAppDataMarker(tag: DXFTag): boolean;
export declare function isEmbeddedObjectMarker(tag: DXFTag): boolean;
/**
 * Arbitrary object handles; handle values that are taken "as is". They are not
 * translated during INSERT and XREF operations.
 */
export declare function isArbitraryPointer(tag: DXFTag): boolean;
/**
 * Soft-pointer handle; arbitrary soft pointers to other objects within same DXF
 * file or drawing. Translated during INSERT and XREF operations.
 */
export declare function isSoftPointer(tag: DXFTag): boolean;
/**
 * Hard-pointer handle; arbitrary hard pointers to other objects within same DXF
 * file or drawing. Translated during INSERT and XREF operations. Hard pointers
 * protect an object from being purged.
 */
export declare function isHardPointer(tag: DXFTag): boolean;
/**
 * Soft-owner handle; arbitrary soft ownership links to other objects within same
 * DXF file or drawing. Translated during INSERT and XREF operations.
 */
export declare function isSoftOwner(tag: DXFTag): boolean;
/**
 * Hard-owner handle; arbitrary hard ownership links to other objects within same
 * DXF file or drawing. Translated during INSERT and XREF operations. Hard owner
 * handle protect an object from being purged.
 */
export declare function isHardOwner(tag: DXFTag): boolean;
export declare function isTranslatablePointer(tag: DXFTag): boolean;
/**
 * Represents a 2D or 3D vertex, stores only the group code of the x-component of
 * the vertex, because the y-group-code is x-group-code + 10 and z-group-code is
 * x-group-code + 20, this is a rule that ALWAYS applies. This tag is `immutable`
 * by design, not by implementation.
 *
 * @param code group code of x-component
 * @param value sequence of x, y and optional z values
 */
export declare class DXFVertex extends DXFTag {
    constructor(code: number, value: Iterable<number>);
    toString(): string;
    get value(): readonly number[];
    /** Returns all vertex components as single DXFTag objects. */
    dxftags(): IterableIterator<DXFTag>;
    /** Returns the DXF string for all vertex components. */
    dxfstr(): string;
}
/** Immutable BinaryTags class - immutable by design, not by implementation. */
export declare class DXFBinaryTag extends DXFTag {
    get value(): Uint8Array;
    toString(): string;
    /** Returns binary value as single hex-string. */
    tostring(): string;
    /** Returns the DXF string for all vertex components. */
    dxfstr(): string;
    static fromString(code: number, value: string | Uint8Array): DXFBinaryTag;
}
/**
 * DXF tag factory function.
 *
 * @param code group code
 * @param value tag value
 */
export declare function dxftag(code: number, value: unknown): DXFTag;
/**
 * Returns an iterable of DXFTag (or inherited), accepts an iterable of
 * (code, value) tuples as input.
 */
export declare function tuplesToTags(iterable: Iterable<TagTuple | DXFTag>): IterableIterator<DXFTag>;
export declare function isValidHandle(handle: unknown): boolean;
export declare function isBinaryData(code: number): boolean;
export declare function isPointerCode(code: number): boolean;
export declare function isPointCode(code: number): boolean;
export declare function isPointTag(tag: TagTuple | DXFTag): boolean;
export declare function castTagValue(code: number, value: unknown): unknown;
export declare function tagType(code: number): TagType;
export declare function strtag(tag: DXFTag | TagTuple): string;
export declare function getXcodeFor(code: number): number;
export declare function castValue(code: number, value: unknown): unknown;
export declare const TAG_TYPES: Record<TagType, string>;
export declare function tagTypeStr(code: number): string;
export declare function renderTag(tag: DXFTag | TagTuple, col: number): string;
