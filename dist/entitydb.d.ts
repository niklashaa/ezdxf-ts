import { HandleGenerator } from "./tools/handle.js";
import { DXFEntity } from "./entities/dxfentity.js";
import { type Auditor } from "./audit.js";
import { EntityQuery } from "./query.js";
import type { AbstractTagWriter } from "./lldxf/tagwriter.js";
export declare const DATABASE_EXCLUDE: ReadonlySet<string>;
/** Store handles to entities which should be deleted later. */
export declare class Trashcan {
    private _database;
    private _handles;
    constructor(db: EntityDB);
    /**
     * Put handle into trashcan to delete the entity later, this is required for
     * deleting entities while iterating the database.
     */
    add(handle: string): void;
    /** Remove handles in trashcan from database and destroy entities if still alive. */
    clear(): void;
}
/**
 * A simple key/entity database.
 *
 * Every entity/object, except tables and sections, are represented as
 * DXFEntity or inherited types, these entities are stored in the DXF document
 * database, database-key is the `handle` as string.
 */
export declare class EntityDB {
    private _database;
    handles: HandleGenerator;
    locked: boolean;
    /** PORT: internal access to the underlying store (used by `Trashcan`). */
    get database(): Map<string, DXFEntity>;
    /**
     * PORT: `__getitem__`. Get entity by `handle`, does not filter destroyed
     * entities nor entities in the trashcan.
     *
     * @throws {Error} no entry for `handle` (Python built-in `KeyError`)
     */
    getItem(handle: string): DXFEntity;
    /** PORT: `__setitem__`. Set `entity` for `handle`. */
    setItem(handle: string, entity: DXFEntity): void;
    /**
     * PORT: `__delitem__`. Delete entity by `handle`. Removes entity only from
     * database, does not destroy the entity.
     */
    delItem(handle: string): void;
    /** PORT: `__contains__`. `true` if database contains `handle`. */
    has(handle: string | null): boolean;
    /** PORT: `__len__`. Count of database items. */
    get length(): number;
    /**
     * PORT: `__iter__`. Iterable of all handles, does filter destroyed entities
     * but not entities in the trashcan.
     */
    [Symbol.iterator](): IterableIterator<string>;
    /**
     * Returns entity for `handle` or `undefined` if no entry exist, does not
     * filter destroyed entities.
     */
    get(handle: string): DXFEntity | undefined;
    /** Returns next unique handle. */
    nextHandle(): string;
    /** Iterable of all handles, does filter destroyed entities. */
    keys(): IterableIterator<string>;
    /** Iterable of all entities, does filter destroyed entities. */
    values(): IterableIterator<DXFEntity>;
    /** Iterable of all (handle, entity) pairs, does filter destroyed entities. */
    items(): IterableIterator<[string, DXFEntity]>;
    /**
     * Add `entity` to database, assigns a new handle to the `entity` if
     * `entity.dxf.handle` is `null`. Adding the same entity multiple times is
     * possible and creates only a single database entry.
     */
    add(entity: DXFEntity): void;
    /** Remove `entity` from database and destroy the `entity`. */
    deleteEntity(entity: DXFEntity): void;
    /** Discard `entity` from database without destroying the `entity`. */
    discard(entity: DXFEntity): void;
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
    duplicateEntity(entity: DXFEntity): DXFEntity;
    /**
     * Restore database integrity:
     *
     * - restore database entries with modified handles (key != entity.dxf.handle)
     * - remove entities with invalid handles
     * - empty trashcan - destroy all entities in the trashcan
     * - removes destroyed database entries (purge)
     */
    audit(auditor: Auditor): void;
    /** Returns a new trashcan, empty trashcan manually by `Trashcan.clear()`. */
    newTrashcan(): Trashcan;
    /**
     * PORT: Python `@contextmanager trashcan()`. Runs `callback` with a new
     * trashcan, then empties it on return (mirrors `__enter__` / `__exit__`).
     * `try ... finally` is not required, in case of an exception the database is
     * maybe already in an unreliable state.
     */
    trashcan(callback: (trash: Trashcan) => void): void;
    /**
     * Remove all destroyed entities from database, but does not empty the
     * trashcan.
     */
    purge(): void;
    dxfTypesInUse(): Set<string>;
    /**
     * Try to reset the entity handle to a certain value. Returns `true` if
     * successful and `false` otherwise.
     */
    resetHandle(entity: DXFEntity, handle: string): boolean;
    /** Entity query over all entities in the DXF document. */
    query(query?: string): EntityQuery;
}
/**
 * An `EntitySpace` is a collection of `DXFEntity` objects, that stores only
 * references to `DXFEntity` objects.
 *
 * The `Modelspace`, any `Paperspace` layout and `BlockLayout` objects have an
 * `EntitySpace` container to store their entities.
 */
export declare class EntitySpace {
    entities: DXFEntity[];
    constructor(entities?: Iterable<DXFEntity> | null);
    /** PORT: `__iter__`. Iterable of all entities, filters destroyed entities. */
    [Symbol.iterator](): IterableIterator<DXFEntity>;
    /**
     * PORT: `__getitem__`. Get entity at `index` (negative indices supported).
     * Does not filter destroyed entities.
     */
    at(index: number): DXFEntity;
    /** PORT: `__len__`. Count of entities including destroyed entities. */
    get length(): number;
    /** `true` if `handle` is present, does filter destroyed entities. */
    hasHandle(handle: string): boolean;
    /** Remove all destroyed entities from entity space. */
    purge(): void;
    /** Add `entity`. */
    add(entity: DXFEntity): void;
    /** Add multiple `entities`. */
    extend(entities: Iterable<DXFEntity>): void;
    /** Export all entities into DXF file by `tagwriter`. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Remove `entity`.
     *
     * @throws {Error} `entity` not in entity space (Python `list.remove`)
     */
    remove(entity: DXFEntity): void;
    /** Remove all entities. */
    clear(): void;
    /** PORT: Python `list.pop`. */
    pop(index?: number): DXFEntity;
    /** PORT: Python `list.insert`. */
    insert(index: number, entity: DXFEntity): void;
    audit(auditor: Auditor): void;
}
