// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/view.py — the DXF VIEW table entry (`View`). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-B).

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER, DXF2000, DXF2007, DXF2010 } from "../lldxf/const.js";
import {
  isValidTableName,
  isNotNullVector,
  isInIntegerRange,
  isIntegerBool,
} from "../lldxf/validator.js";
import { Vec3, NULLVEC } from "../math/index.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_view: DefSubclass = new DefSubclass("AcDbViewTableRecord", {
  name: new DXFAttr(2, { validator: isValidTableName as ValidatorFn }),
  flags: new DXFAttr(70, { default: 0 }),
  height: new DXFAttr(40, { default: 1 }),
  width: new DXFAttr(41, { default: 1 }),
  center: new DXFAttr(10, { xtype: XType.point2d, default: NULLVEC }),
  direction: new DXFAttr(11, {
    xtype: XType.point3d,
    default: new Vec3(1, 1, 1),
    validator: isNotNullVector as ValidatorFn,
  }),
  target: new DXFAttr(12, { xtype: XType.point3d, default: NULLVEC }),
  focal_length: new DXFAttr(42, { default: 50 }),
  front_clipping: new DXFAttr(43, { default: 0 }),
  back_clipping: new DXFAttr(44, { default: 0 }),
  view_twist: new DXFAttr(50, { default: 0 }),
  view_mode: new DXFAttr(71, { default: 0 }),
  // Render mode:
  // 0 = 2D Optimized (classic 2D)
  // 1 = Wireframe
  // 2 = Hidden line
  // 3 = Flat shaded
  // 4 = Gouraud shaded
  // 5 = Flat shaded with wireframe
  // 6 = Gouraud shaded with wireframe
  render_mode: new DXFAttr(281, {
    default: 0,
    dxfversion: DXF2000,
    validator: isInIntegerRange(0, 7) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 1 if there is an UCS associated to this view, 0 otherwise.
  ucs: new DXFAttr(72, {
    default: 0,
    dxfversion: DXF2000,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  ucs_origin: new DXFAttr(110, { xtype: XType.point3d, dxfversion: DXF2000 }),
  ucs_xaxis: new DXFAttr(111, {
    xtype: XType.point3d,
    dxfversion: DXF2000,
    validator: isNotNullVector as ValidatorFn,
  }),
  ucs_yaxis: new DXFAttr(112, {
    xtype: XType.point3d,
    dxfversion: DXF2000,
    validator: isNotNullVector as ValidatorFn,
  }),
  // 0 = UCS is not orthographic
  // 1 = Top, 2 = Bottom, 3 = Front, 4 = Back, 5 = Left, 6 = Right
  ucs_ortho_type: new DXFAttr(79, {
    dxfversion: DXF2000,
    validator: isInIntegerRange(0, 7) as ValidatorFn,
    fixer: (() => 0) as FixerFn,
  }),
  elevation: new DXFAttr(146, { dxfversion: DXF2000, default: 0 }),
  // handle of AcDbUCSTableRecord if UCS is a named UCS. If not present,
  // then UCS is unnamed:
  ucs_handle: new DXFAttr(345, { dxfversion: DXF2000 }),
  // handle of AcDbUCSTableRecord of base UCS if UCS is orthographic (79 code
  // is non-zero). If not present and 79 code is non-zero, then base UCS is
  // taken to be WORLD
  base_ucs_handle: new DXFAttr(346, { dxfversion: DXF2000 }),
  // 1 if the camera is plottable
  camera_plottable: new DXFAttr(73, {
    default: 0,
    dxfversion: DXF2007,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  background_handle: new DXFAttr(332, { optional: true, dxfversion: DXF2007 }),
  live_selection_handle: new DXFAttr(334, {
    optional: true,
    dxfversion: DXF2007,
  }),
  visual_style_handle: new DXFAttr(348, { optional: true, dxfversion: DXF2007 }),
  sun_handle: new DXFAttr(361, { optional: true, dxfversion: DXF2010 }),
});
// PORT: all group codes in acdb_view are unique — cast to the flat map the
// simple loader expects (see layer.ts).
const acdb_view_group_codes = groupCodeMapping(
  acdb_view,
) as ReadonlyMap<number, string>;

/** DXF VIEW entity */
export class View extends DXFEntity {
  static override DXFTYPE = "VIEW";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_view,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, acdb_view_group_codes);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_view.name);
    }

    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "flags",
      "height",
      "width",
      "center",
      "direction",
      "target",
      "focal_length",
      "front_clipping",
      "back_clipping",
      "view_twist",
      "view_mode",
      "render_mode",
      "ucs",
      "ucs_origin",
      "ucs_xaxis",
      "ucs_yaxis",
      "ucs_ortho_type",
      "elevation",
      "ucs_handle",
      "base_ucs_handle",
      "camera_plottable",
      "background_handle",
      "live_selection_handle",
      "visual_style_handle",
      "sun_handle",
    ]);
  }
}

factory.registerEntity(View as unknown as typeof DXFEntity);
