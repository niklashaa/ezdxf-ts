// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entitydb.py — `EntityDB` (the handle → entity database) plus its
// inner `Trashcan`, and `EntitySpace` (the ordered entity container backing
// model/paper space and block layouts). See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `__getitem__` / `__setitem__` / `__delitem__` / `__contains__` / `__len__`
//   → `getItem` / `setItem` / `delItem` / `has` / `length`. `__iter__` yields
//   handles (Python `__iter__` returns `keys()`).
// * `getItem` throws a native `Error` for a missing handle, mirroring Python
//   `dict.__getitem__` raising the built-in `KeyError` (not a DXF error).
// * `setItem` throws a native `Error` for an invalid handle, mirroring Python
//   `raise ValueError` (built-in, outside DXF context per CONVENTIONS.md).
// * `Trashcan` is Python's `@contextmanager` (`with db.trashcan() as trash:`).
//   Reproduced as `trashcan(callback)` (the xdata.ts `withContext` pattern):
//   the callback runs with a fresh trashcan, which is cleared on return.
// * `audit` is typed against the `src/audit.ts` `Auditor` stub — it only calls
//   `auditor.fixedError`, so the whole integrity-restore logic ports faithfully
//   without a real Auditor. `duplicate_entity` needs a live `Drawing`
//   (`doc.objects`), typed structurally here; exercised in phase 4.
// * `_database.set(handle, null)` in `audit` mirrors upstream's
//   `self._database[handle] = None  # type: ignore` (temporarily parks a value
//   so the trashcan does not destroy the recovered entity).
// ============================================================================

import { HandleGenerator } from "./tools/handle.js";
import { isValidHandle } from "./lldxf/types.js";
import { DXFEntity } from "./entities/dxfentity.js";
import { DXFObject } from "./entities/dxfobj.js";
import { AuditError, type Auditor } from "./audit.js";
import { DXFInternalEzdxfError } from "./lldxf/const.js";
import * as factory from "./entities/factory.js";
import type { DrawingLike } from "./entities/factory.js";
import { EntityQuery } from "./query.js";
import { default_copy } from "./entities/copy.js";
import type { AbstractTagWriter } from "./lldxf/tagwriter.js";

export const DATABASE_EXCLUDE: ReadonlySet<string> = new Set([
  "SECTION",
  "ENDSEC",
  "EOF",
  "TABLE",
  "ENDTAB",
  "CLASS",
  "ACDSRECORD",
  "ACDSSCHEMA",
]);

// PORT: sub-entity capable entities expose these methods; typed structurally so
// the presence check (`hasattr`) stays a runtime feature test like upstream.
interface HasSubEntities {
  addSubEntitiesToEntitydb?(db: EntityDB): void;
  processSubEntities?(fn: (e: DXFEntity) => void): void;
}

/** Store handles to entities which should be deleted later. */
export class Trashcan {
  private _database: Map<string, DXFEntity>;
  private _handles: Set<string> = new Set();

  constructor(db: EntityDB) {
    this._database = db.database;
  }

  /**
   * Put handle into trashcan to delete the entity later, this is required for
   * deleting entities while iterating the database.
   */
  add(handle: string): void {
    this._handles.add(handle);
  }

  /** Remove handles in trashcan from database and destroy entities if still alive. */
  clear(): void {
    const db = this._database;
    for (const handle of this._handles) {
      const entity = db.get(handle);
      if (entity && entity.isAlive) {
        entity.destroy();
      }
      if (db.has(handle)) {
        db.delete(handle);
      }
    }
    this._handles.clear();
  }
}

/**
 * A simple key/entity database.
 *
 * Every entity/object, except tables and sections, are represented as
 * DXFEntity or inherited types, these entities are stored in the DXF document
 * database, database-key is the `handle` as string.
 */
export class EntityDB {
  private _database: Map<string, DXFEntity> = new Map();
  // DXF handle generator:
  handles = new HandleGenerator();
  locked = false; // used only for debugging

  /** PORT: internal access to the underlying store (used by `Trashcan`). */
  get database(): Map<string, DXFEntity> {
    return this._database;
  }

  /**
   * PORT: `__getitem__`. Get entity by `handle`, does not filter destroyed
   * entities nor entities in the trashcan.
   *
   * @throws {Error} no entry for `handle` (Python built-in `KeyError`)
   */
  getItem(handle: string): DXFEntity {
    const entity = this._database.get(handle);
    if (entity === undefined) {
      throw new Error(handle);
    }
    return entity;
  }

