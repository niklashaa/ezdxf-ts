// Copyright (c) 2018-2023 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/objectcollection.py — the generic `ObjectCollection<T>`
// base class backing the named OBJECTS-section collections (materials, mline
// styles, mleader styles, groups). See CONVENTIONS.md and docs/PLAN_DOCUMENT.md
// (wave W5).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * The backing store is a `Dictionary` (`object_dict`) resolved from
//   `doc.rootdict.get_required_dict(dict_name)`. Collection entry lookups are
//   case-insensitive (`make_table_key`), while the underlying DICTIONARY keys are
//   case-sensitive — this asymmetry is faithful to upstream.
// * `doc` is the not-yet-complete `Drawing` (phase 4 W6); typed structurally
//   (`ObjectCollectionDoc`) with just the surface these methods touch:
//   `rootdict`, `entitydb.duplicateEntity`, and the OBJECTS-section creators
//   `addDxfObjectWithReactor` / `deleteEntity`.
// * Python special methods per CONVENTIONS: `__iter__` → `[Symbol.iterator]`,
//   `__len__` → `length` getter, `__contains__` → `has`, `__getitem__` → `at`.
import { DXFValueError, DXFKeyError, INVALID_NAME_CHARACTERS, } from "../lldxf/const.js";
import { makeTableKey, isValidTableName } from "../lldxf/validator.js";
/** PORT: `name = name[:255]` then validate against INVALID_NAME_CHARACTERS. */
export function validateName(name) {
    name = name.slice(0, 255);
    if (!isValidTableName(name)) {
        throw new DXFValueError(`table name '${name}' contains invalid characters: ${INVALID_NAME_CHARACTERS}`);
    }
    return name;
}
/**
 * ObjectCollections may contain entries where the name stored in the entity as
 * "name" attribute diverges from the key in the DICTIONARY object e.g.
 * MLEADERSTYLE collection may have entries for "Standard" and "Annotative" but
 * both MLEADERSTYLE objects have the name "Standard".
 */
export class ObjectCollection {
    doc;
    objectDictName;
    objectType;
    objectDict;
    constructor(doc, dictName = "ACAD_MATERIAL", objectType = "MATERIAL") {
        this.doc = doc;
        this.objectDictName = dictName;
        this.objectType = objectType;
        this.objectDict = doc.rootdict.getRequiredDict(dictName);
    }
    updateObjectDict() {
        this.objectDict = this.doc.rootdict.getRequiredDict(this.objectDictName);
    }
    createRequiredEntries() {
        // hook, overridden by concrete collections
    }
    /** PORT: `__iter__` — yields (key, entity) pairs. */
    *[Symbol.iterator]() {
        yield* this.objectDict.items();
    }
    /** PORT: `__len__`. */
    get length() {
        return this.objectDict.length;
    }
    /** PORT: `__contains__`. */
    has(name) {
        return this.hasEntry(name);
    }
    /**
     * PORT: `__getitem__`.
     *
     * @throws {DXFKeyError} `name` does not exist
     */
    at(name) {
        const entry = this.get(name);
        if (entry == null) {
            throw new DXFKeyError(name);
        }
        return entry;
    }
    /** Returns the DXF handle of the DICTIONARY object. */
    get handle() {
        return this.objectDict.dxf.handle;
    }
    /**
     * Returns `true` if the collection is hard owner of entities. Hard owned
     * entities will be destroyed by deleting the dictionary.
     */
    get isHardOwner() {
        return this.objectDict.isHardOwner;
    }
    hasEntry(name) {
        return this.get(name) != null;
    }
    isUniqueName(name) {
        name = makeTableKey(name);
        for (const entryName of this.objectDict.keys()) {
            if (makeTableKey(entryName) === name) {
                return false;
            }
        }
        return true;
    }
    /**
     * Get object by name. Object collection entries are case-insensitive.
     *
     * @param name object name as string
     * @param def default value
     */
    get(name, def = null) {
        name = makeTableKey(name);
        for (const [entryName, obj] of this.objectDict.items()) {
            if (makeTableKey(entryName) === name) {
                return obj;
            }
        }
        return def;
    }
    /**
     * Create a new object of type `objectType` and store its handle in the object
     * manager dictionary. Object collection entry names are case-insensitive and
     * limited to 255 characters.
     *
     * @throws {DXFValueError} if object name already exists or is invalid
     */
    new(name) {
        name = validateName(name);
        if (!this.isUniqueName(name)) {
            throw new DXFValueError(`${this.objectType} entry ${name} already exists.`);
        }
        return this._new(name, { name });
    }
    /**
     * Returns a new table entry `newName` as copy of `name`, replaces entry
     * `newName` if already exists.
     *
     * @throws {DXFValueError} `name` does not exist
     */
    duplicateEntry(name, newName) {
        const entry = this.get(name);
        if (entry == null) {
            throw new DXFValueError(`entry '${name}' does not exist`);
        }
        newName = validateName(newName);
        // remove existing entry
        const existingEntry = this.get(newName);
        if (existingEntry != null) {
            this.delete(newName);
        }
        const entitydb = this.doc.entitydb;
        let newEntry;
        if (entitydb) {
            newEntry = entitydb.duplicateEntity(entry);
        }
        else {
            // only for testing!
            newEntry = entry.copy();
        }
        if (newEntry.dxf.isSupported("name")) {
            newEntry.dxf.name = newName;
        }
        this.objectDict.add(newName, newEntry);
        const ownerHandle = this.objectDict.dxf.handle;
        newEntry.dxf.owner = ownerHandle;
        newEntry.setReactors([ownerHandle]);
        return newEntry;
    }
    _new(name, dxfattribs) {
        const objects = this.doc.objects;
        const owner = this.objectDict.dxf.handle;
        dxfattribs["owner"] = owner;
        const obj = objects.addDxfObjectWithReactor(this.objectType, dxfattribs);
        this.objectDict.add(name, obj);
        return obj;
    }
    delete(name) {
        const objects = this.doc.objects;
        const obj = this.get(name); // case insensitive
        if (obj != null) {
            // The underlying DICTIONARY is not case-insensitive implemented, get real
            // object name if available
            if (obj.dxf.isSupported("name")) {
                name = obj.dxf.get("name", name);
            }
            this.objectDict.discard(name);
            objects.deleteEntity(obj);
        }
    }
    /** Delete all entries. */
    clear() {
        this.objectDict.clear();
    }
}
