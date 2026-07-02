// Copyright (c) 2019-2025, Manfred Moitzi
// License: MIT-License
//
// Port of ezdxf/entities/dictionary.py — the DXF DICTIONARY family: `Dictionary`
// (OBJECTS-section key/entity container), `DictionaryWithDefault` and
// `DictionaryVar`. See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-C).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `_data` is a `Map<string, string | DXFObject>` — insertion order matters
//   (Python `dict`), preserved by `Map`. Entries are (key, DXFEntity) pairs, but
//   at loading time the value is a handle string until resolved (post_load_hook).
// * Python special methods per CONVENTIONS: `__getitem__` → `at`, `__setitem__`
//   → `setItem`, `__delitem__` → `delItem`, `__contains__` → `has`, `__len__` →
//   `length` getter (`count = __len__` → `count()`), `__iter__`-style `keys`/
//   `items`/`values` iterators.
// * doc-coupled creators (`addNewDict`, `addDictVar`, `addXrecord`,
//   `setOrAddDictVar`, `getRequiredDict`) reach `doc.objects.*` (phase 4/5);
//   typed structurally (`DictionaryDoc`) and guarded. `linkDxfObject` is NOT
//   doc-coupled (only self.add + owner assignment) so it is fully ported.
// * `map_resources` / `get_handle_mapping` reference `ezdxf.xref` (phase 6);
//   typed structurally, not exercised by the phase-3 tests.
// ============================================================================

import { isIntegerBool, isInIntegerRange } from "../lldxf/validator.js";
import {
  SUBCLASS_MARKER,
  DXFKeyError,
  DXFValueError,
  DXFTypeError,
  DXFStructureError,
} from "../lldxf/const.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  RETURN_DEFAULT,
  groupCodeMapping,
  type ValidatorFn,
} from "../lldxf/attributes.js";
import { isValidHandle } from "../lldxf/types.js";
import { AuditError, type Auditor } from "../audit.js";
import * as factory from "./factory.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import { default_copy, CopyNotSupported, type CopyStrategy } from "./copy.js";
import type { XRecord } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
  warning(_msg: string): void {},
  debug(_msg: string): void {},
};

