// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/blocks.py — the `BlocksSection` (manages BLOCK
// definitions, block names are case-insensitive). See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W7).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * The BLOCK definitions live in the BLOCK_RECORD table (`doc.block_records`);
//   `BlocksSection` is a thin manager that pairs a `BlockLayout` to every
//   BLOCK_RECORD entry via `block_record.blockLayout`.
// * `doc` is the (document.ts) `Drawing`, typed structurally (`BlocksSectionDoc`)
//   with the surface these methods reach: `block_records`, `entitydb`, `blocks`
//   (self) and `query`.
// * `ezdxf.render.arrows.ARROWS` is phase 5 — `is_special_block` guards its arrow
//   checks behind a local stub that reports "not an arrow", so anonymous-block
//   detection is faithful while arrow detection is deferred.
// * The pyparsing `ParseException` caught in `delete_block` maps to the ported
//   query parser's `QueryParseError`.

import {
  BLK_ANONYMOUS,
  DXFBlockInUseError,
  DXFKeyError,
  DXFStructureError,
  DXFTableEntryError,
  DXFTypeError,
} from "../lldxf/const.js";
import * as validator from "../lldxf/validator.js";
import {
  Block,
  BlockRecord,
  EndBlk,
  entity_linker,
  factory,
  isGraphicEntity,
} from "../entities/index.js";
import type { DXFEntity, DXFTagStorage } from "../entities/index.js";
import { NULLVEC, Vec3, type UVec } from "../math/index.js";
import { BlockLayout } from "../layouts/blocklayout.js";
import { QueryParseError } from "../queryparser.js";
import { type Auditor } from "../audit.js";

// PORT: AuditError codes not present in the ported audit.ts enum yet — referenced
// by their upstream numeric value (like layouts.ts) until audit.ts is completed.
const REMOVED_INVALID_GRAPHIC_ENTITY = 11;
const REMOVED_STANDALONE_ATTRIB_ENTITY = 13;
const REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE = 16;
import type { EntityDB } from "../entitydb.js";
import type { BlockRecordTable } from "./table.js";
import type { EntityQuery } from "../query.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
  info(_msg: string): void {},
  warning(_msg: string): void {},
  error(_msg: string): void {},
};

// PORT: structural view of the (document.ts) `Drawing`. The concrete `Drawing`
// satisfies this via its `block_records` / `entitydb` / `blocks` / `query`
// members.
export interface BlocksSectionDoc {
  block_records: BlockRecordTable;
  entitydb: EntityDB;
  blocks: BlocksSection;
  query(query?: string): EntityQuery;
}

// PORT: `ezdxf.render.arrows.ARROWS` — deferred to phase 5. The stub reports
// "not an arrow" so anonymous-block detection stays faithful.
const ARROWS = {
  isEzdxfArrow(_name: string): boolean {
    return false;
  },
  isAcadArrow(_name: string): boolean {
    return false;
  },
  arrowName(name: string): string {
    return name;
  },
};

export function isSpecialBlock(name: string): boolean {
  name = name.toUpperCase();
  // Anonymous dimension, groups and table blocks do not have explicit
  // references by an INSERT entity:
  if (isAnonymousBlock(name)) {
    return true;
  }

  // Arrow blocks maybe used in DIMENSION or LEADER override without an
  // INSERT reference:
  if (ARROWS.isEzdxfArrow(name)) {
    return true;
  }
  if (name.startsWith("_")) {
    if (ARROWS.isAcadArrow(ARROWS.arrowName(name))) {
      return true;
    }
  }

  return false;
}

export function isAnonymousBlock(name: string): boolean {
  // *U### = anonymous BLOCK, require an explicit INSERT to be in use
  // *E### = anonymous non-uniformly scaled BLOCK, requires INSERT?
  // *X### = anonymous HATCH graphic, requires INSERT?
  // *D### = anonymous DIMENSION graphic, has no explicit INSERT
  // *A### = anonymous GROUP, requires INSERT?
  // *T### = anonymous block for ACAD_TABLE, has no explicit INSERT
  return name.length > 1 && name[0] === "*" && "UEXDAT".includes(name[1]!);
}

