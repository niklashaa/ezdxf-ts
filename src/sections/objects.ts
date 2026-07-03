// Copyright (c) 2011-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/objects.py — the OBJECTS section: entity space of DXF
// objects, root dictionary bootstrap, the object-management table setup, and the
// dictionary/xrecord/placeholder creator API. See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W5).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `doc` is the not-yet-complete `Drawing` (phase 4 W6); typed structurally
//   (`ObjectsSectionDoc`) with just `entitydb` + `dxfversion` + `isLoading`. The
//   `_Sanitizer` collections (`materials`/`mline_styles`/…) are only reached by
//   the deferred `reorg`, so they are not part of the structural type.
// * The creator methods `addDictionary` / `addDictionaryWithDefault` /
//   `addDictionaryVar` / `addXrecord` / `addPlaceholder` take an OPTIONS OBJECT
//   ({ owner, hardOwned, value, … }) instead of upstream's positional arguments.
//   This matches the already-ported `Dictionary` doc contract (dictionary.ts
//   `DictionaryDoc`) and the xdict un-stub, so the whole cluster stays
//   consistent; behavior is identical.
// * `_Sanitizer` (owner-handle restore, orphan removal, known-dictionary
//   validation, required-structure recreation) is ported (phase 6, with the real
//   `Auditor`); `reorg` runs it and the `audit` path is fully exercised by
//   tests/document/408 and the whole-document `Auditor.run`.
// * The IMAGEDEF / UNDERLAY / GEODATA / RASTER / WIPEOUT helpers reference
//   entities not ported yet (phase 5) and throw a PORT error.

import { Dictionary, type DictionaryWithDefault, DictionaryVar } from "../entities/dictionary.js";
import * as factory from "../entities/factory.js";
import { DXFObject, is_dxf_object, XRecord, Placeholder } from "../entities/dxfobj.js";
import { DXFTagStorage, DXFEntity } from "../entities/dxfentity.js";
import {
  DXFStructureError,
  DXFTypeError,
  DXFValueError,
  RASTER_UNITS,
  REVERSE_RASTER_UNITS,
} from "../lldxf/const.js";
import type {
  ImageDef,
  ImageDefReactor,
  RasterVariables,
  WipeoutVariables,
} from "../entities/image.js";
import type { UnderlayDefinition } from "../entities/underlay.js";
import { isHandle } from "../lldxf/validator.js";
import { EntitySpace, type EntityDB } from "../entitydb.js";
import { EntityQuery } from "../query.js";
import { UnderlayKeyGenerator } from "../tools/handle.js";
import { AuditError, Auditor } from "../audit.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: structural view of the (phase 4 W6) `Drawing` document. `objects` points
// back at this section on a real Drawing; created entities reach it through
// `doc.objects`.
export interface ObjectsSectionDoc {
  entitydb: EntityDB;
  dxfversion: string;
  isLoading: boolean;
}

export const _OBJECT_TABLE_NAMES: readonly string[] = [
  "ACAD_COLOR",
  "ACAD_GROUP",
  "ACAD_LAYOUT",
  "ACAD_MATERIAL",
  "ACAD_MLEADERSTYLE",
  "ACAD_MLINESTYLE",
  "ACAD_PLOTSETTINGS",
  "ACAD_PLOTSTYLENAME",
  "ACAD_SCALELIST",
  "ACAD_TABLESTYLE",
  "ACAD_VISUALSTYLE",
];

