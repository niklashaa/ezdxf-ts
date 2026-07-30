import { Tags } from "../lldxf/tags.js";
import { type CopyStrategy } from "./copy.js";
export interface XDictDictionary {
    readonly dxf: {
        handle: string;
        owner: string;
    };
    isAlive: boolean;
    destroy(): void;
    get(key: string, def?: unknown): unknown;
    discard(key: string): void;
    keys(): unknown;
    items(): unknown;
    at(key: string): unknown;
    setItem(key: string, value: unknown): void;
    delItem(key: string): void;
    has(key: string): boolean;
    readonly length: number;
    linkDxfObject(name: string, obj: unknown): void;
}
export interface XDictTagWriter {
    writeTag2(code: number, value: unknown): void;
}
/**
 * Stores extended data of entities in app data 'ACAD_XDICTIONARY', app data
 * contains just one entry to a hard-owned DICTIONARY object, which is not
 * shared with other entities; each entity copy has its own extension dictionary
 * and the extension dictionary is destroyed when the owner entity is deleted
 * from the database.
 */
export declare class ExtensionDict {
    private _xdict;
    constructor(xdict: string | XDictDictionary);
    /** Returns the underlying Dictionary object. */
    get dictionary(): XDictDictionary;
    /** Returns the handle of the underlying Dictionary object. */
    get handle(): string;
    /** PORT: Python `x[key]`. */
    at(key: string): unknown;
    /** PORT: Python `x[key] = value`. */
    setItem(key: string, value: unknown): void;
    /** PORT: Python `del x[key]` — destroys referenced entity. */
    delItem(key: string): void;
    /** PORT: Python `key in x`. */
    has(key: string): boolean;
    /** PORT: Python `__len__` — count of extension dictionary entries. */
    get length(): number;
    keys(): unknown;
    items(): unknown;
    get(key: string, def?: unknown): unknown;
    discard(key: string): void;
    static from_tags(tags: Tags): ExtensionDict;
    /** Returns `true` if the underlying Dictionary object is not deleted. */
    get isAlive(): boolean;
    /** Returns `true` if the underlying Dictionary really exists and is valid. */
    get hasValidDictionary(): boolean;
    /** Update owner tag of underlying Dictionary object. Internal API. */
    updateOwner(handle: string): void;
    exportDxf(tagwriter: XDictTagWriter): void;
    /**
     * Deep copy of the extension dictionary — all entries are virtual entities.
     *
     * PORT: un-stubbed in W3-C; `CopyStrategy.copy` and `Dictionary` exist and
     * this path never touches the OBJECTS section.
     */
    copy(copyStrategy?: CopyStrategy): ExtensionDict;
    /**
     * 2nd loading stage: resolve the stored handle string into the DICTIONARY
     * object via the entity database.
     *
     * PORT: un-stubbed in W3-C; only needs `doc.entitydb`, not the OBJECTS section.
     */
    loadResources(doc: unknown): void;
    /**
     * Destroy the underlying `Dictionary` object.
     *
     * PORT: un-stubbed in W3-C; delegates to the ported `Dictionary.destroy`.
     */
    destroy(): void;
    /**
     * Link `obj` to the extension dictionary as entry `name`.
     *
     * PORT: un-stubbed in W3-C; delegates to `Dictionary.link_dxf_object`, which
     * only reassigns ownership and never touches the OBJECTS section.
     *
     * @throws {DXFTypeError} `obj` has invalid DXF type
     */
    linkDxfObject(name: string, obj: unknown): void;
    /** Create the extension dictionary of `ownerHandle` as a hard-owned dict. */
    static new(ownerHandle: string, doc: unknown): ExtensionDict;
    /** Create a new `Dictionary` object as extension dictionary entry `name`. */
    addDictionary(name: string, hardOwned?: boolean): XDictDictionary;
    /** Create a new `XRecord` object as extension dictionary entry `name`. */
    addXrecord(name: string): unknown;
    /** Create a new `DictionaryVar` object as extension dictionary entry `name`. */
    addDictionaryVar(name: string, value: string): unknown;
    /** Create a new `Placeholder` object as extension dictionary entry `name`. */
    addPlaceholder(name: string): unknown;
}