export function recoverBlockName(block: Block): string {
  const name = (block.dxf.get("name", "") as string) || "";
  if (name) {
    return name;
  }
  const owner = (block.dxf.get("owner", "") as string) || "";
  if (!owner) {
    return "";
  }
  const doc = block.doc as unknown as { entitydb?: EntityDB } | null;
  // The owner of BLOCK is BLOCK_RECORD which also stores the block name
  // as group code 2; DXF attribute name is "name"
  if (doc != null && doc.entitydb != null) {
    const blockRecord = doc.entitydb.get(owner);
    if (blockRecord instanceof BlockRecord) {
      return (blockRecord.dxf.get("name", "") as string) || "";
    }
  }
  return "";
}

const _MISSING_BLOCK_ = new Block();

/**
 * Manages BLOCK definitions in a dict(), block names are case insensitive
 * e.g. 'Test' == 'TEST'.
 */
export class BlocksSection {
  doc: BlocksSectionDoc | null;
  private _anonymousBlockCounter = 0;

  constructor(
    doc: BlocksSectionDoc | null = null,
    entities: DXFEntity[] | null = null,
  ) {
    this.doc = doc;
    if (entities !== null) {
      this.load(entities);
    }
    this._reconstructOrphanedBlockRecords();
    this._anonymousBlockCounter = 0;
  }

  /** PORT: `__len__`. */
  get length(): number {
    return this.blockRecords.length;
  }

  /** Block key is lower case. */
  static key(entity: string | BlockLayout): string {
    if (typeof entity !== "string") {
      entity = entity.name;
    }
    return entity.toLowerCase();
  }

  get blockRecords(): BlockRecordTable {
    return this.doc!.block_records;
  }

  get entitydb(): EntityDB {
    return this.doc!.entitydb;
  }

  /**
   * Load DXF entities into BlockLayouts. `entities` is a list of entity tags,
   * separated by BLOCK and ENDBLK entities.
   */
  load(entities: DXFEntity[]): void {
    const blockRecords = this.blockRecords;

    const loadBlockRecord = (
      block: Block,
      endblk: EndBlk,
      blockEntities: DXFEntity[],
    ): BlockRecord | null => {
      let blockRecord: BlockRecord;
      try {
        blockRecord = blockRecords.get(block.dxf.name as string);
      } catch (err) {
        if (err instanceof DXFTableEntryError) {
          // Special case DXF R12 - has no BLOCK_RECORD table
          blockRecord = blockRecords.new(block.dxf.name as string, {
            dxfattribs: { scale: 0 },
          });
        } else if (err instanceof DXFTypeError) {
          throw new DXFStructureError(
            `Invalid or missing name of BLOCK #${block.dxf.handle}`,
          );
        } else {
          throw err;
        }
      }
      // The BLOCK_RECORD is the central object which stores all the
      // information about a BLOCK and also owns all the entities of this
      // block definition.
      blockRecord.setBlock(block, endblk);
      for (const entity of blockEntities) {
        blockRecord.addEntity(entity as never);
      }
      return blockRecord;
    };

    const linkEntities = function* (): IterableIterator<DXFEntity> {
      const linked = entity_linker();
      for (const entity of entities) {
        // Do not store linked entities (VERTEX, ATTRIB, SEQEND) in the block
        // layout, linked entities are stored in their parent entity e.g.
        // VERTEX -> POLYLINE:
        if (!linked(entity)) {
          yield entity;
        }
      }
    };

    const sectionHead = entities[0] as unknown as DXFTagStorage;
    if (
      sectionHead.dxftype() !== "SECTION" ||
      !sectionHead.baseClass[1]?.isEqual([2, "BLOCKS"])
    ) {
      throw new DXFStructureError("Critical structure error in BLOCKS section.");
    }
    // Remove SECTION entity
    entities.shift();
    let content: DXFEntity[] = [];
    let block: Block = _MISSING_BLOCK_;
    for (const entity of linkEntities()) {
      if (entity instanceof Block) {
        if (block !== _MISSING_BLOCK_) {
          logger.warning("Missing required ENDBLK, ignoring content.");
        }
        block = entity;
        content = [];
      } else if (entity instanceof EndBlk) {
        if (block === _MISSING_BLOCK_) {
          logger.warning(
            "Found ENDBLK without a preceding BLOCK, ignoring content.",
          );
        } else {
          let blockName = (block.dxf.get("name", "") as string) || "";
          const handle = (block.dxf.get("handle", "<undefined>") as string);
          if (!blockName) {
            blockName = recoverBlockName(block);
            if (blockName) {
              logger.info(
                `Recovered block name "${blockName}" for block #${handle}.`,
              );
              block.dxf.name = blockName;
            }
          }
          if (blockName) {
            const blockRecord = loadBlockRecord(block, entity, content);
            if (blockRecord instanceof BlockRecord) {
              this.add(blockRecord);
            } else {
              logger.warning(`Ignoring invalid BLOCK definition #${handle}.`);
            }
          } else {
            logger.warning(`Ignoring BLOCK without name #${handle}.`);
          }
          block = _MISSING_BLOCK_;
        }
        content = [];
      } else {
        // No check for valid entities here:
        // Use the audit or the recover module to fix invalid DXF files!
        content.push(entity);
      }
    }
  }