export const KNOWN_DICT_CONTENT: Record<string, string> = {
  ACAD_COLOR: "DBCOLOR",
  ACAD_GROUP: "GROUP",
  ACAD_IMAGE_DICT: "IMAGEDEF",
  ACAD_DETAILVIEWSTYLE: "ACDBDETAILVIEWSTYLE",
  ACAD_LAYOUT: "LAYOUT",
  ACAD_MATERIAL: "MATERIAL",
  ACAD_MLEADERSTYLE: "MLEADERSTYLE",
  ACAD_MLINESTYLE: "MLINESTYLE",
  ACAD_PLOTSETTINGS: "PLOTSETTINGS",
  ACAD_RENDER_ACTIVE_SETTINGS: "MENTALRAYRENDERSETTINGS",
  ACAD_SCALELIST: "SCALE",
  ACAD_SECTIONVIEWSTYLE: "ACDBSECTIONVIEWSTYLE",
  ACAD_TABLESTYLE: "TABLESTYLE",
  ACAD_PDFDEFINITIONS: "PDFDEFINITION",
  ACAD_DWFDEFINITIONS: "DWFDEFINITION",
  ACAD_DGNDEFINITIONS: "DGNDEFINITION",
  ACAD_VISUALSTYLE: "VISUALSTYLE",
  AcDbVariableDictionary: "DICTIONARYVAR",
};

// PORT: `logging.getLogger("ezdxf")` — no-ops like the other ported modules.
const logger = {
  debug(_msg: string): void {},
  info(_msg: string): void {},
};

export class ObjectsSection {
  doc: ObjectsSectionDoc;
  underlayKeyGenerator: UnderlayKeyGenerator;
  private _entity_space: EntitySpace;

  constructor(doc: ObjectsSectionDoc, entities?: Iterable<DXFObject> | null) {
    this.doc = doc;
    this.underlayKeyGenerator = new UnderlayKeyGenerator();
    this._entity_space = new EntitySpace();
    if (entities != null) {
      this._build(entities[Symbol.iterator]());
    }
  }

  /** Returns drawing entity database. (internal API) */
  get entitydb(): EntityDB {
    return this.doc.entitydb;
  }

  /** Returns entity space. (internal API) */
  getEntitySpace(): EntitySpace {
    return this._entity_space;
  }

  nextUnderlayKey(checkfunc: (k: string) => boolean = () => true): string {
    for (;;) {
      const key = this.underlayKeyGenerator.next();
      if (checkfunc(key)) {
        return key;
      }
    }
  }

  private _build(entities: Iterator<DXFObject>): void {
    const sectionHead = entities.next().value as DXFTagStorage;

    if (
      sectionHead.dxftype() !== "SECTION" ||
      !sectionHead.baseClass[1]!.isEqual([2, "OBJECTS"])
    ) {
      throw new DXFStructureError(
        "Critical structure error in the OBJECTS section.",
      );
    }

    for (;;) {
      const next = entities.next();
      if (next.done) {
        break;
      }
      // No check for valid entities here:
      // Use the audit or the recover module to fix invalid DXF files!
      this._entity_space.add(next.value as unknown as DXFEntity);
    }
  }

