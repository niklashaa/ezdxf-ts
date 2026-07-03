// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dimension.py — the DXF DIMENSION entity family:
// `OverrideMixin` (the DIMSTYLE-override resource helpers shared with
// `DimStyleOverride`), the `Dimension` entity (dimtype flags, geometry-block
// handling, measurement math, transform, virtual entities, explode, audit,
// copy/destroy semantics), `ArcDimension`, `RadialDimensionLarge`, the
// measurement tool functions and `linear_measurement`. See CONVENTIONS.md and
// docs/PLAN_PHASE5.md (wave W-F).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `OverrideMixin` is applied to `Dimension` via `applyMixins` (the TS-handbook
//   mixin pattern) + a declaration-merged `interface Dimension extends
//   OverrideMixin`. Its methods are typed with a `this: Dimension` receiver so
//   they can reach `doc`/`dxf`/`override()`/`get_xdata_list()`. `ArcDimension`
//   and `RadialDimensionLarge` extend `Dimension`, so they inherit the mixin.
// * `render()` needs the dim_* render machinery (not ported yet, W-F2): it calls
//   `this.override().render()`, which throws "PORT: needs render dim machinery,
//   W-F2" via `DimStyleOverride.get_renderer`. No throw site lives in this file;
//   the single wire point is `DimStyleOverride.get_renderer`.
// * `virtual_entities()` and the `__virtual_entities__` protocol impl are
//   collapsed into one generator `virtualEntities()` (matching how the TS
//   explode/disassemble machinery dispatches). It is pure geometry + copy and is
//   ported fully.
// * `register_resources` / `map_resources` reach the phase-6 `ezdxf.xref`
//   Registry/ResourceMapper; typed structurally and guarded by `doc`. Not
//   exercised by the ported W-F tests.
// * Structural `Drawing` surfaces (blocks/dimstyles/styles/linetypes/entitydb/
//   block_records) are typed as `DimensionDoc`; the real Drawing satisfies it.
// ============================================================================

import {
  isValidBlockName,
  isValidTableName,
  isInIntegerRange,
  isInFloatRange,
  fitIntoFloatRange,
  fitIntoIntegerRange,
  isIntegerBool,
  fixIntegerBool,
  isNotNullVector,
} from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import {
  DXF12,
  SUBCLASS_MARKER,
  DXF2010,
  DXF2000,
  DXF2007,
  DXF2004,
  DXF2013,
  DXFValueError,
  DXFTableEntryError,
  DXFTypeError,
  DIM_LINEAR,
  DIM_ALIGNED,
  DIM_ANGULAR,
  DIM_DIAMETER,
  DIM_RADIUS,
  DIM_ANGULAR_3P,
  DIM_ORDINATE,
  VERTEXNAMES,
} from "../lldxf/const.js";
import { getXcodeFor } from "../lldxf/types.js";
import { Vec3, Matrix44, NULLVEC, Z_AXIS } from "../math/index.js";
import type { OCS } from "../math/index.js";
import { OCSTransform, NonUniformScalingError } from "../math/transformtools.js";
import { take2 } from "../tools/utils.js";
import { ARROWS } from "../render/arrows.js";
import { explodeEntity } from "../explode.js";
import { EntitySpace } from "../entitydb.js";
import { AuditError } from "../audit.js";
import type { Auditor } from "../audit.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import {
  DXFGraphic,
  acdb_entity,
} from "./dxfgfx.js";
import * as factory from "./factory.js";
import { DimStyleOverride } from "./dimstyleoverride.js";
import { default_copy, CopyNotSupported, type CopyStrategy } from "./copy.js";
import type { DimStyle } from "./dimstyle.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { EntityQuery } from "../query.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
  debug(_msg: string): void {},
  warning(_msg: string): void {},
};

// PORT: `math.radians` — local helper (no shared export in math/index.ts).
function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

const ADSK_CONSTRAINTS = "*ADSK_CONSTRAINTS";

export const DXF_DIMENSION_TYPES = new Set(["DIMENSION", "ARC_DIMENSION", "LARGE_RADIAL_DIMENSION"]);

// ---------------------------------------------------------------------------
// PORT: structural view of the (phase-4/6) Drawing document + xref surfaces the
// DIMENSION resource/audit helpers touch. The real Drawing / Registry /
// ResourceMapper objects satisfy these at runtime.
// ---------------------------------------------------------------------------
interface DimBlockLike {
  readonly blockRecordHandle: string | null;
  readonly name: string;
  readonly block_record_handle?: string | null;
}
interface DimBlocksLike {
  has(name: string): boolean;
  getItem(name: string): DimBlockLike;
  get(name: string, def?: DimBlockLike | null): DimBlockLike | null;
}
interface DimTableLike {
  get(name: string): { dxf: { handle: string; name: string } };
  has_entry?(name: string): boolean;
  hasEntry(name: string): boolean;
}
interface DimEntityDBLike {
  getItem(handle: string): { dxf: { name: string; handle: string } };
}
interface DimensionDoc {
  dxfversion: string;
  acad_release: string;
  blocks: DimBlocksLike;
  dimstyles: DimTableLike;
  styles: DimTableLike;
  linetypes: DimTableLike;
  entitydb: DimEntityDBLike;
  block_records: { has_entry(name: string): boolean };
}

interface DimRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
  addDimStyle(name: string): void;
  addBlockName(name: string): void;
}
interface DimResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  getDimStyle(name: string): string;
  getBlockName(name: string): string;
}