  /** PORT: `__setitem__`. Set `entity` for `handle`. */
  setItem(handle: string, entity: DXFEntity): void {
    if (typeof handle !== "string") {
      throw new Error(`${typeof handle}`);
    }
    if (!(entity instanceof DXFEntity)) {
      throw new Error(`${typeof entity}`);
    }
    if (!entity.isAlive) {
      throw new Error("Can not store destroyed entity.");
    }
    if (this.locked) {
      throw new DXFInternalEzdxfError("Locked entity database.");
    }
    if (handle === "0" || !isValidHandle(handle)) {
      throw new Error(`Invalid handle ${handle}.`);
    }
    this._database.set(handle, entity);
  }

  /**
   * PORT: `__delitem__`. Delete entity by `handle`. Removes entity only from
   * database, does not destroy the entity.
   */
  delItem(handle: string): void {
    if (this.locked) {
      throw new DXFInternalEzdxfError("Locked entity database.");
    }
    if (!this._database.has(handle)) {
      // PORT: Python `del dict[missing]` raises KeyError.
      throw new Error(handle);
    }
    this._database.delete(handle);
  }

  /** PORT: `__contains__`. `true` if database contains `handle`. */
  has(handle: string | null): boolean {
    if (handle === null) {
      return false;
    }
    return this._database.has(handle);
  }

  /** PORT: `__len__`. Count of database items. */
  get length(): number {
    return this._database.size;
  }

  /**
   * PORT: `__iter__`. Iterable of all handles, does filter destroyed entities
   * but not entities in the trashcan.
   */
  [Symbol.iterator](): IterableIterator<string> {
    return this.keys();
  }

  /**
   * Returns entity for `handle` or `undefined` if no entry exist, does not
   * filter destroyed entities.
   */
  get(handle: string): DXFEntity | undefined {
    return this._database.get(handle);
  }

