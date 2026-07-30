import type { Tags } from "./lldxf/tags.js";
import { type DXFEntity, type BlockRecord } from "./entities/index.js";
import type { Drawing } from "./document.js";
/**
 * PORT: `collections.Counter` — a `Map<string, number>` that defaults missing
 * keys to 0 and whose `update()` adds one per element of an iterable.
 */
declare class Counter {
    private counts;
    get(key: string): number;
    update(handles: Iterable<string>): void;
}
/**
 * Index of all {@link BlockRecord} entities representing real BLOCK definitions,
 * excluding all {@link BlockRecord} entities defining model space or paper space
 * layouts. External references (XREF) and XREF overlays are included.
 */
export declare class BlockDefinitionIndex {
    private _doc;
    private _handleIndex;
    private _nameIndex;
    constructor(doc: Drawing);
    /**
     * Returns an iterator of all {@link BlockRecord} entities representing BLOCK
     * definitions.
     */
    get blockRecords(): IterableIterator<BlockRecord>;
    /** Rebuild index from scratch. */
    rebuild(): void;
    /** Returns `true` if a {@link BlockRecord} for the given handle exist. */
    hasHandle(handle: string): boolean;
    /** Returns `true` if a {@link BlockRecord} for the given block name exist. */
    hasName(name: string): boolean;
    /** Returns the {@link BlockRecord} for the given handle or `undefined`. */
    byHandle(handle: string): BlockRecord | undefined;
    /** Returns the {@link BlockRecord} for the given block name or `undefined`. */
    byName(name: string): BlockRecord | undefined;
}
/**
 * Counts all block references in a DXF document.
 */
export declare class BlockReferenceCounter {
    private _blockRecordIndex;
    private _counter;
    constructor(doc: Drawing, index?: BlockDefinitionIndex);
    /** Returns the block reference count for a given {@link BlockRecord} handle. */
    byHandle(handle: string): number;
    /** Returns the block reference count for a given block name. */
    byName(blockName: string): number;
}
export declare function countReferences(entities: Iterable<DXFEntity>, index: BlockDefinitionIndex): Counter;
export declare function genericHandles(entity: DXFEntity): Iterable<string>;
export declare function allPointerHandles(tags: Tags): Iterable<string>;
export declare function headerSectionHandles(doc: Drawing): Iterable<string>;
/**
 * Returns the names of all block definitions without references.
 *
 * .. warning:: The DXF reference does not document all uses of blocks. The
 * INSERT entity is just one explicit use case, but there are also many indirect
 * block references. There is no guarantee that everyone follows these rules;
 * it is still possible to destroy a DXF document by deleting an absolutely
 * necessary block definition.
 */
export declare function findUnreferencedBlocks(doc: Drawing): Set<string>;
export {};