  /** Export DXF entity by `tagwriter`. (internal API) */
  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeStr("  0\nSECTION\n  2\nOBJECTS\n");
    this._entity_space.exportDxf(tagwriter);
    tagwriter.writeTag2(0, "ENDSEC");
  }

  /**
   * Create new DXF object, add it to the entity database and to the entity
   * space. (internal API)
   */
  newEntity(_type: string, dxfattribs: Record<string, unknown>): DXFObject {
    const dxfEntity = factory.createDbEntry(
      _type,
      dxfattribs,
      this.doc as unknown as factory.DrawingLike,
    );
    this._entity_space.add(dxfEntity);
    return dxfEntity as unknown as DXFObject;
  }

  /** Remove `entity` from entity space and destroy object. (internal API) */
  deleteEntity(entity: DXFObject): void {
    this._entity_space.remove(entity as unknown as DXFEntity);
    this.entitydb.deleteEntity(entity as unknown as DXFEntity);
  }

  /** Delete all DXF objects. (internal API) */
  deleteAllEntities(): void {
    const db = this.entitydb;
    for (const entity of this._entity_space) {
      db.deleteEntity(entity);
    }
    this._entity_space.clear();
  }

  /**
   * Create a root dictionary. Has to be the first object in the objects
   * section. (internal API)
   */
  setupRootdict(): Dictionary {
    if (this.length) {
      throw new DXFStructureError(
        "Can not create root dictionary in none empty objects section.",
      );
    }
    logger.debug("Creating ROOT dictionary.");
    // root directory has no owner
    return this.addDictionary({ owner: "0", hardOwned: false });
  }

  /** Setup required management tables. (internal API) */
  setupObjectManagementTables(rootdict: Dictionary): void {
    const setupPlotStyleNameTable = (): void => {
      const plotStyleNameDict = this.addDictionaryWithDefault({
        owner: rootdict.dxf.handle as string,
        hardOwned: false,
      });
      const placeholder = this.addPlaceholder({
        owner: plotStyleNameDict.dxf.handle as string,
      });
      plotStyleNameDict.setDefault(placeholder);
      plotStyleNameDict.setItem("Normal", placeholder);
      rootdict.setItem("ACAD_PLOTSTYLENAME", plotStyleNameDict);
    };

    const restoreTableHandle = (tableName: string, handle: string): void => {
      // The original object table does not exist, but the handle is maybe used
      // by some DXF entities. Try to restore the original table handle.
      const newTable = rootdict.get(tableName);
      if (
        newTable instanceof Dictionary &&
        this.doc.entitydb.resetHandle(newTable as unknown as DXFEntity, handle)
      ) {
        logger.debug(`reset handle of table ${tableName} to #${handle}`);
      }
    };

    // check required object tables:
    for (const name of _OBJECT_TABLE_NAMES) {
      // Dictionary: existing table object
      // str: handle of not existing table object
      // null/undefined: no entry in the rootdict for "name"
      const table = rootdict.get(name);
      if (table instanceof Dictionary) {
        continue; // skip existing tables
      }

      logger.info(`creating ${name} dictionary`);
      if (name === "ACAD_PLOTSTYLENAME") {
        setupPlotStyleNameTable();
      } else {
        rootdict.addNewDict(name, false);
      }

      if (typeof table === "string" && isHandle(table)) {
        restoreTableHandle(name, table);
      }
    }
  }

  /** Add `entity` to OBJECTS section. (internal API) */
  addObject(entity: DXFObject): void {
    if (is_dxf_object(entity as unknown as DXFEntity)) {
      this._entity_space.add(entity as unknown as DXFEntity);
    } else {
      throw new DXFTypeError(
        `invalid DXF type ${entity.dxftype()} for OBJECTS section`,
      );
    }
  }

  /** Add DXF object with reactor. (internal API) */
  addDxfObjectWithReactor(
    dxftype: string,
    dxfattribs: Record<string, unknown>,
  ): DXFObject {
    const dxfobject = this.newEntity(dxftype, dxfattribs);
    dxfobject.setReactors([dxfattribs["owner"] as string]);
    return dxfobject;
  }

  purge(): void {
    this._entity_space.purge();
  }

  // start of public interface

  /**
   * Returns the root DICTIONARY, or as AutoCAD calls it: the named DICTIONARY.
   */
  get rootdict(): Dictionary {
    if (this.length) {
      return this._entity_space.at(0) as unknown as Dictionary;
    }
    return this.setupRootdict();
  }

  /** PORT: `__len__` — the count of all DXF objects in the OBJECTS section. */
  get length(): number {
    return this._entity_space.length;
  }

  /** PORT: `__iter__` — iterator of all DXF objects in the OBJECTS section. */
  *[Symbol.iterator](): IterableIterator<DXFObject> {
    yield* this._entity_space as Iterable<unknown> as Iterable<DXFObject>;
  }

  /**
   * PORT: `__getitem__` — get entity at `index` (negative indices supported).
   * Upstream also accepts slices; slicing is deferred (no ported test needs it).
   */
  at(index: number): DXFObject {
    return this._entity_space.at(index) as unknown as DXFObject;
  }

  /**
   * PORT: `__contains__` — returns `true` if `entity` (a `DXFObject` or a handle
   * hex string) is stored in the OBJECTS section.
   */
  has(entity: DXFObject | string): boolean {
    let target: DXFEntity | undefined;
    if (typeof entity === "string") {
      target = this.entitydb.get(entity);
      if (target === undefined) {
        return false;
      }
    } else {
      target = entity as unknown as DXFEntity;
    }
    for (const e of this._entity_space) {
      if (e === target) {
        return true;
      }
    }
    return false;
  }

  /** Get all DXF objects matching the entity query string. */
  query(query = "*"): EntityQuery {
    return new EntityQuery(this[Symbol.iterator]() as unknown as Iterable<DXFEntity>, query);
  }

  /** Audit and repair OBJECTS section. */
  audit(auditor: Auditor): void {
    if (this.doc !== (auditor as { doc: unknown }).doc) {
      throw new Error("Auditor for different DXF document.");
    }
    for (const entity of this._entity_space) {
      if (!is_dxf_object(entity)) {
        auditor.fixedError(
          AuditError.REMOVED_INVALID_DXF_OBJECT,
          `Removed invalid DXF entity ${String(entity)} from OBJECTS section.`,
        );
        auditor.trash(entity);
      }
    }
    this.reorg(auditor);
    this._entity_space.audit(auditor);
  }

  /**
   * Add new `Dictionary` object.
   *
   * PORT: options object instead of positional `(owner, hard_owned)`.
   */
  addDictionary(opts: { owner?: string; hardOwned?: boolean } = {}): Dictionary {
    const owner = opts.owner ?? "0";
    const hardOwned = opts.hardOwned ?? true;
    const entity = this.newEntity("DICTIONARY", {
      owner,
      hard_owned: hardOwned,
    });
    return entity as unknown as Dictionary;
  }

  /**
   * Add new `DictionaryWithDefault` object.
   *
   * PORT: options object instead of positional `(owner, default, hard_owned)`.
   */
  addDictionaryWithDefault(
    opts: { owner?: string; default?: string; hardOwned?: boolean } = {},
  ): DictionaryWithDefault {
    const owner = opts.owner ?? "0";
    const def = opts.default ?? "0";
    const hardOwned = opts.hardOwned ?? true;
    const entity = this.newEntity("ACDBDICTIONARYWDFLT", {
      owner,
      default: def,
      hard_owned: hardOwned,
    });
    return entity as unknown as DictionaryWithDefault;
  }

  /**
   * Add a new `DictionaryVar` object.
   *
   * PORT: options object instead of positional `(owner, value)`.
   */
  addDictionaryVar(opts: { owner?: string; value?: string } = {}): DictionaryVar {
    const owner = opts.owner ?? "0";
    const value = opts.value ?? "";
    return this.newEntity("DICTIONARYVAR", { owner, value }) as unknown as DictionaryVar;
  }

  /**
   * Add a new `XRecord` object.
   *
   * PORT: options object instead of positional `(owner)`.
   */
  addXrecord(opts: { owner?: string } = {}): XRecord {
    const owner = opts.owner ?? "0";
    return this.newEntity("XRECORD", { owner }) as unknown as XRecord;
  }

  /**
   * Add a new `Placeholder` object.
   *
   * PORT: options object instead of positional `(owner)`.
   */
  addPlaceholder(opts: { owner?: string } = {}): Placeholder {
    const owner = opts.owner ?? "0";
    return this.newEntity("ACDBPLACEHOLDER", { owner }) as unknown as Placeholder;
  }

  // end of public interface

  /**
   * Set raster variables.
   *
   * @param frame 0 = do not show image frame; 1 = show image frame
   * @param quality 0 = draft; 1 = high
   * @param units units for inserting images (see {@link RASTER_UNITS})
   */
  setRasterVariables(frame = 0, quality = 1, units = "m"): void {
    const units_ = RASTER_UNITS[units] ?? 0;
    if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
      const rasterVars = this.addDxfObjectWithReactor("RASTERVARIABLES", {
        owner: this.rootdict.dxf.handle as string,
        frame,
        quality,
        units: units_,
      }) as unknown as RasterVariables;
      this.rootdict.setItem("ACAD_IMAGE_VARS", rasterVars as unknown as DXFObject);
    } else {
      const rasterVars = this.rootdict.at("ACAD_IMAGE_VARS") as unknown as RasterVariables;
      rasterVars.dxf.frame = frame;
      rasterVars.dxf.quality = quality;
      rasterVars.dxf.units = units_;
    }
  }

  getRasterVariables(): [number, number, string] {
    if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
      return [0, 1, "none"];
    }
    const rasterVars = this.rootdict.at("ACAD_IMAGE_VARS") as unknown as RasterVariables;
    return [
      rasterVars.dxf.frame as number,
      rasterVars.dxf.quality as number,
      REVERSE_RASTER_UNITS[rasterVars.dxf.units as number] ?? "none",
    ];
  }

  /**
   * Set wipeout variables.
   *
   * @param frame 0 = do not show image frame; 1 = show image frame
   */
  setWipeoutVariables(frame = 0): void {
    if (!this.rootdict.has("ACAD_WIPEOUT_VARS")) {
      const wipeoutVars = this.addDxfObjectWithReactor("WIPEOUTVARIABLES", {
        owner: this.rootdict.dxf.handle as string,
        frame: Math.trunc(frame),
      }) as unknown as WipeoutVariables;
      this.rootdict.setItem("ACAD_WIPEOUT_VARS", wipeoutVars as unknown as DXFObject);
    } else {
      const wipeoutVars = this.rootdict.at(
        "ACAD_WIPEOUT_VARS",
      ) as unknown as WipeoutVariables;
      wipeoutVars.dxf.frame = Math.trunc(frame);
    }
  }

  getWipeoutFrameSetting(): number {
    if (!this.rootdict.has("ACAD_WIPEOUT_VARS")) {
      return 0;
    }
    const wipeoutVars = this.rootdict.at(
      "ACAD_WIPEOUT_VARS",
    ) as unknown as WipeoutVariables;
    return wipeoutVars.dxf.frame as number;
  }

  /**
   * Add an {@link ImageDef} entity to the drawing (OBJECTS section).
   *
   * @param filename image file name (absolute path works best for AutoCAD)
   * @param sizeInPixel image size in pixel as (x, y) tuple
   * @param name image name for internal use, undefined for using filename
   */
  addImageDef(
    filename: string,
    sizeInPixel: readonly [number, number],
    name?: string,
  ): ImageDef {
    if (name === undefined) {
      name = filename;
    }
    const imageDict = this.rootdict.getRequiredDict("ACAD_IMAGE_DICT");
    const imageDef = this.addDxfObjectWithReactor("IMAGEDEF", {
      owner: imageDict.dxf.handle as string,
      filename,
      image_size: sizeInPixel,
    });
    imageDict.setItem(name, imageDef);
    return imageDef as unknown as ImageDef;
  }

  /** Add required IMAGEDEF_REACTOR object for IMAGEDEF object. (internal API) */
  addImageDefReactor(imageHandle: string): ImageDefReactor {
    const imageDefReactor = this.newEntity("IMAGEDEF_REACTOR", {
      owner: imageHandle,
      image_handle: imageHandle,
    });
    return imageDefReactor as unknown as ImageDefReactor;
  }

  /**
   * Add an {@link UnderlayDefinition} entity to the drawing (OBJECTS section).
   * `filename` is the underlay file name as relative or absolute path and `fmt`
   * as string (pdf, dwf, dgn). The underlay definition is required to create an
   * underlay reference.
   *
   * @param filename underlay file name
   * @param fmt file format as string 'pdf' | 'dwf' | 'dgn'
   * @param name pdf format = page number to display; dgn format = 'default'; dwf = ????
   */
  addUnderlayDef(filename: string, fmt = "pdf", name?: string): UnderlayDefinition {
    fmt = fmt.toUpperCase();
    let underlayDictName: string;
    let underlayDefEntity: string;
    if (fmt === "PDF" || fmt === "DWF" || fmt === "DGN") {
      underlayDictName = `ACAD_${fmt}DEFINITIONS`;
      underlayDefEntity = `${fmt}DEFINITION`;
    } else {
      throw new DXFValueError(`Unsupported file format: '${fmt}'`);
    }

    if (name === undefined) {
      if (fmt === "PDF") {
        name = "1"; // Display first page by default
      } else if (fmt === "DGN") {
        name = "default";
      } else {
        name = "Model"; // Display model space for DWF ???
      }
    }

    const underlayDict = this.rootdict.getRequiredDict(underlayDictName);
    const underlayDef = this.newEntity(underlayDefEntity, {
      owner: underlayDict.dxf.handle as string,
      filename,
      name,
    });

    // auto-generated underlay key
    const key = this.nextUnderlayKey((k) => !underlayDict.has(k));
    underlayDict.setItem(key, underlayDef);
    return underlayDef as unknown as UnderlayDefinition;
  }

  /**
   * Creates a new GeoData entity — it resides in the OBJECTS section and is
   * linked to a layout by an extension dictionary in its BLOCK_RECORD.
   * Requires DXF R2010+.
   */
  addGeodata(owner = "0", dxfattribs?: Record<string, unknown>): DXFObject {
    return this.addDxfObjectWithReactor("GEODATA", {
      ...(dxfattribs ?? {}),
      owner,
    });
  }

  /** Validate and recreate the integrity of the OBJECTS section. */
  reorg(auditor?: Auditor): Auditor {
    if (auditor == null) {
      if (this.doc == null) {
        throw new Error("valid document required");
      }
      auditor = new Auditor(this.doc as unknown as import("../document.js").Drawing);
    }
    const sanitizer = new _Sanitizer(auditor, this);
    sanitizer.execute();
    return auditor;
  }
}