// ---------------------------------------------------------------------------
// Subclass attribute definitions
// ---------------------------------------------------------------------------
export const acdb_dimension: DefSubclass = new DefSubclass("AcDbDimension", {
  // Version number: 0 = 2010
  version: new DXFAttr(280, { default: 0, dxfversion: DXF2010 }),
  // Name of the block that contains the entities that make up the dimension
  // picture. Dimensions in block references share the same geometry block,
  // therefore deleting the geometry block is very dangerous!
  // Important: DIMENSION constraints do not have this group code 2:
  geometry: new DXFAttr(2, { validator: isValidBlockName as ValidatorFn }),
  // Dimension style name:
  dimstyle: new DXFAttr(3, {
    default: "Standard",
    validator: isValidTableName as ValidatorFn,
    // Do not fix automatically, but audit fixes value as 'Standard'
  }),
  // definition point for all dimension types in WCS:
  defpoint: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Midpoint of dimension text in OCS:
  text_midpoint: new DXFAttr(11, { xtype: XType.point3d }),
  // Insertion point for clones of a dimension (Baseline and Continue?) (in OCS)
  insert: new DXFAttr(12, { xtype: XType.point3d, default: NULLVEC, optional: true }),
  // Dimension type. Values 0-6 are integer values that represent the dimension
  // type. Values 32, 64, and 128 are bit values.
  dimtype: new DXFAttr(70, { default: 0 }),
  // Attachment point: 1..9
  attachment_point: new DXFAttr(71, {
    default: 5,
    dxfversion: DXF2000,
    validator: isInIntegerRange(0, 10) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Dimension text line-spacing style: 1 = At least, 2 = Exact
  line_spacing_style: new DXFAttr(72, {
    default: 1,
    dxfversion: DXF2000,
    optional: true,
    validator: isInIntegerRange(1, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Dimension text-line spacing factor: 0.25 to 4.00
  line_spacing_factor: new DXFAttr(41, {
    dxfversion: DXF2000,
    optional: true,
    validator: isInFloatRange(0.25, 4.0) as ValidatorFn,
    fixer: fitIntoFloatRange(0.25, 4.0) as FixerFn,
  }),
  // Actual measurement (optional; read-only value)
  actual_measurement: new DXFAttr(42, { dxfversion: DXF2000, optional: true }),
  unknown1: new DXFAttr(73, { dxfversion: DXF2000, optional: true }),
  flip_arrow_1: new DXFAttr(74, {
    dxfversion: DXF2000,
    optional: true,
    validator: isIntegerBool as ValidatorFn,
    fixer: fixIntegerBool as FixerFn,
  }),
  flip_arrow_2: new DXFAttr(75, {
    dxfversion: DXF2000,
    optional: true,
    validator: isIntegerBool as ValidatorFn,
    fixer: fixIntegerBool as FixerFn,
  }),
  // Dimension text explicitly entered by the user, default is the measurement.
  text: new DXFAttr(1, { default: "", optional: true }),
  // Linear dimension types oblique angle (group code 52):
  oblique_angle: new DXFAttr(52, { default: 0, optional: true }),
  // Rotation angle of the dimension text (group code 53):
  text_rotation: new DXFAttr(53, { default: 0, optional: true }),
  // Horizontal direction for the dimension entity (group code 51):
  horizontal_direction: new DXFAttr(51, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
const acdb_dimension_group_codes = groupCodeMapping(acdb_dimension);

export const acdb_dimension_dummy: DefSubclass = new DefSubclass("AcDbDimensionDummy", {
  // Definition point for linear and angular dimensions (in WCS):
  // (13,23,33) specifies the start point of the first extension line:
  defpoint2: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
  // (14,24,34) specifies the start point of the second extension line:
  defpoint3: new DXFAttr(14, { xtype: XType.point3d, default: NULLVEC }),
  // Angle of rotated, horizontal, or vertical dimensions:
  angle: new DXFAttr(50, { default: 0 }),
  // Definition point for diameter, radius, and angular dimensions (in WCS):
  defpoint4: new DXFAttr(15, { xtype: XType.point3d, default: NULLVEC }),
  // Leader length for radius and diameter dimensions:
  leader_length: new DXFAttr(40),
  // Point defining dimension arc for angular dimensions (in OCS):
  defpoint5: new DXFAttr(16, { xtype: XType.point3d, default: NULLVEC }),
});
const acdb_dimension_dummy_group_codes = groupCodeMapping(acdb_dimension_dummy);

// ---------------------------------------------------------------------------
// OverrideMixin — DIMSTYLE-override resource helpers shared by Dimension and
// DimStyleOverride. Mixed into Dimension (see applyMixins below).
// ---------------------------------------------------------------------------
export class OverrideMixin {
  /** Returns the associated `DimStyle` entity. */
  get_dim_style(this: Dimension): DimStyle {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None, valid DXF document required");
    }
    const dim_style_name = this.dxf.dimstyle as string;
    // raises ValueError if not exist, but all dim styles in use should exist!
    return (this.doc as unknown as DimensionDoc).dimstyles.get(dim_style_name) as unknown as DimStyle;
  }

  /** Returns all valid DXF attributes (internal API). */
  dim_style_attributes(this: Dimension): DXFAttributes {
    return this.get_dim_style().DXFATTRIBS;
  }

  /**
   * Translates internal resource names for arrows, linetypes and text styles
   * into related handles as required by DXF 2000 and later (internal API).
   */
  dim_style_attr_names_to_handles(
    this: Dimension,
    data: Map<string, unknown>,
    dxfversion: string,
  ): Map<string, unknown> {
    data = new Map(data);
    const doc = this.doc as unknown as DimensionDoc;
    const blocks = doc.blocks;

    const set_arrow_handle = (attrib_name: string, block_name: string): void => {
      attrib_name += "_handle";
      if (ARROWS.contains(block_name)) {
        // Create all arrows on demand
        block_name = ARROWS.createBlock(blocks as never, block_name);
      }
      let handle: string;
      if (block_name === "_CLOSEDFILLED") {
        // special arrow
        handle = "0"; // set special #0 handle for closed filled arrow
      } else {
        const block = blocks.getItem(block_name);
        handle = block.blockRecordHandle as string;
      }
      data.set(attrib_name, handle);
    };

    const set_linetype_handle = (attrib_name: string, linetype_name: string): void => {
      try {
        const ltype = doc.linetypes.get(linetype_name);
        data.set(attrib_name + "_handle", ltype.dxf.handle);
      } catch (e) {
        if (e instanceof DXFTableEntryError) {
          logger.warning(`Required line type "${linetype_name}" does not exist.`);
        } else {
          throw e;
        }
      }
    };

    if (dxfversion > DXF12) {
      // transform block names into block record handles
      for (const attrib_name of ["dimblk", "dimblk1", "dimblk2", "dimldrblk"]) {
        if (data.has(attrib_name)) {
          const block_name = data.get(attrib_name) as string;
          data.delete(attrib_name);
          set_arrow_handle(attrib_name, block_name);
        }
      }

      // replace 'dimtxsty' attribute by 'dimtxsty_handle'
      if (data.has("dimtxsty")) {
        const dimtxsty = data.get("dimtxsty") as string;
        data.delete("dimtxsty");
        const txtstyle = doc.styles.get(dimtxsty);
        data.set("dimtxsty_handle", txtstyle.dxf.handle);
      }
    }

    if (dxfversion >= DXF2007) {
      // transform linetype names into LTYPE entry handles
      for (const attrib_name of ["dimltype", "dimltex1", "dimltex2"]) {
        if (data.has(attrib_name)) {
          const linetype_name = data.get(attrib_name) as string;
          data.delete(attrib_name);
          set_linetype_handle(attrib_name, linetype_name);
        }
      }
    }
    return data;
  }

  /**
   * Set XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
   * DIMENSION entity (internal API).
   */
  set_acad_dstyle(this: Dimension, data: Map<string, unknown>): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None, valid DXF document required");
    }
    const doc = this.doc as unknown as DimensionDoc;
    // ezdxf uses internally only resource names for arrows, line types and text
    // styles, but DXF 2000 and later requires handles for these resources:
    const actual_dxfversion = doc.dxfversion;
    data = this.dim_style_attr_names_to_handles(data, actual_dxfversion);
    const tags: Array<readonly [number, unknown]> = [];
    const dim_style_attributes = this.dim_style_attributes();
    for (const [key, value] of data) {
      if (!dim_style_attributes.has(key)) {
        logger.debug(`Ignore unknown DIMSTYLE attribute: "${key}"`);
        continue;
      }
      const dxf_attr = dim_style_attributes.get(key);
      // Skip internal and virtual tags:
      if (dxf_attr && dxf_attr.code > 0) {
        if (dxf_attr.dxfversion > actual_dxfversion) {
          logger.debug(
            `Unsupported DIMSTYLE attribute "${key}" for DXF version ${doc.acad_release}`,
          );
          continue;
        }
        const code = dxf_attr.code;
        tags.push([1070, code]);
        if (code === 5) {
          // DimStyle 'dimblk' has group code 5 but is not a handle, only used
          // for DXF R12
          tags.push([1000, value]);
        } else {
          tags.push([getXcodeFor(code), value]);
        }
      }
    }

    if (tags.length) {
      this.setXdataList("ACAD", "DSTYLE", tags);
    }
  }

  /**
   * Translates resource handles back into related names for arrows, line types
   * and text styles (internal API).
   */
  dim_style_attr_handles_to_names(
    this: Dimension,
    data: Map<string, unknown>,
  ): Map<string, unknown> {
    data = new Map(data);
    const db = (this.doc as unknown as DimensionDoc).entitydb;

    const set_arrow_name = (attrib_name: string, handle: string): void => {
      // Special handle for default arrow CLOSEDFILLED:
      if (handle === "0") {
        // Special name for default arrow CLOSEDFILLED:
        data.set(attrib_name, "");
        return;
      }
      let block_record;
      try {
        block_record = db.getItem(handle);
      } catch {
        logger.warning(
          `Required arrow block #${handle} does not exist, ` +
            `ignoring ${attrib_name.toUpperCase()} override.`,
        );
        return;
      }
      let name = block_record.dxf.name;
      // Translate block name into ACAD standard name _OPEN30 -> OPEN30
      if (name.startsWith("_")) {
        const acad_arrow_name = name.slice(1);
        if (ARROWS.isAcadArrow(acad_arrow_name)) {
          name = acad_arrow_name;
        }
      }
      data.set(attrib_name, name);
    };

    const set_ltype_name = (attrib_name: string, handle: string): void => {
      try {
        const ltype = db.getItem(handle);
        data.set(attrib_name, ltype.dxf.name);
      } catch {
        logger.warning(
          `Required line type #${handle} does not exist, ` +
            `ignoring ${attrib_name.toUpperCase()} override.`,
        );
      }
    };

    // transform block record handles into block names
    for (const attrib_name of ["dimblk", "dimblk1", "dimblk2", "dimldrblk"]) {
      const key = attrib_name + "_handle";
      const blkrec_handle = (data.get(key) ?? "") as string;
      data.delete(key);
      if (blkrec_handle) {
        set_arrow_name(attrib_name, blkrec_handle);
      }
    }

    // replace 'dimtxsty_handle' attribute by 'dimtxsty'
    const dimtxsty_handle = data.get("dimtxsty_handle") as string | undefined;
    data.delete("dimtxsty_handle");
    if (dimtxsty_handle) {
      try {
        const txtstyle = db.getItem(dimtxsty_handle);
        data.set("dimtxsty", txtstyle.dxf.name);
      } catch {
        logger.warning(
          `Required text style #${dimtxsty_handle} does not exist, ` +
            `ignoring DIMTXSTY override.`,
        );
      }
    }

    // transform linetype handles into LTYPE entry names
    for (const attrib_name of ["dimltype", "dimltex1", "dimltex2"]) {
      const key = attrib_name + "_handle";
      const handle = (data.get(key) ?? "") as string;
      data.delete(key);
      if (handle) {
        set_ltype_name(attrib_name, handle);
      }
    }
    return data;
  }

  /**
   * Get XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
   * DIMENSION entity. Returns a Map with DIMSTYLE attribute names as keys
   * (internal API).
   */
  get_acad_dstyle(this: Dimension, dim_style: DimStyle): Map<string, unknown> {
    let data;
    try {
      data = this.getXdataList("ACAD", "DSTYLE");
    } catch (e) {
      if (e instanceof DXFValueError) {
        return new Map();
      }
      throw e;
    }
    const attribs = new Map<string, unknown>();
    // PORT: `CODE_TO_DXF_ATTRIB` is a class (static) attribute; Python reaches it
    // through the instance, but in JS a static is only on the constructor.
    const codes = (dim_style.constructor as unknown as {
      CODE_TO_DXF_ATTRIB: Map<number, string>;
    }).CODE_TO_DXF_ATTRIB;
    for (const [code_tag, value_tag] of take2(data)) {
      const group_code = code_tag.value as number;
      const value = value_tag.value;
      if (codes.has(group_code)) {
        attribs.set(codes.get(group_code)!, value);
      }
    }
    return this.dim_style_attr_handles_to_names(attribs);
  }
}

// ---------------------------------------------------------------------------
// Dimension entity
// ---------------------------------------------------------------------------
export interface Dimension extends OverrideMixin {}

export class Dimension extends DXFGraphic {
  static override DXFTYPE = "DIMENSION";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_dimension,
    acdb_dimension_dummy,
  );

  static readonly LINEAR = 0;
  static readonly ALIGNED = 1;
  static readonly ANGULAR = 2;
  static readonly DIAMETER = 3;
  static readonly RADIUS = 4;
  static readonly ANGULAR_3P = 5;
  static readonly ORDINATE = 6;
  static readonly ARC = 8;
  static readonly ORDINATE_TYPE = 64;
  static readonly USER_LOCATION_OVERRIDE = 128;

  // PORT: instance-level view of the flag constant used by DimStyleOverride /
  // set_flag_state (Python reads class attributes through instances).
  get USER_LOCATION_OVERRIDE(): number {
    return Dimension.USER_LOCATION_OVERRIDE;
  }

  // Store the content of the geometry block for virtual entities:
  virtual_block_content: EntitySpace | null = null;

  // WARNING for destroy(): Do not destroy the associated anonymous block, if
  // DIMENSION is used in a block, the same geometry block maybe used by multiple
  // block references.

  override copy(copyStrategy: CopyStrategy = default_copy): this {
    const virtual_copy = super.copy(copyStrategy) as Dimension;
    // The new virtual copy can not reference the same geometry block as the
    // original dimension entity:
    virtual_copy.dxf.discard("geometry");
    return virtual_copy as this;
  }

  override copyData(entity: this, copyStrategy: CopyStrategy = default_copy): void {
    const target = entity as unknown as Dimension;
    let virtual_content: EntitySpace;
    if (this.virtual_block_content) {
      // another copy of a virtual entity:
      virtual_content = new EntitySpace(
        [...this.virtual_block_content].map((e) => copyStrategy.copy(e)),
      );
    } else {
      // entity is a new virtual copy of self and can not share the same
      // geometry block to be independently transformable:
      virtual_content = new EntitySpace([...this.virtualEntities()]);
      // virtualEntities() returns the entities already translated to the insert
      // location:
      target.dxf.discard("insert");
    }
    target.virtual_block_content = virtual_content;
  }

  /**
   * Called after binding a virtual dimension entity to a document.
   *
   * This method is not called at the loading stage and virtual dimension
   * entities do not exist at the loading stage!
   */
  override postBindHook(): void {
    const doc = this.doc as unknown as {
      blocks: { newAnonymousBlock(typeChar?: string): { name: string; addEntity(e: unknown): void } };
    } | null;
    if (this.virtual_block_content && doc != null) {
      // create a new geometry block:
      const block = doc.blocks.newAnonymousBlock("D");
      // move virtual block content to the new geometry block:
      for (const entity of this.virtual_block_content) {
        block.addEntity(entity);
      }
      this.dxf.geometry = block.name;
      // unlink virtual block content:
      this.virtual_block_content = null;
    }
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_dimension_group_codes, 2, { recover: true });
      processor.fastLoadDxfattribs(dxf, acdb_dimension_dummy_group_codes, 3, { log: false });
      // Ignore possible 5. subclass AcDbRotatedDimension, which has no content.
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion === DXF12) {
      this.dxf.exportDxfAttribs(tagwriter, [
        "geometry",
        "dimstyle",
        "defpoint",
        "text_midpoint",
        "insert",
        "dimtype",
        "text",
        "defpoint2",
        "defpoint3",
        "defpoint4",
        "defpoint5",
        "leader_length",
        "angle",
        "horizontal_direction",
        "oblique_angle",
        "text_rotation",
      ]);
      return;
    }

    // else DXF2000+
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_dimension.name);
    const dim_type = this.dimtype;
    this.dxf.exportDxfAttribs(tagwriter, [
      "version",
      "geometry",
      "dimstyle",
      "defpoint",
      "text_midpoint",
      "insert",
      "dimtype",
      "attachment_point",
      "line_spacing_style",
      "line_spacing_factor",
      "actual_measurement",
      "unknown1",
      "flip_arrow_1",
      "flip_arrow_2",
      "text",
      "oblique_angle",
      "text_rotation",
      "horizontal_direction",
      "extrusion",
    ]);
    // Processing by dimtype works only for the original DIMENSION entity. Until
    // DXF R2018 dimtype 5 was shared between ARC_DIMENSION and angular &
    // angular3p DIMENSION, which have different subclass structures!
    if (this.dxftype() !== "DIMENSION") {
      return;
    }

    if (dim_type === 0) {
      // linear
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbAlignedDimension");
      this.dxf.exportDxfAttribs(tagwriter, ["defpoint2", "defpoint3", "angle"]);
      // empty but required subclass
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbRotatedDimension");
    } else if (dim_type === 1) {
      // aligned
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbAlignedDimension");
      this.dxf.exportDxfAttribs(tagwriter, ["defpoint2", "defpoint3", "angle"]);
    } else if (dim_type === 2) {
      // angular & angular3p
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDb2LineAngularDimension");
      this.dxf.exportDxfAttribs(tagwriter, [
        "defpoint2",
        "defpoint3",
        "defpoint4",
        "defpoint5",
      ]);
    } else if (dim_type === 3) {
      // diameter
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbDiametricDimension");
      this.dxf.exportDxfAttribs(tagwriter, ["defpoint4", "leader_length"]);
    } else if (dim_type === 4) {
      // radius
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbRadialDimension");
      this.dxf.exportDxfAttribs(tagwriter, ["defpoint4", "leader_length"]);
    } else if (dim_type === 5) {
      // angular & angular3p
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDb3PointAngularDimension");
      this.dxf.exportDxfAttribs(tagwriter, [
        "defpoint2",
        "defpoint3",
        "defpoint4",
        "defpoint5",
      ]);
    } else if (dim_type === 6) {
      // ordinate
      tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbOrdinateDimension");
      this.dxf.exportDxfAttribs(tagwriter, ["defpoint2", "defpoint3"]);
    }
  }

  override registerResources(registry: DimRegistryLike): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    super.registerResources(registry);
    registry.addDimStyle(this.dxf.dimstyle as string);
    const geometry = this.dxf.geometry as string;
    if ((this.doc as unknown as DimensionDoc).block_records.has_entry(geometry)) {
      registry.addBlockName(geometry);
    }

    if (!this.hasXdataList("ACAD", "DSTYLE")) {
      return;
    }

    if ((this.doc as unknown as DimensionDoc).dxfversion > DXF12) {
      // overridden resources are referenced by handle
      register_override_handles(this, registry);
    } else {
      // overridden resources are referenced by name
      this.override().register_resources_r12(registry);
    }
  }

  override mapResources(clone: this, mapping: DimResourceMapperLike): void {
    super.mapResources(clone, mapping);
    const cloneDim = clone as unknown as Dimension;
    cloneDim.dxf.dimstyle = mapping.getDimStyle(this.dxf.dimstyle as string);
    cloneDim.dxf.geometry = mapping.getBlockName(this.dxf.geometry as string);

    // DXF R2000+ references overridden resources by group code 1005 handles in
    // the XDATA section, which are automatically mapped by the parent class
    // DXFEntity!
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    if ((this.doc as unknown as DimensionDoc).dxfversion > DXF12) {
      return;
    }
    const self_override = this.override();
    if (self_override.dimstyle_attribs.size === 0) {
      return; // has no overrides
    }
    self_override.map_resources_r12(cloneDim, mapping);
  }

  /** `dxf.dimtype` without binary flags (32, 62, 128). */
  get dimtype(): number {
    // undocumented ARC_DIMENSION = 8 (DXF R2018)
    return (this.dxf.dimtype as number) & 15;
  }

  /**
   * Returns `true` if the DIMENSION entity is a dimensional constraint object.
   *
   * Special DIMENSION - Dimensional constraints: layer name is
   * "*ADSK_CONSTRAINTS", missing group code 2 - geometry block name.
   */
  get is_dimensional_constraint(): boolean {
    const dxf = this.dxf;
    return dxf.layer === ADSK_CONSTRAINTS && !dxf.hasattr("geometry");
  }

  /**
   * Returns the BlockLayout of the associated anonymous dimension block, which
   * contains the entities that make up the dimension picture. Returns `null` if
   * the block name is not set or the BLOCK itself does not exist.
   */
  get_geometry_block(): unknown {
    const block_name = this.dxf.get("geometry", "*") as string;
    return (this.doc as unknown as DimensionDoc).blocks.get(block_name);
  }

  /**
   * Returns the actual dimension measurement in WCS units, no scaling applied
   * for linear dimensions. Returns angle in degrees for angular dimensions.
   * Returns vector from origin to feature location for ordinate dimensions.
   */
  get_measurement(): number | Vec3 {
    const tool = MEASUREMENT_TOOLS.get(this.dimtype);
    if (tool) {
      return tool(this);
    } else {
      throw new TypeError(`Unknown DIMENSION type ${this.dimtype}.`);
    }
  }

  /** Returns the `DimStyleOverride` object. */
  override(): DimStyleOverride {
    return new DimStyleOverride(this);
  }

  /**
   * Renders the graphical representation of the DIMENSION entity as DXF
   * primitives (TEXT, LINE, ARC, ...) into an anonymous content BLOCK.
   */
  render(): void {
    if (this.isVirtual) {
      throw new DXFTypeError("can not render virtual entity");
    }
    // Do not delete existing anonymous block, it is maybe referenced by a
    // dimension entity in another block reference! Dimensions in block
    // references share the same geometry block!
    this.override().render();
  }

  /**
   * Transform the DIMENSION entity by transformation matrix `m` inplace.
   * Raises `NonUniformScalingError` for non uniform scaling.
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const ocs = new OCSTransform(this.dxf.extrusion as Vec3, m);

    const transform_if_exist = (name: string, func: (v: never) => unknown): void => {
      if (dxf.hasattr(name)) {
        dxf.set(name, func(dxf.get(name) as never));
      }
    };

    for (const vertex_name of ["text_midpoint", "defpoint5", "insert"]) {
      transform_if_exist(vertex_name, (v) => ocs.transformVertex(v));
    }

    for (const angle_name of ["text_rotation", "horizontal_direction", "angle"]) {
      transform_if_exist(angle_name, (v) => ocs.transformDegAngle(v));
    }

    for (const vertex_name of ["defpoint", "defpoint2", "defpoint3", "defpoint4"]) {
      transform_if_exist(vertex_name, (v) => m.transform(v));
    }

    dxf.extrusion = ocs.newExtrusion;

    // ignore cloned geometry, this would transform the block content multiple
    // times:
    if (!dxf.hasattr("insert")) {
      this._transform_block_content(m);
    }
    this.postTransform(m);
    return this;
  }

  _block_content(): Iterable<DXFGraphic> {
    let content: Iterable<DXFGraphic> | null | undefined;
    if (this.virtual_block_content || this.isVirtual) {
      content = this.virtual_block_content as unknown as Iterable<DXFGraphic> | null;
    } else {
      content = this.get_geometry_block() as unknown as Iterable<DXFGraphic> | null;
    }
    return content || [];
  }

  _transform_block_content(m: Matrix44): void {
    for (const entity of this._block_content()) {
      try {
        (entity as unknown as { transform(m: Matrix44): void }).transform(m);
      } catch (e) {
        if (e instanceof NonUniformScalingError) {
          // ignore transformation errors
        } else if (e instanceof Error && /not implemented|PORT:/i.test(e.message)) {
          // PORT: Python catches NotImplementedError as well.
        } else {
          throw e;
        }
      }
    }
  }

  /**
   * Yields the graphical representation of the anonymous content BLOCK as
   * virtual DXF primitives (LINE, ARC, TEXT, ...).
   *
   * PORT: upstream `virtual_entities()` + the `__virtual_entities__` protocol
   * impl are collapsed here; the TS explode/disassemble machinery dispatches to
   * `virtualEntities()`.
   */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    const ocs = this.ocs();
    const dim_elevation = (this.dxf.text_midpoint as Vec3).z;

    const ocs_to_wcs = (e: DXFGraphic, elevation: number): void => {
      // - OCS entities have to get the extrusion vector and the elevation of the
      //   DIMENSION entity
      // - WCS entities have to be transformed to the WCS
      const dxftype = e.dxftype();
      const dxf = e.dxf;
      if (dxftype === "LINE") {
        dxf.start = ocs.toWcs((dxf.start as Vec3).replace(undefined, undefined, elevation));
        dxf.end = ocs.toWcs((dxf.end as Vec3).replace(undefined, undefined, elevation));
      } else if (dxftype === "MTEXT") {
        (e as unknown as { convertRotationToTextDirection(): void }).convertRotationToTextDirection();
        dxf.extrusion = ocs.uz;
        dxf.text_direction = ocs.toWcs(dxf.text_direction as Vec3);
        dxf.insert = ocs.toWcs((dxf.insert as Vec3).replace(undefined, undefined, elevation));
      } else if (dxftype === "POINT") {
        dxf.location = ocs.toWcs((dxf.location as Vec3).replace(undefined, undefined, elevation));
      } else {
        // OCS entities
        dxf.extrusion = ocs.uz;
        // set elevation:
        if (dxf.hasattr("insert")) {
          // INSERT, TEXT
          dxf.insert = (dxf.insert as Vec3).replace(undefined, undefined, elevation);
        } else if (dxf.hasattr("center")) {
          // ARC, CIRCLE
          dxf.center = (dxf.center as Vec3).replace(undefined, undefined, elevation);
        } else if (dxftype === "SOLID") {
          // AutoCAD uses the SOLID entity to render the "solid fill" arrow
          // directly without using a block reference as usual. >:(
          for (const vtx_name of VERTEXNAMES) {
            const point = (dxf.get(vtx_name, NULLVEC) as Vec3).replace(
              undefined,
              undefined,
              elevation,
            );
            dxf.set(vtx_name, point);
          }
        }
      }
    };

    let m: Matrix44 | null = null;
    let insert = this.dxf.get("insert", null) as Vec3 | null;
    if (insert) {
      insert = new Vec3(ocs.toWcs(insert));
      m = Matrix44.translate(insert.x, insert.y, insert.z);
    }

    for (const entity of this._block_content()) {
      let copy: DXFGraphic;
      try {
        copy = entity.copy(default_copy);
      } catch (e) {
        if (e instanceof CopyNotSupported) {
          continue;
        }
        throw e;
      }

      if (ocs.transform) {
        // All block content entities are located in the OCS defined by the
        // DIMENSION entity, even the WCS entities LINE, MTEXT and POINT:
        ocs_to_wcs(copy, dim_elevation);
      }

      if (m !== null) {
        (copy as unknown as { transform(m: Matrix44): void }).transform(m);
      }
      yield copy;
    }
  }

  /**
   * Explodes the graphical representation of the DIMENSION entity as DXF
   * primitives (LINE, ARC, TEXT, ...) into the target layout.
   */
  explode(target_layout: unknown = null): EntityQuery {
    return explodeEntity(this as unknown as DXFGraphic, (target_layout as never) ?? null);
  }

  override destroy(): void {
    // Let virtual content just go out of scope:
    this.virtual_block_content = null;
    super.destroy();
  }

  /** Support for "ReferencedBlocks" protocol. */
  __referenced_blocks__(): Iterable<string> {
    if (this.doc) {
      const block_name = this.dxf.get("geometry", null) as string | null;
      if (block_name) {
        const block = (this.doc as unknown as DimensionDoc).blocks.get(block_name);
        if (block != null) {
          return [block.blockRecordHandle as string];
        }
      }
    }
    return [];
  }

  override audit(auditor: Auditor): void {
    super.audit(auditor);
    const doc = auditor.doc as unknown as DimensionDoc;
    const dxf = this.dxf;

    if (
      !this.is_dimensional_constraint &&
      !doc.blocks.has(dxf.get("geometry", "*") as string)
    ) {
      auditor.fixedError(
        AuditError.UNDEFINED_BLOCK,
        `Removed ${this.toString()} without valid geometry block.`,
      );
      auditor.trash(this);
      return;
    }

    const dimstyle = dxf.get("dimstyle", "Standard") as string;
    if (!doc.dimstyles.hasEntry(dimstyle)) {
      auditor.fixedError(
        AuditError.INVALID_DIMSTYLE,
        `Replaced invalid DIMSTYLE '${dimstyle}' by 'Standard'.`,
      );
      dxf.discard("dimstyle");
    }
    // AutoCAD ignores invalid data in the XDATA section, no need to check or
    // repair. Ezdxf also ignores invalid XDATA overrides.
  }
}

