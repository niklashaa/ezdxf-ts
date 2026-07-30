// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/blockrecord.py — the DXF BLOCK_RECORD table entity.
// See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-C).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `entity_space` → `entitySpace` (an `EntitySpace` from entitydb.ts). The
//   BLOCK_RECORD is the hard owner of all entities in a BLOCK definition, so the
//   entity space lives on the record, not on BlockLayout/Layout.
// * `block_layout` → `blockLayout` — the `BlockLayout` class lands in phase 4
//   (W6); typed structurally with just `update_block_flags()`.
// * `add_entity` — Python annotates `entity: DXFGraphic` but wraps `set_owner`
//   in `try/except AttributeError` to tolerate unsupported entities
//   (DXFTagStorage). Reproduced with a runtime feature test on `setOwner`.
// * `register_resources` / `map_resources` reference `ezdxf.xref` (phase 6);
//   typed structurally, guarded, and not exercised by the phase-3 tests.
// * `destroy()` — Python `del self.block/endblk/block_layout` (to surface
//   invalid access after death); TS assigns `null`.
// ============================================================================
import { DXFAttr, DXFAttributes, DefSubclass, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { isValidBlockName, isIntegerBool, isInIntegerRange, } from "../lldxf/validator.js";
import { DXF12, SUBCLASS_MARKER, DXF2007, DXFInternalEzdxfError, } from "../lldxf/const.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import { Block, EndBlk } from "./block.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import { EntitySpace } from "../entitydb.js";
// PORT: `logging.getLogger("ezdxf")` — modelled as a no-op like the other ported
// modules; no ported test observes log output.
const logger = {
    debug(_msg) { },
};
export const acdb_blockrec = new DefSubclass("AcDbBlockTableRecord", {
    name: new DXFAttr(2, { validator: isValidBlockName }),
    // handle to associated DXF LAYOUT object
    layout: new DXFAttr(340, { default: "0" }),
    // 0 = can not explode; 1 = can explode
    explode: new DXFAttr(280, {
        default: 1,
        dxfversion: DXF2007,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // 0 = scale non uniformly; 1 = scale uniformly
    scale: new DXFAttr(281, {
        default: 0,
        dxfversion: DXF2007,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // see ezdxf/units.py
    units: new DXFAttr(70, {
        default: 0,
        dxfversion: DXF2007,
        validator: isInIntegerRange(0, 25),
        fixer: RETURN_DEFAULT,
    }),
    // 310: Binary data for bitmap preview (optional) - removed (ignored) by ezdxf
});
const acdb_blockrec_group_codes = groupCodeMapping(acdb_blockrec);
/**
 * DXF BLOCK_RECORD table entity.
 *
 * BLOCK_RECORD is the hard owner of all entities in BLOCK definitions, this
 * means owner tag of entities is handle of BLOCK_RECORD.
 */
export class BlockRecord extends DXFEntity {
    static DXFTYPE = "BLOCK_RECORD";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table_record, acdb_blockrec);
    // Store entities in the block_record instead of BlockLayout and Layout,
    // because BLOCK_RECORD is also the hard owner of all the entities.
    entitySpace;
    block;
    endblk;
    // stores also the block layout structure
    blockLayout;
    constructor() {
        super();
        this.entitySpace = new EntitySpace();
        this.block = null;
        this.endblk = null;
        this.blockLayout = null;
    }
    setBlock(block, endblk) {
        this.block = block;
        this.endblk = endblk;
        this.block.dxf.owner = this.dxf.handle;
        this.endblk.dxf.owner = this.dxf.handle;
    }
    setEntitySpace(entitySpace) {
        this.entitySpace = entitySpace;
    }
    rename(name) {
        if (this.block == null) {
            throw new Error("assert self.block is not None");
        }
        this.dxf.name = name;
        this.block.dxf.name = name;
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.simpleDxfattribsLoader(dxf, acdb_blockrec_group_codes);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        if (tagwriter.dxfversion === DXF12) {
            throw new DXFInternalEzdxfError("Exporting BLOCK_RECORDS for DXF R12.");
        }
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_blockrec.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "name",
            "layout",
            "units",
            "explode",
            "scale",
        ]);
    }
    /**
     * Exports the BLOCK entity, followed by all content entities and finally the
     * ENDBLK entity, except for the *Model_Space and *Paper_Space blocks, their
     * entities are stored in the ENTITIES section.
     */
    exportBlockDefinition(tagwriter) {
        if (this.block == null) {
            throw new Error("assert self.block is not None");
        }
        if (this.endblk == null) {
            throw new Error("assert self.endblk is not None");
        }
        if (this.blockLayout != null) {
            this.blockLayout.updateBlockFlags();
        }
        this.block.exportDxf(tagwriter);
        if (!(this.isModelspace || this.isActivePaperspace)) {
            this.entitySpace.exportDxf(tagwriter);
        }
        this.endblk.exportDxf(tagwriter);
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        if (this.doc == null) {
            throw new Error("BLOCK_RECORD entity must be assigned to document");
        }
        const entitydb = this.doc
            .entitydb;
        if (entitydb == null) {
            throw new Error("entity database required");
        }
        super.registerResources(registry);
        const key = this.dxf.handle;
        if (!entitydb.has(key)) {
            throw new Error("invalid BLOCK_RECORD handle");
        }
        if (this.block != null) {
            registry.addEntity(this.block, { blockKey: key });
        }
        else {
            throw new DXFInternalEzdxfError(`BLOCK entity in BLOCK_RECORD #${key} is invalid`);
        }
        if (this.endblk != null) {
            registry.addEntity(this.endblk, { blockKey: key });
        }
        else {
            throw new DXFInternalEzdxfError(`ENDBLK entity in BLOCK_RECORD #${key} is invalid`);
        }
        for (const e of this.entitySpace) {
            registry.addEntity(e, { blockKey: key });
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        if (this.block == null) {
            throw new Error("assert self.block is not None");
        }
        mapping.mapResourcesOfCopy(this.block);
        if (this.endblk == null) {
            throw new Error("assert self.endblk is not None");
        }
        mapping.mapResourcesOfCopy(this.endblk);
        for (const entity of this.entitySpace) {
            mapping.mapResourcesOfCopy(entity);
        }
    }
    /**
     * Destroy associated data: BLOCK, ENDBLK and all entities stored in this
     * block definition.
     *
     * Does not destroy the linked LAYOUT entity, this is the domain of the
     * `Layouts` object, which also should initiate the destruction of 'this'
     * BLOCK_RECORD.
     */
    destroy() {
        if (!this.isAlive) {
            return;
        }
        // copied BlockRecords by the xref module are not fully initialized,
        // see also issue #1359
        if (this.block instanceof Block && this.block.isAlive) {
            this.block.destroy();
        }
        if (this.endblk instanceof EndBlk && this.endblk.isAlive) {
            this.endblk.destroy();
        }
        for (const entity of this.entitySpace) {
            entity.destroy();
        }
        // remove attributes to find invalid access after death
        this.block = null;
        this.endblk = null;
        this.blockLayout = null;
        super.destroy();
    }
    /** `true` if is "active" paperspace layout. */
    get isActivePaperspace() {
        return this.dxf.name.toLowerCase() === "*paper_space";
    }
    /** `true` if is any kind of paperspace layout. */
    get isAnyPaperspace() {
        return this.dxf.name.toLowerCase().startsWith("*paper_space");
    }
    /** `true` if is the modelspace layout. */
    get isModelspace() {
        return this.dxf.name.toLowerCase() === "*model_space";
    }
    /** `true` if is any kind of modelspace or paperspace layout. */
    get isAnyLayout() {
        return this.isModelspace || this.isAnyPaperspace;
    }
    /**
     * `true` if not any kind of modelspace or paperspace layout, just a regular
     * block definition.
     */
    get isBlockLayout() {
        return !this.isAnyLayout;
    }
    /** `true` if represents an XREF (external reference) or XREF_OVERLAY. */
    get isXref() {
        if (this.block != null) {
            return Boolean(this.block.dxf.flags & 12);
        }
        return false;
    }
    /** Add an existing DXF entity to BLOCK_RECORD. */
    addEntity(entity) {
        // assign layout
        const setOwner = entity
            .setOwner;
        if (typeof setOwner === "function") {
            setOwner.call(entity, this.dxf.handle, this.isAnyPaperspace ? 1 : 0);
        }
        else {
            logger.debug(`Unexpected DXF entity ${String(entity)} in ${String(this.block)}`);
        }
        // Add unexpected entities also to the entity space - auditor should fix
        // errors!
        this.entitySpace.add(entity);
    }
    /**
     * Unlink `entity` from BLOCK_RECORD.
     *
     * Removes `entity` just from entity space but not from the drawing database.
     */
    unlinkEntity(entity) {
        if (entity.isAlive) {
            this.entitySpace.remove(entity);
            const setOwner = entity
                .setOwner;
            if (typeof setOwner === "function") {
                setOwner.call(entity, null);
            }
            // unsupported entities as DXFTagStorage: no set_owner, ignored
        }
    }
    /** Delete `entity` from BLOCK_RECORD entity space and drawing database. */
    deleteEntity(entity) {
        this.unlinkEntity(entity); // 1. unlink from entity space
        entity.destroy();
    }
    audit(auditor) {
        if (!this.isAlive) {
            return;
        }
        super.audit(auditor);
        this.entitySpace.audit(auditor);
    }
}
// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(BlockRecord);
