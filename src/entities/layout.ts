// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/layout.py — the PLOTSETTINGS object (`PlotSettings`)
// and the LAYOUT object (`DXFLayout`, which extends `PlotSettings`). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W6).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Both entities are `DXFObject` subclasses (OBJECTS section objects).
// * `register_resources` / `map_resources` reference `ezdxf.xref` (phase 6);
//   typed structurally, guarded, and not exercised by the phase-4 tests (same
//   idiom as blockrecord.ts / dictionary.ts).
// * `export_entity` of DXFLayout mutates `plot_layout_flags` (MODEL_TYPE bit)
//   before exporting via `setFlagState`, faithful to upstream.

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER } from "../lldxf/const.js";
import {
  isInIntegerRange,
  isGreaterZero,
  fitIntoIntegerRange,
  isNotNullVector,
} from "../lldxf/validator.js";
import { Vec2, Vec3, NULLVEC, X_AXIS, Y_AXIS } from "../math/index.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `ezdxf.xref.Registry` / `ResourceMapper` are phase-6 modules; typed
// structurally, guarded, and not exercised by the phase-4 tests (see
// blockrecord.ts). Each includes the base surface so the overrides stay
// subtypes of the base parameter types.
interface RegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | undefined): void;
}
interface ResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  mapExistingHandle(
    entity: DXFEntity,
    clone: DXFEntity,
    name: string,
    opts?: { optional?: boolean },
  ): void;
}

