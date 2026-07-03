// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/layouts/base.py — the `_AbstractLayout` / `BaseLayout` /
// `VirtualLayout` classes. See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (W6).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `entity_space` class attribute → `entitySpace` instance field (assigned in
//   each concrete subclass constructor, mirroring upstream where the class
//   attribute default is always replaced by the constructor).
// * `VirtualLayout` has no DXF document. Upstream passes `None` as `doc`;
//   the structural `DrawingLike` field is set to `null` (cast) and never read,
//   because VirtualLayout overrides `new_entity` / `add_entity` / `dxfversion`.
// * `entities_in_redraw_order` delegates to `reorder.ts`.

import * as factory from "../entities/factory.js";
import { isGraphicEntity, DXFEntity } from "../entities/index.js";
import type { SortEntsTable } from "../entities/index.js";
import type { DXFGraphic } from "../entities/index.js";
import type { BlockRecord } from "../entities/index.js";
import type { ExtensionDict } from "../entities/index.js";
import type { InsertUnits } from "../enums.js";
import {
  DXFKeyError,
  DXFValueError,
  DXFStructureError,
  DXFTypeError,
  LATEST_DXF_VERSION,
} from "../lldxf/const.js";
import { EntityQuery } from "../query.js";
import { groupby, type KeyFunc } from "../groupby.js";
import { EntityDB, EntitySpace } from "../entitydb.js";
import { CreatorInterface, type DrawingLike } from "../graphicsfactory.js";
import { _setVirtualLayout } from "../render/arrows.js";
import * as reorder from "../reorder.js";

export const SUPPORTED_FOREIGN_ENTITY_TYPES: ReadonlySet<string> = new Set([
  "ARC",
  "LINE",
  "CIRCLE",
  "ELLIPSE",
  "POINT",
  "LWPOLYLINE",
  "SPLINE",
  "3DFACE",
  "SOLID",
  "TRACE",
  "SHAPE",
  "POLYLINE",
  "MESH",
  "TEXT",
  "MTEXT",
  "HATCH",
  "ATTRIB",
  "ATTDEF",
]);

export class AbstractLayout extends CreatorInterface {
  entitySpace!: EntitySpace;

  /** Returns drawing entity database. (internal API) */
  get entitydb(): EntityDB {
    return this.doc.entitydb;
  }

  /** PORT: `__len__`. Returns count of entities owned by the layout. */
  get length(): number {
    return this.entitySpace.length;
  }

  /** PORT: `__iter__`. Returns iterable of all drawing entities in this layout. */
  *[Symbol.iterator](): IterableIterator<DXFGraphic> {
    yield* this.entitySpace as Iterable<unknown> as Iterable<DXFGraphic>;
  }

  /**
   * PORT: `__getitem__`. Get entity at `index` (negative indices supported).
   * Upstream also accepts slices; slicing is deferred (no ported test needs it).
   */
  at(index: number): DXFGraphic {
    return this.entitySpace.at(index) as unknown as DXFGraphic;
  }

  /** Get all DXF entities matching the entity query string. */
  query(query = "*"): EntityQuery {
    return new EntityQuery(
      this[Symbol.iterator]() as unknown as Iterable<never>,
      query,
    );
  }

  /**
   * Returns a `Map` of entity lists, where entities are grouped by a `dxfattrib`
   * or a `key` function.
   */
  groupby(dxfattrib = "", key: KeyFunc | null = null): Map<unknown, never[]> {
    return groupby(
      this[Symbol.iterator]() as unknown as Iterable<never>,
      dxfattrib,
      key,
    ) as unknown as Map<unknown, never[]>;
  }

  destroy(): void {
    // overridden by BaseLayout
  }

  /** Remove all destroyed entities from the layout entity space. */
  purge(): void {
    this.entitySpace.purge();
  }
}

export class BaseLayout extends AbstractLayout {
  // This is the real central layout management structure:
  blockRecord: BlockRecord;

  constructor(blockRecord: BlockRecord) {
    const doc = blockRecord.doc;
    if (doc == null) {
      throw new Error("assert doc is not None");
    }
    super(doc as unknown as DrawingLike);
    this.entitySpace = blockRecord.entitySpace;
    this.blockRecord = blockRecord;
  }

  /** Returns block record handle. (internal API) */
  get blockRecordHandle(): string | null {
    return this.blockRecord.dxf.handle as string | null;
  }

  /**
   * Returns the layout key as hex string.
   *
   * The layout key is the handle of the associated BLOCK_RECORD entry in the
   * BLOCK_RECORDS table. (internal API)
   */
  get layoutKey(): string {
    return this.blockRecord.dxf.handle as string;
  }

  /** `false` if layout is deleted. */
  get isAlive(): boolean {
    return this.blockRecord.isAlive;
  }

  /** `true` if is active layout. */
  override get isActivePaperspace(): boolean {
    if (this.blockRecord.isAlive) {
      return this.blockRecord.isActivePaperspace;
    }
    return false;
  }

