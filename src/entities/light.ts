// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT-License
//
// Port of ezdxf/entities/light.py — the `Light` entity (LIGHT). See
// CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` uses `fast_load_dxfattribs(..., recover=True)`.
// * `@register_entity` → explicit `factory.registerEntity()` at module end.
// ============================================================================

import {
  isInIntegerRange,
  isIntegerBool,
} from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2007 } from "../lldxf/const.js";
import { Vec3, Matrix44 } from "../math/index.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_entity, DXFGraphic } from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_light: DefSubclass = new DefSubclass("AcDbLight", {
  version: new DXFAttr(90, { default: 0 }),
  // Light name
  name: new DXFAttr(1, { default: "" }),
  // Light type:
  // 1 = distant
  // 2 = point
  // 3 = spot
  type: new DXFAttr(70, {
    default: 1,
    validator: isInIntegerRange(1, 4) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  status: new DXFAttr(290, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  plot_glyph: new DXFAttr(291, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  intensity: new DXFAttr(40, { default: 1 }),
  // Light position
  location: new DXFAttr(10, { xtype: XType.point3d }),
  // Target location
  target: new DXFAttr(11, { xtype: XType.point3d }),
  // Attenuation type:
  // 0 = None
  // 1 = Inverse Linear
  // 2 = Inverse Square
  attenuation_type: new DXFAttr(72, {
    default: 2,
    validator: isInIntegerRange(0, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  use_attenuation_limits: new DXFAttr(292, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  attenuation_start_limits: new DXFAttr(41),
  attenuation_end_limits: new DXFAttr(42),
  hotspot_angle: new DXFAttr(50), // in degrees
  falloff_angle: new DXFAttr(51), // in degrees
  cast_shadows: new DXFAttr(293, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Shadow Type:
  // 0 = Ray traced shadows
  // 1 = Shadow maps
  shadow_type: new DXFAttr(73, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  shadow_map_size: new DXFAttr(91),
  shadow_map_softness: new DXFAttr(280),
});

export const acdb_light_group_codes = groupCodeMapping(acdb_light);

/** DXF LIGHT entity. */
export class Light extends DXFGraphic {
  static override DXFTYPE = "LIGHT";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_light);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2007;

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_light_group_codes, 2, {
        recover: true,
      });
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_light.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "version",
      "name",
      "type",
      "status",
      "plot_glyph",
      "intensity",
      "location",
      "target",
      "attenuation_type",
      "use_attenuation_limits",
      "attenuation_start_limits",
      "attenuation_end_limits",
      "hotspot_angle",
      "falloff_angle",
      "cast_shadows",
      "shadow_type",
      "shadow_map_size",
      "shadow_map_softness",
    ]);
  }

  /** Transform the LIGHT entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    this.dxf.set("location", m.transform(this.dxf.get("location") as Vec3));
    this.dxf.set("target", m.transform(this.dxf.get("target") as Vec3));
    this.postTransform(m);
    return this;
  }
}

// PORT: `@register_entity` for Light (mirrors upstream light.py).
factory.registerEntity(Light as unknown as typeof DXFEntity);
