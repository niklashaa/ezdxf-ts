// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/vport.py — the DXF VPORT table entry (`VPort`). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-B).
//
// PORT: VPORT is the one DXF symbol table that permits *multiple* entries with
// the same name (the viewport configurations, e.g. several "*Active" entries).
// That quirk lives in the VPORT table wrapper (sections/tables, phase 4 W4-B),
// not in this entity; the entity itself is an ordinary table-entry record.
// Group code 70 also appears in the AcDbEntity base and the record subclass, so
// (like upstream) this uses `fastLoadDxfattribs(subclass=2)` rather than the
// simple loader.

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER, DXF2000, DXF2007 } from "../lldxf/const.js";
import {
  isValidVportName,
  isNotNullVector,
  isInIntegerRange,
  isIntegerBool,
} from "../lldxf/validator.js";
import { Vec2, NULLVEC, Z_AXIS } from "../math/index.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_vport: DefSubclass = new DefSubclass(
  "AcDbViewportTableRecord",
  {
    name: new DXFAttr(2, { validator: isValidVportName as ValidatorFn }),
    flags: new DXFAttr(70, { default: 0 }),
    lower_left: new DXFAttr(10, { xtype: XType.point2d, default: new Vec2(0, 0) }),
    upper_right: new DXFAttr(11, {
      xtype: XType.point2d,
      default: new Vec2(1, 1),
    }),
    center: new DXFAttr(12, { xtype: XType.point2d, default: new Vec2(0, 0) }),
    snap_base: new DXFAttr(13, { xtype: XType.point2d, default: new Vec2(0, 0) }),
    snap_spacing: new DXFAttr(14, {
      xtype: XType.point2d,
      default: new Vec2(0.5, 0.5),
    }),
    grid_spacing: new DXFAttr(15, {
      xtype: XType.point2d,
      default: new Vec2(0.5, 0.5),
    }),
    direction: new DXFAttr(16, {
      xtype: XType.point3d,
      default: Z_AXIS,
      validator: isNotNullVector as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    target: new DXFAttr(17, { xtype: XType.point3d, default: NULLVEC }),
    // height: DXF reference error: listed as group code 45
    height: new DXFAttr(40, { default: 1000 }),
    aspect_ratio: new DXFAttr(41, { default: 1.34 }),
    focal_length: new DXFAttr(42, { default: 50 }),
    front_clipping: new DXFAttr(43, { default: 0 }),
    back_clipping: new DXFAttr(44, { default: 0 }),
    snap_rotation: new DXFAttr(50, { default: 0 }),
    view_twist: new DXFAttr(51, { default: 0 }),
    view_mode: new DXFAttr(71, { default: 0 }),
    circle_sides: new DXFAttr(72, { default: 1000 }),
    fast_zoom: new DXFAttr(73, { default: 1 }), // removed in R2007
    // ucs_icon:
    // bit 0: 0=hide, 1=show
    // bit 1: 0=display in lower left corner, 1=display at origin
    ucs_icon: new DXFAttr(74, { default: 3 }), // show at origin
    snap_on: new DXFAttr(75, { default: 0 }), // removed in R2007
    grid_on: new DXFAttr(76, { default: 0 }), // removed in R2007
    snap_style: new DXFAttr(77, { default: 0 }), // removed in R2007
    snap_isopair: new DXFAttr(78, { default: 0 }), // removed in R2007
    // R2000: 331 or 441 (optional) - ignored by ezdxf
    // Soft or hard-pointer ID/handle to frozen layer objects;
    // repeats for each frozen layers
    // 70: Bit flags and perspective mode
    // CTB-File?
    plot_style_sheet: new DXFAttr(1, { dxfversion: DXF2007 }),
    // Render mode:
    // 0 = 2D Optimized (classic 2D)
    // 1 = Wireframe, 2 = Hidden line, 3 = Flat shaded, 4 = Gouraud shaded,
    // 5 = Flat shaded with wireframe, 6 = Gouraud shaded with wireframe
    render_mode: new DXFAttr(281, {
      default: 0,
      dxfversion: DXF2000,
      validator: isInIntegerRange(0, 7) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Value of UCSVP for this viewport. If set to 1, then viewport stores its
    // own UCS which will become the current UCS whenever the viewport is
    // activated. If set to 0, UCS will not change when this viewport is
    // activated
    ucs_vp: new DXFAttr(65, {
      dxfversion: DXF2000,
      default: 0,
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
    // Handle of AcDbUCSTableRecord if UCS is a named UCS. If not present,
    // then UCS is unnamed:
    ucs_handle: new DXFAttr(345, { dxfversion: DXF2000 }),
    // Handle of AcDbUCSTableRecord of base UCS if UCS is orthographic (79 code
    // is non-zero). If not present and 79 code is non-zero, then base UCS is
    // taken to be WORLD:
    base_ucs_handle: new DXFAttr(346, { dxfversion: DXF2000 }),
    // UCS ortho type:
    // 0 = UCS is not orthographic
    // 1 = Top, 2 = Bottom, 3 = Front, 4 = Back, 5 = Left, 6 = Right
    ucs_ortho_type: new DXFAttr(79, {
      dxfversion: DXF2000,
      validator: isInIntegerRange(0, 7) as ValidatorFn,
    }),
    elevation: new DXFAttr(146, { dxfversion: DXF2000, default: 0 }),
    unknown1: new DXFAttr(60, { dxfversion: DXF2000 }),
    shade_plot_setting: new DXFAttr(170, { dxfversion: DXF2007 }),
    major_grid_lines: new DXFAttr(61, { dxfversion: DXF2007 }),
    // Handle to background object
    background_handle: new DXFAttr(332, { dxfversion: DXF2007, optional: true }),
    // Handle to shade plot object
    shade_plot_handle: new DXFAttr(333, { dxfversion: DXF2007, optional: true }),
    // Handle to visual style object
    visual_style_handle: new DXFAttr(348, {
      dxfversion: DXF2007,
      optional: true,
    }),
    default_lighting_on: new DXFAttr(292, {
      dxfversion: DXF2007,
      validator: isIntegerBool as ValidatorFn,
    }),
    // Default lighting type:
    // 0 = One distant light
    // 1 = Two distant lights
    default_lighting_type: new DXFAttr(282, {
      dxfversion: DXF2007,
      validator: isIntegerBool as ValidatorFn,
    }),
    brightness: new DXFAttr(141, { dxfversion: DXF2000 }),
    contrast: new DXFAttr(142, { dxfversion: DXF2000 }),
    ambient_color_aci: new DXFAttr(63, { dxfversion: DXF2000, optional: true }),
    ambient_true_color: new DXFAttr(421, { dxfversion: DXF2000, optional: true }),
    ambient_color_name: new DXFAttr(431, { dxfversion: DXF2000, optional: true }),
    // Hard-pointer handle to sun object:
    sun_handle: new DXFAttr(361, { dxfversion: DXF2007, optional: true }),
  },
);
const acdb_vport_group_codes = groupCodeMapping(acdb_vport);

/** DXF VPORT entity */
export class VPort extends DXFEntity {
  static override DXFTYPE = "VPORT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_vport,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_vport_group_codes, 2);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    const dxfversion = tagwriter.dxfversion;
    if (dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_vport.name);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "flags",
      "lower_left",
      "upper_right",
      "center",
      "snap_base",
      "snap_spacing",
      "grid_spacing",
      "direction",
      "target",
      "height",
      "aspect_ratio",
      "focal_length",
      "front_clipping",
      "back_clipping",
      "snap_rotation",
      "view_twist",
      "view_mode",
      "circle_sides",
      "fast_zoom",
      "ucs_icon",
      "snap_on",
      "grid_on",
      "snap_style",
      "snap_isopair",
      "plot_style_sheet",
      "render_mode",
      "ucs_vp",
      "ucs_origin",
      "ucs_xaxis",
      "ucs_yaxis",
      "ucs_handle",
      "base_ucs_handle",
      "ucs_ortho_type",
      "elevation",
      "unknown1",
      "shade_plot_setting",
      "major_grid_lines",
      "background_handle",
      "shade_plot_handle",
      "visual_style_handle",
      "default_lighting_on",
      "default_lighting_type",
      "brightness",
      "contrast",
      "ambient_color_aci",
      "ambient_true_color",
      "ambient_color_name",
    ]);
  }

  /** Reset coordinate system to the WCS. */
  resetWcs(): void {
    this.dxf.set("ucs_vp", 1);
    this.dxf.set("ucs_origin", [0, 0, 0]);
    this.dxf.set("ucs_xaxis", [1, 0, 0]);
    this.dxf.set("ucs_yaxis", [0, 1, 0]);
    this.dxf.set("ucs_ortho_type", 0);
    this.dxf.discard("ucs_handle");
    this.dxf.discard("base_ucs_handle");
  }
}

factory.registerEntity(VPort as unknown as typeof DXFEntity);
