// Copyright (c) 2019-2021, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/layouts/blocklayout.py — the `BlockLayout` class. See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W6).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `attdefs()` filters for the ATTDEF entity, which is not ported yet
//   (phase 5). It is filtered structurally by `dxftype() === "ATTDEF"` and typed
//   against a minimal `AttDefLike` surface; at runtime no ATTDEF entities exist
//   until the entity lands, so these helpers simply yield nothing.
import { Vec3 } from "../math/index.js";
import { BLK_NON_CONSTANT_ATTRIBUTES } from "../lldxf/const.js";
import { BaseLayout } from "./base.js";
/**
 * BlockLayout has the same factory-functions as Layout, but is managed in the
 * `BlocksSection` class. It represents a DXF Block.
 */
export class BlockLayout extends BaseLayout {
    /**
     * PORT: `__contains__`. Returns `true` if block contains `entity` (a
     * `DXFGraphic` object or a handle hex string).
     */
    has(entity) {
        let target;
        if (typeof entity === "string") {
            target = this.entitydb.getItem(entity);
        }
        else {
            target = entity;
        }
        for (const e of this.entitySpace) {
            if (e === target) {
                return true;
            }
        }
        return false;
    }
    /** the associated `Block` entity. */
    get block() {
        return this.blockRecord.block;
    }
    /** the associated `EndBlk` entity. */
    get endblk() {
        return this.blockRecord.endblk;
    }
    /** Get/set the BLOCK name. */
    get name() {
        return this.blockRecord.dxf.name;
    }
    set name(newName) {
        this.blockRecord.rename(newName);
    }
    /** DXF name space of associated `BlockRecord` table entry. */
    get dxf() {
        return this.blockRecord.dxf;
    }
    /**
     * Set property to `true` to allow exploding block references of this block.
     */
    get canExplode() {
        return Boolean(this.blockRecord.dxf.explode);
    }
    set canExplode(value) {
        this.blockRecord.dxf.explode = Number(value);
    }
    /**
     * Set property to `true` to allow block references of this block only scale
     * uniformly.
     */
    get scaleUniformly() {
        return Boolean(this.blockRecord.dxf.scale);
    }
    set scaleUniformly(value) {
        this.blockRecord.dxf.scale = Number(value);
    }
    /** Get/Set the base point of the block. */
    get basePoint() {
        return new Vec3(this.block.dxf.base_point);
    }
    set basePoint(value) {
        this.block.dxf.base_point = new Vec3(value);
    }
    /** Returns iterable of all `AttDef` entities. */
    *attdefs() {
        for (const e of this) {
            if (e.dxftype() === "ATTDEF") {
                yield e;
            }
        }
    }
    /** Returns `true` if an `AttDef` for `tag` exists. */
    hasAttdef(tag) {
        return this.getAttdef(tag) != null;
    }
    /** Returns attached `AttDef` entity by `tag` name. */
    getAttdef(tag) {
        for (const attdef of this.attdefs()) {
            if (tag === attdef.dxf.tag) {
                return attdef;
            }
        }
        return null;
    }
    /**
     * Returns text content for `AttDef` `tag` as string or returns `default` if
     * no `AttDef` for `tag` exists.
     */
    getAttdefText(tag, defaultValue = "") {
        const attdef = this.getAttdef(tag);
        if (attdef == null) {
            return defaultValue;
        }
        return attdef.dxf.text;
    }
    /** Returns iterable for all constant ATTDEF entities. (internal API) */
    *getConstAttdefs() {
        for (const attdef of this.attdefs()) {
            if (attdef.is_const) {
                yield attdef;
            }
        }
    }
    /** Returns `true` if the block has a non constant attribute definition. */
    hasNonConstAttdef() {
        for (const attdef of this.attdefs()) {
            if (!attdef.is_const) {
                return true;
            }
        }
        return false;
    }
    updateBlockFlags() {
        const state = this.hasNonConstAttdef();
        this.block.setFlagState(BLK_NON_CONSTANT_ATTRIBUTES, state);
    }
}