export function register_override_handles(entity: Dimension, registry: DimRegistryLike): void {
  const override_tags = entity.getXdataList("ACAD", "DSTYLE");
  for (const tag of override_tags) {
    if (tag.code === 1005) {
      registry.addHandle(tag.value as string);
    }
  }
}

// ---------------------------------------------------------------------------
// ArcDimension
// ---------------------------------------------------------------------------
export const acdb_arc_dimension: DefSubclass = new DefSubclass("AcDbArcDimension", {
  // start point of the 1st extension line:
  defpoint2: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
  // start point of the 2nd extension line:
  defpoint3: new DXFAttr(14, { xtype: XType.point3d, default: NULLVEC }),
  // center of arc:
  defpoint4: new DXFAttr(15, { xtype: XType.point3d, default: NULLVEC }),
  start_angle: new DXFAttr(40), // radians, unknown meaning
  end_angle: new DXFAttr(41), // radians, unknown meaning
  is_partial: new DXFAttr(70, { validator: isIntegerBool as ValidatorFn }),
  has_leader: new DXFAttr(71, { validator: isIntegerBool as ValidatorFn }),
  leader_point1: new DXFAttr(16, { xtype: XType.point3d, default: NULLVEC }),
  leader_point2: new DXFAttr(17, { xtype: XType.point3d, default: NULLVEC }),
});
const acdb_arc_dimension_group_codes = groupCodeMapping(acdb_arc_dimension);

