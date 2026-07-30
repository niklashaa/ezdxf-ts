import type { SortEntsTable } from "../entities/index.js";
import type { DXFGraphic } from "../entities/index.js";
import type { BlockRecord } from "../entities/index.js";
import type { ExtensionDict } from "../entities/index.js";
import type { InsertUnits } from "../enums.js";
import { EntityQuery } from "../query.js";
import { type KeyFunc } from "../groupby.js";
import { EntityDB, EntitySpace } from "../entitydb.js";
import { CreatorInterface } from "../graphicsfactory.js";
export declare const SUPPORTED_FOREIGN_ENTITY_TYPES: ReadonlySet<string>;
export declare class AbstractLayout extends CreatorInterface {
    entitySpace: EntitySpace;
    /** Returns drawing entity database. (internal API) */
    get entitydb(): EntityDB;
    /** PORT: `__len__`. Returns count of entities owned by the layout. */
    get length(): number;
    /** PORT: `__iter__`. Returns iterable of all drawing entities in this layout. */
    [Symbol.iterator](): IterableIterator<DXFGraphic>;
    /**
     * PORT: `__getitem__`. Get entity at `index` (negative indices supported).
     * Upstream also accepts slices; slicing is deferred (no ported test needs it).
     */
    at(index: number): DXFGraphic;
    /** Get all DXF entities matching the entity query string. */
    query(query?: string): EntityQuery;
    /**
     * Returns a `Map` of entity lists, where entities are grouped by a `dxfattrib`
     * or a `key` function.
     */
    groupby(dxfattrib?: string, key?: KeyFunc | null): Map<unknown, never[]>;
    destroy(): void;
    /** Remove all destroyed entities from the layout entity space. */
    purge(): void;
}
export declare class BaseLayout extends AbstractLayout {
    blockRecord: BlockRecord;
    constructor(blockRecord: BlockRecord);
    /** Returns block record handle. (internal API) */
    get blockRecordHandle(): string | null;
    /**
     * Returns the layout key as hex string.
     *
     * The layout key is the handle of the associated BLOCK_RECORD entry in the
     * BLOCK_RECORDS table. (internal API)
     */
    get layoutKey(): string;
    /** `false` if layout is deleted. */
    get isAlive(): boolean;
    /** `true` if is active layout. */
    get isActivePaperspace(): boolean;
    /** `true` if is any kind of paperspace layout. */
    get isAnyPaperspace(): boolean;
    /** `true` if is modelspace layout. */
    get isModelspace(): boolean;
    /** `true` if is any kind of modelspace or paperspace layout. */
    get isAnyLayout(): boolean;
    /**
     * `true` if not any kind of modelspace or paperspace layout, just a regular
     * block definition.
     */
    get isBlockLayout(): boolean;
    /** Get/Set layout/block drawing units as enum. */
    get units(): InsertUnits;
    set units(value: InsertUnits);
    /**
     * Returns the associated extension dictionary, creates a new one if
     * necessary.
     */
    getExtensionDict(): ExtensionDict;
    /**
     * Add an existing `DXFGraphic` entity to a layout, but be sure to unlink
     * (`unlinkEntity`) `entity` from the previous owner layout. Adding entities
     * from a different DXF drawing is not supported.
     */
    addEntity(entity: DXFGraphic): void;
    /**
     * Add a foreign DXF entity to a layout, this foreign entity could be from
     * another DXF document or an entity without an assigned DXF document.
     */
    addForeignEntity(entity: DXFGraphic, copy?: boolean): void;
    /**
     * Unlink `entity` from layout but does not delete entity from the entity
     * database, this removes `entity` just from the layout entity space.
     */
    unlinkEntity(entity: DXFGraphic): void;
    /**
     * Delete `entity` from layout entity space and the entity database, this
     * destroys the `entity`.
     */
    deleteEntity(entity: DXFGraphic): void;
    /**
     * Delete all entities from this layout and from entity database, this
     * destroys all entities in this layout.
     */
    deleteAllEntities(): void;
    /** Move entity to another layout. */
    moveToLayout(entity: DXFGraphic, layout: BaseLayout): void;
    /** Delete all linked resources. (internal API) */
    destroy(): void;
    /** Get/Create the SORTENTSTABLE object associated to the layout. */
    getSortentsTable(create?: boolean): SortEntsTable;
    /**
     * Associate sort-handles to entities to change the redraw order.
     *
     * `handles` is a `Map` of entity_handle → sort_handle, or an iterable of
     * (entity_handle, sort_handle) tuples.
     */
    setRedrawOrder(handles: Map<string, string> | Iterable<readonly [string, string]>): void;
    /**
     * Returns iterable for all existing table entries as (entity_handle,
     * sort_handle) pairs.
     */
    getRedrawOrder(): Iterable<readonly [string, string]>;
    /**
     * Yields all entities from layout in ascending redraw order or descending
     * redraw order if `reverse` is `true`.
     */
    entitiesInRedrawOrder(reverse?: boolean): Iterable<DXFGraphic>;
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
export declare class VirtualLayout extends AbstractLayout {
    constructor();
    get dxfversion(): string;
    addEntity(entity: DXFGraphic): void;
    newEntity(type_: string, dxfattribs: Record<string, unknown>): DXFGraphic;
    unlinkEntity(entity: DXFGraphic): void;
    deleteEntity(entity: DXFGraphic): void;
    deleteAllEntities(): void;
    /** Copy all entities to a real document layout. */
    copyAllToLayout(layout: BaseLayout): void;
    /** Move all entities to a real document layout. */
    moveAllToLayout(layout: BaseLayout): void;
}
