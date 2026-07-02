// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/leader.py — the DXF LEADER entity. LEADER shares only
// the DIMSTYLE override infrastructure with DIMENSION, not the rest of its
// behavior. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Upstream `class Leader(DXFGraphic, OverrideMixin)` mixes in the DIMENSION
//   `OverrideMixin`. TS has no multiple inheritance; LEADER extends only
//   DXFGraphic and reaches the override machinery through `override()`, which
//   returns a real `DimStyleOverride` (from the dimension cluster). It is only
//   reached on doc-bound / xref (phase-6) code paths, none exercised by the
//   ported LEADER tests. NOTE: unlike upstream, this LEADER does NOT mix in the
//   `OverrideMixin` methods (`set_acad_dstyle` etc.), so `DimStyleOverride`
//   write-back (commit / r12 resource mapping) is a deferred gap — see the
//   DimStyleOverride coupling note returned to the team lead. `override().get()`
//   (the only surface `render/leader.ts` reads) works.
// * `virtual_entities` delegates to `render/leader.ts`; the per-entity
//   `set_source_of_copy(self)` wrapping is done here (Python `__virtual_entities__`).
// * `logger` is a no-op like the other ported modules.

import {
  isValidTableName,
  isIntegerBool,
  isInIntegerRange,
  isGreaterZero,
  isValidAciColor,
  isNotNullVector,
} from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  type ValidatorFn,
} from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFTag } from "../lldxf/types.js";
import {
  SUBCLASS_MARKER,
  DXF2000,
  DXF12,
  DXFStructureError,
} from "../lldxf/const.js";
import { Vec3, X_AXIS, Z_AXIS, NULLVEC, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { transformExtrusion } from "../math/transformtools.js";
import { explodeEntity } from "../explode.js";
import { AuditError } from "../audit.js";
import type { Auditor } from "../audit.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, base_class, SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { DrawingLike } from "./factory.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import { DimStyleOverride } from "./dimstyleoverride.js";
import { register_override_handles } from "./dimension.js";
import type { Dimension } from "./dimension.js";
import { virtualEntities as leaderVirtualEntities } from "../render/leader.js";
import type { EntityQuery } from "../query.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as a no-op like the other ported
// modules; no ported test observes log output.
const logger = {
  debug(_msg: string): void {},
};

// PORT: xref (phase 6) registry/mapper surfaces the LEADER touches; typed
// structurally (mirrors image.ts / dimstyle.ts).
interface LeaderRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
  addDimStyle(name: string): void;
}
interface LeaderResourceMapperLike {
  // base DXFEntity/DXFGraphic mapResources surface (super call):
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  // LEADER-specific:
  getHandle(handle: string): string;
}