export const acdb_plot_settings: DefSubclass = new DefSubclass(
  "AcDbPlotSettings",
  {
    // acdb_plot_settings is also part of LAYOUT and LAYOUT has a 'name' attribute
    page_setup_name: new DXFAttr(1, { default: "" }),

    // An optional empty string selects the default printer/plotter
    plot_configuration_file: new DXFAttr(2, { default: "", optional: true }),
    paper_size: new DXFAttr(4, { default: "A3" }),
    plot_view_name: new DXFAttr(6, { default: "" }),
    left_margin: new DXFAttr(40, { default: 7.5 }), // in mm
    bottom_margin: new DXFAttr(41, { default: 20 }), // in mm
    right_margin: new DXFAttr(42, { default: 7.5 }), // in mm
    top_margin: new DXFAttr(43, { default: 20 }), // in mm
    paper_width: new DXFAttr(44, { default: 420 }), // in mm
    paper_height: new DXFAttr(45, { default: 297 }), // in mm
    plot_origin_x_offset: new DXFAttr(46, { default: 0.0 }), // in mm
    plot_origin_y_offset: new DXFAttr(47, { default: 0.0 }), // in mm
    plot_window_x1: new DXFAttr(48, { default: 0.0 }),
    plot_window_y1: new DXFAttr(49, { default: 0.0 }),
    plot_window_x2: new DXFAttr(140, { default: 0.0 }),
    plot_window_y2: new DXFAttr(141, { default: 0.0 }),
    // Numerator of custom print scale: real world (paper) units:
    scale_numerator: new DXFAttr(142, { default: 1.0 }),
    // Denominator of custom print scale: drawing units:
    scale_denominator: new DXFAttr(143, { default: 1.0 }),
    // Plot layout flags:
    // 1 = plot viewport borders
    // 2 = show plot-styles
    // 4 = plot centered
    // 8 = plot hidden == hide paperspace entities?
    // 16 = use standard scale
    // 32 = plot with plot-styles
    // 64 = scale lineweights
    // 128 = plot entity lineweights
    // 512 = draw viewports first
    // 1024 = model type
    // 2048 = update paper
    // 4096 = zoom to paper on update
    // 8192 = initializing
    // 16384 = prev plot-init
    // the "Plot transparencies" option is stored in the XDATA section
    plot_layout_flags: new DXFAttr(70, { default: 688 }),
    // Plot paper units:
    // 0 = Plot in inches
    // 1 = Plot in millimeters
    // 2 = Plot in pixels
    plot_paper_units: new DXFAttr(72, {
      default: 1,
      validator: isInIntegerRange(0, 3) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Plot rotation:
    // 0 = No rotation
    // 1 = 90 degrees counterclockwise
    // 2 = Upside-down
    // 3 = 90 degrees clockwise
    plot_rotation: new DXFAttr(73, {
      default: 0,
      validator: isInIntegerRange(0, 4) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Plot type:
    // 0 = Last screen display
    // 1 = Drawing extents
    // 2 = Drawing limits
    // 3 = View specified by code 6
    // 4 = Window specified by codes 48, 49, 140, and 141
    // 5 = Layout information
    plot_type: new DXFAttr(74, {
      default: 5,
      validator: isInIntegerRange(0, 6) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Associated CTB-file
    current_style_sheet: new DXFAttr(7, { default: "" }),
    // Standard scale type:
    // 0 = Scaled to Fit
    // 1 = 1/128"=1' ... 32 = 1000:1  (see upstream for the full table)
    standard_scale_type: new DXFAttr(75, {
      default: 16,
      validator: isInIntegerRange(0, 33) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Shade plot mode:
    // 0 = As Displayed
    // 1 = Wireframe
    // 2 = Hidden
    // 3 = Rendered
    shade_plot_mode: new DXFAttr(76, {
      default: 0,
      validator: isInIntegerRange(0, 4) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Shade plot resolution level:
    // 0 = Draft
    // 1 = Preview
    // 2 = Normal
    // 3 = Presentation
    // 4 = Maximum
    // 5 = Custom
    shade_plot_resolution_level: new DXFAttr(77, {
      default: 2,
      validator: isInIntegerRange(0, 6) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Valid range: 100 to 32767, Only applied when the shade_plot_resolution
    // level is set to 5 (Custom)
    shade_plot_custom_dpi: new DXFAttr(78, {
      default: 300,
      validator: isInIntegerRange(100, 32768) as ValidatorFn,
      fixer: fitIntoIntegerRange(100, 32768) as unknown as FixerFn,
    }),
    // Factor for unit conversion (mm -> inches)
    // 147: DXF Reference error: 'A floating point scale factor that represents
    // the standard scale value specified in code 75'
    unit_factor: new DXFAttr(147, {
      default: 1.0,
      validator: isGreaterZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    paper_image_origin_x: new DXFAttr(148, { default: 0 }),
    paper_image_origin_y: new DXFAttr(149, { default: 0 }),
    shade_plot_handle: new DXFAttr(333, { optional: true }),
  },
);
const acdb_plot_settings_group_codes = groupCodeMapping(acdb_plot_settings);

// The "Plot transparencies" option is stored in the XDATA section of the
// LAYOUT entity:
// 1001
// PLOTTRANSPARENCY
// 1071
// 1

export class PlotSettings extends DXFObject {
  static override DXFTYPE = "PLOTSETTINGS";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_plot_settings);

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_plot_settings_group_codes, 1);
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_plot_settings.name);

    this.dxf.exportDxfAttribs(tagwriter, [
      "page_setup_name",
      "plot_configuration_file",
      "paper_size",
      "plot_view_name",
      "left_margin",
      "bottom_margin",
      "right_margin",
      "top_margin",
      "paper_width",
      "paper_height",
      "plot_origin_x_offset",
      "plot_origin_y_offset",
      "plot_window_x1",
      "plot_window_y1",
      "plot_window_x2",
      "plot_window_y2",
      "scale_numerator",
      "scale_denominator",
      "plot_layout_flags",
      "plot_paper_units",
      "plot_rotation",
      "plot_type",
      "current_style_sheet",
      "standard_scale_type",
      "shade_plot_mode",
      "shade_plot_resolution_level",
      "shade_plot_custom_dpi",
      "unit_factor",
      "paper_image_origin_x",
      "paper_image_origin_y",
    ]);
  }

  override registerResources(registry: RegistryLike): void {
    super.registerResources(registry as never);
    registry.addHandle(this.dxf.get("shade_plot_handle") as string | undefined);
  }

  override mapResources(clone: this, mapping: ResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    const shadePlotHandle = this.dxf.get("shade_plot_handle") as
      | string
      | undefined;
    if (shadePlotHandle && shadePlotHandle !== "0") {
      clone.dxf.shade_plot_handle = mapping.getHandle(shadePlotHandle);
    } else {
      clone.dxf.discard("shade_plot_handle");
    }
  }
}

export const acdb_layout: DefSubclass = new DefSubclass("AcDbLayout", {
  // Layout name:
  name: new DXFAttr(1, { default: "Layoutname" }),
  // Flag (bit-coded) to control the following:
  // 1 = Indicates the PSLTSCALE value for this layout when this layout is current
  // 2 = Indicates the LIMCHECK value for this layout when this layout is current
  layout_flags: new DXFAttr(70, { default: 1 }),
  // Tab order: This number is an ordinal indicating this layout's ordering in
  // the tab control that is attached to the AutoCAD drawing frame window.
  // Note that the "Model" tab always appears as the first tab regardless of
  // its tab order.
  taborder: new DXFAttr(71, { default: 1 }),
  // Minimum limits:
  limmin: new DXFAttr(10, { xtype: XType.point2d, default: new Vec2(0, 0) }),
  // Maximum limits:
  limmax: new DXFAttr(11, { xtype: XType.point2d, default: new Vec2(420, 297) }),
  // Insertion base point for this layout:
  insert_base: new DXFAttr(12, { xtype: XType.point3d, default: NULLVEC }),
  // Minimum extents for this layout:
  extmin: new DXFAttr(14, {
    xtype: XType.point3d,
    default: new Vec3(1e20, 1e20, 1e20),
  }),
  // Maximum extents for this layout:
  extmax: new DXFAttr(15, {
    xtype: XType.point3d,
    default: new Vec3(-1e20, -1e20, -1e20),
  }),
  elevation: new DXFAttr(146, { default: 0.0 }),
  ucs_origin: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
  ucs_xaxis: new DXFAttr(16, {
    xtype: XType.point3d,
    default: X_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  ucs_yaxis: new DXFAttr(17, {
    xtype: XType.point3d,
    default: Y_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Orthographic type of UCS:
  // 0 = UCS is not orthographic
  // 1 = Top, 2 = Bottom, 3 = Front, 4 = Back, 5 = Left, 6 = Right
  ucs_type: new DXFAttr(76, {
    default: 1,
    validator: isInIntegerRange(0, 7) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Handle of parent BLOCK_RECORD
  block_record_handle: new DXFAttr(330),
  // Handle to the viewport that was last active in this
  // layout when the layout was current:
  viewport_handle: new DXFAttr(331),
  // Handle of AcDbUCSTableRecord if UCS is a named
  // UCS. If not present, then UCS is unnamed
  ucs_handle: new DXFAttr(345),
  // Handle of AcDbUCSTableRecord of base UCS if UCS is
  // orthographic (76 code is non-zero). If not present and
  // 76 code is non-zero, then base UCS is taken to be WORLD
  base_ucs_handle: new DXFAttr(346),
});
const acdb_layout_group_codes = groupCodeMapping(acdb_layout);

export class DXFLayout extends PlotSettings {
  static override DXFTYPE = "LAYOUT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_plot_settings,
    acdb_layout,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_layout_group_codes, 2);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    // Set correct model type flag
    this.setFlagState(
      1024,
      (this.dxf.name as string).toUpperCase() === "MODEL",
      "plot_layout_flags",
    );
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_layout.name);
    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "layout_flags",
      "taborder",
      "limmin",
      "limmax",
      "insert_base",
      "extmin",
      "extmax",
      "elevation",
      "ucs_origin",
      "ucs_xaxis",
      "ucs_yaxis",
      "ucs_type",
      "block_record_handle",
      "viewport_handle",
      "ucs_handle",
      "base_ucs_handle",
    ]);
  }

  override registerResources(registry: RegistryLike): void {
    super.registerResources(registry);
    registry.addHandle(this.dxf.get("ucs_handle") as string | undefined);
    registry.addHandle(this.dxf.get("base_ucs_handle") as string | undefined);
  }

  override mapResources(clone: this, mapping: ResourceMapperLike): void {
    super.mapResources(clone, mapping);

    // The content of paperspace layouts is not copied automatically and the
    // associated BLOCK_RECORD is created and assigned in a special method.
    mapping.mapExistingHandle(this as unknown as DXFEntity, clone, "ucs_handle", {
      optional: true,
    });
    mapping.mapExistingHandle(
      this as unknown as DXFEntity,
      clone,
      "base_ucs_handle",
      { optional: true },
    );
    mapping.mapExistingHandle(
      this as unknown as DXFEntity,
      clone,
      "viewport_handle",
      { optional: true },
    );
  }
}

// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(PlotSettings as unknown as typeof DXFEntity);
factory.registerEntity(DXFLayout as unknown as typeof DXFEntity);