  /** `true` if is any kind of paperspace layout. */
  get isAnyPaperspace(): boolean {
    return this.blockRecord.isAnyPaperspace;
  }

  /** `true` if is modelspace layout. */
  get isModelspace(): boolean {
    return this.blockRecord.isModelspace;
  }

  /** `true` if is any kind of modelspace or paperspace layout. */
  get isAnyLayout(): boolean {
    return this.blockRecord.isAnyLayout;
  }

  /**
   * `true` if not any kind of modelspace or paperspace layout, just a regular
   * block definition.
   */
  get isBlockLayout(): boolean {
    return this.blockRecord.isBlockLayout;
  }

  /** Get/Set layout/block drawing units as enum. */
  get units(): InsertUnits {
    return this.blockRecord.dxf.units as InsertUnits;
  }

  set units(value: InsertUnits) {
    this.blockRecord.dxf.units = value; // has a DXF validator
  }

  /**
   * Returns the associated extension dictionary, creates a new one if
   * necessary.
   */
  getExtensionDict(): ExtensionDict {
    const blockRecord = this.blockRecord;
    if (blockRecord.hasExtensionDict) {
      return blockRecord.getExtensionDict();
    }
    return blockRecord.newExtensionDict();
  }

  /**
   * Add an existing `DXFGraphic` entity to a layout, but be sure to unlink
   * (`unlinkEntity`) `entity` from the previous owner layout. Adding entities
   * from a different DXF drawing is not supported.
   */
  override addEntity(entity: DXFGraphic): void {
    // bind virtual entities to the DXF document:
    const doc = this.doc;
    if (entity.dxf.handle == null && doc) {
      factory.bind(
        entity as unknown as DXFEntity,
        doc as unknown as factory.DrawingLike,
      );
    }
    const handle = entity.dxf.handle as string | null;
    if (handle == null || !this.doc.entitydb.has(handle)) {
      throw new DXFStructureError(
        "Adding entities from a different DXF drawing is not supported.",
      );
    }

    if (!isGraphicEntity(entity as unknown as DXFEntity)) {
      throw new DXFTypeError(`invalid entity ${String(entity)}`);
    }
    this.blockRecord.addEntity(entity);
  }

  /**
   * Add a foreign DXF entity to a layout, this foreign entity could be from
   * another DXF document or an entity without an assigned DXF document.
   */
  addForeignEntity(entity: DXFGraphic, copy = true): void {
    const foreignDoc = entity.doc;
    const dxftype = entity.dxftype();
    if (!SUPPORTED_FOREIGN_ENTITY_TYPES.has(dxftype)) {
      throw new DXFTypeError(`unsupported DXF type: ${dxftype}`);
    }
    if ((foreignDoc as unknown) === (this.doc as unknown)) {
      throw new DXFValueError("entity from same DXF document");
    }

    let e = entity;
    if (foreignDoc != null) {
      if (copy) {
        e = e.copy() as unknown as DXFGraphic;
      } else {
        // Unbind entity from other document without destruction.
        factory.unbind(
          e as unknown as DXFEntity,
        );
      }
    }

    (e as unknown as { removeDependencies(doc: unknown): void }).removeDependencies(
      this.doc,
    );
    // add to this layout & bind to document
    this.addEntity(e);
  }

  /**
   * Unlink `entity` from layout but does not delete entity from the entity
   * database, this removes `entity` just from the layout entity space.
   */
  unlinkEntity(entity: DXFGraphic): void {
    this.blockRecord.unlinkEntity(entity);
  }

  /**
   * Delete `entity` from layout entity space and the entity database, this
   * destroys the `entity`.
   */
  deleteEntity(entity: DXFGraphic): void {
    this.blockRecord.deleteEntity(entity);
  }

  /**
   * Delete all entities from this layout and from entity database, this
   * destroys all entities in this layout.
   */
  deleteAllEntities(): void {
    // Create list, because delete modifies the base data structure of the
    // iterator:
    for (const entity of [...this]) {
      this.deleteEntity(entity);
    }
  }

  /** Move entity to another layout. */
  moveToLayout(entity: DXFGraphic, layout: BaseLayout): void {
    if ((entity.doc as unknown) !== (layout.doc as unknown)) {
      throw new DXFStructureError(
        "Moving between different DXF drawings is not supported.",
      );
    }
    try {
      this.unlinkEntity(entity);
    } catch {
      // PORT: Python `except ValueError` from list.remove.
      throw new DXFValueError("Layout does not contain entity.");
    }
    layout.addEntity(entity);
  }

  /** Delete all linked resources. (internal API) */
  override destroy(): void {
    // block_records table is owner of block_record has to delete it
    // the block_record is the owner of the entities and deletes them all
    this.doc.block_records.remove(this.blockRecord.dxf.name as string);
  }