// PORT: structural view of the object-collection API touched by
// `create_required_structures` on the real `Drawing`.
interface ObjectCollectionLike {
  updateObjectDict(): void;
  createRequiredEntries?(): void;
}
interface SanitizerDoc {
  materials: ObjectCollectionLike;
  mline_styles: ObjectCollectionLike;
  mleader_styles: ObjectCollectionLike;
  groups: ObjectCollectionLike;
}

/**
 * PORT of `_Sanitizer` — validate and recreate the integrity of the OBJECTS
 * section: restore dictionary-entry owner handles, drop invalid entries from
 * the known object-management dictionaries, remove orphaned dictionaries, and
 * recreate the required object-management structures.
 */
class _Sanitizer {
  objects: ObjectsSection;
  auditor: Auditor;
  rootdict: Dictionary;
  removedEntity = true;

  constructor(auditor: Auditor, objects: ObjectsSection) {
    this.objects = objects;
    this.auditor = auditor;
    this.rootdict = objects.rootdict;
  }

  *dictionaries(): IterableIterator<Dictionary> {
    for (const d of this.objects) {
      if (d instanceof Dictionary) {
        yield d;
      }
    }
  }

  execute(maxLoops = 100): void {
    this.restoreOwnerHandlesOfDictionaryEntries();
    this.validateKnownDictionaries();
    let loops = 0;
    this.removedEntity = true;
    while (this.removedEntity && loops < maxLoops) {
      loops += 1;
      this.removedEntity = false;
      this.removeOrphanedDictionaries();
      // Run audit on all entities of the OBJECTS section to take the removed
      // dictionaries into account.
      this.auditObjects();
    }
    this.createRequiredStructures();
  }