  /**
   * Find BLOCK_RECORD entries without block definition in the blocks section
   * and create block definitions for these orphaned block records.
   */
  private _reconstructOrphanedBlockRecords(): void {
    for (const blockRecord of this.blockRecords) {
      if (blockRecord.block == null) {
        const block = factory.createDbEntry(
          "BLOCK",
          { name: blockRecord.dxf.name, base_point: [0, 0, 0] },
          this.doc as unknown as factory.DrawingLike,
        );
        const endblk = factory.createDbEntry(
          "ENDBLK",
          {},
          this.doc as unknown as factory.DrawingLike,
        );
        blockRecord.setBlock(block as unknown as Block, endblk as unknown as EndBlk);
        this.add(blockRecord);
      }
    }
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeStr("  0\nSECTION\n  2\nBLOCKS\n");
    for (const blockRecord of this.blockRecords) {
      blockRecord.exportBlockDefinition(tagwriter);
    }
    tagwriter.writeTag2(0, "ENDSEC");
  }

  /**
   * Add or replace a block layout object defined by its block record.
   * (internal API)
   */
  add(blockRecord: BlockRecord): BlockLayout {
    const blockLayout = new BlockLayout(blockRecord);
    blockRecord.blockLayout = blockLayout;
    if (!this.blockRecords.hasEntry(blockRecord.dxf.name as string)) {
      throw new Error("assert block_records.has_entry(block_record.dxf.name)");
    }
    return blockLayout;
  }

  /** PORT: `__iter__`. Iterable of all `BlockLayout` objects. */
  *[Symbol.iterator](): IterableIterator<BlockLayout> {
    for (const blockRecord of this.blockRecords) {
      yield blockRecord.blockLayout as unknown as BlockLayout;
    }
  }

  /** PORT: `__contains__`. Returns `true` if `BlockLayout` `name` exists. */
  has(name: string): boolean {
    return this.blockRecords.hasEntry(name);
  }

  /**
   * PORT: `__getitem__`. Returns `BlockLayout` `name`.
   *
   * @throws {DXFKeyError} `name` does not exist
   */
  getItem(name: string): BlockLayout {
    try {
      const blockRecord = this.blockRecords.get(name);
      return blockRecord.blockLayout as unknown as BlockLayout;
    } catch (err) {
      if (err instanceof DXFTableEntryError) {
        throw new DXFKeyError(name);
      }
      throw err;
    }
  }

