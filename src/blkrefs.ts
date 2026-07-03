// Port of upstream/src/ezdxf/blkrefs.py
// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License

import { POINTER_CODES } from "./lldxf/types.js";
import type { Tags } from "./lldxf/tags.js";
import { referencedBlocks } from "./protocols.js";
import { XRecord, DXFTagStorage, type DXFEntity, type BlockRecord } from "./entities/index.js";
import type { Drawing } from "./document.js";

/**
 * PORT: `collections.Counter` — a `Map<string, number>` that defaults missing
 * keys to 0 and whose `update()` adds one per element of an iterable.
 */
class Counter {
  private counts: Map<string, number> = new Map();

  get(key: string): number {
    return this.counts.get(key) ?? 0;
  }

  update(handles: Iterable<string>): void {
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
  private _doc: Drawing;
  // mapping: handle -> BlockRecord entity
  private _handleIndex: Map<string, BlockRecord> = new Map();
  // mapping: block name -> BlockRecord entity
  private _nameIndex: Map<string, BlockRecord> = new Map();

  constructor(doc: Drawing) {
    this._doc = doc;
    this.rebuild();
  }

  /**
   * Returns an iterator of all {@link BlockRecord} entities representing BLOCK
   * definitions.
   */
  get blockRecords(): IterableIterator<BlockRecord> {
    return this._doc.tables.block_records[Symbol.iterator]();
  }

  /** Rebuild index from scratch. */
  rebuild(): void {
    const handleIndex = this._handleIndex;
    const nameIndex = this._nameIndex;
    handleIndex.clear();
    nameIndex.clear();
    for (const blockRecord of this.blockRecords) {
      if (blockRecord.isBlockLayout) {
        handleIndex.set(blockRecord.dxf.handle as string, blockRecord);
        nameIndex.set(blockRecord.dxf.name as string, blockRecord);
      }
    }
  }

  /** Returns `true` if a {@link BlockRecord} for the given handle exist. */
  hasHandle(handle: string): boolean {
    return this._handleIndex.has(handle);
  }

  /** Returns `true` if a {@link BlockRecord} for the given block name exist. */
  hasName(name: string): boolean {
    return this._nameIndex.has(name);
  }

  /** Returns the {@link BlockRecord} for the given handle or `undefined`. */
  byHandle(handle: string): BlockRecord | undefined {
    return this._handleIndex.get(handle);
  }

  /** Returns the {@link BlockRecord} for the given block name or `undefined`. */
  byName(name: string): BlockRecord | undefined {
    return this._nameIndex.get(name);
  }
}

/**
 * Counts all block references in a DXF document.
 */
export class BlockReferenceCounter {
  // mapping: handle -> BlockRecord entity
  private _blockRecordIndex: BlockDefinitionIndex;
  // mapping: handle -> reference count
  private _counter: Counter;

  constructor(doc: Drawing, index?: BlockDefinitionIndex) {
    this._blockRecordIndex =
      index !== undefined ? index : new BlockDefinitionIndex(doc);
    this._counter = countReferences(
      doc.entitydb.values(),
      this._blockRecordIndex,
    );
    this._counter.update(headerSectionHandles(doc));
  }

  /** Returns the block reference count for a given {@link BlockRecord} handle. */
  byHandle(handle: string): number {
    return this._counter.get(handle);
  }

  /** Returns the block reference count for a given block name. */
  byName(blockName: string): number {
    let handle = "";
    const blockRecord = this._blockRecordIndex.byName(blockName);
    if (blockRecord !== undefined) {
      handle = blockRecord.dxf.handle as string;
    }
    return this._counter.get(handle);
  }
}

export function countReferences(
  entities: Iterable<DXFEntity>,
  index: BlockDefinitionIndex,
): Counter {
  const counter = new Counter();
  const update = (handles: Iterable<string>): void => {
    // only count references to existing blocks:
    const filtered: string[] = [];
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
    } else if (entity instanceof DXFTagStorage) {
      // XDATA and APP data is already done!
      for (const tags of entity.xtags.subclasses.slice(1)) {
        update(allPointerHandles(tags));
      }
      // ignore embedded objects: special objects for MTEXT and ATTRIB
    }
  }
  return counter;
}

export function* genericHandles(entity: DXFEntity): Iterable<string> {
  if (entity.xdata != null) {
    for (const tags of entity.xdata.data.values()) {
      for (const tag of tags) {
        if (tag.code === 1005) {
          yield tag.value as string;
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

export function* allPointerHandles(tags: Tags): Iterable<string> {
  for (const tag of tags) {
    if (POINTER_CODES.has(tag.code)) {
      yield tag.value as string;
    }
  }
}

export function* headerSectionHandles(doc: Drawing): Iterable<string> {
  const header = doc.header;
  for (const varName of ["$DIMBLK", "$DIMBLK1", "$DIMBLK2", "$DIMLDRBLK"]) {
    const blkName = header.get(varName, null) as string | null;
    if (blkName != null) {
      const block = doc.blocks.get(blkName, null);
      if (block != null) {
        yield block.blockRecord.dxf.handle as string;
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
export function findUnreferencedBlocks(doc: Drawing): Set<string> {
  const refCounter = new BlockReferenceCounter(doc);
  const unreferencedBlocks: Set<string> = new Set();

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