  restoreOwnerHandlesOfDictionaryEntries(): void {
    const entitydb = this.auditor.entitydb!;
    for (const dictionary of this.dictionaries()) {
      const purge: string[] = []; // list of keys to discard
      const dictHandle = dictionary.dxf.handle as string;
      const reclaimEntity = (entity: DXFEntity): void => {
        entity.dxf.owner = dictHandle;
        this.auditor.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Fixed invalid owner handle of ${String(entity)}.`,
        );
      };
      const purgeKey = (key: string): void => {
        purge.push(key);
        this.auditor.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Removed invalid key ${key} in ${String(dictionary)}.`,
        );
      };
      for (const [key, entity] of dictionary.items()) {
        if (typeof entity === "string" || entity == null) {
          // handle is not resolved -> entity does not exist
          purgeKey(key);
          continue;
        }
        const ownerHandle = entity.dxf.get("owner") as string | undefined;
        if (ownerHandle === dictHandle) {
          continue;
        }
        const parentDict = entitydb.get(ownerHandle as string);
        if (
          parentDict instanceof Dictionary &&
          parentDict.findKey(entity as unknown as DXFEntity)
        ) {
          // entity belongs to parentDict, discard key
          purgeKey(key);
        } else {
          reclaimEntity(entity as unknown as DXFEntity);
        }
      }
      for (const key of purge) {
        dictionary.discard(key);
      }
    }
  }

  removeOrphanedDictionaries(): void {
    const entitydb = this.auditor.entitydb!;
    const rootdict = this.rootdict;
    const killDictionary = (dictionary: Dictionary): void => {
      entitydb.discard(dictionary as unknown as DXFEntity);
      dictionary.silentKill();
    };
    for (const dictionary of this.dictionaries()) {
      if (dictionary === rootdict) {
        continue;
      }
      const owner = entitydb.get(dictionary.dxf.get("owner") as string);
      if (owner == null) {
        // owner does not exist: a DICTIONARY without an owner has no purpose and
        // the owner can not be determined, except by searching all dictionaries
        // for an entry that references this DICTIONARY, which is done in
        // restoreOwnerHandlesOfDictionaryEntries().
        killDictionary(dictionary);
        continue;
      }
      if (!(owner instanceof Dictionary)) {
        continue;
      }
      const key = owner.findKey(dictionary as unknown as DXFEntity);
      if (!key) {
        // owner dictionary has no entry for this dict
        killDictionary(dictionary);
      }
    }
  }

  validateKnownDictionaries(): void {
    const auditor = this.auditor;
    for (const [dictName, expectedType] of Object.entries(KNOWN_DICT_CONTENT)) {
      const objectDict = this.rootdict.get(dictName);
      if (!(objectDict instanceof Dictionary)) {
        continue;
      }
      const purgeKeys: string[] = [];
      for (const [key, entry] of objectDict.items()) {
        if (
          entry instanceof DXFEntity &&
          entry.dxftype() !== expectedType
        ) {
          auditor.fixedError(
            AuditError.REMOVED_INVALID_DXF_OBJECT,
            `Removed invalid type ${String(entry)} from ` +
              `${String(objectDict)}<${dictName}>, expected type ${expectedType}`,
          );
          purgeKeys.push(key);
          auditor.trash(entry);
        }
      }
      for (const key of purgeKeys) {
        objectDict.discard(key);
      }
    }
  }

  createRequiredStructures(): void {
    this.objects.setupObjectManagementTables(this.rootdict);
    const doc = this.objects.doc as unknown as SanitizerDoc;
    // update ObjectCollections:
    doc.materials.updateObjectDict();
    doc.materials.createRequiredEntries?.();
    doc.mline_styles.updateObjectDict();
    doc.mline_styles.createRequiredEntries?.();
    doc.mleader_styles.updateObjectDict();
    doc.mleader_styles.createRequiredEntries?.();
    doc.groups.updateObjectDict();
  }

  cleanupEntitydb(): void {
    this.auditor.emptyTrashcan();
    this.auditor.entitydb!.purge();
  }

  auditObjects(): void {
    this.cleanupEntitydb();
    const auditor = this.auditor;
    const currentDbSize = auditor.entitydb!.length;

    for (const entity of this.objects) {
      if (!(entity as unknown as DXFEntity).dxf.hasattr("owner")) {
        // checkOwnerExist() ignores entities without owner handle
        auditor.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Deleted ${String(entity)} entity without owner handle.`,
        );
        auditor.trash(entity as unknown as DXFEntity);
        continue;
      }
      auditor.checkOwnerExist(entity as unknown as DXFEntity);
      (entity as unknown as DXFEntity).audit(auditor);
    }

    auditor.emptyTrashcan();
    if (currentDbSize !== auditor.entitydb!.length) {
      this.removedEntity = true;
    }
  }
}
