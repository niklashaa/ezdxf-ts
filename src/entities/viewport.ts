// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/viewport.py — the VIEWPORT entity (`Viewport`). See
// CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Frozen layers — upstream keeps the frozen layers as a plain `list[str]` on
//   the instance (`self._frozen_layers`), NOT as a packed-tags array. On load
//   the (331) handles are collected verbatim into that list; `post_load_hook`
//   then resolves the handles into layer *names* against the entity database.
//   On export the names are looked up in `doc.layers` and written back out as
//   (331) handles. `frozen_layers` getter/setter → `frozenLayers`.
// * R12 vs R2000 load/export differ:
//   - R12 stores the whole viewport state (view point, snap, grid, flags, frozen
//     layers) inside the ACAD/MVIEW XDATA list; `load_xdata_into_dxf_namespace`
//     unpacks it, `dxftags()` re-packs it. The R12 "id" (69) is not stored in
//     the XDATA — only center/width/height/status/id go to the AcDbViewport-less
//     R12 body via `export_acdb_viewport_r12`.
//   - R2000+ stores everything as regular group codes in the AcDbViewport
//     subclass; frozen layers are (331) handles interleaved with the tags.
// * `register_resources`/`map_resources` reference the phase-6 `xref` package;
//   ported against structural `*Like` interfaces (as insert.ts / image.ts do).
// * `@register_entity` → explicit `factory.registerEntity()` at module end.
// ============================================================================

import {
  isInIntegerRange,
  isIntegerBool,
  isNotNullVector,
  isValidAciColor,
  makeTableKey,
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
import { DXFTag, DXFVertex } from "../lldxf/types.js";
import {
  DXF12,
  SUBCLASS_MARKER,
  DXFStructureError,
  DXFValueError,
  DXFTableEntryError,
  VSF_FAST_ZOOM,
  VSF_SNAP_MODE,
  VSF_GRID_MODE,
  VSF_ISOMETRIC_SNAP_STYLE,
  VSF_HIDE_PLOT_MODE,
  VSF_NON_RECTANGULAR_CLIPPING,
} from "../lldxf/const.js";
import {
  Vec2,
  Vec3,
  NULLVEC,
  X_AXIS,
  Y_AXIS,
  Z_AXIS,
  Matrix44,
  BoundingBox2d,
  ZeroDivisionError,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import { setFlagState } from "../tools/utils.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_entity, DXFGraphic } from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { default_copy, type CopyStrategy } from "./copy.js";

// PORT: structural view of the `Drawing` surface the VIEWPORT lifecycle
// touches — the layers table (export + rename) and the entity database
// (post_load_hook + take_sun_ownership).
interface ViewportDoc {
  layers: {
    get(name: string): { dxf: { handle: string } };
    key(name: string): string;
  };
  entitydb: {
    getItem(handle: string): { dxf: { name: string } };
    get(handle: string | null | undefined):
      | { dxf: { owner: string | null | undefined } }
      | undefined;
  };
}

// PORT: phase-6 `xref.Registry` / `xref.ResourceMapper` surfaces (structural
// supersets of the base DXFGraphic registry/mapper so the `super` calls stay
// assignable).
interface ViewportRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
}
interface ViewportMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  mapExistingHandle(
    source: DXFEntity,
    clone: DXFEntity,
    name: string,
    opts?: { optional?: boolean },
  ): void;
}

