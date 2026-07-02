// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/entities.py — the ENTITIES section (a virtual proxy for
// the modelspace and the active paperspace linked together) and `StoredSection`
// (raw tag passthrough for unmanaged sections). See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W6/W7).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `Drawing` (phase 4 W6) and the `layouts` package (concurrent port) are typed
//   structurally (`EntitySectionDoc`) with just the members this section
//   touches: `layouts.modelspace()` / `layouts.activeLayout()` (iterable layouts
//   exposing `entitySpace` + `addEntity` + `length`) and `block_records.get()`.
// * `__iter__` / `__len__` become the `[Symbol.iterator]()` / `length` getter.

import { DXFStructureError } from "../lldxf/const.js";
import { entity_linker } from "../entities/subentity.js";
import type { DXFEntity, DXFTagStorage } from "../entities/dxfentity.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
import type { EntitySpace } from "../entitydb.js";

// PORT: structural view of a layout (Modelspace / Paperspace) — the ENTITIES
// section only iterates its entities, reads its length, adds entities and
// exports its entity space.
interface LayoutLike extends Iterable<DXFEntity> {
  readonly entitySpace: EntitySpace;
  addEntity(entity: DXFGraphic): void;
  readonly length: number;
}

// PORT: structural view of a BLOCK_RECORD table entry used as the modelspace /
// paperspace target while loading — reads its layout key and adds entities.
interface BlockRecordLike {
  readonly dxf: { handle: string };
  addEntity(entity: DXFGraphic): void;
}

// PORT: structural view of the (phase 4 W6) `Drawing` document.
export interface EntitySectionDoc {
  layouts: {
    modelspace(): LayoutLike;
    activeLayout(): LayoutLike;
  };
  block_records: {
    get(name: string): BlockRecordLike;
  };
}

export class StoredSection {
  entities: Tags[];

  constructor(entities: Tags[]) {
    this.entities = entities;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    // (0, SECTION) (2, NAME) is stored in entities
    for (const entity of this.entities) {
      tagwriter.writeTags(entity);
    }
    // ENDSEC not stored in entities !!!
    tagwriter.writeStr("  0\nENDSEC\n");
  }
}

/**
 * `EntitySection` is just a proxy for `Modelspace` and active `Paperspace`
 * linked together.
 */
export class EntitySection {
  doc: EntitySectionDoc | null;

  constructor(doc: EntitySectionDoc | null = null, entities: Iterable<DXFEntity> | null = null) {
    this.doc = doc;
    if (entities !== null) {
      this._build(entities[Symbol.iterator]());
    }
  }

  /**
   * Returns an iterator for all entities of the modelspace and the active
   * paperspace.
   */
  *[Symbol.iterator](): IterableIterator<DXFEntity> {
    // assert self.doc is not None
    const layouts = this.doc!.layouts;
    yield* layouts.modelspace();
    yield* layouts.activeLayout();
  }

  /**
   * Returns the count of all entities in the modelspace and the active
   * paperspace.
   */
  get length(): number {
    // assert self.doc is not None
    const layouts = this.doc!.layouts;
    return layouts.modelspace().length + layouts.activeLayout().length;
  }

  // none public interface

  private _build(entities: Iterator<DXFEntity>): void {
    // assert self.doc is not None
    const sectionHead = entities.next().value as DXFTagStorage;
    const baseClass = sectionHead.baseClass;
    if (
      sectionHead.dxftype() !== "SECTION" ||
      baseClass[1]!.code !== 2 ||
      baseClass[1]!.value !== "ENTITIES"
    ) {
      throw new DXFStructureError("Critical structure error in ENTITIES section.");
    }

    const msp = this.doc!.block_records.get("*Model_Space");
    const psp = this.doc!.block_records.get("*Paper_Space");
    const mspLayoutKey = msp.dxf.handle;
    const pspLayoutKey = psp.dxf.handle;

    const add = (entity: DXFGraphic): void => {
      const handle = entity.dxf.owner;
      // higher priority for owner handle
      let paperspace = 0;
      if (handle === mspLayoutKey) {
        paperspace = 0;
      } else if (handle === pspLayoutKey) {
        paperspace = 1;
      } else if (entity.dxf.hasattr("paperspace")) {
        // paperspace flag as fallback
        paperspace = entity.dxf.get("paperspace") as number;
      }

      if (paperspace) {
        psp.addEntity(entity);
      } else {
        msp.addEntity(entity);
      }
    };

    const linkedEntities = entity_linker();
    // Don't store linked entities (VERTEX, ATTRIB, SEQEND) in entity space
    let result = entities.next();
    while (!result.done) {
      const entity = result.value;
      // No check for valid entities here:
      // Use the audit- or the recover module to fix invalid DXF files!
      if (!linkedEntities(entity)) {
        add(entity as DXFGraphic);
      }
      result = entities.next();
    }
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    // assert self.doc is not None
    const layouts = this.doc!.layouts;
    tagwriter.writeStr("  0\nSECTION\n  2\nENTITIES\n");
    // Just write *Model_Space and the active *Paper_Space into the ENTITIES
    // section.
    layouts.modelspace().entitySpace.exportDxf(tagwriter);
    layouts.activeLayout().entitySpace.exportDxf(tagwriter);
    tagwriter.writeTag2(0, "ENDSEC");
  }
}