export const acdb_dictionary: DefSubclass = new DefSubclass("AcDbDictionary", {
  // DXF Reference: 280 - Hard-owner flag. If set to 1, indicates that elements
  // of the dictionary are to be treated as hard-owned. Default state is 0.
  hard_owned: new DXFAttr(280, {
    default: 0,
    optional: true,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Duplicate record cloning flag (determines how to merge duplicate entries):
  // 0 = not applicable
  // 1 = keep existing
  // 2 = use clone
  // 3 = <xref>$0$<name>
  // 4 = $0$<name>
  // 5 = Unmangle name
  cloning: new DXFAttr(281, {
    default: 1,
    validator: isInIntegerRange(0, 6) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 3: entry name
  // 350: entry handle, some DICTIONARY objects have 360 as handle group code,
  // this is accepted by AutoCAD but not documented by the DXF reference!
  // ezdxf replaces group code 360 by 350.
  // - group code 350 is a soft-owner handle
  // - group code 360 is a hard-owner handle
});
const acdb_dictionary_group_codes = groupCodeMapping(acdb_dictionary);
const KEY_CODE = 3;
const VALUE_CODE = 350;
// Some DICTIONARY use group code 360:
const SEARCH_CODES: ReadonlySet<number> = new Set([VALUE_CODE, 360]);

// PORT: structural view of the (phase 4/5) Drawing document and the OBJECTS
// section surface the doc-coupled Dictionary methods touch.
interface DictionaryDoc {
  isLoading: boolean;
  entitydb: {
    has(handle: string | null): boolean;
    get(handle: string): DXFEntity | undefined | null;
    locked?: boolean;
  };
  objects: {
    deleteEntity(entity: DXFEntity): void;
    addObject(obj: DXFObject): void;
    addDictionary(opts: { owner: string; hardOwned: boolean }): Dictionary;
    addDictionaryVar(opts: { owner: string; value: string }): DictionaryVar;
    addXrecord(opts: { owner: string }): XRecord;
    addPlaceholder(opts: { owner: string }): DXFObject;
  };
}

// PORT: `ezdxf.xref.ResourceMapper` (phase 6) — structural surface only.
// Includes the base `DXFEntity.map_resources` mapper surface so the override
// stays a subtype of the base parameter type (see layer.ts).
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
export class Dictionary extends DXFObject {
  static override DXFTYPE = "DICTIONARY";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_dictionary);

  private _data: Map<string, string | DXFObject>;
  private _value_code: number;

  constructor() {
    super();
    this._data = new Map();
    this._value_code = VALUE_CODE;
  }

  /**
   * Copy hard owned entities but do not store the copies in the entity
   * database, this is a second step (factory.bind), this is just real copying.
   */
  override copyData(entity: this, copyStrategy: CopyStrategy = default_copy): void {
    entity._value_code = this._value_code;
    if (this.dxf.hard_owned) {
      // Reactors are removed from the cloned DXF objects.
      const data = new Map<string, string | DXFObject>();
      for (const [key, ent] of this.items()) {
        // ignore strings and None - these entities do not exist in the entity
        // database
        if (ent instanceof DXFEntity) {
          try {
            data.set(key, ent.copy(copyStrategy) as unknown as DXFObject);
          } catch (e) {
            if (e instanceof CopyNotSupported) {
              if (copyStrategy.settings.ignoreCopyErrorsInLinkedEntities) {
                logger.warning(
                  `copy process ignored ${String(ent)} - this may cause ` +
                    `problems in AutoCAD`,
                );
              } else {
                throw e;
              }
            } else {
              throw e;
            }
          }
        }
      }
      entity._data = data;
    } else {
      entity._data = new Map(this._data);
    }
  }

  /** Returns handle mapping for in-object copies. */
  getHandleMapping(clone: Dictionary): Map<string, string> {
    const handleMapping = new Map<string, string>();
    if (!this.isHardOwner) {
      return handleMapping;
    }
    for (const [key, entity] of this.items()) {
      if (!(entity instanceof DXFEntity)) {
        continue;
      }
      const copiedEntry = clone.get(key);
      if (copiedEntry instanceof DXFEntity) {
        handleMapping.set(entity.dxf.handle as string, copiedEntry.dxf.handle as string);
      }
    }
    return handleMapping;
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: ResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    if (this.isHardOwner) {
      return;
    }
    const data = new Map<string, string | DXFObject>();
    for (const [key, entity] of this.items()) {
      if (!(entity instanceof DXFEntity)) {
        continue;
      }
      const entityCopy = mapping.getReferenceOfCopy(entity.dxf.handle as string);
      if (entityCopy) {
        data.set(key, entity as unknown as DXFObject);
      }
    }
    clone._data = data;
  }

  override delSourceOfCopy(): void {
    super.delSourceOfCopy();
    for (const [, entity] of this.items()) {
      if (entity instanceof DXFEntity && entity.isAlive) {
        entity.delSourceOfCopy();
      }
    }
  }

  /**
   * Called by binding a new or copied dictionary to the document, bind hard
   * owned sub-entities to the same document and add them to the objects section.
   */
  override postBindHook(): void {
    if (!this.dxf.hard_owned) {
      return;
    }

    // copied or new dictionary:
    const doc = this.doc as unknown as DictionaryDoc | null;
    if (doc == null) {
      throw new Error("assert doc is not None");
    }
    const objectSection = doc.objects;
    const ownerHandle = this.dxf.handle;
    for (const [, entity] of this.items()) {
      if (!(entity instanceof DXFEntity)) {
        continue;
      }
      entity.dxf.owner = ownerHandle;
      factory.bind(entity, doc as never);
      // For a correct DXF export add entities to the objects section:
      objectSection.addObject(entity as unknown as DXFObject);
    }
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.fastLoadDxfattribs(
        dxf,
        acdb_dictionary_group_codes,
        1,
        { log: false },
      );
      this.loadDict(tags);
    }
    return dxf;
  }

  loadDict(tags: Tags): void {
    let entryHandle: string | null = null;
    let dictKey: string | null = null;
    let valueCode = VALUE_CODE;
    for (const { code, value } of tags) {
      if (SEARCH_CODES.has(code)) {
        // First store handles, because at this point, NOT all objects are
        // stored in the EntityDB, at first access convert the handle to a
        // DXFEntity object.
        valueCode = code;
        entryHandle = value as string;
      } else if (code === KEY_CODE) {
        dictKey = value as string;
      }
      if (dictKey && entryHandle) {
        // Store entity as handle string:
        this._data.set(dictKey, entryHandle);
        entryHandle = null;
        dictKey = null;
      }
    }
    // Use same value code as loaded:
    this._value_code = valueCode;
  }

  override postLoadHook(doc: unknown): (() => void) | null {
    super.postLoadHook(doc as never);
    const db = (doc as DictionaryDoc).entitydb;

    const resolved: [string, DXFEntity][] = [];
    if (this.length) {
      for (const [key, handle] of this.items()) {
        if (typeof handle !== "string") {
          continue;
        }
        const entity = db.get(handle);
        if (entity != null && entity.isAlive) {
          resolved.push([key, entity]);
        }
      }
      for (const [k, v] of resolved) {
        this.setItem(k, v as unknown as DXFObject);
      }
    }
    return null;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_dictionary.name);
    this.dxf.exportDxfAttribs(tagwriter, ["hard_owned", "cloning"]);
    this.exportDict(tagwriter);
  }

  exportDict(tagwriter: AbstractTagWriter): void {
    // key: dict key string
    // value: DXFEntity or handle as string
    // Ignore invalid handles at export, because removing can create an empty
    // dictionary, which is more a problem for AutoCAD than invalid handles.
    for (const [key, rawValue] of this._data) {
      tagwriter.writeTag2(KEY_CODE, key);
      // Value can be a handle string or a DXFEntity object:
      let value: unknown = rawValue;
      if (rawValue instanceof DXFEntity) {
        if (rawValue.isAlive) {
          value = rawValue.dxf.handle;
        } else {
          logger.debug(
            `Key "${key}" points to a destroyed entity in ${String(this)}, ` +
              `target replaced by "0" handle.`,
          );
          value = "0";
        }
      }
      // Use same value code as loaded:
      tagwriter.writeTag2(this._value_code, value);
    }
  }

  /**
   * Returns `true` if the dictionary is hard owner of entities. Hard owned
   * entities will be destroyed by deleting the dictionary.
   */
  get isHardOwner(): boolean {
    return Boolean(this.dxf.hard_owned);
  }

  /** Returns an iterable of all dictionary keys. */
  keys(): IterableIterator<string> {
    return this._data.keys();
  }

  /**
   * Returns an iterable for all dictionary entries as (key, entity) pairs. An
   * entity can be a handle string if the entity does not exist.
   */
  *items(): IterableIterator<[string, string | DXFObject | null | undefined]> {
    for (const key of this.keys()) {
      yield [key, this.get(key)]; // maybe handle -> DXFEntity
    }
  }

  /**
   * PORT: Python `self[key]`. The returned value can be a handle string if the
   * entity does not exist.
   *
   * @throws {DXFKeyError} `key` does not exist
   */
  at(key: string): string | DXFObject {
    if (this._data.has(key)) {
      return this._data.get(key)!;
    }
    throw new DXFKeyError(key);
  }

  /**
   * PORT: Python `self[key] = entity`. Only DXF objects stored in the OBJECTS
   * section are allowed as content; DXF entities stored in layouts are not.
   *
   * @throws {DXFTypeError} invalid DXF type
   */
  setItem(key: string, entity: string | DXFObject): void {
    this.add(key, entity);
  }

  /**
   * PORT: Python `del self[key]`.
   *
   * @throws {DXFKeyError} `key` does not exist
   */
  delItem(key: string): void {
    this.remove(key);
  }

  /** PORT: Python `key in self`. */
  has(key: string): boolean {
    return this._data.has(key);
  }

  /** PORT: `__len__` — count of dictionary entries. */
  get length(): number {
    return this._data.size;
  }

  /** PORT: `count = __len__`. */
  count(): number {
    return this.length;
  }

  /**
   * Returns the `DXFEntity` for `key`, if `key` exist else `default`. An entity
   * can be a handle string if the entity does not exist.
   */
  get(key: string, def: string | DXFObject | null = null): string | DXFObject | null | undefined {
    return this._data.has(key) ? this._data.get(key) : def;
  }

  /**
   * Returns the DICTIONARY key string for `entity` or an empty string if not
   * found.
   */
  findKey(entity: DXFEntity): string {
    for (const [key, entry] of this._data) {
      if (entry === (entity as unknown)) {
        return key;
      }
    }
    return "";
  }

  /**
   * Add entry (key, value). If the DICTIONARY is hard owner of its entries, the
   * `add` does NOT take ownership of the entity automatically.
   *
   * @throws {DXFValueError} invalid entity handle
   * @throws {DXFTypeError} invalid DXF type
   */
  add(key: string, entity: string | DXFObject): void {
    if (typeof entity === "string") {
      if (!isValidHandle(entity)) {
        throw new DXFValueError(`Invalid entity handle #${entity} for key ${key}`);
      }
    } else if (entity instanceof DXFGraphic) {
      const doc = this.doc as unknown as DictionaryDoc | null;
      if (doc != null && doc.isLoading) {
        // AutoCAD add-ons can store graphical entities in DICTIONARIES in the
        // OBJECTS section and AutoCAD does not complain - so just preserve them!
        // Example "ZJMC-288.dxf" in issue #585, add-on: "acdgnlsdraw.crx"?
        logger.warning(`Invalid entity ${String(entity)} in ${String(this)}`);
      } else {
        // Do not allow ezdxf users to add graphical entities to a DICTIONARY
        // object!
        throw new DXFTypeError(`Graphic entities not allowed: ${entity.dxftype()}`);
      }
    }
    this._data.set(key, entity);
  }

  /** Add entry (key, value) and take ownership. */
  takeOwnership(key: string, entity: DXFObject): void {
    this.add(key, entity);
    entity.dxf.owner = this.dxf.handle;
  }

  /**
   * Delete entry `key`. Destroys hard owned DXF entities.
   *
   * @throws {DXFKeyError} `key` does not exist
   */
  remove(key: string): void {
    const data = this._data;
    if (!data.has(key)) {
      throw new DXFKeyError(key);
    }

    if (this.isHardOwner) {
      const doc = this.doc as unknown as DictionaryDoc | null;
      if (doc == null) {
        throw new Error("assert self.doc is not None");
      }
      const entity = this.at(key);
      // Presumption: hard owned DXF objects always reside in the OBJECTS section.
      doc.objects.deleteEntity(entity as DXFEntity);
    }
    data.delete(key);
  }

  /**
   * Delete entry `key` if exists. Does not raise an exception if `key` doesn't
   * exist and does not destroy hard owned DXF entities.
   */
  discard(key: string): void {
    this._data.delete(key);
  }

  /** Delete all entries from the dictionary and destroys hard owned entities. */
  clear(): void {
    if (this.isHardOwner) {
      this.deleteHardOwnedEntries();
    }
    this._data.clear();
  }

  private deleteHardOwnedEntries(): void {
    // Presumption: hard owned DXF objects always reside in the OBJECTS section
    const objects = (this.doc as unknown as DictionaryDoc).objects;
    for (const [, entity] of this.items()) {
      if (entity instanceof DXFEntity) {
        objects.deleteEntity(entity);
      }
    }
  }

  /** Create a new sub-dictionary of type `Dictionary`. */
  addNewDict(key: string, hardOwned = false): Dictionary {
    const dxfDict = (this.doc as unknown as DictionaryDoc).objects.addDictionary({
      owner: this.dxf.handle as string,
      hardOwned,
    });
    this.add(key, dxfDict);
    return dxfDict;
  }

  /** Add a new `DictionaryVar`. */
  addDictVar(key: string, value: string): DictionaryVar {
    const newVar = (this.doc as unknown as DictionaryDoc).objects.addDictionaryVar({
      owner: this.dxf.handle as string,
      value,
    });
    this.add(key, newVar);
    return newVar;
  }

  /** Add a new `XRecord`. */
  addXrecord(key: string): XRecord {
    const newXrecord = (this.doc as unknown as DictionaryDoc).objects.addXrecord({
      owner: this.dxf.handle as string,
    });
    this.add(key, newXrecord as unknown as DXFObject);
    return newXrecord;
  }

  /** Set or add new `DictionaryVar`. */
  setOrAddDictVar(key: string, value: string): DictionaryVar {
    let dictVar: DictionaryVar;
    if (!this.has(key)) {
      dictVar = (this.doc as unknown as DictionaryDoc).objects.addDictionaryVar({
        owner: this.dxf.handle as string,
        value,
      });
      this.add(key, dictVar);
    } else {
      dictVar = this.get(key) as DictionaryVar;
      dictVar.dxf.value = String(value);
    }
    return dictVar;
  }

  /**
   * Add `obj` and set owner of `obj` to this dictionary. Graphical DXF entities
   * have to reside in a layout and therefore can not be owned by a `Dictionary`.
   *
   * @throws {DXFTypeError} `obj` has invalid DXF type
   */
  linkDxfObject(name: string, obj: DXFObject): void {
    if (!(obj instanceof DXFObject)) {
      throw new DXFTypeError(`invalid DXF type: ${(obj as DXFEntity).dxftype()}`);
    }
    this.add(name, obj);
    obj.dxf.owner = this.dxf.handle;
  }

  /** Get entry `key` or create a new `Dictionary`, if `key` not exist. */
  getRequiredDict(key: string, hardOwned = false): Dictionary {
    let dxfDict = this.get(key);
    if (dxfDict == null) {
      dxfDict = this.addNewDict(key, hardOwned);
    } else if (!(dxfDict instanceof Dictionary)) {
      throw new DXFStructureError(
        `expected a DICTIONARY entity, got ${String(dxfDict)} for key: ${key}`,
      );
    }
    return dxfDict as unknown as Dictionary;
  }

  override audit(auditor: Auditor): void {
    if (!this.isAlive) {
      return;
    }
    super.audit(auditor);
    this.removeKeysToMissingEntities(auditor);
  }

  private removeKeysToMissingEntities(auditor: Auditor): void {
    const trash: string[] = [];
    const db = auditor.entitydb as {
      has(handle: string | null): boolean;
    };
    for (const [key, entry] of this._data) {
      if (typeof entry === "string") {
        if (!db.has(entry)) {
          trash.push(key);
        }
      } else if (entry.isAlive) {
        if (!db.has(entry.dxf.handle as string)) {
          trash.push(key);
          continue;
        }
      } else {
        // entity is destroyed, remove key
        trash.push(key);
      }
    }
    for (const key of trash) {
      this._data.delete(key);
      auditor.fixedError(
        AuditError.INVALID_DICTIONARY_ENTRY,
        `Removed entry "${key}" with invalid handle in ${String(this)}`,
        this,
        key,
      );
    }
  }

  override destroy(): void {
    if (!this.isAlive) {
      return;
    }
    if (this.isHardOwner) {
      this.deleteHardOwnedEntries();
    }
    super.destroy();
  }
}

export const acdb_dict_with_default: DefSubclass = new DefSubclass(
  "AcDbDictionaryWithDefault",
  {
    default: new DXFAttr(340),
  },
);
const acdb_dict_with_default_group_codes = groupCodeMapping(acdb_dict_with_default);

export class DictionaryWithDefault extends Dictionary {
  static override DXFTYPE = "ACDBDICTIONARYWDFLT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_dictionary,
    acdb_dict_with_default,
  );

  // PORT: "private by convention" upstream attribute; kept as a public field so
  // ported tests can set it directly (like `d._default = DXFEntity()`).
  _default: string | DXFObject | null;

  constructor() {
    super();
    this._default = null;
  }

  override copyData(entity: this, copyStrategy: CopyStrategy = default_copy): void {
    super.copyData(entity, copyStrategy);
    entity._default = this._default;
  }

  override postLoadHook(doc: unknown): (() => void) | null {
    // Set _default to None if default object not exist - audit() replaces a not
    // existing default object by a placeholder object. AutoCAD ignores not
    // existing default objects!
    this._default =
      ((doc as DictionaryDoc).entitydb.get(this.dxf.default as string) as
        | DXFObject
        | undefined
        | null) ?? null;
    return super.postLoadHook(doc);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_dict_with_default_group_codes, 2);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_dict_with_default.name);
    this.dxf.exportDxfAttribs(tagwriter, "default");
  }

  /** PORT: Python `self[key]` — never raises, returns the default entry. */
  override at(key: string): string | DXFObject {
    return this.get(key) as string | DXFObject;
  }

  /**
   * Returns `DXFEntity` for `key` or the predefined dictionary wide
   * `dxf.default` entity if `key` does not exist or `null` if default value also
   * not exist.
   *
   * PORT: the `default` argument is ignored, it exists only for API
   * compatibility (upstream substitutes `self._default`).
   */
  override get(
    _key: string,
    _def: string | DXFObject | null = null,
  ): string | DXFObject | null | undefined {
    return super.get(_key, this._default);
  }

  /** Set dictionary wide default entry. */
  setDefault(defaultEntry: DXFObject): void {
    this._default = defaultEntry;
    this.dxf.default = (this._default as DXFObject).dxf.handle;
  }

  override audit(auditor: Auditor): void {
    const createMissingDefaultObject = (): void => {
      const placeholder = (this.doc as unknown as DictionaryDoc).objects.addPlaceholder({
        owner: this.dxf.handle as string,
      });
      this.setDefault(placeholder);
      auditor.fixedError(
        AuditError.CREATED_MISSING_OBJECT,
        `Created missing default object in ${String(this)}.`,
      );
    };

    if (
      this._default == null ||
      (this._default instanceof DXFEntity && !this._default.isAlive)
    ) {
      const db = auditor.entitydb as { locked?: boolean };
      if (db.locked) {
        auditor.addPostAuditJob(createMissingDefaultObject);
      } else {
        createMissingDefaultObject();
      }
    }
    super.audit(auditor);
  }
}