  /** Get/Create the SORTENTSTABLE object associated to the layout. */
  getSortentsTable(create = true): SortEntsTable {
    const xdict = this.getExtensionDict();
    let sortentsTable: SortEntsTable;
    try {
      sortentsTable = xdict.at("ACAD_SORTENTS") as unknown as SortEntsTable;
    } catch (err) {
      if (!(err instanceof DXFKeyError)) {
        throw err;
      }
      if (create) {
        sortentsTable = this.doc.objects.newEntity("SORTENTSTABLE", {
          owner: xdict.handle,
          block_record_handle: this.layoutKey,
        }) as unknown as SortEntsTable;
        xdict.setItem("ACAD_SORTENTS", sortentsTable);
      } else {
        throw new DXFValueError(
          "Extension dictionary entry ACAD_SORTENTS does not exist.",
        );
      }
    }
    return sortentsTable;
  }

  /**
   * Associate sort-handles to entities to change the redraw order.
   *
   * `handles` is a `Map` of entity_handle → sort_handle, or an iterable of
   * (entity_handle, sort_handle) tuples.
   */
  setRedrawOrder(
    handles:
      | Map<string, string>
      | Iterable<readonly [string, string]>,
  ): void {
    const sortents = this.getSortentsTable();
    const pairs =
      handles instanceof Map ? handles.entries() : handles;
    sortents.setHandles(pairs);
  }

  /**
   * Returns iterable for all existing table entries as (entity_handle,
   * sort_handle) pairs.
   */
  getRedrawOrder(): Iterable<readonly [string, string]> {
    let xdict: ExtensionDict;
    if (this.blockRecord.hasExtensionDict) {
      xdict = this.getExtensionDict();
    } else {
      return [];
    }

    let sortentsTable: SortEntsTable;
    try {
      sortentsTable = xdict.at("ACAD_SORTENTS") as unknown as SortEntsTable;
    } catch (err) {
      if (err instanceof DXFKeyError) {
        return [];
      }
      throw err;
    }
    return sortentsTable as unknown as Iterable<readonly [string, string]>;
  }

  /**
   * Yields all entities from layout in ascending redraw order or descending
   * redraw order if `reverse` is `true`.
   */
  entitiesInRedrawOrder(reverse = false): Iterable<DXFGraphic> {
    const redrawOrder = this.getRedrawOrder();
    if (reverse) {
      return reorder.descending(
        this.entitySpace as unknown as Iterable<DXFGraphic>,
        redrawOrder,
      );
    }
    return reorder.ascending(
      this.entitySpace as unknown as Iterable<DXFGraphic>,
      redrawOrder,
    );
  }
}

/**
 * Helper class to disassemble complex entities into basic DXF entities by
 * rendering into a virtual layout.
 *
 * All entities do not have an assigned DXF document and therefore are not stored
 * in any entity database and can not be added to another layout by `addEntity`.
 *
 * Deleting entities from this layout does not destroy the entity!
 */
export class VirtualLayout extends AbstractLayout {
  constructor() {
    // PORT: upstream passes `None` as doc; never read (see module header).
    super(null as unknown as DrawingLike);
    this.entitySpace = new EntitySpace();
  }

  override get dxfversion(): string {
    return LATEST_DXF_VERSION;
  }

  override addEntity(entity: DXFGraphic): void {
    this.entitySpace.add(
      entity as unknown as DXFEntity,
    );
  }

  override newEntity(
    type_: string,
    dxfattribs: Record<string, unknown>,
  ): DXFGraphic {
    const entity = factory.new(type_, dxfattribs);
    this.entitySpace.add(entity);
    return entity as unknown as DXFGraphic;
  }

  unlinkEntity(entity: DXFGraphic): void {
    this.entitySpace.remove(
      entity as unknown as DXFEntity,
    );
  }

  deleteEntity(entity: DXFGraphic): void {
    this.entitySpace.remove(
      entity as unknown as DXFEntity,
    );
  }

  deleteAllEntities(): void {
    this.entitySpace.clear();
  }

  /** Copy all entities to a real document layout. */
  copyAllToLayout(layout: BaseLayout): void {
    const doc = layout.doc;
    const entitydb = doc.entitydb;
    for (const entity of this.entitySpace) {
      let clone: DXFEntity;
      try {
        clone = entity.copy();
      } catch (err) {
        if (err instanceof DXFTypeError) {
          continue;
        }
        throw err;
      }
      clone.doc = doc as unknown as factory.DrawingLike;
      entitydb.add(clone);
      layout.addEntity(clone as unknown as DXFGraphic);
    }
  }

  /** Move all entities to a real document layout. */
  moveAllToLayout(layout: BaseLayout): void {
    const doc = layout.doc;
    const entitydb = doc.entitydb;
    for (const entity of this.entitySpace) {
      entity.doc = doc as unknown as factory.DrawingLike;
      entitydb.add(entity);
      layout.addEntity(entity as unknown as DXFGraphic);
    }
    this.deleteAllEntities();
  }
}

// PORT: register VirtualLayout with render/arrows.ts, which needs it in
// `ARROWS.virtualEntities` but cannot statically import it without an eval-time
// import cycle (mirrors upstream's function-local `from ezdxf.layouts import
// VirtualLayout`).
_setVirtualLayout(VirtualLayout);

// Re-export so `unbind`'s structural `unlinkEntity` contract is documented here.