export class ArcDimension extends Dimension {
  // dimtype is 5 for DXF version <= R2013
  // dimtype is 8 for DXF version >= R2018
  static override DXFTYPE = "ARC_DIMENSION";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_dimension,
    acdb_arc_dimension,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // Skip Dimension loader:
    const dxf = DXFGraphic.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_dimension_group_codes, 2, { recover: true });
      processor.fastLoadDxfattribs(dxf, acdb_arc_dimension_group_codes, 3, { recover: true });
    }
    return dxf;
  }

  versioned_dimtype(dxfversion: string): number {
    if (dxfversion > DXF2013) {
      return ((this.dxf.dimtype as number) & 0xfff0) | 8;
    } else {
      return ((this.dxf.dimtype as number) & 0xfff0) | 5;
    }
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    const dimtype = this.dxf.dimtype; // preserve original dimtype
    this.dxf.dimtype = this.versioned_dimtype(tagwriter.dxfversion);
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbArcDimension");
    this.dxf.exportDxfAttribs(tagwriter, [
      "defpoint2",
      "defpoint3",
      "defpoint4",
      "start_angle",
      "end_angle",
      "is_partial",
      "has_leader",
      "leader_point1",
      "leader_point2",
    ]);
    this.dxf.dimtype = dimtype; // restore original dimtype
  }

  /**
   * Transform the ARC_DIMENSION entity by transformation matrix `m` inplace.
   * Raises `NonUniformScalingError` for non uniform scaling.
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    super.transform(m);
    const transform_if_exist = (name: string, func: (v: never) => unknown): void => {
      if (dxf.hasattr(name)) {
        dxf.set(name, func(dxf.get(name) as never));
      }
    };
    for (const vertex_name of ["leader_point1", "leader_point2"]) {
      transform_if_exist(vertex_name, (v) => m.transform(v));
    }
    return this;
  }
}

// ---------------------------------------------------------------------------
// RadialDimensionLarge
// Undocumented DXF entity - OpenDesignAlliance DWG Specification: chapter
// 20.4.30
// ---------------------------------------------------------------------------
export const acdb_radial_dimension_large: DefSubclass = new DefSubclass(
  "AcDbRadialDimensionLarge",
  {
    // center_point = def_point from subclass AcDbDimension
    chord_point: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
    override_center: new DXFAttr(14, { xtype: XType.point3d, default: NULLVEC }),
    jog_point: new DXFAttr(15, { xtype: XType.point3d, default: NULLVEC }),
    unknown2: new DXFAttr(40),
  },
);
const acdb_radial_dimension_large_group_codes = groupCodeMapping(acdb_radial_dimension_large);

export class RadialDimensionLarge extends Dimension {
  static override DXFTYPE = "LARGE_RADIAL_DIMENSION";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_dimension,
    acdb_radial_dimension_large,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2004;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // Skip Dimension loader:
    const dxf = DXFGraphic.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_dimension_group_codes, 2, { recover: true });
      processor.fastLoadDxfattribs(dxf, acdb_radial_dimension_large_group_codes, 3, {
        recover: true,
      });
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbRadialDimensionLarge");
    this.dxf.exportDxfAttribs(tagwriter, [
      "chord_point",
      "override_center",
      "jog_point",
      "unknown2",
    ]);
  }

  /**
   * Transform the LARGE_RADIAL_DIMENSION entity by transformation matrix `m`
   * inplace. Raises `NonUniformScalingError` for non uniform scaling.
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    super.transform(m);
    const transform_if_exist = (name: string, func: (v: never) => unknown): void => {
      if (dxf.hasattr(name)) {
        dxf.set(name, func(dxf.get(name) as never));
      }
    };
    // todo: are these WCS points?
    // PORT: upstream lists "Jog_point" (capital J) here, a typo that never
    // matches the "jog_point" attribute — replicated faithfully so the same
    // vertex stays untransformed.
    for (const vertex_name of ["chord_point", "override_center", "Jog_point"]) {
      transform_if_exist(vertex_name, (v) => m.transform(v));
    }
    return this;
  }
}

// ---------------------------------------------------------------------------
// DIMASSOC subclass definition (todo: DIMASSOC entity is not implemented
// upstream; kept for parity/reference).
// ---------------------------------------------------------------------------
export const acdb_dim_assoc: DefSubclass = new DefSubclass("AcDbDimAssoc", {
  // Handle of dimension object:
  dimension: new DXFAttr(330),
  // Associativity flag (bit-coded):
  point_flag: new DXFAttr(90),
  trans_space: new DXFAttr(70, {
    validator: isIntegerBool as ValidatorFn,
    fixer: fixIntegerBool as FixerFn,
  }),
  // Rotated Dimension type (parallel, perpendicular):
  rotated_dim_type: new DXFAttr(71),
  // Object Osnap type: 0..13
  osnap_type: new DXFAttr(72, {
    validator: isInIntegerRange(0, 14) as ValidatorFn,
    fixer: (fitIntoIntegerRange(0, 14) as unknown) as FixerFn,
  }),
  // ID of main object (geometry):
  object_id: new DXFAttr(331),
  // Subtype of main object (edge, face):
  object_subtype: new DXFAttr(73),
  // GsMarker of main object (index):
  object_gs_marker: new DXFAttr(91),
  // Handle (string) of Xref object:
  object_xref_id: new DXFAttr(301),
  // Geometry parameter for Near Osnap:
  near_param: new DXFAttr(40),
  // Osnap point in WCS:
  osnap_point: new DXFAttr(10, { xtype: XType.point3d }),
  // ID of intersection object (geometry):
  intersect_id: new DXFAttr(332),
  // Subtype of intersection object (edge/face):
  intersect_subtype: new DXFAttr(74),
  // GsMarker of intersection object (index):
  intersect_gs_marker: new DXFAttr(92),
  // Handle (string) of intersection Xref object:
  intersect_xref_id: new DXFAttr(302),
  // hasLastPointRef flag (true/false):
  has_last_point_ref: new DXFAttr(75, {
    validator: isIntegerBool as ValidatorFn,
    fixer: fixIntegerBool as FixerFn,
  }),
});

// ---------------------------------------------------------------------------
// Measurement tools
// ---------------------------------------------------------------------------
function measure_linear_distance(dim: Dimension): number {
  const dxf = dim.dxf;
  return linear_measurement(
    dxf.defpoint2 as Vec3,
    dxf.defpoint3 as Vec3,
    radians(dxf.get("angle", 0) as number),
    dim.ocs(),
  );
}

function measure_diameter_or_radius(dim: Dimension): number {
  const p1 = new Vec3(dim.dxf.defpoint as Vec3);
  const p2 = new Vec3(dim.dxf.defpoint4 as Vec3);
  return p2.sub(p1).magnitude;
}

function measure_angle_between_two_lines(dim: Dimension): number {
  const dxf = dim.dxf;
  const p1 = new Vec3(dxf.defpoint2 as Vec3); // 1. point of 1. extension line
  const p2 = new Vec3(dxf.defpoint3 as Vec3); // 2. point of 1. extension line
  const p3 = new Vec3(dxf.defpoint4 as Vec3); // 1. point of 2. extension line
  const p4 = new Vec3(dxf.defpoint as Vec3); // 2. point of 2. extension line
  const dir1 = p2.sub(p1); // direction of 1. extension line
  const dir2 = p4.sub(p3); // direction of 2. extension line
  return angle_between(dir1, dir2);
}

function measure_angle_between_three_points(dim: Dimension): number {
  const dxf = dim.dxf;
  const p1 = new Vec3(dxf.defpoint4 as Vec3); // center
  const p2 = new Vec3(dxf.defpoint2 as Vec3); // 1. extension line
  const p3 = new Vec3(dxf.defpoint3 as Vec3); // 2. extension line
  const dir1 = p2.sub(p1); // direction of 1. extension line
  const dir2 = p3.sub(p1); // direction of 2. extension line
  return angle_between(dir1, dir2);
}

function get_feature_location(dim: Dimension): Vec3 {
  const origin = new Vec3(dim.dxf.defpoint as Vec3);
  const feature_location = new Vec3(dim.dxf.defpoint2 as Vec3);
  return feature_location.sub(origin);
}

function angle_between(v1: Vec3, v2: Vec3): number {
  const angle = v2.angleDeg - v1.angleDeg;
  return angle < 0 ? angle + 360 : angle;
}

/**
 * Returns distance from `p1` to `p2` projected onto the ray defined by `angle`
 * (in radians in the xy-plane).
 */
