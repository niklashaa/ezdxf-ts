// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/line.py — the `Line` entity (LINE, a 3D line from
// `start` to `end`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` bypasses `DXFGraphic.loadDxfAttribs` via
//   `super(DXFGraphic, self)` — modelled as
//   `DXFEntity.prototype.loadDxfAttribs.call(this, processor)` (same idiom as
//   SeqEnd in dxfgfx.ts). Proxy graphic loading is intentionally skipped.
// * `merged_line_group_codes` is a `Map<number, string | string[]>`;
//   `simpleDxfattribsLoader` wants `ReadonlyMap<number, string>`, so it is cast
//   at the call site (LINE has no duplicate group codes → all values are
//   strings, matching upstream behavior).
// * `@register_entity` → the explicit `factory.registerEntity(Line)` call at the
//   end of the module.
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

export const acdb_line: DefSubclass = new DefSubclass("AcDbLine", {
  start: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  end: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});

export const acdb_line_group_codes = groupCodeMapping(acdb_line);
export const merged_line_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes as ReadonlyMap<number, string | string[]>,
  acdb_line_group_codes,
);

/** The LINE entity represents a 3D line from `start` to `end`. */
export class Line extends DXFGraphic {
  static override DXFTYPE = "LINE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_line);

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(
        dxf,
        merged_line_group_codes as ReadonlyMap<number, string>,
      );
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_line.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, ["start", "end", "thickness", "extrusion"]);
  }

  override ocs(): OCS {
    // WCS entity which supports the "extrusion" attribute in a different way!
    return new OCS();
  }

  /** Transform the LINE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const [start, end] = [
      ...m.transformVertices([this.dxf.get("start") as Vec3, this.dxf.get("end") as Vec3]),
    ];
    this.dxf.set("start", start);
    this.dxf.set("end", end);
    transformThicknessAndExtrusionWithoutOcs(this, m);
    this.postTransform(m);
    return this;
  }

  /**
   * Optimized LINE translation about `dx` in x-axis, `dy` in y-axis and `dz` in
   * z-axis.
   */
  override translate(dx: number, dy: number, dz: number): this {
    const vec = new Vec3(dx, dy, dz);
    this.dxf.set("start", vec.add(this.dxf.get("start") as Vec3));
    this.dxf.set("end", vec.add(this.dxf.get("end") as Vec3));
    // Avoid Matrix44 instantiation if not required:
    if (this.isPostTransformRequired) {
      this.postTransform(Matrix44.translate(dx, dy, dz));
    }
    return this;
  }
}

// PORT: `@register_entity` for Line (mirrors upstream line.py).
factory.registerEntity(Line as unknown as typeof DXFEntity);