  /** Returns next unique handle. */
  nextHandle(): string {
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const handle = this.handles.next();
      if (!this._database.has(handle)) {
        return handle;
      }
    }
  }

  /** Iterable of all handles, does filter destroyed entities. */
  *keys(): IterableIterator<string> {
    for (const [handle] of this.items()) {
      yield handle;
    }
  }

  /** Iterable of all entities, does filter destroyed entities. */
  *values(): IterableIterator<DXFEntity> {
    for (const [, entity] of this.items()) {
      yield entity;
    }
  }

  /** Iterable of all (handle, entity) pairs, does filter destroyed entities. */
  *items(): IterableIterator<[string, DXFEntity]> {
    for (const [handle, entity] of this._database) {
      if (entity != null && entity.isAlive) {
        yield [handle, entity];
      }
    }
  }

  /**
   * Add `entity` to database, assigns a new handle to the `entity` if
   * `entity.dxf.handle` is `null`. Adding the same entity multiple times is
   * possible and creates only a single database entry.
   */
  add(entity: DXFEntity): void {
    if (DATABASE_EXCLUDE.has(entity.dxftype())) {
      if (entity.dxf.handle != null) {
        // Mark existing entity handle as used to avoid reassigning the same
        // handle again.
        this.setItem(entity.dxf.handle as string, entity);
      }
      return;
    }
    // PORT: an unset handle is Python `None` — represented as `null` for
    // factory-created entities but `undefined` for tag-loaded DXFTagStorage
    // (no handle DXFAttr default). `== null` matches upstream `if handle is None`.
    let handle = entity.dxf.handle as string | null;
    if (handle == null) {
      handle = this.nextHandle();
      entity.updateHandle(handle);
    }
    this.setItem(handle, entity);

    // Add sub entities ATTRIB, VERTEX and SEQEND to database:
    // Add linked MTEXT columns to database:
    const sub = entity as unknown as HasSubEntities;
    if (typeof sub.addSubEntitiesToEntitydb === "function") {
      sub.addSubEntitiesToEntitydb(this);
    }
  }

  /** Remove `entity` from database and destroy the `entity`. */
  deleteEntity(entity: DXFEntity): void {
    if (entity.isAlive) {
      this.delItem(entity.dxf.handle as string);
      entity.destroy();
    }
  }

  /** Discard `entity` from database without destroying the `entity`. */
  discard(entity: DXFEntity): void {
    if (entity.isAlive) {
      const sub = entity as unknown as HasSubEntities;
      if (typeof sub.processSubEntities === "function") {
        sub.processSubEntities((e: DXFEntity) => this.discard(e));
      }

      const handle = entity.dxf.handle as string;
      if (this._database.has(handle)) {
        this._database.delete(handle);
        entity.dxf.handle = null;
      }
    }
  }

  /**
   * Duplicates `entity` and its sub entities (VERTEX, ATTRIB, SEQEND) and store
   * them with new handles in the entity database. Graphical entities have to be
   * added to a layout by `BaseLayout.addEntity`. DXF objects will automatically
   * be added to the OBJECTS section.
   *
   * A new owner handle will be set by adding the duplicated entity to a layout.
   *
   * @throws {CopyNotSupported} copying of `entity` is not supported
   */
  duplicateEntity(entity: DXFEntity): DXFEntity {
    const doc = entity.doc;
    if (doc == null) {
      throw new Error("valid DXF document required");
    }
    const newHandle = this.nextHandle();
    const newEntity = entity.copy(default_copy);
    newEntity.dxf.handle = newHandle;
    factory.bind(newEntity, doc as DrawingLike);
    if (newEntity instanceof DXFObject) {
      // add DXF objects automatically to the OBJECTS section
      (doc as DrawingLike).objects?.addObject(newEntity);
    }
    return newEntity;
  }

  /**
   * Restore database integrity:
   *
   * - restore database entries with modified handles (key != entity.dxf.handle)
   * - remove entities with invalid handles
   * - empty trashcan - destroy all entities in the trashcan
   * - removes destroyed database entries (purge)
   */
  audit(auditor: Auditor): void {
    if (this.locked) {
      throw new Error("Database is locked!");
    }
    const addEntities: DXFEntity[] = [];

    this.trashcan((trash) => {
      for (const [handle, entity] of this.items()) {
        // Destroyed entities are already filtered!
        if (!isValidHandle(handle)) {
          auditor.fixedError(
            AuditError.INVALID_ENTITY_HANDLE,
            `Removed entity ${entity.dxftype()} with invalid handle ` +
              `"${handle}" from entity database.`,
          );
          trash.add(handle);
        }
        if (handle !== entity.dxf.get("handle")) {
          // database handle != stored entity handle
          // prevent entity from being destroyed:
          this._database.set(handle, null as unknown as DXFEntity);
          trash.add(handle);
          addEntities.push(entity);
        }
      }
    });

    // Remove all destroyed entities from database:
    this.purge();

    for (const entity of addEntities) {
      const handle = entity.dxf.get("handle") as string | null;
      if (handle === null) {
        auditor.fixedError(
          AuditError.INVALID_ENTITY_HANDLE,
          `Removed entity ${entity.dxftype()} without handle from entity database.`,
        );
        continue;
      }
      if (!isValidHandle(handle) || handle === "0") {
        auditor.fixedError(
          AuditError.INVALID_ENTITY_HANDLE,
          `Removed entity ${entity.dxftype()} with invalid handle ` +
            `"${handle}" from entity database.`,
        );
        continue;
      }
      this.setItem(handle, entity);
    }
  }

  /** Returns a new trashcan, empty trashcan manually by `Trashcan.clear()`. */
  newTrashcan(): Trashcan {
    return new Trashcan(this);
  }

  /**
   * PORT: Python `@contextmanager trashcan()`. Runs `callback` with a new
   * trashcan, then empties it on return (mirrors `__enter__` / `__exit__`).
   * `try ... finally` is not required, in case of an exception the database is
   * maybe already in an unreliable state.
   */
  trashcan(callback: (trash: Trashcan) => void): void {
    const trashcan = this.newTrashcan();
    callback(trashcan);
    trashcan.clear();
  }

  /**
   * Remove all destroyed entities from database, but does not empty the
   * trashcan.
   */
  purge(): void {
    // Important: operate on underlying data structure:
    const db = this._database;
    const deadHandles: string[] = [];
    for (const [handle, entity] of db) {
      if (entity == null || !entity.isAlive) {
        deadHandles.push(handle);
      }
    }
    for (const handle of deadHandles) {
      db.delete(handle);
    }
  }

  dxfTypesInUse(): Set<string> {
    const result = new Set<string>();
    for (const entity of this.values()) {
      result.add(entity.dxftype());
    }
    return result;
  }

  /**
   * Try to reset the entity handle to a certain value. Returns `true` if
   * successful and `false` otherwise.
   */
  resetHandle(entity: DXFEntity, handle: string): boolean {
    if (this._database.has(handle)) {
      return false;
    }
    this.discard(entity);
    entity.dxf.handle = handle;
    this.add(entity);
    return true;
  }

  /** Entity query over all entities in the DXF document. */
  query(query = "*"): EntityQuery {
    const alive: DXFEntity[] = [];
    for (const entity of this._database.values()) {
      if (entity != null && entity.isAlive) {
        alive.push(entity);
      }
    }
    return new EntityQuery(alive, query);
  }
}

