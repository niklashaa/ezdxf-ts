// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/shape.py — the SHAPE entity (`Shape`), a subclass of
// `DXFGraphic`. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// Registered with the factory at the bottom of this module (mirrors upstream's
// `@register_entity`).

import { isNotZero, isNotNullVector } from "../lldxf/validator.js";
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
import { NULLVEC, Z_AXIS, Matrix44 } from "../math/index.js";
import { OCSTransform } from "../math/transformtools.js";
import type { Vec3 } from "../math/index.js";
import { DXFEntity, base_class, SubclassProcessor } from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  elevationToZAxis,
  acdb_entity_group_codes,
} from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import * as factory from "./factory.js";

// Description of the "name" attribute from the DWG documentation: 20.4.37 SHAPE (33)
// In DXF the shape name is stored. When reading from DXF, the shape is found by
// iterating over all the text styles and when the text style contains a shape file,
// iterating over all the shapes until the one with the matching name is found.

export const acdb_shape: DefSubclass = new DefSubclass("AcDbShape", {
  // Elevation is a legacy feature from R11 and prior, do not use this
  // attribute, store the entity elevation in the z-axis of the vertices.
  // ezdxf does not export the elevation attribute!
  elevation: new DXFAttr(38, { default: 0, optional: true }),
  // Thickness could be negative:
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  // Insertion point (in WCS)
  insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Shape size:
  size: new DXFAttr(40, { default: 1 }),
  // Shape name:
  name: new DXFAttr(2, { default: "" }),
  // Rotation angle in degrees:
  rotation: new DXFAttr(50, { default: 0, optional: true }),
  // Relative X scale factor
  xscale: new DXFAttr(41, {
    default: 1,
    optional: true,
    validator: isNotZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Oblique angle in degrees:
  oblique: new DXFAttr(51, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
export const acdb_shape_group_codes: ReadonlyMap<number, string | string[]> =
  groupCodeMapping(acdb_shape);
export const merged_shape_group_codes: ReadonlyMap<number, string> =
  mergeGroupCodeMappings(
    acdb_entity_group_codes,
    acdb_shape_group_codes,
  ) as ReadonlyMap<number, string>;

/** DXF SHAPE entity. */
export class Shape extends DXFGraphic {
  static override DXFTYPE = "SHAPE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_shape,
  );

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_shape_group_codes);
      if (processor.r12) {
        // Transform elevation attribute from R11 to z-axis values:
        // PORT: upstream passes ("center",) here — a latent bug, SHAPE has no
        // "center" attribute (should be "insert"). Replicated exactly; the R12
        // fixtures carry no elevation tag so elevationToZAxis is a no-op.
        elevationToZAxis(dxf, ["center"]);
      }
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_shape.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "insert",
      "size",
      "name",
      "thickness",
      "rotation",
      "xscale",
      "oblique",
      "extrusion",
    ]);
  }

  /** Transform the SHAPE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    dxf.set("insert", m.transform(dxf.get("insert") as Vec3)); // DXF Reference: WCS?
    const ocs = new OCSTransform(dxf.get("extrusion") as Vec3, m);

    dxf.set("rotation", ocs.transformDegAngle(dxf.get("rotation") as number));
    dxf.set("size", ocs.transformLength([0, dxf.get("size") as number, 0]));
    // PORT: upstream references dxf.x_scale here, but the defined attribute is
    // "xscale" — a latent bug (accessing an undefined attribute). Replicated
    // exactly; not exercised by any test.
    dxf.set(
      "x_scale",
      ocs.transformLength(
        [dxf.get("x_scale") as number, 0, 0],
        dxf.get("x_scale") as number,
      ),
    );
    if (dxf.hasattr("thickness")) {
      dxf.set("thickness", ocs.transformThickness(dxf.get("thickness") as number));
    }

    dxf.set("extrusion", ocs.newExtrusion);
    this.postTransform(m);
    return this;
  }
}

// PORT: `@register_entity` for Shape (mirrors upstream shape.py).
factory.registerEntity(Shape as unknown as typeof DXFEntity);
