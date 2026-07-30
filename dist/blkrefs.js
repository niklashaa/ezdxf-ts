// Port of upstream/src/ezdxf/blkrefs.py
// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License
import { POINTER_CODES } from "./lldxf/types.js";
import { referencedBlocks } from "./protocols.js";
import { XRecord, DXFTagStorage } from "./entities/index.js";
/**
 * PORT: `collections.Counter` — a `Map<string, number>` that defaults missing
 * keys to 0 and whose `update()` adds one per element of an iterable.
 */
class Counter {
    counts = new Map();
    get(key) {
        return this.counts.get(key) ?? 0;
    }
    update(handles) {
        for (const h of handles) {
            this.counts.set(h, (this.counts.get(h) ?? 0) + 1);
        }
    }
}
/**
 * Index of all {@link BlockRecord} entities representing real BLOCK definitions,
 * excluding all {@link BlockRecord} entities defining model space or paper space
 * layouts. External references (XREF) and XREF overlays are included.
 */
export class BlockDefinitionIndex {
    _doc;
    // mapping: handle -> BlockRecord entity
    _handleIndex = new Map();
    // mapping: block name -> BlockRecord entity
    _nameIndex = new Map();
    constructor(doc) {
        this._doc = doc;
        this.rebuild();
    }
    /**
     * Returns an iterator of all {@link BlockRecord} entities representing BLOCK
     * definitions.
     */
    get blockRecords() {
        return this._doc.tables.block_records[Symbol.iterator]();
    }
    /** Rebuild index from scratch. */
    rebuild() {
        const handleIndex = this._handleIndex;
        const nameIndex = this._nameIndex;
        handleIndex.clear();
        nameIndex.clear();
        for (const blockRecord of this.blockRecords) {
            if (blockRecord.isBlockLayout) {
                handleIndex.set(blockRecord.dxf.handle, blockRecord);
                nameIndex.set(blockRecord.dxf.name, blockRecord);
            }
        }
    }
    /** Returns `true` if a {@link BlockRecord} for the given handle exist. */
    hasHandle(handle) {
        return this._handleIndex.has(handle);
    }
    /** Returns `true` if a {@link BlockRecord} for the given block name exist. */
    hasName(name) {
        return this._nameIndex.has(name);
    }
    /** Returns the {@link BlockRecord} for the given handle or `undefined`. */
    byHandle(handle) {
        return this._handleIndex.get(handle);
    }
    /** Returns the {@link BlockRecord} for the given block name or `undefined`. */
    byName(name) {
        return this._nameIndex.get(name);
    }
}
/**
 * Counts all block references in a DXF document.
 */
export class BlockReferenceCounter {
    // mapping: handle -> BlockRecord entity
    _blockRecordIndex;
    // mapping: handle -> reference count
    _counter;
    constructor(doc, index) {
        this._blockRecordIndex =
            index !== undefined ? index : new BlockDefinitionIndex(doc);
        this._counter = countReferences(doc.entitydb.values(), this._blockRecordIndex);
        this._counter.update(headerSectionHandles(doc));
    }
    /** Returns the block reference count for a given {@link BlockRecord} handle. */
    byHandle(handle) {
        return this._counter.get(handle);
    }
    /** Returns the block reference count for a given block name. */
    byName(blockName) {
        let handle = "";
        const blockRecord = this._blockRecordIndex.byName(blockName);
        if (blockRecord !== undefined) {
            handle = blockRecord.dxf.handle;
        }
        return this._counter.get(handle);
    }
}
export function countReferences(entities, index) {
    const counter = new Counter();
    const update = (handles) => {
        // only count references to existing blocks:
        const filtered = [];
        for (const h of handles) {
            if (index.hasHandle(h)) {
                filtered.push(h);
            }
        }
        counter.update(filtered);
    };
    for (const entity of entities) {
        // add handles stored in XDATA and APP data
        update(genericHandles(entity));
        // add entity specific block references
        update(referencedBlocks(entity));
        // special entity types storing arbitrary raw DXF tags:
        if (entity instanceof XRecord) {
            update(allPointerHandles(entity.tags));
        }
        else if (entity instanceof DXFTagStorage) {
            // XDATA and APP data is already done!
            for (const tags of entity.xtags.subclasses.slice(1)) {
                update(allPointerHandles(tags));
            }
            // ignore embedded objects: special objects for MTEXT and ATTRIB
        }
    }
    return counter;
}
export function* genericHandles(entity) {
    if (entity.xdata != null) {
        for (const tags of entity.xdata.data.values()) {
            for (const tag of tags) {
                if (tag.code === 1005) {
                    yield tag.value;
                }
            }
        }
    }
    if (entity.appdata != null) {
        for (const tags of entity.appdata.data.values()) {
            yield* allPointerHandles(tags);
        }
    }
}
export function* allPointerHandles(tags) {
    for (const tag of tags) {
        if (POINTER_CODES.has(tag.code)) {
            yield tag.value;
        }
    }
}
export function* headerSectionHandles(doc) {
    const header = doc.header;
    for (const varName of ["$DIMBLK", "$DIMBLK1", "$DIMBLK2", "$DIMLDRBLK"]) {
        const blkName = header.get(varName, null);
        if (blkName != null) {
            const block = doc.blocks.get(blkName, null);
            if (block != null) {
                yield block.blockRecord.dxf.handle;
            }
        }
    }
}
/**
 * Returns the names of all block definitions without references.
 *
 * .. warning:: The DXF reference does not document all uses of blocks. The
 * INSERT entity is just one explicit use case, but there are also many indirect
 * block references. There is no guarantee that everyone follows these rules;
 * it is still possible to destroy a DXF document by deleting an absolutely
 * necessary block definition.
 */
export function findUnreferencedBlocks(doc) {
    const refCounter = new BlockReferenceCounter(doc);
    const unreferencedBlocks = new Set();
    for (const block of doc.blocks) {
        if (!block.isAlive || block.isAnyLayout) {
            continue;
        }
        const count = refCounter.byName(block.name);
        if (count === 0) {
            unreferencedBlocks.add(block.name);
        }
    }
    return unreferencedBlocks;
}
