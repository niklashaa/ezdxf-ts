// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/point.py — the `Point` entity (POINT). See
// CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` bypasses `DXFGraphic.loadDxfAttribs` (see line.ts).
// * `virtual_entities` needs `ezdxf.render.point`, a phase-5 module; it throws
//   `Error("PORT: needs render.point, phase 5")` per docs/PLAN_ENTITIES.md.
// * Point styling is a global $PDMODE/$PDSIZE header setting — see the upstream
//   module docstring for the styling table.
// ============================================================================

import { isNotNullVector } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  mergeGroupCodeMappings,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { Vec3, Matrix44, NULLVEC, Z_AXIS, OCS } from "../math/index.js";
import { transformThicknessAndExtrusionWithoutOcs } from "../math/transformtools.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic, acdb_entity, acdb_entity_group_codes } from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { virtualEntities as renderPointVirtualEntities } from "../render/point.js";

export const acdb_point: DefSubclass = new DefSubclass("AcDbPoint", {
  // Point location:
  location: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Thickness could be negative:
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // angle of the x-axis for the UCS in effect when the point was drawn;
  // used when PDMODE is nonzero:
  angle: new DXFAttr(50, { default: 0, optional: true }),
});

export const acdb_point_group_codes = groupCodeMapping(acdb_point);
export const merged_point_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes as ReadonlyMap<number, string | string[]>,
  acdb_point_group_codes,
);

/** DXF POINT entity. */
export class Point extends DXFGraphic {
  static override DXFTYPE = "POINT";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_point);

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(
        dxf,
        merged_point_group_codes as ReadonlyMap<number, string>,
      );
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_point.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, ["location", "thickness", "extrusion", "angle"]);
  }

  /** Transform the POINT entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    this.dxf.set("location", m.transform(this.dxf.get("location") as Vec3));
    transformThicknessAndExtrusionWithoutOcs(this, m);
    // ignore dxf.angle!
    this.postTransform(m);
    return this;
  }

  /**
   * Optimized POINT translation about `dx` in x-axis, `dy` in y-axis and `dz` in
   * z-axis.
   */
  override translate(dx: number, dy: number, dz: number): this {
    this.dxf.set("location", new Vec3(dx, dy, dz).add(this.dxf.get("location") as Vec3));
    // Avoid Matrix44 instantiation if not required:
    if (this.isPostTransformRequired) {
      this.postTransform(Matrix44.translate(dx, dy, dz));
    }
    return this;
  }

  /**
   * Yields the graphical representation of POINT as virtual DXF primitives
   * (LINE and CIRCLE). The dimensionless point is rendered as zero-length line!
   *
   * Check for this condition:
   *
   *     e.dxftype() == 'LINE' and e.dxf.start.isclose(e.dxf.end)
   *
   * if the rendering engine can't handle zero-length lines.
   *
   * @param pdsize point size in drawing units
   * @param pdmode point styling mode
   */
  *virtualEntities(pdsize = 1, pdmode = 0): IterableIterator<DXFGraphic> {
    for (const e of renderPointVirtualEntities(this, pdsize, pdmode)) {
      e.setSourceOfCopy(this);
      yield e;
    }
  }

  override ocs(): OCS {
    // WCS entity which supports the "extrusion" attribute in a different way!
    return new OCS();
  }
}

// PORT: `@register_entity` for Point (mirrors upstream point.py).
factory.registerEntity(Point as unknown as typeof DXFEntity);
