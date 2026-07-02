//  Copyright (c) 2021-2022, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/entities/mpolygon.py — the DXF MPOLYGON entity (a `DXFPolygon`).
// The MPOLYGON is not a core DXF entity, and requires a CLASS definition.

import {
  SUBCLASS_MARKER,
  DXF2000,
  DXF2004,
  BYLAYER,
  HATCH_STYLE_NESTED,
  HATCH_TYPE_PREDEFINED,
} from "../lldxf/const.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import {
  isNotNullVector,
  isIntegerBool,
  isInIntegerRange,
  isNotZero,
  isGreaterOrEqualZero,
  isValidAciColor,
} from "../lldxf/validator.js";
import { NULLVEC, Z_AXIS } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { RGB } from "../colors.js";
import { base_class } from "./dxfentity.js";
import type { DXFEntity } from "./dxfentity.js";
import { acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
import { DXFPolygon } from "./polygon.js";
import { Gradient, GradientType } from "./gradient.js";

// PORT: `logging.getLogger("ezdxf")` — no ported test observes log output.
const logger = { warning(_msg: string): void {} };

export const acdb_mpolygon: DefSubclass = new DefSubclass("AcDbMPolygon", {
  // MPolygon: version
  version: new DXFAttr(70, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // x- and y-axis always equal 0, z-axis represents the elevation:
  elevation: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch pattern name:
  pattern_name: new DXFAttr(2, { default: "" }),
  // Solid fill color as ACI
  fill_color: new DXFAttr(63, {
    default: BYLAYER,
    optional: true,
    validator: isValidAciColor as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // MPolygon: Solid-fill flag: 0 = lacks solid fill, 1 = has solid fill
  solid_fill: new DXFAttr(71, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch style tag is not supported for MPOLYGON!? BricsCAD supports this tag!
  hatch_style: new DXFAttr(75, {
    default: HATCH_STYLE_NESTED,
    validator: isInIntegerRange(0, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
    optional: true,
  }),
  // Hatch pattern type ... see HATCH
  pattern_type: new DXFAttr(76, {
    default: HATCH_TYPE_PREDEFINED,
    validator: isInIntegerRange(0, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch pattern angle (pattern fill only) in degrees:
  pattern_angle: new DXFAttr(52, { default: 0 }),
  // Hatch pattern scale or spacing (pattern fill only):
  pattern_scale: new DXFAttr(41, {
    default: 1,
    validator: isNotZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // MPolygon: Boundary annotation flag: 0 = not annotated, 1 = annotated
  annotated_boundary: new DXFAttr(73, {
    default: 0,
    optional: true,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch pattern double flag (pattern fill only) .. see HATCH
  pattern_double: new DXFAttr(77, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // see ... HATCH
  pixel_size: new DXFAttr(47, { optional: true }),
  n_seed_points: new DXFAttr(98, {
    default: 0,
    validator: isGreaterOrEqualZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // MPolygon: offset vector in OCS ???
  offset_vector: new DXFAttr(11, { xtype: XType.point2d, default: [0, 0] }),
  // MPolygon: number of degenerate boundary paths (loops):
  degenerated_loops: new DXFAttr(99, { default: 0 }),
});

const acdb_mpolygon_group_code = groupCodeMapping(acdb_mpolygon);

/** DXF MPOLYGON entity. */
export class MPolygon extends DXFPolygon {
  static override DXFTYPE = "MPOLYGON";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_mpolygon,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
  static override LOAD_GROUP_CODES = acdb_mpolygon_group_code;

  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    if (this.paths.hasEdgePaths) {
      logger.warning("MPOLYGON including edge paths are not exported by ezdxf!");
      return false;
    }
    return true;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mpolygon.name as string);
    const dxf = this.dxf;
    dxf.exportDxfAttribs(tagwriter, [
      // tag order is important!
      "version",
      "elevation",
      "extrusion",
      "pattern_name",
      "solid_fill",
    ]);
    this.paths.exportDxf(tagwriter, this.dxftype());
    // hatch_style not supported?
    dxf.exportDxfAttribs(tagwriter, [
      // "hatch_style",  // not supported by MPolygon ???
      "pattern_type",
    ]);
    if (dxf.solid_fill === 0) {
      // export pattern
      dxf.exportDxfAttribs(tagwriter, [
        "pattern_angle",
        "pattern_scale",
        "pattern_double",
      ]);
    }

    dxf.exportDxfAttribs(tagwriter, ["annotated_boundary", "pixel_size"]);
    if (dxf.solid_fill === 0) {
      // export pattern
      if (this.pattern) {
        this.pattern.exportDxf(tagwriter, true);
      } else {
        // required pattern length tag!
        tagwriter.writeTag2(78, 0);
      }
    }
    if (tagwriter.dxfversion > DXF2000) {
      dxf.exportDxfAttribs(tagwriter, "fill_color");
    }
    dxf.exportDxfAttribs(tagwriter, "offset_vector");
    this.exportDegeneratedLoops(tagwriter);
    this.exportGradient(tagwriter);
  }

  exportDegeneratedLoops(tagwriter: AbstractTagWriter): void {
    this.dxf.exportDxfAttribs(tagwriter, "degenerated_loops");
  }

  exportGradient(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion < DXF2004) {
      return;
    }
    if (this.gradient === undefined) {
      this.gradient = new Gradient(0, 0, 0 as GradientType);
    }
    this.gradient.exportDxf(tagwriter);
  }

  /**
   * Set {@link MPolygon} to solid fill mode and removes all gradient and
   * pattern fill related data.
   */
  setSolidFill(color = 7, _style = 1, rgb: RGB | null = null): void {
    // remove existing gradient and pattern fill
    this.gradient = undefined;
    this.pattern = undefined;
    this.dxf.solid_fill = 1;

    // if a gradient is present, the solid fill_color is ignored
    this.dxf.fill_color = color;
    this.dxf.pattern_name = "SOLID";
    this.dxf.pattern_type = HATCH_TYPE_PREDEFINED;
    if (rgb !== null) {
      this.setSolidRgbGradient(rgb);
    }
  }

  /**
   * Set solid fill color as gradient of a single RGB color. This disables
   * pattern fill! (internal API)
   */
  setSolidRgbGradient(rgb: RGB): void {
    this.gradient = new Gradient(1, 2, GradientType.LINEAR);
    this.gradient.color1 = rgb;
    this.gradient.color2 = rgb;
  }
}

// PORT: `@register_entity` — mirrors the decorator side effect.
factory.registerEntity(MPolygon as unknown as typeof DXFEntity);