export const acdb_viewport: DefSubclass = new DefSubclass("AcDbViewport", {
  // DXF reference: Center point (in WCS)
  // Correction to the DXF reference:
  // This point represents the center of the viewport in paper space units
  // (DCS), but is stored as 3D point inclusive z-axis!
  center: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Width in paper space units:
  width: new DXFAttr(40, { default: 1 }),
  // Height in paper space units:
  height: new DXFAttr(41, { default: 1 }),
  // Viewport status field: (according to the DXF Reference)
  // -1 = On, but is fully off-screen, or is one of the viewports that is not
  //      active because the $MAXACTVP count is currently being exceeded.
  //  0 = Off
  // <positive value> = On and active. The value indicates the order of
  // stacking for the viewports, where 1 is the "active" viewport, 2 is the
  // next, and so on. The "active" viewport determines how the paperspace layout
  // is presented as a whole (location & zoom state)
  status: new DXFAttr(68, { default: 0 }),
  // Viewport id: (according to the DXF Reference)
  // Special VIEWPORT id == 1, this viewport defines the area of the layout
  // which is currently shown in the layout tab by the CAD application.
  // I guess this is meant by "active viewport" and therefore it is most likely
  // that this id is always 1.
  // This "active viewport" is mandatory for a valid DXF file.
  // BricsCAD set this id to -1 if the viewport is off and 'status' (group code 68)
  // is not present.
  id: new DXFAttr(69, { default: 2 }),
  // DXF reference: View center point (in WCS):
  // Correction to the DXF reference:
  // This point represents the center point in model space (WCS) stored as
  // 2D point!
  view_center_point: new DXFAttr(12, { xtype: XType.point2d, default: NULLVEC }),
  snap_base_point: new DXFAttr(13, { xtype: XType.point2d, default: NULLVEC }),
  snap_spacing: new DXFAttr(14, { xtype: XType.point2d, default: new Vec2(10, 10) }),
  grid_spacing: new DXFAttr(15, { xtype: XType.point2d, default: new Vec2(10, 10) }),
  // View direction vector (WCS):
  view_direction_vector: new DXFAttr(16, { xtype: XType.point3d, default: Z_AXIS }),
  // View target point (in WCS):
  view_target_point: new DXFAttr(17, { xtype: XType.point3d, default: NULLVEC }),
  perspective_lens_length: new DXFAttr(42, { default: 50 }),
  front_clip_plane_z_value: new DXFAttr(43, { default: 0 }),
  back_clip_plane_z_value: new DXFAttr(44, { default: 0 }),
  // View height (in model space units):
  view_height: new DXFAttr(45, { default: 1 }),
  snap_angle: new DXFAttr(50, { default: 0 }),
  view_twist_angle: new DXFAttr(51, { default: 0 }),
  circle_zoom: new DXFAttr(72, { default: 100 }),
  // 331: Frozen layer object ID/handle (multiple entries may exist) (optional)
  // Viewport status bit-coded flags:
  // 1 (0x1) = Enables perspective mode
  // 2 (0x2) = Enables front clipping
  // 4 (0x4) = Enables back clipping
  // 8 (0x8) = Enables UCS follow
  // 16 (0x10) = Enables front clip not at eye
  // 32 (0x20) = Enables UCS icon visibility
  // 64 (0x40) = Enables UCS icon at origin
  // 128 (0x80) = Enables fast zoom
  // 256 (0x100) = Enables snap mode
  // 512 (0x200) = Enables grid mode
  // 1024 (0x400) = Enables isometric snap style
  // 2048 (0x800) = Enables hide plot mode
  // 4096 (0x1000) = kIsoPairTop. If set and kIsoPairRight is not set, then
  //   isopair top is enabled. If both kIsoPairTop and kIsoPairRight are set,
  //   then isopair left is enabled
  // 8192 (0x2000) = kIsoPairRight. If set and kIsoPairTop is not set, then
  //   isopair right is enabled
  // 16384 (0x4000) = Enables viewport zoom locking
  // 32768 (0x8000) = Currently always enabled
  // 65536 (0x10000) = Enables non-rectangular clipping
  // 131072 (0x20000) = Turns the viewport off
  // 262144 (0x40000) = Enables the display of the grid beyond the drawing limits
  // 524288 (0x80000) = Enable adaptive grid display
  // 1048576 (0x100000) = Enables subdivision of the grid below the set grid
  //   spacing when the grid display is adaptive
  // 2097152 (0x200000) = Enables grid follows workplane switching
  flags: new DXFAttr(90, { default: 0 }),
  // Clipping viewports: the following handle point to a graphical entity
  // located in the paperspace. Known supported entities:
  // LWPOLYLINE (2D POLYLINE), CIRCLE, ELLIPSE, closed SPLINE
  // Extract bounding- or clipping path: ezdxf.render.make_path()
  clipping_boundary_handle: new DXFAttr(340, { default: "0", optional: true }),
  // Plot style sheet name assigned to this viewport
  plot_style_name: new DXFAttr(1, { default: "" }),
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
    validator: isInIntegerRange(0, 7) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  ucs_per_viewport: new DXFAttr(71, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  ucs_icon: new DXFAttr(74, { default: 0 }),
  ucs_origin: new DXFAttr(110, { xtype: XType.point3d, default: NULLVEC }),
  ucs_x_axis: new DXFAttr(111, {
    xtype: XType.point3d,
    default: X_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  ucs_y_axis: new DXFAttr(112, {
    xtype: XType.point3d,
    default: Y_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Handle of AcDbUCSTableRecord if UCS is a named UCS.
  // If not present, then UCS is unnamed:
  ucs_handle: new DXFAttr(345),
  // Handle of AcDbUCSTableRecord of base UCS if UCS is orthographic (79 code
  // is non-zero). If not present and 79 code is non-zero, then base UCS is
  // taken to be WORLD:
  base_ucs_handle: new DXFAttr(346, { optional: true }),
  // UCS ortho type:
  // 0 = not orthographic
  // 1 = Top
  // 2 = Bottom
  // 3 = Front
  // 4 = Back
  // 5 = Left
  // 6 = Right
  ucs_ortho_type: new DXFAttr(79, {
    default: 0,
    validator: isInIntegerRange(0, 7) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  elevation: new DXFAttr(146, { default: 0 }),
  // Shade plot mode:
  // 0 = As Displayed
  // 1 = Wireframe
  // 2 = Hidden
  // 3 = Rendered
  shade_plot_mode: new DXFAttr(170, {
    dxfversion: "AC1018",
    validator: isInIntegerRange(0, 4) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Frequency of major grid lines compared to minor grid lines
  grid_frequency: new DXFAttr(61, { dxfversion: "AC1021" }),
  background_handle: new DXFAttr(332, { dxfversion: "AC1021", optional: true }),
  shade_plot_handle: new DXFAttr(333, { dxfversion: "AC1021", optional: true }),
  visual_style_handle: new DXFAttr(348, { dxfversion: "AC1021", optional: true }),
  default_lighting_flag: new DXFAttr(292, {
    dxfversion: "AC1021",
    default: 1,
    optional: true,
  }),
  // Default lighting type:
  // 0 = One distant light
  // 1 = Two distant lights
  default_lighting_type: new DXFAttr(282, {
    default: 0,
    dxfversion: "AC1021",
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  view_brightness: new DXFAttr(141, { dxfversion: "AC1021" }),
  view_contrast: new DXFAttr(142, { dxfversion: "AC1021" }),
  // as AutoCAD Color Index
  ambient_light_color_1: new DXFAttr(63, {
    dxfversion: "AC1021",
    validator: isValidAciColor as ValidatorFn,
  }),
  // as True Color:
  ambient_light_color_2: new DXFAttr(421, { dxfversion: "AC1021" }),
  // as True Color:
  ambient_light_color_3: new DXFAttr(431, { dxfversion: "AC1021" }),
  sun_handle: new DXFAttr(361, { dxfversion: "AC1021", optional: true }),
  // The following attributes are mentioned in the DXF reference but may not really exist:
  // "Soft pointer reference to viewport object (for layer VP property override)"
  ref_vp_object_1: new DXFAttr(335, { dxfversion: "AC1021" }), // soft-pointer
  ref_vp_object_2: new DXFAttr(343, { dxfversion: "AC1021" }), // hard-pointer
  ref_vp_object_3: new DXFAttr(344, { dxfversion: "AC1021" }), // hard-pointer
  ref_vp_object_4: new DXFAttr(91, { dxfversion: "AC1021" }), // this is not a pointer!
});
export const acdb_viewport_group_codes = groupCodeMapping(acdb_viewport);
// Note:
// The ZOOM XP factor is calculated with the following formula:
// group_41 / group_45 (or pspace_height / mspace_height).

const FROZEN_LAYER_GROUP_CODE = 331;

/** DXF VIEWPORT entity */
export class Viewport extends DXFGraphic {
  static override DXFTYPE = "VIEWPORT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_viewport,
  );

  // Notes to viewport_id:
  // The id of the first viewport has to be 1, which is the definition of
  // paper space. For the following viewports it seems only important, that
  // the id is greater than 1.

  private _frozenLayers: string[] = [];

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity._frozenLayers = [...this._frozenLayers];
  }

  /** Set/get frozen layers as list of layer names. */
  get frozenLayers(): string[] {
    return this._frozenLayers;
  }

  set frozenLayers(names: Iterable<string>) {
    this._frozenLayers = [...names];
  }

  private layerIndex(layerName: string): number {
    const nameKey = makeTableKey(layerName);
    for (let index = 0; index < this._frozenLayers.length; index++) {
      if (nameKey === makeTableKey(this._frozenLayers[index]!)) {
        return index;
      }
    }
    return -1;
  }

  /** Freeze `layerName` in this viewport. */
  freeze(layerName: string): void {
    const index = this.layerIndex(layerName);
    if (index === -1) {
      this._frozenLayers.push(layerName);
    }
  }

  /** Returns `true` if `layerName` is frozen in this viewport. */
  isFrozen(layerName: string): boolean {
    return this.layerIndex(layerName) !== -1;
  }

  /** Thaw `layerName` in this viewport. */
  thaw(layerName: string): void {
    const index = this.layerIndex(layerName);
    if (index !== -1) {
      this._frozenLayers.splice(index, 1);
    }
  }

  get isVisible(): boolean {
    // VIEWPORT id == 1 or status == 1, this viewport defines the "active
    // viewport" which is the area currently shown in the layout tab by the CAD
    // application.
    // BricsCAD set id to -1 if the viewport is off and 'status' (group code 68)
    // is not present.
    // status: -1= off-screen, 0= off, 1= "active viewport"
    if (this.dxf.hasattr("status")) {
      return (this.dxf.status as number) > 0;
    }
    return (this.dxf.id as number) > 1;
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      let tags = processor.fastLoadDxfattribs(
        dxf,
        acdb_viewport_group_codes,
        2,
        { log: false },
      );
      if (processor.r12) {
        this.loadXdataIntoDxfNamespace();
      } else {
        if (tags.length) {
          tags = this.loadFrozenLayerHandles(tags);
        }
        if (tags.length) {
          processor.logUnprocessedTags(
            tags,
            acdb_viewport.name as string,
            dxf.get("handle") as string | null,
          );
        }
      }
    }
    return dxf;
  }

  override postLoadHook(doc: DrawingLike): (() => void) | null {
    super.postLoadHook(doc);
    const bag: string[] = [];
    const db = (doc as unknown as ViewportDoc).entitydb;
    for (const handle of this._frozenLayers) {
      try {
        bag.push(db.getItem(handle).dxf.name);
      } catch {
        // ignore non-existing layers (Python `except KeyError`)
      }
    }
    this._frozenLayers = bag;
    return null;
  }

  loadFrozenLayerHandles(tags: Tags): Tags {
    const unprocessedTags = new Tags();
    for (const tag of tags) {
      if (tag.code === FROZEN_LAYER_GROUP_CODE) {
        this._frozenLayers.push(tag.value as string);
      } else {
        unprocessedTags.push(tag);
      }
    }
    return unprocessedTags;
  }

  loadXdataIntoDxfNamespace(): void {
    if (this.xdata === undefined) {
      // PORT: upstream assumes `self.xdata` exists during R12 load; guard so a
      // missing XDATA list is a no-op rather than a crash.
      return;
    }
    let values: unknown[];
    try {
      values = [...this.xdata.getXlist("ACAD", "MVIEW")].map((tag) => tag.value);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return;
      }
      throw e;
    }
    const tags = values.slice(3, -2);
    const dxf = this.dxf;
    let flags = 0;
    flags = setFlagState(flags, VSF_FAST_ZOOM, Boolean(tags[11]));
    flags = setFlagState(flags, VSF_SNAP_MODE, Boolean(tags[13]));
    flags = setFlagState(flags, VSF_GRID_MODE, Boolean(tags[14]));
    flags = setFlagState(flags, VSF_ISOMETRIC_SNAP_STYLE, Boolean(tags[15]));
    flags = setFlagState(flags, VSF_HIDE_PLOT_MODE, Boolean(tags[24]));
    // PORT: Python `except IndexError` — out-of-range list access yields
    // `undefined` in JS instead of raising, so guard the expected span
    // explicitly to reproduce the `DXFStructureError`.
    if (tags.length < 25) {
      throw new DXFStructureError("Invalid viewport entity - missing data");
    }
    dxf.view_target_point = tags[0];
    dxf.view_direction_vector = tags[1];
    dxf.view_twist_angle = tags[2];
    dxf.view_height = tags[3];
    dxf.view_center_point = [tags[4], tags[5]];
    dxf.perspective_lens_length = tags[6];
    dxf.front_clip_plane_z_value = tags[7];
    dxf.back_clip_plane_z_value = tags[8];
    dxf.render_mode = tags[9]; // view_mode == render_mode ?
    dxf.circle_zoom = tags[10];
    // fast zoom flag : tag[11]
    dxf.ucs_icon = tags[12];
    // snap mode flag  = tags[13]
    // grid mode flag = tags[14]
    // isometric snap style = tags[15]
    // dxf.snap_isopair = tags[16] ???
    dxf.snap_angle = tags[17];
    dxf.snap_base_point = [tags[18], tags[19]];
    dxf.snap_spacing = [tags[20], tags[21]];
    dxf.grid_spacing = [tags[22], tags[23]];
    // hide plot flag  = tags[24]
    dxf.flags = flags;
    this._frozenLayers = tags.slice(26) as string[];
    this.xdata.discard("ACAD");
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion === DXF12) {
      this.exportAcdbViewportR12(tagwriter);
    } else {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_viewport.name);
      this.dxf.exportDxfAttribs(tagwriter, [
        "center",
        "width",
        "height",
        "status",
        "id",
        "view_center_point",
        "snap_base_point",
        "snap_spacing",
        "grid_spacing",
        "view_direction_vector",
        "view_target_point",
        "perspective_lens_length",
        "front_clip_plane_z_value",
        "back_clip_plane_z_value",
        "view_height",
        "snap_angle",
        "view_twist_angle",
        "circle_zoom",
      ]);
      if (this.frozenLayers.length) {
        if (this.doc == null) {
          throw new Error("valid DXF document required");
        }
        const layers = (this.doc as unknown as ViewportDoc).layers;
        for (const layerName of this.frozenLayers) {
          let layer: { dxf: { handle: string } };
          try {
            layer = layers.get(layerName);
          } catch (e) {
            if (e instanceof DXFTableEntryError) {
              continue;
            }
            throw e;
          }
          tagwriter.writeTag2(FROZEN_LAYER_GROUP_CODE, layer.dxf.handle);
        }
      }

      this.dxf.exportDxfAttribs(tagwriter, [
        "flags",
        "clipping_boundary_handle",
        "plot_style_name",
        "render_mode",
        "ucs_per_viewport",
        "ucs_icon",
        "ucs_origin",
        "ucs_x_axis",
        "ucs_y_axis",
        "ucs_handle",
        "base_ucs_handle",
        "ucs_ortho_type",
        "elevation",
        "shade_plot_mode",
        "grid_frequency",
        "background_handle",
        "shade_plot_handle",
        "visual_style_handle",
        "default_lighting_flag",
        "default_lighting_type",
        "view_brightness",
        "view_contrast",
        "ambient_light_color_1",
        "ambient_light_color_2",
        "ambient_light_color_3",
        "sun_handle",
        "ref_vp_object_1",
        "ref_vp_object_2",
        "ref_vp_object_3",
        "ref_vp_object_4",
      ]);
    }
  }

  exportAcdbViewportR12(tagwriter: AbstractTagWriter): void {
    this.dxf.exportDxfAttribs(tagwriter, [
      "center",
      "width",
      "height",
      "status",
      "id",
    ]);
    tagwriter.writeTags(this.dxftags());
  }

  dxftags(): Tags {
    const dxf = this.dxf;
    const flag = (f: number): number => ((dxf.flags as number) & f ? 1 : 0);

    const viewCenter = dxf.view_center_point as Vec2;
    const snapBase = dxf.snap_base_point as Vec2;
    const snapSpacing = dxf.snap_spacing as Vec2;
    const gridSpacing = dxf.grid_spacing as Vec2;
    const tags: DXFTag[] = [
      new DXFTag(1001, "ACAD"),
      new DXFTag(1000, "MVIEW"),
      new DXFTag(1002, "{"),
      new DXFTag(1070, 16), // extended data version, always 16 for R11/12
      new DXFVertex(1010, dxf.view_target_point as Vec3),
      new DXFVertex(1010, dxf.view_direction_vector as Vec3),
      new DXFTag(1040, dxf.view_twist_angle as number),
      new DXFTag(1040, dxf.view_height as number),
      new DXFTag(1040, viewCenter.x),
      new DXFTag(1040, viewCenter.y),
      new DXFTag(1040, dxf.perspective_lens_length as number),
      new DXFTag(1040, dxf.front_clip_plane_z_value as number),
      new DXFTag(1040, dxf.back_clip_plane_z_value as number),
      new DXFTag(1070, dxf.render_mode as number),
      new DXFTag(1070, dxf.circle_zoom as number),
      new DXFTag(1070, flag(VSF_FAST_ZOOM)),
      new DXFTag(1070, dxf.ucs_icon as number),
      new DXFTag(1070, flag(VSF_SNAP_MODE)),
      new DXFTag(1070, flag(VSF_GRID_MODE)),
      new DXFTag(1070, flag(VSF_ISOMETRIC_SNAP_STYLE)),
      new DXFTag(1070, 0), // snap isopair ???
      new DXFTag(1040, dxf.snap_angle as number),
      new DXFTag(1040, snapBase.x),
      new DXFTag(1040, snapBase.y),
      new DXFTag(1040, snapSpacing.x),
      new DXFTag(1040, snapSpacing.y),
      new DXFTag(1040, gridSpacing.x),
      new DXFTag(1040, gridSpacing.y),
      new DXFTag(1070, flag(VSF_HIDE_PLOT_MODE)),
      new DXFTag(1002, "{"), // start frozen layer list
    ];
    for (const layerName of this.frozenLayers) {
      tags.push(new DXFTag(1003, layerName));
    }
    tags.push(new DXFTag(1002, "}")); // end of frozen layer list
    tags.push(new DXFTag(1002, "}")); // MVIEW
    return new Tags(tags);
  }

  override registerResources(registry: ViewportRegistryLike): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    super.registerResources(registry as never);
    // The clipping path entity should not be added here!
    registry.addHandle(this.dxf.get("ucs_handle") as string | undefined);
    registry.addHandle(this.dxf.get("base_ucs_handle") as string | undefined);
    registry.addHandle(this.dxf.get("visual_style_handle") as string | undefined);
    registry.addHandle(this.dxf.get("background_handle") as string | undefined);
    registry.addHandle(this.dxf.get("shade_plot_handle") as string | undefined);
    registry.addHandle(this.dxf.get("sun_handle") as string | undefined);
  }

  override mapResources(clone: this, mapping: ViewportMapperLike): void {
    super.mapResources(clone, mapping as never);
    const self = this as unknown as DXFEntity;
    const cloneEntity = clone as unknown as DXFEntity;

    mapping.mapExistingHandle(self, cloneEntity, "clipping_boundary_handle", {
      optional: true,
    });
    mapping.mapExistingHandle(self, cloneEntity, "ucs_handle", { optional: true });
    mapping.mapExistingHandle(self, cloneEntity, "base_ucs_handle", {
      optional: true,
    });
    mapping.mapExistingHandle(self, cloneEntity, "visual_style_handle", {
      optional: true,
    });
    mapping.mapExistingHandle(self, cloneEntity, "sun_handle", { optional: true });
    // VIEWPORT entity is hard owner of the SUN object
    clone.takeSunOwnership();
    clone.frozenLayers = this.frozenLayers.map((name) => mapping.getLayer(name));

    // I have no information to what entities the background- and the shade_plot
    // handles are pointing to and I don't have any examples for that!
    mapping.mapExistingHandle(self, cloneEntity, "background_handle", {
      optional: true,
    });
    mapping.mapExistingHandle(self, cloneEntity, "shade_plot_handle", {
      optional: true,
    });

    // No information if these attributes really exist or any examples where
    // these attributes are used. BricsCAD does not create these attributes when
    // using viewport layer overrides:
    for (let num = 1; num < 5; num++) {
      clone.dxf.discard(`ref_vp_object_${num}`);
    }
  }

  takeSunOwnership(): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    const sun = (this.doc as unknown as ViewportDoc).entitydb.get(
      this.dxf.get("sun_handle") as string | undefined,
    );
    if (sun) {
      sun.dxf.owner = this.dxf.handle as string;
    }
  }

  renameFrozenLayer(oldName: string, newName: string): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const key = (this.doc as unknown as ViewportDoc).layers.key;
    const oldKey = key(oldName);
    this.frozenLayers = this.frozenLayers.map((name) =>
      key(name) !== oldKey ? name : newName,
    );
  }

  /**
   * Returns the default rectangular clipping path as list of vertices. Use
   * function `ezdxf.path.make_path` to get also non-rectangular shaped clipping
   * paths if defined.
   */
  clippingRectCorners(): Vec2[] {
    const center = this.dxf.center as Vec3;
    const cx = center.x;
    const cy = center.y;
    const width2 = (this.dxf.width as number) / 2;
    const height2 = (this.dxf.height as number) / 2;
    return [
      new Vec2(cx - width2, cy - height2),
      new Vec2(cx + width2, cy - height2),
      new Vec2(cx + width2, cy + height2),
      new Vec2(cx - width2, cy + height2),
    ];
  }

  /**
   * Returns the lower left and the upper right corner of the clipping rectangle
   * in paperspace coordinates.
   */
  clippingRect(): [Vec2, Vec2] {
    const corners = this.clippingRectCorners();
    return [corners[0]!, corners[2]!];
  }

  /** Returns `true` if a non-rectangular clipping path is defined. */
  get hasExtendedClippingPath(): boolean {
    const flag = (this.dxf.flags as number) & VSF_NON_RECTANGULAR_CLIPPING;
    if (flag) {
      const handle = this.dxf.clipping_boundary_handle as string;
      return handle !== "0";
    }
    return false;
  }

  /** Returns the scaling factor from modelspace to viewport. */
  getScale(): number {
    const mspHeight = this.dxf.view_height as number;
    if (Math.abs(mspHeight) < 1e-12) {
      return 0.0;
    }
    const vpHeight = this.dxf.height as number;
    return vpHeight / mspHeight;
  }

  /** Returns the normalized view direction vector. */
  getViewDirection(): Vec3 {
    try {
      return new Vec3(this.dxf.view_direction_vector as UVec).normalize();
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        return Z_AXIS;
      }
      throw e;
    }
  }

  /** Returns `true` if the viewport is a top view. */
  get isTopView(): boolean {
    return this.getViewDirection().isclose(Z_AXIS);
  }

  /** Returns the center of the VIEWPORT in modelspace. */
  getViewCenterPoint(): Vec3 {
    return new Vec3(this.dxf.view_center_point as UVec);
  }

  /**
   * Returns the transformation matrix from modelspace to paperspace
   * coordinates.
   */
  getTransformationMatrix(): Matrix44 {
    // supports only top-view viewports!
    const scale = this.getScale();
    const rotationAngle = this.dxf.view_twist_angle as number;
    const mspCenterPoint = new Vec3(this.dxf.view_center_point as UVec);
    const offset = (this.dxf.center as Vec3).sub(mspCenterPoint.mul(scale));
    const basePoint = new Vec3(this.dxf.view_target_point as UVec);

    // Take base point into account before applying the view twist-angle:
    let m = Matrix44.translate(-basePoint.x, -basePoint.y, -basePoint.z);
    m = m.matmul(Matrix44.scale(scale));

    if (rotationAngle) {
      m = m.matmul(Matrix44.zRotate((rotationAngle * Math.PI) / 180));
    }

    return m.matmul(Matrix44.translate(offset.x, offset.y, 0));
  }

  /**
   * Returns the aspect ratio of the viewport, return 0.0 if width or height is
   * zero.
   */
  getAspectRatio(): number {
    const height = this.dxf.height as number;
    if (height === 0) {
      // PORT: Python `except ZeroDivisionError` — JS `x/0` is `Infinity`.
      return 0.0;
    }
    return (this.dxf.width as number) / height;
  }

  /**
   * Returns the limits of the modelspace to view in drawing units as tuple
   * (min_x, min_y, max_x, max_y).
   */
  getModelspaceLimits(): [number, number, number, number] {
    const rotationAngle = this.dxf.view_twist_angle as number;
    if (rotationAngle) {
      return this.getModelspaceSlow();
    }
    const mspCenterPoint = new Vec3(this.dxf.view_center_point as UVec).add(
      new Vec3(this.dxf.view_target_point as UVec),
    );
    const mspHeight = this.dxf.view_height as number;
    const ratio = this.getAspectRatio();
    if (ratio === 0.0) {
      throw new Error("invalid viewport parameters width or height");
    }
    const w2 = mspHeight * ratio * 0.5;
    const h2 = mspHeight * 0.5;

    const mx = mspCenterPoint.x;
    const my = mspCenterPoint.y;
    return [mx - w2, my - h2, mx + w2, my + h2];
  }

  /**
   * Returns the limits of the modelspace to view in drawing units as tuple
   * (min_x, min_y, max_x, max_y) and takes account of rotation.
   *
   * Viewport clip is complex because viewport can have no-centered tilt; for
   * that we compute matrix of pcs->wcs and apply it on frame corners.
   */
  private getModelspaceSlow(): [number, number, number, number] {
    const matrix = this.getTransformationMatrix();
    matrix.inverse();
    const c = this.dxf.center as Vec3;
    const w2 = (this.dxf.width as number) / 2;
    const h2 = (this.dxf.height as number) / 2;

    const frame = Vec2.list([
      [-w2 + c.x, -h2 + c.y],
      [w2 + c.x, -h2 + c.y],
      [w2 + c.x, h2 + c.y],
      [-w2 + c.x, h2 + c.y],
    ]);

    const bbox = new BoundingBox2d([...matrix.fast2dTransform(frame)]);
    return [bbox.extmin.x, bbox.extmin.y, bbox.extmax.x, bbox.extmax.y];
  }
}

// PORT: `@register_entity` for Viewport (mirrors upstream viewport.py).
factory.registerEntity(Viewport as unknown as typeof DXFEntity);
