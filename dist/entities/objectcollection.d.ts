import type { DXFEntity } from "./dxfentity.js";
import type { DXFObject } from "./dxfobj.js";
import type { Dictionary } from "./dictionary.js";
/** PORT: `name = name[:255]` then validate against INVALID_NAME_CHARACTERS. */
export declare function validateName(name: string): string;
export interface ObjectCollectionDoc {
    rootdict: Dictionary;
    entitydb: {
        duplicateEntity(entity: DXFEntity): DXFEntity;
    } | null | undefined;
    objects: {
        addDxfObjectWithReactor(dxftype: string, dxfattribs: Record<string, unknown>): DXFObject;
        deleteEntity(entity: DXFObject): void;
    };
}
/**
 * ObjectCollections may contain entries where the name stored in the entity as
 * "name" attribute diverges from the key in the DICTIONARY object e.g.
 * MLEADERSTYLE collection may have entries for "Standard" and "Annotative" but
 * both MLEADERSTYLE objects have the name "Standard".
 */
export declare class ObjectCollection<T extends DXFObject = DXFObject> {
    doc: ObjectCollectionDoc;
    objectDictName: string;
    objectType: string;
    objectDict: Dictionary;
    constructor(doc: ObjectCollectionDoc, dictName?: string, objectType?: string);
    updateObjectDict(): void;
    createRequiredEntries(): void;
    /** PORT: `__iter__` — yields (key, entity) pairs. */
    [Symbol.iterator](): IterableIterator<[string, T]>;
    /** PORT: `__len__`. */
    get length(): number;
    /** PORT: `__contains__`. */
    has(name: string): boolean;
    /**
     * PORT: `__getitem__`.
     *
     * @throws {DXFKeyError} `name` does not exist
     */
    at(name: string): T;
    /** Returns the DXF handle of the DICTIONARY object. */
    get handle(): string;
    /**
     * Returns `true` if the collection is hard owner of entities. Hard owned
     * entities will be destroyed by deleting the dictionary.
     */
    get isHardOwner(): boolean;
    hasEntry(name: string): boolean;
    isUniqueName(name: string): boolean;
    /**
     * Get object by name. Object collection entries are case-insensitive.
     *
     * @param name object name as string
     * @param def default value
     */
    get(name: string, def?: T | null): T | null;
    /**
     * Create a new object of type `objectType` and store its handle in the object
     * manager dictionary. Object collection entry names are case-insensitive and
     * limited to 255 characters.
     *
     * @throws {DXFValueError} if object name already exists or is invalid
     */
    new(name: string): T;
    /**
     * Returns a new table entry `newName` as copy of `name`, replaces entry
     * `newName` if already exists.
     *
     * @throws {DXFValueError} `name` does not exist
     */
    duplicateEntry(name: string, newName: string): T;
    protected _new(name: string, dxfattribs: Record<string, unknown>): T;
    delete(name: string): void;
    /** Delete all entries. */
    clear(): void;
}