export const acdb_dict_var: DefSubclass = new DefSubclass("DictionaryVariables", {
  schema: new DXFAttr(280, { default: 0 }),
  // Object schema number (currently set to 0)
  value: new DXFAttr(1, { default: "" }),
});
const acdb_dict_var_group_codes = groupCodeMapping(acdb_dict_var);

/**
 * DICTIONARYVAR objects are used by AutoCAD to store named values in the
 * database for setvar / getvar purposes without adding entries to the DXF HEADER
 * section.
 */
export class DictionaryVar extends DXFObject {
  static override DXFTYPE = "DICTIONARYVAR";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_dict_var);

  /** Get/set the value of the `DictionaryVar` as string. */
  get value(): string {
    return this.dxf.get("value", "") as string;
  }

  set value(data: string) {
    this.dxf.set("value", String(data));
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_dict_var_group_codes, 1);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_dict_var.name);
    this.dxf.exportDxfAttribs(tagwriter, ["schema", "value"]);
  }
}

// PORT: `@factory.register_entity` — self-register at module load in upstream
// decorator order.
factory.registerEntity(Dictionary as unknown as typeof DXFEntity);
factory.registerEntity(DictionaryWithDefault as unknown as typeof DXFEntity);
factory.registerEntity(DictionaryVar as unknown as typeof DXFEntity);