export function linear_measurement(
  p1: Vec3,
  p2: Vec3,
  angle = 0,
  ocs: OCS | null = null,
): number {
  let measurement_direction: Vec3;
  if (ocs !== null && !ocs.uz.isEqual([0, 0, 1])) {
    p1 = ocs.toWcs(p1);
    p2 = ocs.toWcs(p2);
    // angle in OCS xy-plane
    const ocs_direction = Vec3.fromAngle(angle);
    measurement_direction = ocs.toWcs(ocs_direction);
  } else {
    // angle in WCS xy-plane
    measurement_direction = Vec3.fromAngle(angle);
  }

  const t1 = measurement_direction.project(p1);
  const t2 = measurement_direction.project(p2);
  return t2.sub(t1).magnitude;
}

// TODO: add ARC_DIMENSION dimtype=8 support
const MEASUREMENT_TOOLS = new Map<number, (dim: Dimension) => number | Vec3>([
  [DIM_LINEAR, measure_linear_distance],
  [DIM_ALIGNED, measure_linear_distance],
  [DIM_ANGULAR, measure_angle_between_two_lines],
  [DIM_DIAMETER, measure_diameter_or_radius],
  [DIM_RADIUS, measure_diameter_or_radius],
  [DIM_ANGULAR_3P, measure_angle_between_three_points],
  [DIM_ORDINATE, get_feature_location],
]);

// ---------------------------------------------------------------------------
// Apply the OverrideMixin to Dimension and register entities.
// ---------------------------------------------------------------------------
applyMixins(Dimension, [OverrideMixin]);

factory.registerEntity(Dimension as unknown as typeof DXFEntity);
factory.registerEntity(ArcDimension as unknown as typeof DXFEntity);
factory.registerEntity(RadialDimensionLarge as unknown as typeof DXFEntity);

// PORT: standard TS mixin helper (TypeScript handbook), skips the `constructor`
// slot so it does not clobber the target's own constructor.
function applyMixins(derivedCtor: Function, constructors: Function[]): void {
  constructors.forEach((baseCtor) => {
    Object.getOwnPropertyNames(baseCtor.prototype).forEach((name) => {
      if (name === "constructor") {
        return;
      }
      Object.defineProperty(
        derivedCtor.prototype,
        name,
        Object.getOwnPropertyDescriptor(baseCtor.prototype, name) ?? Object.create(null),
      );
    });
  });
}