  /**
   * PORT: `__delitem__`. Deletes `BlockLayout` `name` and all of its content.
   *
   * @throws {DXFKeyError} `name` does not exist
   */
  delItem(name: string): void {
    if (this.has(name)) {
      this.blockRecords.remove(name);
    } else {
      throw new DXFKeyError(`Block "${name}" does not exist.`);
    }
  }

  /** Returns a list of all block names. */
  blockNames(): string[] {
    return [...this.blockRecords.entries.keys()];
  }

  /**
   * Returns `BlockLayout` `name`, returns `default` if `name` does not exist.
   */
  get(name: string, def: BlockLayout | null = null): BlockLayout | null {
    try {
      return this.getItem(name);
    } catch (err) {
      if (err instanceof DXFKeyError) {
        return def;
      }
      throw err;
    }
  }

  /** Returns a block layout by block record handle. (internal API) */
  getBlockLayoutByHandle(blockRecordHandle: string): BlockLayout {
    const blockRecord = this.entitydb.getItem(blockRecordHandle) as unknown as BlockRecord;
    return blockRecord.blockLayout as unknown as BlockLayout;
  }

  /**
   * Create and add a new `BlockLayout`, `name` is the BLOCK name, `basePoint`
   * is the insertion point of the BLOCK.
   */
  new(
    name: string,
    basePoint: UVec = NULLVEC,
    dxfattribs?: Record<string, unknown>,
  ): BlockLayout {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    const blockRecord = this.doc.block_records.new(name);

    const attribs = dxfattribs ?? {};
    attribs["owner"] = blockRecord.dxf.handle;
    attribs["name"] = name;
    attribs["base_point"] = new Vec3(basePoint);
    const head = factory.createDbEntry(
      "BLOCK",
      attribs,
      this.doc as unknown as factory.DrawingLike,
    );
    const tail = factory.createDbEntry(
      "ENDBLK",
      { owner: blockRecord.dxf.handle },
      this.doc as unknown as factory.DrawingLike,
    );
    blockRecord.setBlock(head as unknown as Block, tail as unknown as EndBlk);
    return this.add(blockRecord);
  }

  /**
   * Create and add a new anonymous `BlockLayout`, `typeChar` is the BLOCK type,
   * `basePoint` is the insertion point of the BLOCK.
   */
  newAnonymousBlock(typeChar = "U", basePoint: UVec = NULLVEC): BlockLayout {
    const blockName = this.anonymousBlockName(typeChar);
    return this.new(blockName, basePoint, { flags: BLK_ANONYMOUS });
  }

  /** Create name for an anonymous block. (internal API) */
  anonymousBlockName(typeChar: string): string {
    for (;;) {
      this._anonymousBlockCounter += 1;
      const blockName = `*${typeChar}${this._anonymousBlockCounter}`;
      if (!this.blockRecords.hasEntry(blockName)) {
        return blockName;
      }
    }
  }

  /**
   * Rename `BlockLayout` `oldName` to `newName`.
   *
   * This is a low-level tool and does not rename the block references.
   */
  renameBlock(oldName: string, newName: string): void {
    const blockRecord = this.blockRecords.get(oldName);
    blockRecord.rename(newName);
    this.blockRecords.replace(oldName, blockRecord);
    this.add(blockRecord);
  }

