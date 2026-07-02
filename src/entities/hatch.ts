// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/hatch.py — the DXF HATCH entity (a `DXFPolygon`).

import {
  SUBCLASS_MARKER,
  DXF2000,
  DXFStructureError,
  DXFValueError,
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
} from "../lldxf/validator.js";
import { NULLVEC, Z_AXIS } from "../math/index.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { RGB } from "../colors.js";
import type { DrawingLike } from "./factory.js";
import * as factory from "./factory.js";
import { base_class } from "./dxfentity.js";
import type { DXFEntity } from "./dxfentity.js";
import { acdb_entity } from "./dxfgfx.js";
import { DXFPolygon } from "./polygon.js";
import type { AbstractBoundaryPath } from "./boundaryPaths.js";

export const acdb_hatch: DefSubclass = new DefSubclass("AcDbHatch", {
  // This subclass can also represent a MPolygon.
  // x- and y-axis always equal 0, z-axis represents the elevation:
  elevation: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch pattern name:
  pattern_name: new DXFAttr(2, { default: "SOLID" }),
  // HATCH: Solid fill flag: 0 = pattern fill, 1 = solid fill
  solid_fill: new DXFAttr(70, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // HATCH: associativity flag: 0 = non-associative, 1 = associative
  associative: new DXFAttr(71, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch style: 0 = odd parity (Normal), 1 = outermost (Outer), 2 = entire (Ignore)
  hatch_style: new DXFAttr(75, {
    default: HATCH_STYLE_NESTED,
    validator: isInIntegerRange(0, 3) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Hatch pattern type: 0 = User-defined, 1 = Predefined, 2 = Custom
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
  // Hatch pattern double flag (pattern fill only): 0 = not double, 1 = double
  pattern_double: new DXFAttr(77, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Pixel size used to determine the density for intersection/ray casting:
  pixel_size: new DXFAttr(47, { optional: true }),
  // Number of seed points
  n_seed_points: new DXFAttr(98, {
    default: 0,
    validator: isGreaterOrEqualZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});

const acdb_hatch_group_code = groupCodeMapping(acdb_hatch);

/** DXF HATCH entity. */
export class Hatch extends DXFPolygon {
  static override DXFTYPE = "HATCH";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_hatch,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
  static override LOAD_GROUP_CODES = acdb_hatch_group_code;

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_hatch.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "elevation",
      "extrusion",
      "pattern_name",
      "solid_fill",
      "associative",
    ]);
    this.paths.exportDxf(tagwriter, this.dxftype());
    this.dxf.exportDxfAttribs(tagwriter, ["hatch_style", "pattern_type"]);
    if (this.pattern) {
      this.dxf.exportDxfAttribs(tagwriter, [
        "pattern_angle",
        "pattern_scale",
        "pattern_double",
      ]);
      this.pattern.exportDxf(tagwriter);
    }
    this.dxf.exportDxfAttribs(tagwriter, ["pixel_size"]);
    this.exportSeeds(tagwriter);
    if (this.gradient && tagwriter.dxfversion > DXF2000) {
      this.gradient.exportDxf(tagwriter);
    }
  }

  override loadSeeds(tags: Tags): Tags {
    let startIndex: number;
    try {
      startIndex = tags.tagIndex(98);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return tags;
      }
      throw e;
    }
    const seedData = tags.collectConsecutiveTags(
      new Set([98, 10, 20]),
      startIndex,
    );

    // Remove seed data from tags:
    tags.splice(startIndex, seedData.length + 1);

    // Just process vertices with group code 10
    this.seeds = seedData
      .filter((tag) => tag.code === 10)
      .map((tag) => tag.value as readonly [number, number]);
    return tags;
  }

  exportSeeds(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(98, this.seeds.length);
    for (const seed of this.seeds) {
      tagwriter.writeVertex(10, seed.slice(0, 2));
    }
  }

  /** Remove all dependencies from actual document. (internal API) */
  override removeDependencies(_other?: DrawingLike | null): void {
    if (!this.isAlive) {
      return;
    }
    super.removeDependencies();
    this.removeAssociation();
  }

  /** Remove associated path elements. */
  removeAssociation(): void {
    if (this.dxf.associative) {
      this.dxf.associative = 0;
      for (const path of this.paths) {
        path.source_boundary_objects = [];
      }
    }
  }

  /**
   * Set the solid fill mode and removes all gradient and pattern fill related
   * data.
   */
  setSolidFill(color = 7, style = 1, rgb: RGB | null = null): void {
    // remove existing gradient and pattern fill
    this.gradient = undefined;
    this.pattern = undefined;
    this.dxf.solid_fill = 1;

    // if true color is present, the color attribute is ignored
    this.dxf.color = color;
    this.dxf.hatch_style = style;
    this.dxf.pattern_name = "SOLID";
    this.dxf.pattern_type = HATCH_TYPE_PREDEFINED;
    if (rgb !== null) {
      this.rgb = rgb;
    }
  }

  /**
   * Set association from hatch boundary `path` to DXF geometry `entities`.
   *
   * A HATCH entity can be associative to a base geometry; this association is
   * not maintained nor verified by ezdxf. USE WITH CARE!
   */
  associate(path: AbstractBoundaryPath, entities: Iterable<DXFEntity>): void {
    if (!this.isAlive) {
      throw new DXFStructureError("HATCH entity is destroyed");
    }

    const doc = this.doc;
    const owner = this.dxf.owner;
    const handle = this.dxf.handle;
    if (doc === null || owner === null || handle === null) {
      throw new DXFStructureError(
        "virtual entity can not have associated entities",
      );
    }

    for (const entity of entities) {
      if (!entity.isAlive || entity.isVirtual) {
        throw new DXFStructureError(
          "associated entity is destroyed or a virtual entity",
        );
      }
      if (doc !== entity.doc) {
        throw new DXFStructureError(
          "associated entity is from a different document",
        );
      }
      if (owner !== entity.dxf.owner) {
        throw new DXFStructureError(
          "associated entity is from a different layout",
        );
      }

      path.source_boundary_objects.push(entity.dxf.handle as string);
      entity.appendReactorHandle(handle as string);
    }
    this.dxf.associative = path.source_boundary_objects.length ? 1 : 0;
  }

  /**
   * Set seed points, `points` is an iterable of (x, y)-tuples. All points in
   * OCS (`Hatch.dxf.elevation` is the Z value).
   */
  setSeedPoints(points: Iterable<readonly [number, number]>): void {
    const pointList = [...points];
    if (pointList.length < 1) {
      throw new DXFValueError(
        "Argument points should be an iterable of 2D points and requires at" +
          " least one point.",
      );
    }
    this.seeds = pointList;
    this.dxf.n_seed_points = this.seeds.length;
  }
}

// PORT: `@register_entity` — mirrors the decorator side effect.
factory.registerEntity(Hatch as unknown as typeof DXFEntity);
