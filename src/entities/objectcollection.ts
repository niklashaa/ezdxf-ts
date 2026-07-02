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

import {
  DXFValueError,
  DXFKeyError,
  INVALID_NAME_CHARACTERS,
} from "../lldxf/const.js";
import { makeTableKey, isValidTableName } from "../lldxf/validator.js";
import type { DXFEntity } from "./dxfentity.js";
import type { DXFObject } from "./dxfobj.js";
import type { Dictionary } from "./dictionary.js";

/** PORT: `name = name[:255]` then validate against INVALID_NAME_CHARACTERS. */
export function validateName(name: string): string {
  name = name.slice(0, 255);
  if (!isValidTableName(name)) {
    throw new DXFValueError(
      `table name '${name}' contains invalid characters: ${INVALID_NAME_CHARACTERS}`,
    );
  }
  return name;
}

// PORT: structural view of the (phase 4 W6) `Drawing` document surface the
// ObjectCollection methods reach into.
export interface ObjectCollectionDoc {
  rootdict: Dictionary;
  entitydb: { duplicateEntity(entity: DXFEntity): DXFEntity } | null | undefined;
  objects: {
    addDxfObjectWithReactor(
      dxftype: string,
      dxfattribs: Record<string, unknown>,
    ): DXFObject;
    deleteEntity(entity: DXFObject): void;
  };
}

/**
 * ObjectCollections may contain entries where the name stored in the entity as
 * "name" attribute diverges from the key in the DICTIONARY object e.g.
 * MLEADERSTYLE collection may have entries for "Standard" and "Annotative" but
 * both MLEADERSTYLE objects have the name "Standard".
 */
export class ObjectCollection<T extends DXFObject = DXFObject> {
  doc: ObjectCollectionDoc;
  objectDictName: string;
  objectType: string;
  objectDict: Dictionary;

  constructor(
    doc: ObjectCollectionDoc,
    dictName = "ACAD_MATERIAL",
    objectType = "MATERIAL",
  ) {
    this.doc = doc;
    this.objectDictName = dictName;
    this.objectType = objectType;
    this.objectDict = doc.rootdict.getRequiredDict(dictName);
  }

  updateObjectDict(): void {
    this.objectDict = this.doc.rootdict.getRequiredDict(this.objectDictName);
  }

  createRequiredEntries(): void {
    // hook, overridden by concrete collections
  }

  /** PORT: `__iter__` — yields (key, entity) pairs. */
  *[Symbol.iterator](): IterableIterator<[string, T]> {
    yield* this.objectDict.items() as IterableIterator<[string, T]>;
  }

  /** PORT: `__len__`. */
  get length(): number {
    return this.objectDict.length;
  }

  /** PORT: `__contains__`. */
  has(name: string): boolean {
    return this.hasEntry(name);
  }

  /**
   * PORT: `__getitem__`.
   *
   * @throws {DXFKeyError} `name` does not exist
   */
  at(name: string): T {
    const entry = this.get(name);
    if (entry == null) {
      throw new DXFKeyError(name);
    }
    return entry;
  }

  /** Returns the DXF handle of the DICTIONARY object. */
  get handle(): string {
    return this.objectDict.dxf.handle as string;
  }

  /**
   * Returns `true` if the collection is hard owner of entities. Hard owned
   * entities will be destroyed by deleting the dictionary.
   */
  get isHardOwner(): boolean {
    return this.objectDict.isHardOwner;
  }

  hasEntry(name: string): boolean {
    return this.get(name) != null;
  }

  isUniqueName(name: string): boolean {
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
  get(name: string, def: T | null = null): T | null {
    name = makeTableKey(name);
    for (const [entryName, obj] of this.objectDict.items()) {
      if (makeTableKey(entryName) === name) {
        return obj as T;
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
  new(name: string): T {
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
  duplicateEntry(name: string, newName: string): T {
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
    let newEntry: DXFObject;
    if (entitydb) {
      newEntry = entitydb.duplicateEntity(entry) as unknown as DXFObject;
    } else {
      // only for testing!
      newEntry = entry.copy() as unknown as DXFObject;
    }
    if (newEntry.dxf.isSupported("name")) {
      newEntry.dxf.name = newName;
    }
    this.objectDict.add(newName, newEntry);
    const ownerHandle = this.objectDict.dxf.handle as string;
    newEntry.dxf.owner = ownerHandle;
    newEntry.setReactors([ownerHandle]);
    return newEntry as T;
  }

  protected _new(name: string, dxfattribs: Record<string, unknown>): T {
    const objects = this.doc.objects;
    const owner = this.objectDict.dxf.handle as string;
    dxfattribs["owner"] = owner;
    const obj = objects.addDxfObjectWithReactor(this.objectType, dxfattribs);
    this.objectDict.add(name, obj);
    return obj as T;
  }

  delete(name: string): void {
    const objects = this.doc.objects;
    const obj = this.get(name); // case insensitive
    if (obj != null) {
      // The underlying DICTIONARY is not case-insensitive implemented, get real
      // object name if available
      if (obj.dxf.isSupported("name")) {
        name = obj.dxf.get("name", name) as string;
      }
      this.objectDict.discard(name);
      objects.deleteEntity(obj);
    }
  }

  /** Delete all entries. */
  clear(): void {
    this.objectDict.clear();
  }
}
