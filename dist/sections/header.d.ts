import { Tags } from "../lldxf/tags.js";
import { DXFTag, type TagTuple } from "../lldxf/types.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
/**
 * The CustomVars class stores custom properties in the DXF header as
 * $CUSTOMPROPERTYTAG and $CUSTOMPROPERTY values. Custom properties require DXF
 * R2004 or later, `ezdxf` can create custom properties for older DXF versions
 * as well, but AutoCAD will not show that properties.
 */
export declare class CustomVars {
    readonly properties: Array<[string, string]>;
    /** Count of custom properties. */
    get length(): number;
    /** Iterate over all custom properties as `(tag, value)` tuples. */
    [Symbol.iterator](): IterableIterator<readonly [string, string]>;
    /** Remove all custom properties. */
    clear(): void;
    /** Add custom property as `(tag, value)` tuple. */
    append(tag: string, value: string): void;
    /** Returns the value of the first custom property `tag`. */
    get(tag: string, defaultValue?: string | null): string | null;
    /** Returns `true` if custom property `tag` exists. */
    hasTag(tag: string): boolean;
    /**
     * Removes the first occurrence of custom property `tag`, removes all
     * occurrences if `all` is `true`.
     *
     * @throws DXFValueError if `tag` does not exist.
     */
    remove(tag: string, all?: boolean): void;
    /**
     * Replaces the value of the first custom property `tag` by a new `value`.
     *
     * @throws DXFValueError if `tag` does not exist.
     */
    replace(tag: string, value: string): void;
    /** Exports custom properties as DXF tags. (internal API) */
    write(tagwriter: AbstractTagWriter): void;
}
export declare class HeaderSection {
    static readonly MIN_HEADER_TAGS: Tags;
    static readonly name = "HEADER";
    hdrvars: Map<string, HeaderVar>;
    customVars: CustomVars;
    /**
     * Constructor to generate header variables loaded from DXF files (untrusted
     * environment).
     *
     * @param tags DXF tags as Tags() or ExtendedTags()
     * (internal API)
     */
    static load(tags?: Iterable<DXFTag>): HeaderSection;
    static new(dxfversion?: string): HeaderSection;
    /**
     * Constructor to generate header variables loaded from DXF files (untrusted
     * environment).
     */
    loadTags(tags: Iterable<DXFTag>): void;
    /** Load constructor from text for testing */
    static fromText(text: string): HeaderSection;
    private headervarFactory;
    /** Returns count of header variables. */
    get length(): number;
    /** Returns `true` if header variable `key` exists. */
    contains(key: string): boolean;
    /** Returns an iterable of all header variable names. */
    varnames(): IterableIterator<string>;
    /** Exports header section as DXF tags. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Returns value of header variable `key` if exist, else the `default` value.
     */
    get(key: string, defaultValue?: unknown): unknown;
    /**
     * PORT: `__getitem__` — get header variable `key` by index operator like
     * `drawing.header['$ACADVER']`.
     */
    getItem(key: string): unknown;
    /**
     * PORT: `__setitem__` — set header variable `key` to `value` by index
     * operator like `drawing.header['$ANGDIR'] = 1`.
     */
    set(key: string, value: unknown): void;
    /**
     * PORT: `__delitem__` — delete header variable `key` by index operator like
     * `del drawing.header['$ANGDIR']`.
     */
    delete(key: string): void;
    /** Reset the current UCS settings to the WCS. */
    resetWcs(): void;
}
export declare function headerVarsByPriority(headerVars: Map<string, HeaderVar>, dxfversion: string): IterableIterator<readonly [string, HeaderVar]>;
export declare class HeaderVar {
    readonly tag: DXFTag | TagTuple;
    constructor(tag: DXFTag | TagTuple);
    get code(): number;
    get value(): unknown;
    get ispoint(): boolean;
    toString(): string;
}