export const acdb_leader: DefSubclass = new DefSubclass("AcDbLeader", {
  dimstyle: new DXFAttr(3, {
    default: "Standard",
    validator: isValidTableName as ValidatorFn,
    // no fixer!
  }),
  // Arrowhead flag: 0/1 = no/yes
  has_arrowhead: new DXFAttr(71, {
    default: 1,
    optional: true,
    validator: isIntegerBool,
    fixer: RETURN_DEFAULT,
  }),
  // Leader path type: 0 = Straight line segments, 1 = Spline
  path_type: new DXFAttr(72, {
    default: 0,
    optional: true,
    validator: isIntegerBool,
    fixer: RETURN_DEFAULT,
  }),
  // Annotation type or leader creation flag:
  // 0 = text annotation, 1 = tolerance annotation, 2 = block reference, 3 = none
  annotation_type: new DXFAttr(73, {
    default: 3,
    validator: isInIntegerRange(0, 4) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hook line direction flag (DXF reference error: swapped meaning of 1/0):
  // 1 = opposite direction from the horizontal vector
  // 0 = same direction as horizontal vector (see code 75)
  hookline_direction: new DXFAttr(74, {
    default: 1,
    optional: true,
    validator: isIntegerBool,
    fixer: RETURN_DEFAULT,
  }),
  // Hook line flag: 0/1 = no/yes
  has_hookline: new DXFAttr(75, {
    default: 1,
    optional: true,
    validator: isIntegerBool,
    fixer: RETURN_DEFAULT,
  }),
  // Text annotation height:
  text_height: new DXFAttr(40, {
    default: 1,
    optional: true,
    validator: isGreaterZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Text annotation width:
  text_width: new DXFAttr(41, {
    default: 1,
    optional: true,
    validator: isGreaterZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 76: Number of vertices in leader (ignored for OPEN)
  // 10, 20, 30: Vertex coordinates (one entry for each vertex)
  // Color to use if leader's DIMCLRD = BYBLOCK
  block_color: new DXFAttr(77, {
    default: 7,
    optional: true,
    validator: isValidAciColor as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hard reference to associated annotation (mtext, tolerance, or insert entity):
  annotation_handle: new DXFAttr(340, { default: "0", optional: true }),
  normal_vector: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 'horizontal' direction for leader
  horizontal_direction: new DXFAttr(211, {
    xtype: XType.point3d,
    default: X_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Offset of last leader vertex from block reference insertion point
  leader_offset_block_ref: new DXFAttr(212, {
    xtype: XType.point3d,
    default: NULLVEC,
    optional: true,
  }),
  // Offset of last leader vertex from annotation placement point
  leader_offset_annotation_placement: new DXFAttr(213, {
    xtype: XType.point3d,
    default: NULLVEC,
    optional: true,
  }),
  // Xdata belonging to the application ID "ACAD" follows a leader entity if any
  // dimension overrides have been applied to this entity. See Dimension Style
  // Overrides.
});
export const acdb_leader_group_codes = groupCodeMapping(acdb_leader);

/** DXF LEADER entity */
export class Leader extends DXFGraphic {
  static override DXFTYPE = "LEADER";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_leader);
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;

  vertices: Vec3[] = [];

  /** Copy vertices. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity.vertices = Vec3.list(this.vertices);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const raw = processor.subclassByIndex(2);
      if (raw) {
        const tags = new Tags(this.loadVertices(raw));
        processor.fastLoadDxfattribs(dxf, acdb_leader_group_codes, tags, { recover: true });
      } else {
        throw new DXFStructureError(`missing 'AcDbLeader' subclass in LEADER(#${dxf.handle})`);
      }
    }
    return dxf;
  }

  *loadVertices(tags: Tags): IterableIterator<DXFTag> {
    for (const tag of tags) {
      if (tag.code === 10) {
        this.vertices.push(new Vec3(tag.value as UVec));
      } else if (tag.code === 76) {
        // Number of vertices in leader (ignored for OPEN)
      } else {
        yield tag;
      }
    }
  }

  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    if (this.vertices.length < 2) {
      logger.debug(`Invalid ${String(this)}: more than 1 vertex required.`);
      return false;
    }
    return true;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_leader.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "dimstyle",
      "has_arrowhead",
      "path_type",
      "annotation_type",
      "hookline_direction",
      "has_hookline",
      "text_height",
      "text_width",
    ]);
    this.exportVertices(tagwriter);
    this.dxf.exportDxfAttribs(tagwriter, [
      "block_color",
      "annotation_handle",
      "normal_vector",
      "horizontal_direction",
      "leader_offset_block_ref",
      "leader_offset_annotation_placement",
    ]);
  }

  exportVertices(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(76, this.vertices.length);
    for (const vertex of this.vertices) {
      tagwriter.writeVertex(10, vertex);
    }
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: LeaderRegistryLike): void {
    super.registerResources(registry as never);
    registry.addDimStyle(this.dxf.dimstyle as string);

    // The leader entity cannot register the annotation entity!
    if (!this.hasXdataList("ACAD", "DSTYLE")) {
      return;
    }
    if ((this.doc as DrawingLike).dxfversion > DXF12) {
      // overridden resources are referenced by handle
      register_override_handles(this as unknown as Dimension, registry as never);
    } else {
      // overridden resources are referenced by name
      this.override().register_resources_r12(registry as never);
    }
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: LeaderResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    if (this.dxf.hasattr("annotation_handle")) {
      clone.dxf.annotation_handle = mapping.getHandle(this.dxf.annotation_handle as string);
    }

    // DXF R2000+ references overridden resources by group code 1005 handles in
    // the XDATA section, which are automatically mapped by DXFEntity!
    if ((this.doc as DrawingLike).dxfversion > DXF12) {
      return;
    }
    const selfOverride = this.override();
    if (selfOverride.dimstyle_attribs.size === 0) {
      return; // has no overrides
    }
    selfOverride.map_resources_r12(clone as never, mapping as never);
  }

  /**
   * Returns the {@link DimStyleOverride} object.
   *
   * WARNING: the LEADER entity shares only the DIMSTYLE override infrastructure
   * with the DIMENSION entity but does not support any other features of the
   * DIMENSION entity! HANDLE WITH CARE!
   */
  override(): DimStyleOverride {
    // PORT: upstream `DimStyleOverride(self)` — LEADER shares only the DIMSTYLE
    // override infrastructure with DIMENSION (structural cast).
    return new DimStyleOverride(this as unknown as Dimension);
  }

  /** Set vertices of the leader as (x, y [,z]) tuples or {@link Vec3} objects. */
  setVertices(vertices: Iterable<UVec>): void {
    this.vertices = [...vertices].map((v) => new Vec3(v));
  }

  /** Transform LEADER entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    this.vertices = [...m.transformVertices(this.vertices)];
    [this.dxf.normal_vector] = transformExtrusion(this.dxf.normal_vector as UVec, m);
    this.dxf.horizontal_direction = m.transformDirection(
      this.dxf.horizontal_direction as UVec,
    );
    this.postTransform(m);
    return this;
  }

  /**
   * Yields the DXF primitives the LEADER entity is built up as virtual entities.
   *
   * These entities are located at the original location, but are not stored in
   * the entity database, have no handle and are not assigned to any layout.
   *
   * PORT: Python `__virtual_entities__` + `virtual_entities` are folded into this
   * single method (the source-of-copy wrapping is applied here).
   */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    for (const e of leaderVirtualEntities(this)) {
      (e as DXFGraphic).setSourceOfCopy(this);
      yield e;
    }
  }

  /**
   * Explode parts of the LEADER entity as DXF primitives into `targetLayout`;
   * if `null`, the target layout is the layout of the LEADER entity. This method
   * destroys the source entity.
   */
  explode(targetLayout: unknown = null): EntityQuery {
    return explodeEntity(this as unknown as DXFGraphic, targetLayout as never);
  }

  /** Validity check. */
  override audit(auditor: Auditor): void {
    super.audit(auditor);
    if (this.vertices.length < 2) {
      auditor.fixedError(
        AuditError.INVALID_VERTEX_COUNT,
        `Deleted entity ${String(this)} with invalid vertex count ` +
          `= ${this.vertices.length}.`,
        this,
      );
      this.destroy();
    }
  }
}

// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(Leader as unknown as typeof DXFEntity);