/**
 * An `EntitySpace` is a collection of `DXFEntity` objects, that stores only
 * references to `DXFEntity` objects.
 *
 * The `Modelspace`, any `Paperspace` layout and `BlockLayout` objects have an
 * `EntitySpace` container to store their entities.
 */
export class EntitySpace {
  entities: DXFEntity[];

  constructor(entities?: Iterable<DXFEntity> | null) {
    this.entities = entities
      ? [...entities].filter((e) => e.isAlive)
      : [];
  }

  /** PORT: `__iter__`. Iterable of all entities, filters destroyed entities. */
  *[Symbol.iterator](): IterableIterator<DXFEntity> {
    for (const e of this.entities) {
      if (e.isAlive) {
        yield e;
      }
    }
  }

  /**
   * PORT: `__getitem__`. Get entity at `index` (negative indices supported).
   * Does not filter destroyed entities.
   */
  at(index: number): DXFEntity {
    const i = index < 0 ? this.entities.length + index : index;
    if (i < 0 || i >= this.entities.length) {
      throw new RangeError("list index out of range");
    }
    return this.entities[i]!;
  }

  /** PORT: `__len__`. Count of entities including destroyed entities. */
  get length(): number {
    return this.entities.length;
  }

  /** `true` if `handle` is present, does filter destroyed entities. */
  hasHandle(handle: string): boolean {
    for (const e of this) {
      if (e.dxf.handle === handle) {
        return true;
      }
    }
    return false;
  }

  /** Remove all destroyed entities from entity space. */
  purge(): void {
    this.entities = [...this];
  }

  /** Add `entity`. */
  add(entity: DXFEntity): void {
    if (!(entity instanceof DXFEntity)) {
      throw new Error(`${typeof entity}`);
    }
    if (!entity.isAlive) {
      throw new Error("Can not store destroyed entities");
    }
    this.entities.push(entity);
  }

  /** Add multiple `entities`. */
  extend(entities: Iterable<DXFEntity>): void {
    for (const entity of entities) {
      this.add(entity);
    }
  }

  /** Export all entities into DXF file by `tagwriter`. (internal API) */
  exportDxf(tagwriter: AbstractTagWriter): void {
    for (const entity of this) {
      entity.exportDxf(tagwriter);
    }
  }

  /**
   * Remove `entity`.
   *
   * @throws {Error} `entity` not in entity space (Python `list.remove`)
   */
  remove(entity: DXFEntity): void {
    const index = this.entities.indexOf(entity);
    if (index === -1) {
      throw new Error("list.remove(x): x not in list");
    }
    this.entities.splice(index, 1);
  }

  /** Remove all entities. */
  clear(): void {
    // Do not destroy entities!
    this.entities = [];
  }

  /** PORT: Python `list.pop`. */
  pop(index = -1): DXFEntity {
    const i = index < 0 ? this.entities.length + index : index;
    if (i < 0 || i >= this.entities.length) {
      throw new RangeError("pop index out of range");
    }
    return this.entities.splice(i, 1)[0]!;
  }

  /** PORT: Python `list.insert`. */
  insert(index: number, entity: DXFEntity): void {
    this.entities.splice(index, 0, entity);
  }

  audit(auditor: Auditor): void {
    const dbGet = (handle: string | null): DXFEntity | undefined =>
      (auditor.entitydb as EntityDB).get(handle as string);
    const purge: DXFEntity[] = [];
    // Check if every entity is the entity that is stored for this handle in the
    // entity database.
    for (const entity of this) {
      const handle = entity.dxf.handle as string | null;
      if (entity !== dbGet(handle)) {
        // A different entity is stored in the database for this handle,
        // see issues #604 and #833:
        // - document has entities without handles (invalid for DXF R13+)
        // - $HANDSEED is not the next usable handle
        // - entity gets an already used handle
        // - entity overwrites existing entity or will be overwritten by an
        //   entity loaded afterwards
        auditor.fixedError(
          AuditError.REMOVED_INVALID_DXF_OBJECT,
          `Removed entity ${entity} with a conflicting handle and without a ` +
            `database entry.`,
        );
        purge.push(entity);
      }
    }
    if (!purge.length) {
      return;
    }
    for (const entity of purge) {
      const index = this.entities.indexOf(entity);
      if (index !== -1) {
        this.entities.splice(index, 1);
      }
      // These are invalid entities do not call destroy() on them, because this
      // method relies on well-defined entities!
      entity.silentKill();
    }
  }
}
