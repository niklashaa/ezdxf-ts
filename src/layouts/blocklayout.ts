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
import type { UVec } from "../math/index.js";
import { BLK_NON_CONSTANT_ATTRIBUTES } from "../lldxf/const.js";
import { BaseLayout } from "./base.js";
import type { DXFGraphic } from "../entities/index.js";
import type { Block, EndBlk } from "../entities/index.js";
import type { EntityDB } from "../entitydb.js";

// PORT: structural view of the (phase-5) ATTDEF entity.
interface AttDefLike {
  readonly is_const: boolean;
  readonly dxf: { tag: string; text: string };
}

/**
 * BlockLayout has the same factory-functions as Layout, but is managed in the
 * `BlocksSection` class. It represents a DXF Block.
 */
export class BlockLayout extends BaseLayout {
  /**
   * PORT: `__contains__`. Returns `true` if block contains `entity` (a
   * `DXFGraphic` object or a handle hex string).
   */
  has(entity: DXFGraphic | string): boolean {
    let target: DXFGraphic;
    if (typeof entity === "string") {
      target = (this.entitydb as EntityDB).getItem(entity) as unknown as DXFGraphic;
    } else {
      target = entity;
    }
    for (const e of this.entitySpace) {
      if ((e as unknown as DXFGraphic) === target) {
        return true;
      }
    }
    return false;
  }

  /** the associated `Block` entity. */
  get block(): Block | null {
    return this.blockRecord.block;
  }

  /** the associated `EndBlk` entity. */
  get endblk(): EndBlk | null {
    return this.blockRecord.endblk;
  }

  /** Get/set the BLOCK name. */
  get name(): string {
    return this.blockRecord.dxf.name as string;
  }

  set name(newName: string) {
    this.blockRecord.rename(newName);
  }

  /** DXF name space of associated `BlockRecord` table entry. */
  get dxf() {
    return this.blockRecord.dxf;
  }

  /**
   * Set property to `true` to allow exploding block references of this block.
   */
  get canExplode(): boolean {
    return Boolean(this.blockRecord.dxf.explode);
  }

  set canExplode(value: boolean) {
    this.blockRecord.dxf.explode = Number(value);
  }

  /**
   * Set property to `true` to allow block references of this block only scale
   * uniformly.
   */
  get scaleUniformly(): boolean {
    return Boolean(this.blockRecord.dxf.scale);
  }

  set scaleUniformly(value: boolean) {
    this.blockRecord.dxf.scale = Number(value);
  }

  /** Get/Set the base point of the block. */
  get basePoint(): Vec3 {
    return new Vec3(this.block!.dxf.base_point as UVec);
  }

  set basePoint(value: UVec) {
    this.block!.dxf.base_point = new Vec3(value);
  }

  /** Returns iterable of all `AttDef` entities. */
  *attdefs(): IterableIterator<AttDefLike> {
    for (const e of this) {
      if (e.dxftype() === "ATTDEF") {
        yield e as unknown as AttDefLike;
      }
    }
  }

  /** Returns `true` if an `AttDef` for `tag` exists. */
  hasAttdef(tag: string): boolean {
    return this.getAttdef(tag) != null;
  }

  /** Returns attached `AttDef` entity by `tag` name. */
  getAttdef(tag: string): AttDefLike | null {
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
  getAttdefText(tag: string, defaultValue = ""): string {
    const attdef = this.getAttdef(tag);
    if (attdef == null) {
      return defaultValue;
    }
    return attdef.dxf.text;
  }

  /** Returns iterable for all constant ATTDEF entities. (internal API) */
  *getConstAttdefs(): IterableIterator<AttDefLike> {
    for (const attdef of this.attdefs()) {
      if (attdef.is_const) {
        yield attdef;
      }
    }
  }

  /** Returns `true` if the block has a non constant attribute definition. */
  hasNonConstAttdef(): boolean {
    for (const attdef of this.attdefs()) {
      if (!attdef.is_const) {
        return true;
      }
    }
    return false;
  }

  updateBlockFlags(): void {
    const state = this.hasNonConstAttdef();
    this.block!.setFlagState(BLK_NON_CONSTANT_ATTRIBUTES, state);
  }
}
