import { Auditor } from "../audit.js";
import { TableHead } from "../entities/tablehead.js";
import { DXFEntity, Layer, Linetype, Textstyle, VPort, View, AppID, UCSTableEntry, BlockRecord, DimStyle } from "../entities/index.js";
import type { DrawingLike } from "../entities/factory.js";
import type { EntityDB } from "../entitydb.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
/**
 * PORT: structural stand-in for `Drawing` (phase-4 W6). A `Table` only touches
 * the entity database and the DXF version; `factory.createDbEntry` / `bind`
 * accept the wider `DrawingLike`.
 */
export interface TableDocument extends DrawingLike {
    entitydb: EntityDB;
    dxfversion: string;
}
export declare class Table<T extends DXFEntity> {
    static TABLE_TYPE: string;
    doc: TableDocument | null;
    entries: Map<string, T>;
    protected _head: TableHead;
    /** PORT: instance mirror of the `TABLE_TYPE` class attribute. */
    get TABLE_TYPE(): string;
    /** Loading interface. (internal API) */
    load(doc: TableDocument, entities: Iterator<DXFEntity>): void;
    /** Reset table. (internal API) */
    reset(doc: TableDocument, handle: string): void;
    protected setHead(name: string, handle?: string | null): void;
    /** Returns table head entry. */
    get head(): TableHead;
    get name(): string;
    /** Unified table entry key. */
    static key(name: string): string;
    /** PORT: instance form of the `key` staticmethod (upstream `self.key`). */
    key(name: string): string;
    /** Returns `true` if a table entry `name` exists. */
    hasEntry(name: string): boolean;
    /** PORT: `__contains__` = `has_entry`. */
    contains(name: string): boolean;
    /** PORT: `__len__`. Count of table entries. */
    get length(): number;
    /** PORT: `__iter__`. Iterable of all (alive) table entries. */
    [Symbol.iterator](): IterableIterator<T>;
    /**
     * Create a new table entry `name`.
     *
     * @throws {DXFTableEntryError} entry `name` already exists
     */
    new(name: string, dxfattribs?: Record<string, unknown>): T;
    /**
     * Returns table entry `name` (case-insensitive).
     *
     * @throws {DXFTableEntryError} table entry does not exist
     */
    get(name: string): T;
    /**
     * Returns table entry by handle or `undefined` if entry does not exist.
     * (internal API)
     */
    getEntryByHandle(handle: string): T | undefined;
    /**
     * Returns the handle of table entry by `name` (case-insensitive), or an empty
     * string if no entry for the given name exists. (internal API)
     */
    getHandleOfEntry(name: string): string;
    /**
     * Removes table entry `name` (case-insensitive).
     *
     * @throws {DXFTableEntryError} table entry does not exist
     */
    remove(name: string): void;
    /**
     * Returns a new table entry `new_name` as copy of `name`, replaces entry
     * `new_name` if it already exists.
     *
     * @throws {DXFTableEntryError} table entry does not exist
     */
    duplicateEntry(name: string, newName: string): T;
    /**
     * Remove table entry without destroying object (case-insensitive).
     * (internal API)
     */
    discard(name: string): void;
    /** Replace table entry `name` by new `entry`. (internal API) */
    replace(name: string, entry: T): void;
    get entitydb(): EntityDB;
    /**
     * Create and add a new table-entry of type `self.TABLE_TYPE`.
     *
     * Does not check if an entry `dxfattribs['name']` already exists! Duplicate
     * entries are possible for Viewports.
     */
    newEntry(dxfattribs: Record<string, unknown>): T;
    /**
     * Add a table entry, replaces existing entries with the same name.
     * (internal API)
     */
    protected append(entry: T): void;
    /**
     * Add a table `entry`, created by another object than this table.
     * (internal API)
     *
     * @throws {DXFTypeError} invalid table entry type
     * @throws {DXFTableEntryError} entry already exists
     */
    addEntry(entry: T): void;
    /** Export DXF representation. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    exportTableEntries(tagwriter: AbstractTagWriter): void;
    updateOwnerHandles(): void;
    /**
     * Set new `handle` for table, also updates the `owner` tag of table entries.
     * (internal API)
     */
    setHandle(handle: string): void;
    audit(auditor: Auditor): void;
    protected fixEntryHandles(auditor: Auditor): void;
    protected fixTableHead(auditor: Auditor): void;
}
export declare class LayerTable extends Table<Layer> {
    static TABLE_TYPE: string;
    newEntry(dxfattribs: Record<string, unknown>): Layer;
    add(name: string, options?: {
        color?: number;
        trueColor?: number | null;
        linetype?: string;
        lineweight?: number;
        plot?: boolean;
        transparency?: number | null;
        dxfattribs?: Record<string, unknown> | null;
    }): Layer;
    /** Create table entries for all referenced layers if they don't exist. */
    createReferencedLayers(): void;
}
export declare class LinetypeTable extends Table<Linetype> {
    static TABLE_TYPE: string;
    newEntry(dxfattribs: Record<string, unknown>): Linetype;
    add(name: string, pattern: readonly number[] | string, options?: {
        description?: string;
        length?: number;
        dxfattribs?: Record<string, unknown> | null;
    }): Linetype;
}
export declare class TextstyleTable extends Table<Textstyle> {
    static TABLE_TYPE: string;
    shxFiles: Map<string, Textstyle>;
    exportTableEntries(tagwriter: AbstractTagWriter): void;
    protected append(entry: Textstyle): void;
    updateOwnerHandles(): void;
    add(name: string, options: {
        font: string;
        dxfattribs?: Record<string, unknown> | null;
    }): Textstyle;
    /**
     * Add a new shape font (SHX file) entry. These special text style entries
     * have no name.
     *
     * @throws {DXFTableEntryError} entry already exists
     */
    addShx(shxFileName: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): Textstyle;
    /** Get existing entry for a shape file (SHX file), or create a new entry. */
    getShx(shxFileName: string): Textstyle;
    /** Find the shape file (SHX file) text style entry, case-insensitive. */
    findShx(shxFileName: string): Textstyle | undefined;
    /** Discard the shape file (SHX file) entry; no error if it does not exist. */
    discardShx(shxFileName: string): void;
}
export declare class ViewportTable extends Table<VPort> {
    static TABLE_TYPE: string;
    /** PORT: reinterpret the base `entries` map as lists of VPORT. */
    private get vpEntries();
    exportTableEntries(tagwriter: AbstractTagWriter): void;
    /** Create a new table entry. */
    new(name: string, dxfattribs?: Record<string, unknown>): VPort;
    /**
     * Add a new modelspace viewport entry. A modelspace viewport configuration
     * can consist of multiple viewport entries with the same name.
     */
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): VPort;
    /** Remove table-entry from table and entitydb by name. */
    remove(name: string): void;
    [Symbol.iterator](): IterableIterator<VPort>;
    private flatten;
    get length(): number;
    newEntry(dxfattribs: Record<string, unknown>): VPort;
    duplicateEntry(_name: string, _newName: string): VPort;
    protected append(entry: VPort): void;
    replace(name: string, entry: VPort | VPort[]): void;
    updateOwnerHandles(): void;
    /**
     * Returns the list of {@link VPort} objects for the multi-viewport
     * configuration `name`.
     *
     * @throws {DXFTableEntryError} configuration does not exist
     */
    getConfig(name: string): VPort[];
    /** Delete all {@link VPort} objects of the multi-viewport config `name`. */
    deleteConfig(name: string): void;
}
export declare class AppIDTable extends Table<AppID> {
    static TABLE_TYPE: string;
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): AppID;
}
export declare class ViewTable extends Table<View> {
    static TABLE_TYPE: string;
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): View;
}
export declare class BlockRecordTable extends Table<BlockRecord> {
    static TABLE_TYPE: string;
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): BlockRecord;
}
export declare class DimStyleTable extends Table<DimStyle> {
    static TABLE_TYPE: string;
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): DimStyle;
}
export declare class UCSTable extends Table<UCSTableEntry> {
    static TABLE_TYPE: string;
    add(name: string, options?: {
        dxfattribs?: Record<string, unknown> | null;
    }): UCSTableEntry;
}
