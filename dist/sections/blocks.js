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
import { BLK_ANONYMOUS, DXFBlockInUseError, DXFKeyError, DXFStructureError, DXFTableEntryError, DXFTypeError, } from "../lldxf/const.js";
import * as validator from "../lldxf/validator.js";
import { Block, BlockRecord, EndBlk, entity_linker, factory, isGraphicEntity, } from "../entities/index.js";
import { NULLVEC, Vec3 } from "../math/index.js";
import { BlockLayout } from "../layouts/blocklayout.js";
import { QueryParseError } from "../queryparser.js";
// PORT: AuditError codes not present in the ported audit.ts enum yet — referenced
// by their upstream numeric value (like layouts.ts) until audit.ts is completed.
const REMOVED_INVALID_GRAPHIC_ENTITY = 11;
const REMOVED_STANDALONE_ATTRIB_ENTITY = 13;
const REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE = 16;
// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
    info(_msg) { },
    warning(_msg) { },
    error(_msg) { },
};
// PORT: `ezdxf.render.arrows.ARROWS` — deferred to phase 5. The stub reports
// "not an arrow" so anonymous-block detection stays faithful.
const ARROWS = {
    isEzdxfArrow(_name) {
        return false;
    },
    isAcadArrow(_name) {
        return false;
    },
    arrowName(name) {
        return name;
    },
};
export function isSpecialBlock(name) {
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
export function isAnonymousBlock(name) {
    // *U### = anonymous BLOCK, require an explicit INSERT to be in use
    // *E### = anonymous non-uniformly scaled BLOCK, requires INSERT?
    // *X### = anonymous HATCH graphic, requires INSERT?
    // *D### = anonymous DIMENSION graphic, has no explicit INSERT
    // *A### = anonymous GROUP, requires INSERT?
    // *T### = anonymous block for ACAD_TABLE, has no explicit INSERT
    return name.length > 1 && name[0] === "*" && "UEXDAT".includes(name[1]);
}
export function recoverBlockName(block) {
    const name = block.dxf.get("name", "") || "";
    if (name) {
        return name;
    }
    const owner = block.dxf.get("owner", "") || "";
    if (!owner) {
        return "";
    }
    const doc = block.doc;
    // The owner of BLOCK is BLOCK_RECORD which also stores the block name
    // as group code 2; DXF attribute name is "name"
    if (doc != null && doc.entitydb != null) {
        const blockRecord = doc.entitydb.get(owner);
        if (blockRecord instanceof BlockRecord) {
            return blockRecord.dxf.get("name", "") || "";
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
    doc;
    _anonymousBlockCounter = 0;
    constructor(doc = null, entities = null) {
        this.doc = doc;
        if (entities !== null) {
            this.load(entities);
        }
        this._reconstructOrphanedBlockRecords();
        this._anonymousBlockCounter = 0;
    }
    /** PORT: `__len__`. */
    get length() {
        return this.blockRecords.length;
    }
    /** Block key is lower case. */
    static key(entity) {
        if (typeof entity !== "string") {
            entity = entity.name;
        }
        return entity.toLowerCase();
    }
    get blockRecords() {
        return this.doc.block_records;
    }
    get entitydb() {
        return this.doc.entitydb;
    }
    /**
     * Load DXF entities into BlockLayouts. `entities` is a list of entity tags,
     * separated by BLOCK and ENDBLK entities.
     */
    load(entities) {
        const blockRecords = this.blockRecords;
        const loadBlockRecord = (block, endblk, blockEntities) => {
            let blockRecord;
            try {
                blockRecord = blockRecords.get(block.dxf.name);
            }
            catch (err) {
                if (err instanceof DXFTableEntryError) {
                    // Special case DXF R12 - has no BLOCK_RECORD table
                    blockRecord = blockRecords.new(block.dxf.name, { scale: 0 });
                }
                else if (err instanceof DXFTypeError) {
                    throw new DXFStructureError(`Invalid or missing name of BLOCK #${block.dxf.handle}`);
                }
                else {
                    throw err;
                }
            }
            // The BLOCK_RECORD is the central object which stores all the
            // information about a BLOCK and also owns all the entities of this
            // block definition.
            blockRecord.setBlock(block, endblk);
            for (const entity of blockEntities) {
                blockRecord.addEntity(entity);
            }
            return blockRecord;
        };
        const linkEntities = function* () {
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
        const sectionHead = entities[0];
        if (sectionHead.dxftype() !== "SECTION" ||
            !sectionHead.baseClass[1]?.isEqual([2, "BLOCKS"])) {
            throw new DXFStructureError("Critical structure error in BLOCKS section.");
        }
        // Remove SECTION entity
        entities.shift();
        let content = [];
        let block = _MISSING_BLOCK_;
        for (const entity of linkEntities()) {
            if (entity instanceof Block) {
                if (block !== _MISSING_BLOCK_) {
                    logger.warning("Missing required ENDBLK, ignoring content.");
                }
                block = entity;
                content = [];
            }
            else if (entity instanceof EndBlk) {
                if (block === _MISSING_BLOCK_) {
                    logger.warning("Found ENDBLK without a preceding BLOCK, ignoring content.");
                }
                else {
                    let blockName = block.dxf.get("name", "") || "";
                    const handle = block.dxf.get("handle", "<undefined>");
                    if (!blockName) {
                        blockName = recoverBlockName(block);
                        if (blockName) {
                            logger.info(`Recovered block name "${blockName}" for block #${handle}.`);
                            block.dxf.name = blockName;
                        }
                    }
                    if (blockName) {
                        const blockRecord = loadBlockRecord(block, entity, content);
                        if (blockRecord instanceof BlockRecord) {
                            this.add(blockRecord);
                        }
                        else {
                            logger.warning(`Ignoring invalid BLOCK definition #${handle}.`);
                        }
                    }
                    else {
                        logger.warning(`Ignoring BLOCK without name #${handle}.`);
                    }
                    block = _MISSING_BLOCK_;
                }
                content = [];
            }
            else {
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
    _reconstructOrphanedBlockRecords() {
        for (const blockRecord of this.blockRecords) {
            if (blockRecord.block == null) {
                const block = factory.createDbEntry("BLOCK", { name: blockRecord.dxf.name, base_point: [0, 0, 0] }, this.doc);
                const endblk = factory.createDbEntry("ENDBLK", {}, this.doc);
                blockRecord.setBlock(block, endblk);
                this.add(blockRecord);
            }
        }
    }
    exportDxf(tagwriter) {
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
    add(blockRecord) {
        const blockLayout = new BlockLayout(blockRecord);
        blockRecord.blockLayout = blockLayout;
        if (!this.blockRecords.hasEntry(blockRecord.dxf.name)) {
            throw new Error("assert block_records.has_entry(block_record.dxf.name)");
        }
        return blockLayout;
    }
    /** PORT: `__iter__`. Iterable of all `BlockLayout` objects. */
    *[Symbol.iterator]() {
        for (const blockRecord of this.blockRecords) {
            yield blockRecord.blockLayout;
        }
    }
    /** PORT: `__contains__`. Returns `true` if `BlockLayout` `name` exists. */
    has(name) {
        return this.blockRecords.hasEntry(name);
    }
    /**
     * PORT: `__getitem__`. Returns `BlockLayout` `name`.
     *
     * @throws {DXFKeyError} `name` does not exist
     */
    getItem(name) {
        try {
            const blockRecord = this.blockRecords.get(name);
            return blockRecord.blockLayout;
        }
        catch (err) {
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
    delItem(name) {
        if (this.has(name)) {
            this.blockRecords.remove(name);
        }
        else {
            throw new DXFKeyError(`Block "${name}" does not exist.`);
        }
    }
    /** Returns a list of all block names. */
    blockNames() {
        return [...this.blockRecords.entries.keys()];
    }
    /**
     * Returns `BlockLayout` `name`, returns `default` if `name` does not exist.
     */
    get(name, def = null) {
        try {
            return this.getItem(name);
        }
        catch (err) {
            if (err instanceof DXFKeyError) {
                return def;
            }
            throw err;
        }
    }
    /** Returns a block layout by block record handle. (internal API) */
    getBlockLayoutByHandle(blockRecordHandle) {
        const blockRecord = this.entitydb.getItem(blockRecordHandle);
        return blockRecord.blockLayout;
    }
    /**
     * Create and add a new `BlockLayout`, `name` is the BLOCK name, `basePoint`
     * is the insertion point of the BLOCK.
     */
    new(name, basePoint = NULLVEC, dxfattribs) {
        if (this.doc == null) {
            throw new Error("assert self.doc is not None");
        }
        const blockRecord = this.doc.block_records.new(name);
        const attribs = dxfattribs ?? {};
        attribs["owner"] = blockRecord.dxf.handle;
        attribs["name"] = name;
        attribs["base_point"] = new Vec3(basePoint);
        const head = factory.createDbEntry("BLOCK", attribs, this.doc);
        const tail = factory.createDbEntry("ENDBLK", { owner: blockRecord.dxf.handle }, this.doc);
        blockRecord.setBlock(head, tail);
        return this.add(blockRecord);
    }
    /**
     * Create and add a new anonymous `BlockLayout`, `typeChar` is the BLOCK type,
     * `basePoint` is the insertion point of the BLOCK.
     */
    newAnonymousBlock(typeChar = "U", basePoint = NULLVEC) {
        const blockName = this.anonymousBlockName(typeChar);
        return this.new(blockName, basePoint, { flags: BLK_ANONYMOUS });
    }
    /** Create name for an anonymous block. (internal API) */
    anonymousBlockName(typeChar) {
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
    renameBlock(oldName, newName) {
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
    deleteBlock(name, opts = {}) {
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
                throw new DXFBlockInUseError(`Block "${name}" represents an existing layout.`);
            }
            if (isSpecialBlock(name)) {
                throw new DXFBlockInUseError(`Special block "${name}" maybe used without explicit INSERT entity.`);
            }
            const queryString = `INSERT[name=="${name}"]i`;
            let blockRefs;
            try {
                blockRefs = this.doc.query(queryString); // ignore case
            }
            catch (err) {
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
    deleteAllBlocks() {
        if (this.doc == null) {
            throw new Error("assert self.doc is not None");
        }
        const activeReferences = new Set();
        for (const entity of this.doc.query("INSERT")) {
            activeReferences.add(validator.makeTableKey(entity.dxf.name));
        }
        const isSafe = (name) => {
            if (isSpecialBlock(name)) {
                return false;
            }
            return !activeReferences.has(name);
        };
        const trash = new Set();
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
    audit(auditor) {
        if (this.doc !== auditor.doc) {
            throw new Error("Auditor for different DXF document.");
        }
        for (const blockRecord of this.blockRecords) {
            const blockRecordHandle = blockRecord.dxf.handle;
            const unlinkEntities = [];
            const es = blockRecord.entitySpace;
            for (const entity of es) {
                if (!isGraphicEntity(entity)) {
                    auditor.fixedError(REMOVED_INVALID_GRAPHIC_ENTITY, `Removed invalid DXF entity ${String(entity)} from` +
                        ` BLOCK '${blockRecord.dxf.name}'.`);
                    auditor.trash(entity);
                }
                else if (entity.dxftype() === "ATTRIB") {
                    // ATTRIB can only exist as an attached entity of the INSERT entity!
                    // PORT: `isinstance(entity, Attrib)` — the ATTRIB entity is phase 5,
                    // so this uses the dxftype() name check until it lands.
                    auditor.fixedError(REMOVED_STANDALONE_ATTRIB_ENTITY, `Removed standalone ${String(entity)} entity from` +
                        ` BLOCK '${blockRecord.dxf.name}'.`);
                    auditor.trash(entity);
                }
                if (!entity.isAlive) {
                    continue;
                }
                if (entity.dxf.owner !== blockRecordHandle) {
                    auditor.fixedError(REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE, `Removed DXF entity ${String(entity)} with invalid owner ` +
                        `handle (#${entity.dxf.owner} != #${blockRecordHandle}) ` +
                        `from BLOCK '${blockRecord.dxf.name}'.`);
                    // do not destroy the entity, it's maybe owned to another block
                    unlinkEntities.push(entity);
                }
            }
            for (const entity of unlinkEntities) {
                if (entity.isAlive) {
                    try {
                        es.remove(entity);
                    }
                    catch {
                        // PORT: Python `except ValueError` from list.remove.
                    }
                }
            }
        }
    }
}
