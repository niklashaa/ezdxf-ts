import { Block, BlockRecord } from "../entities/index.js";
import type { DXFEntity } from "../entities/index.js";
import { type UVec } from "../math/index.js";
import { BlockLayout } from "../layouts/blocklayout.js";
import { type Auditor } from "../audit.js";
import type { EntityDB } from "../entitydb.js";
import type { BlockRecordTable } from "./table.js";
import type { EntityQuery } from "../query.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export interface BlocksSectionDoc {
    block_records: BlockRecordTable;
    entitydb: EntityDB;
    blocks: BlocksSection;
    query(query?: string): EntityQuery;
}
export declare function isSpecialBlock(name: string): boolean;
export declare function isAnonymousBlock(name: string): boolean;
export declare function recoverBlockName(block: Block): string;
/**
 * Manages BLOCK definitions in a dict(), block names are case insensitive
 * e.g. 'Test' == 'TEST'.
 */
export declare class BlocksSection {
    doc: BlocksSectionDoc | null;
    private _anonymousBlockCounter;
    constructor(doc?: BlocksSectionDoc | null, entities?: DXFEntity[] | null);
    /** PORT: `__len__`. */
    get length(): number;
    /** Block key is lower case. */
    static key(entity: string | BlockLayout): string;
    get blockRecords(): BlockRecordTable;
    get entitydb(): EntityDB;
    /**
     * Load DXF entities into BlockLayouts. `entities` is a list of entity tags,
     * separated by BLOCK and ENDBLK entities.
     */
    load(entities: DXFEntity[]): void;
    /**
     * Find BLOCK_RECORD entries without block definition in the blocks section
     * and create block definitions for these orphaned block records.
     */
    private _reconstructOrphanedBlockRecords;
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Add or replace a block layout object defined by its block record.
     * (internal API)
     */
    add(blockRecord: BlockRecord): BlockLayout;
    /** PORT: `__iter__`. Iterable of all `BlockLayout` objects. */
    [Symbol.iterator](): IterableIterator<BlockLayout>;
    /** PORT: `__contains__`. Returns `true` if `BlockLayout` `name` exists. */
    has(name: string): boolean;
    /**
     * PORT: `__getitem__`. Returns `BlockLayout` `name`.
     *
     * @throws {DXFKeyError} `name` does not exist
     */
    getItem(name: string): BlockLayout;
    /**
     * PORT: `__delitem__`. Deletes `BlockLayout` `name` and all of its content.
     *
     * @throws {DXFKeyError} `name` does not exist
     */
    delItem(name: string): void;
    /** Returns a list of all block names. */
    blockNames(): string[];
    /**
     * Returns `BlockLayout` `name`, returns `default` if `name` does not exist.
     */
    get(name: string, def?: BlockLayout | null): BlockLayout | null;
    /** Returns a block layout by block record handle. (internal API) */
    getBlockLayoutByHandle(blockRecordHandle: string): BlockLayout;
    /**
     * Create and add a new `BlockLayout`, `name` is the BLOCK name, `basePoint`
     * is the insertion point of the BLOCK.
     */
    new(name: string, basePoint?: UVec, dxfattribs?: Record<string, unknown>): BlockLayout;
    /**
     * Create and add a new anonymous `BlockLayout`, `typeChar` is the BLOCK type,
     * `basePoint` is the insertion point of the BLOCK.
     */
    newAnonymousBlock(typeChar?: string, basePoint?: UVec): BlockLayout;
    /** Create name for an anonymous block. (internal API) */
    anonymousBlockName(typeChar: string): string;
    /**
     * Rename `BlockLayout` `oldName` to `newName`.
     *
     * This is a low-level tool and does not rename the block references.
     */
    renameBlock(oldName: string, newName: string): void;
    /**
     * Delete block. Applies some safety checks when `safe` is `true`.
     *
     * @throws {DXFKeyError} if block does not exist
     * @throws {DXFBlockInUseError} when `safe` is `true` and the block is in use
     */
    deleteBlock(name: string, opts?: {
        safe?: boolean;
    }): void;
    /**
     * Delete all blocks without references except modelspace- or paperspace
     * layout blocks, special arrow- and anonymous blocks (DIMENSION, ACAD_TABLE).
     */
    deleteAllBlocks(): void;
    /** Audit and repair BLOCKS section. */
    audit(auditor: Auditor): void;
}
