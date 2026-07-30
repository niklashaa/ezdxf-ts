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
import { isGraphicEntity } from "../entities/index.js";
import { DXFKeyError, DXFValueError, DXFStructureError, DXFTypeError, LATEST_DXF_VERSION, } from "../lldxf/const.js";
import { EntityQuery } from "../query.js";
import { groupby } from "../groupby.js";
import { EntitySpace } from "../entitydb.js";
import { CreatorInterface } from "../graphicsfactory.js";
import { _setVirtualLayout } from "../render/arrows.js";
import * as reorder from "../reorder.js";
export const SUPPORTED_FOREIGN_ENTITY_TYPES = new Set([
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
    entitySpace;
    /** Returns drawing entity database. (internal API) */
    get entitydb() {
        return this.doc.entitydb;
    }
    /** PORT: `__len__`. Returns count of entities owned by the layout. */
    get length() {
        return this.entitySpace.length;
    }
    /** PORT: `__iter__`. Returns iterable of all drawing entities in this layout. */
    *[Symbol.iterator]() {
        yield* this.entitySpace;
    }
    /**
     * PORT: `__getitem__`. Get entity at `index` (negative indices supported).
     * Upstream also accepts slices; slicing is deferred (no ported test needs it).
     */
    at(index) {
        return this.entitySpace.at(index);
    }
    /** Get all DXF entities matching the entity query string. */
    query(query = "*") {
        return new EntityQuery(this[Symbol.iterator](), query);
    }
    /**
     * Returns a `Map` of entity lists, where entities are grouped by a `dxfattrib`
     * or a `key` function.
     */
    groupby(dxfattrib = "", key = null) {
        return groupby(this[Symbol.iterator](), dxfattrib, key);
    }
    destroy() {
        // overridden by BaseLayout
    }
    /** Remove all destroyed entities from the layout entity space. */
    purge() {
        this.entitySpace.purge();
    }
}
export class BaseLayout extends AbstractLayout {
    // This is the real central layout management structure:
    blockRecord;
    constructor(blockRecord) {
        const doc = blockRecord.doc;
        if (doc == null) {
            throw new Error("assert doc is not None");
        }
        super(doc);
        this.entitySpace = blockRecord.entitySpace;
        this.blockRecord = blockRecord;
    }
    /** Returns block record handle. (internal API) */
    get blockRecordHandle() {
        return this.blockRecord.dxf.handle;
    }
    /**
     * Returns the layout key as hex string.
     *
     * The layout key is the handle of the associated BLOCK_RECORD entry in the
     * BLOCK_RECORDS table. (internal API)
     */
    get layoutKey() {
        return this.blockRecord.dxf.handle;
    }
    /** `false` if layout is deleted. */
    get isAlive() {
        return this.blockRecord.isAlive;
    }
    /** `true` if is active layout. */
    get isActivePaperspace() {
        if (this.blockRecord.isAlive) {
            return this.blockRecord.isActivePaperspace;
        }
        return false;
    }
    /** `true` if is any kind of paperspace layout. */
    get isAnyPaperspace() {
        return this.blockRecord.isAnyPaperspace;
    }
    /** `true` if is modelspace layout. */
    get isModelspace() {
        return this.blockRecord.isModelspace;
    }
    /** `true` if is any kind of modelspace or paperspace layout. */
    get isAnyLayout() {
        return this.blockRecord.isAnyLayout;
    }
    /**
     * `true` if not any kind of modelspace or paperspace layout, just a regular
     * block definition.
     */
    get isBlockLayout() {
        return this.blockRecord.isBlockLayout;
    }
    /** Get/Set layout/block drawing units as enum. */
    get units() {
        return this.blockRecord.dxf.units;
    }
    set units(value) {
        this.blockRecord.dxf.units = value; // has a DXF validator
    }
    /**
     * Returns the associated extension dictionary, creates a new one if
     * necessary.
     */
    getExtensionDict() {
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
    addEntity(entity) {
        // bind virtual entities to the DXF document:
        const doc = this.doc;
        if (entity.dxf.handle == null && doc) {
            factory.bind(entity, doc);
        }
        const handle = entity.dxf.handle;
        if (handle == null || !this.doc.entitydb.has(handle)) {
            throw new DXFStructureError("Adding entities from a different DXF drawing is not supported.");
        }
        if (!isGraphicEntity(entity)) {
            throw new DXFTypeError(`invalid entity ${String(entity)}`);
        }
        this.blockRecord.addEntity(entity);
    }
    /**
     * Add a foreign DXF entity to a layout, this foreign entity could be from
     * another DXF document or an entity without an assigned DXF document.
     */
    addForeignEntity(entity, copy = true) {
        const foreignDoc = entity.doc;
        const dxftype = entity.dxftype();
        if (!SUPPORTED_FOREIGN_ENTITY_TYPES.has(dxftype)) {
            throw new DXFTypeError(`unsupported DXF type: ${dxftype}`);
        }
        if (foreignDoc === this.doc) {
            throw new DXFValueError("entity from same DXF document");
        }
        let e = entity;
        if (foreignDoc != null) {
            if (copy) {
                e = e.copy();
            }
            else {
                // Unbind entity from other document without destruction.
                factory.unbind(e);
            }
        }
        e.removeDependencies(this.doc);
        // add to this layout & bind to document
        this.addEntity(e);
    }
    /**
     * Unlink `entity` from layout but does not delete entity from the entity
     * database, this removes `entity` just from the layout entity space.
     */
    unlinkEntity(entity) {
        this.blockRecord.unlinkEntity(entity);
    }
    /**
     * Delete `entity` from layout entity space and the entity database, this
     * destroys the `entity`.
     */
    deleteEntity(entity) {
        this.blockRecord.deleteEntity(entity);
    }
    /**
     * Delete all entities from this layout and from entity database, this
     * destroys all entities in this layout.
     */
    deleteAllEntities() {
        // Create list, because delete modifies the base data structure of the
        // iterator:
        for (const entity of [...this]) {
            this.deleteEntity(entity);
        }
    }
    /** Move entity to another layout. */
    moveToLayout(entity, layout) {
        if (entity.doc !== layout.doc) {
            throw new DXFStructureError("Moving between different DXF drawings is not supported.");
        }
        try {
            this.unlinkEntity(entity);
        }
        catch {
            // PORT: Python `except ValueError` from list.remove.
            throw new DXFValueError("Layout does not contain entity.");
        }
        layout.addEntity(entity);
    }
    /** Delete all linked resources. (internal API) */
    destroy() {
        // block_records table is owner of block_record has to delete it
        // the block_record is the owner of the entities and deletes them all
        this.doc.block_records.remove(this.blockRecord.dxf.name);
    }
    /** Get/Create the SORTENTSTABLE object associated to the layout. */
    getSortentsTable(create = true) {
        const xdict = this.getExtensionDict();
        let sortentsTable;
        try {
            sortentsTable = xdict.at("ACAD_SORTENTS");
        }
        catch (err) {
            if (!(err instanceof DXFKeyError)) {
                throw err;
            }
            if (create) {
                sortentsTable = this.doc.objects.newEntity("SORTENTSTABLE", {
                    owner: xdict.handle,
                    block_record_handle: this.layoutKey,
                });
                xdict.setItem("ACAD_SORTENTS", sortentsTable);
            }
            else {
                throw new DXFValueError("Extension dictionary entry ACAD_SORTENTS does not exist.");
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
    setRedrawOrder(handles) {
        const sortents = this.getSortentsTable();
        const pairs = handles instanceof Map ? handles.entries() : handles;
        sortents.setHandles(pairs);
    }
    /**
     * Returns iterable for all existing table entries as (entity_handle,
     * sort_handle) pairs.
     */
    getRedrawOrder() {
        let xdict;
        if (this.blockRecord.hasExtensionDict) {
            xdict = this.getExtensionDict();
        }
        else {
            return [];
        }
        let sortentsTable;
        try {
            sortentsTable = xdict.at("ACAD_SORTENTS");
        }
        catch (err) {
            if (err instanceof DXFKeyError) {
                return [];
            }
            throw err;
        }
        return sortentsTable;
    }
    /**
     * Yields all entities from layout in ascending redraw order or descending
     * redraw order if `reverse` is `true`.
     */
    entitiesInRedrawOrder(reverse = false) {
        const redrawOrder = this.getRedrawOrder();
        if (reverse) {
            return reorder.descending(this.entitySpace, redrawOrder);
        }
        return reorder.ascending(this.entitySpace, redrawOrder);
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
        super(null);
        this.entitySpace = new EntitySpace();
    }
    get dxfversion() {
        return LATEST_DXF_VERSION;
    }
    addEntity(entity) {
        this.entitySpace.add(entity);
    }
    newEntity(type_, dxfattribs) {
        const entity = factory.new(type_, dxfattribs);
        this.entitySpace.add(entity);
        return entity;
    }
    unlinkEntity(entity) {
        this.entitySpace.remove(entity);
    }
    deleteEntity(entity) {
        this.entitySpace.remove(entity);
    }
    deleteAllEntities() {
        this.entitySpace.clear();
    }
    /** Copy all entities to a real document layout. */
    copyAllToLayout(layout) {
        const doc = layout.doc;
        const entitydb = doc.entitydb;
        for (const entity of this.entitySpace) {
            let clone;
            try {
                clone = entity.copy();
            }
            catch (err) {
                if (err instanceof DXFTypeError) {
                    continue;
                }
                throw err;
            }
            clone.doc = doc;
            entitydb.add(clone);
            layout.addEntity(clone);
        }
    }
    /** Move all entities to a real document layout. */
    moveAllToLayout(layout) {
        const doc = layout.doc;
        const entitydb = doc.entitydb;
        for (const entity of this.entitySpace) {
            entity.doc = doc;
            entitydb.add(entity);
            layout.addEntity(entity);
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
