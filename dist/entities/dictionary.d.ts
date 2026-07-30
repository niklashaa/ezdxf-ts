import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { type Auditor } from "../audit.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { type CopyStrategy } from "./copy.js";
import type { XRecord } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_dictionary: DefSubclass;
interface ResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getReferenceOfCopy(handle: string): DXFEntity | null | undefined;
}
/**
 * AutoCAD maintains items such as mline styles and group definitions as objects
 * in dictionaries. Dictionary entries are (key, DXFEntity) pairs; a value can be
 * a handle string when the entity is not yet stored in the EntityDB.
 */
export declare class Dictionary extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    private _data;
    private _value_code;
    constructor();
    /**
     * Copy hard owned entities but do not store the copies in the entity
     * database, this is a second step (factory.bind), this is just real copying.
     */
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    /** Returns handle mapping for in-object copies. */
    getHandleMapping(clone: Dictionary): Map<string, string>;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: ResourceMapperLike): void;
    delSourceOfCopy(): void;
    /**
     * Called by binding a new or copied dictionary to the document, bind hard
     * owned sub-entities to the same document and add them to the objects section.
     */
    postBindHook(): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadDict(tags: Tags): void;
    postLoadHook(doc: unknown): (() => void) | null;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportDict(tagwriter: AbstractTagWriter): void;
    /**
     * Returns `true` if the dictionary is hard owner of entities. Hard owned
     * entities will be destroyed by deleting the dictionary.
     */
    get isHardOwner(): boolean;
    /** Returns an iterable of all dictionary keys. */
    keys(): IterableIterator<string>;
    /**
     * Returns an iterable for all dictionary entries as (key, entity) pairs. An
     * entity can be a handle string if the entity does not exist.
     */
    items(): IterableIterator<[string, string | DXFObject | null | undefined]>;
    /**
     * PORT: Python `self[key]`. The returned value can be a handle string if the
     * entity does not exist.
     *
     * @throws {DXFKeyError} `key` does not exist
     */
    at(key: string): string | DXFObject;
    /**
     * PORT: Python `self[key] = entity`. Only DXF objects stored in the OBJECTS
     * section are allowed as content; DXF entities stored in layouts are not.
     *
     * @throws {DXFTypeError} invalid DXF type
     */
    setItem(key: string, entity: string | DXFObject): void;
    /**
     * PORT: Python `del self[key]`.
     *
     * @throws {DXFKeyError} `key` does not exist
     */
    delItem(key: string): void;
    /** PORT: Python `key in self`. */
    has(key: string): boolean;
    /** PORT: `__len__` — count of dictionary entries. */
    get length(): number;
    /** PORT: `count = __len__`. */
    count(): number;
    /**
     * Returns the `DXFEntity` for `key`, if `key` exist else `default`. An entity
     * can be a handle string if the entity does not exist.
     */
    get(key: string, def?: string | DXFObject | null): string | DXFObject | null | undefined;
    /**
     * Returns the DICTIONARY key string for `entity` or an empty string if not
     * found.
     */
    findKey(entity: DXFEntity): string;
    /**
     * Add entry (key, value). If the DICTIONARY is hard owner of its entries, the
     * `add` does NOT take ownership of the entity automatically.
     *
     * @throws {DXFValueError} invalid entity handle
     * @throws {DXFTypeError} invalid DXF type
     */
    add(key: string, entity: string | DXFObject): void;
    /** Add entry (key, value) and take ownership. */
    takeOwnership(key: string, entity: DXFObject): void;
    /**
     * Delete entry `key`. Destroys hard owned DXF entities.
     *
     * @throws {DXFKeyError} `key` does not exist
     */
    remove(key: string): void;
    /**
     * Delete entry `key` if exists. Does not raise an exception if `key` doesn't
     * exist and does not destroy hard owned DXF entities.
     */
    discard(key: string): void;
    /** Delete all entries from the dictionary and destroys hard owned entities. */
    clear(): void;
    private deleteHardOwnedEntries;
    /** Create a new sub-dictionary of type `Dictionary`. */
    addNewDict(key: string, hardOwned?: boolean): Dictionary;
    /** Add a new `DictionaryVar`. */
    addDictVar(key: string, value: string): DictionaryVar;
    /** Add a new `XRecord`. */
    addXrecord(key: string): XRecord;
    /** Set or add new `DictionaryVar`. */
    setOrAddDictVar(key: string, value: string): DictionaryVar;
    /**
     * Add `obj` and set owner of `obj` to this dictionary. Graphical DXF entities
     * have to reside in a layout and therefore can not be owned by a `Dictionary`.
     *
     * @throws {DXFTypeError} `obj` has invalid DXF type
     */
    linkDxfObject(name: string, obj: DXFObject): void;
    /** Get entry `key` or create a new `Dictionary`, if `key` not exist. */
    getRequiredDict(key: string, hardOwned?: boolean): Dictionary;
    audit(auditor: Auditor): void;
    private removeKeysToMissingEntities;
    destroy(): void;
}
export declare const acdb_dict_with_default: DefSubclass;
export declare class DictionaryWithDefault extends Dictionary {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    _default: string | DXFObject | null;
    constructor();
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    postLoadHook(doc: unknown): (() => void) | null;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** PORT: Python `self[key]` — never raises, returns the default entry. */
    at(key: string): string | DXFObject;
    /**
     * Returns `DXFEntity` for `key` or the predefined dictionary wide
     * `dxf.default` entity if `key` does not exist or `null` if default value also
     * not exist.
     *
     * PORT: the `default` argument is ignored, it exists only for API
     * compatibility (upstream substitutes `self._default`).
     */
    get(_key: string, _def?: string | DXFObject | null): string | DXFObject | null | undefined;
    /** Set dictionary wide default entry. */
    setDefault(defaultEntry: DXFObject): void;
    audit(auditor: Auditor): void;
}
export declare const acdb_dict_var: DefSubclass;
/**
 * DICTIONARYVAR objects are used by AutoCAD to store named values in the
 * database for setvar / getvar purposes without adding entries to the DXF HEADER
 * section.
 */
export declare class DictionaryVar extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Get/set the value of the `DictionaryVar` as string. */
    get value(): string;
    set value(data: string);
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export {};