  /**
   * Delete block. Applies some safety checks when `safe` is `true`.
   *
   * @throws {DXFKeyError} if block does not exist
   * @throws {DXFBlockInUseError} when `safe` is `true` and the block is in use
   */
  deleteBlock(name: string, opts: { safe?: boolean } = {}): void {
    const safe = opts.safe ?? true;
    if (safe) {
      if (this.doc == null) {
        throw new Error("valid DXF document required");
      }
      const block = this.doc.blocks.get(name);
      if (block == null) {
        throw new DXFKeyError(`Block "${name}" does not exist.`);
      }
      if (!block.isAlive) {
        return; // block is already destroyed
      }
      if (block.isAnyLayout) {
        throw new DXFBlockInUseError(
          `Block "${name}" represents an existing layout.`,
        );
      }
      if (isSpecialBlock(name)) {
        throw new DXFBlockInUseError(
          `Special block "${name}" maybe used without explicit INSERT entity.`,
        );
      }
      const queryString = `INSERT[name=="${name}"]i`;
      let blockRefs: EntityQuery;
      try {
        blockRefs = this.doc.query(queryString); // ignore case
      } catch (err) {
        if (err instanceof QueryParseError) {
          logger.error(`Parsing error in query string: "${queryString}"`);
          return;
        }
        throw err;
      }
      if (blockRefs.length) {
        throw new DXFBlockInUseError(`Block "${name}" is still in use.`);
      }
    }
    this.delItem(name);
  }

  /**
   * Delete all blocks without references except modelspace- or paperspace
   * layout blocks, special arrow- and anonymous blocks (DIMENSION, ACAD_TABLE).
   */
  deleteAllBlocks(): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    const activeReferences = new Set<string>();
    for (const entity of this.doc.query("INSERT")) {
      activeReferences.add(validator.makeTableKey(entity.dxf.name as string));
    }

    const isSafe = (name: string): boolean => {
      if (isSpecialBlock(name)) {
        return false;
      }
      return !activeReferences.has(name);
    };

    const trash = new Set<string>();
    for (const block of this) {
      const name = validator.makeTableKey(block.name);
      if (!block.isAnyLayout && isSafe(name)) {
        trash.add(name);
      }
    }

    for (const name of trash) {
      this.delItem(name);
    }
  }

  /** Audit and repair BLOCKS section. */
  audit(auditor: Auditor): void {
    if (this.doc !== (auditor as unknown as { doc: unknown }).doc) {
      throw new Error("Auditor for different DXF document.");
    }

    for (const blockRecord of this.blockRecords) {
      const blockRecordHandle = blockRecord.dxf.handle as string;
      const unlinkEntities: DXFEntity[] = [];
      const es = blockRecord.entitySpace;
      for (const entity of es) {
        if (!isGraphicEntity(entity)) {
          auditor.fixedError(
            REMOVED_INVALID_GRAPHIC_ENTITY,
            `Removed invalid DXF entity ${String(entity)} from` +
              ` BLOCK '${blockRecord.dxf.name}'.`,
          );
          auditor.trash(entity);
        } else if (entity.dxftype() === "ATTRIB") {
          // ATTRIB can only exist as an attached entity of the INSERT entity!
          // PORT: `isinstance(entity, Attrib)` — the ATTRIB entity is phase 5,
          // so this uses the dxftype() name check until it lands.
          auditor.fixedError(
            REMOVED_STANDALONE_ATTRIB_ENTITY,
            `Removed standalone ${String(entity)} entity from` +
              ` BLOCK '${blockRecord.dxf.name}'.`,
          );
          auditor.trash(entity);
        }

        if (!entity.isAlive) {
          continue;
        }

        if (entity.dxf.owner !== blockRecordHandle) {
          auditor.fixedError(
            REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE,
            `Removed DXF entity ${String(entity)} with invalid owner ` +
              `handle (#${entity.dxf.owner} != #${blockRecordHandle}) ` +
              `from BLOCK '${blockRecord.dxf.name}'.`,
          );
          // do not destroy the entity, it's maybe owned to another block
          unlinkEntities.push(entity);
        }
      }

      for (const entity of unlinkEntities) {
        if (entity.isAlive) {
          try {
            es.remove(entity);
          } catch {
            // PORT: Python `except ValueError` from list.remove.
          }
        }
      }
    }
  }
}
