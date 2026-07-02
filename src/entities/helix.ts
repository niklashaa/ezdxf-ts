// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/helix.py — the HELIX entity, a subclass of SPLINE with
// an additional AcDbHelix subclass. See CONVENTIONS.md.

import { isNotNullVector, isIntegerBool, isInIntegerRange } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER } from "../lldxf/const.js";
import { NULLVEC, X_AXIS, Z_AXIS, type Matrix44, type Vec3 } from "../math/index.js";
import { Spline, acdb_spline } from "./spline.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";

export const acdb_helix: DefSubclass = new DefSubclass("AcDbHelix", {
  major_release_number: new DXFAttr(90, { default: 29 }),
  maintenance_release_number: new DXFAttr(91, { default: 63 }),
  axis_base_point: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  start_point: new DXFAttr(11, {
    xtype: XType.point3d,
    default: X_AXIS,
    fixer: RETURN_DEFAULT,
  }),
  axis_vector: new DXFAttr(12, {
    xtype: XType.point3d,
    default: Z_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // base radius = (start-point - axis_base_point).magnitude
  radius: new DXFAttr(40, { default: 1 }), // top radius
  turns: new DXFAttr(41, { default: 1 }),
  turn_height: new DXFAttr(42, { default: 1 }),
  // Handedness:
  // 0 = left
  // 1 = right
  handedness: new DXFAttr(290, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Constrain type:
  // 0 = Constrain turn height
  // 1 = Constrain turns
  // 2 = Constrain height
  constrain: new DXFAttr(280, {
    default: 1,
    validator: isInIntegerRange(0, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
export const acdb_helix_group_codes = groupCodeMapping(acdb_helix);

/** DXF HELIX entity */
export class Helix extends Spline {
  static override DXFTYPE = "HELIX";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_spline,
    acdb_helix,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_helix_group_codes, 3, {
        recover: true,
      });
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_helix.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "major_release_number",
      "maintenance_release_number",
      "axis_base_point",
      "start_point",
      "axis_vector",
      "radius",
      "turns",
      "turn_height",
      "handedness",
      "constrain",
    ]);
  }

  /** Transform the HELIX entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    super.transform(m);
    this.dxf.axis_base_point = m.transform(this.dxf.axis_base_point as Vec3);
    this.dxf.axis_vector = m.transformDirection(this.dxf.axis_vector as Vec3);
    this.dxf.start_point = m.transform(this.dxf.start_point as Vec3);
    this.dxf.radius = m.transformDirection([this.dxf.radius as number, 0, 0]).magnitude;
    this.postTransform(m);
    return this;
  }
}

// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(Helix as unknown as typeof DXFEntity);
