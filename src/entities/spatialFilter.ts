// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/spatial_filter.py — the SPATIAL_FILTER object, which
// stores the clipping boundary of a block reference (INSERT). See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `_boundary_vertices` is a Python tuple of Vec2 → a readonly `Vec2[]` here.
// * `_load_boundary_data`'s `to_matrix` raises Python `IndexError` when there
//   are not enough 40-tags; the ported version reads a fixed 12-slice and the
//   caller (`loadDxfAttribs`) guards the too-short case explicitly (see below).
// * The `$XCLIPFRAME` header note in the upstream docstring is informational.

import { isNotNullVector, isIntegerBool } from "../lldxf/validator.js";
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
  DXF2000,
  SUBCLASS_MARKER,
  DXFValueError,
} from "../lldxf/const.js";
import type { Tags } from "../lldxf/tags.js";
import {
  Vec2,
  Matrix44,
  Z_AXIS,
  NULLVEC,
  type UVec,
} from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
  warning(_msg: string): void {},
};

const AcDbFilter = "AcDbFilter";
const AcDbSpatialFilter = "AcDbSpatialFilter";

export const acdb_filter: DefSubclass = new DefSubclass(AcDbFilter, {});
export const acdb_spatial_filter: DefSubclass = new DefSubclass(AcDbSpatialFilter, {
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  origin: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
  is_clipping_enabled: new DXFAttr(71, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  has_front_clipping_plane: new DXFAttr(72, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  front_clipping_plane_distance: new DXFAttr(40, { default: 0.0 }),
  has_back_clipping_plane: new DXFAttr(73, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  back_clipping_plane_distance: new DXFAttr(41, { default: 0.0 }),
});
export const acdb_spatial_filter_group_codes = groupCodeMapping(acdb_spatial_filter);

/** DXF SPATIAL_FILTER object. */
export class SpatialFilter extends DXFObject {
  static override DXFTYPE = "SPATIAL_FILTER";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_filter,
    acdb_spatial_filter,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  // clipping path vertices in OCS coordinates
  private _boundaryVertices: readonly Vec2[] = [];

  // This matrix is the inverse of the original block reference (insert entity)
  // transformation.  The original block reference transformation is the one that
  // is applied to all entities in the block when the block reference is regenerated.
  private _inverseInsertMatrix = new Matrix44();

  // This matrix transforms points into the coordinate system of the clip boundary.
  private _transformMatrix = new Matrix44();

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // immutable data
    entity._boundaryVertices = this._boundaryVertices;
    entity._inverseInsertMatrix = this._inverseInsertMatrix;
    entity._transformMatrix = this._transformMatrix;
  }

  /** Returns the clipping path vertices in OCS coordinates. */
  get boundaryVertices(): readonly Vec2[] {
    return this._boundaryVertices;
  }

  /** Set the clipping path vertices in OCS coordinates. */
  setBoundaryVertices(vertices: Iterable<UVec>): void {
    this._boundaryVertices = Array.from(vertices, (v) => new Vec2(v));
    if (this._boundaryVertices.length < 2) {
      throw new DXFValueError("2 or more vertices required");
    }
  }

  /**
   * Returns the inverse insert matrix.
   *
   * This matrix is the inverse of the original block reference (insert entity)
   * transformation.
   */
  get inverseInsertMatrix(): Matrix44 {
    return this._inverseInsertMatrix.copy();
  }

  setInverseInsertMatrix(m: Matrix44): void {
    this._inverseInsertMatrix = m.copy();
  }

  /**
   * Returns the transform matrix.
   *
   * This matrix transforms points into the coordinate system of the clip
   * boundary.
   */
  get transformMatrix(): Matrix44 {
    return this._transformMatrix.copy();
  }

  setTransformMatrix(m: Matrix44): void {
    this._transformMatrix = m.copy();
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.findSubclass(AcDbSpatialFilter);
      if (tags) {
        try {
          this._loadBoundaryData(tags);
        } catch (e) {
          if (e instanceof RangeError) {
            logger.warning(
              `Not enough matrix values in SPATIAL_FILTER(#${processor.handle})`,
            );
          } else {
            throw e;
          }
        }
        processor.fastLoadDxfattribs(dxf, acdb_spatial_filter_group_codes, tags);
      } else {
        logger.warning(
          `Required subclass 'AcDbSpatialFilter' in object ` +
            `SPATIAL_FILTER(#${processor.handle}) not present`,
        );
      }
    }
    return dxf;
  }

  private _loadBoundaryData(tags: Tags): void {
    // raises RangeError (Python IndexError) if not enough matrix values exist
    const toMatrix = (v: number[]): Matrix44 => {
      for (let i = 0; i < 12; i++) {
        if (v[i] === undefined) {
          throw new RangeError("not enough matrix values");
        }
      }
      // prettier-ignore
      return new Matrix44([
        v[0]!, v[4]!, v[8]!, 0.0,
        v[1]!, v[5]!, v[9]!, 0.0,
        v[2]!, v[6]!, v[10]!, 0.0,
        v[3]!, v[7]!, v[11]!, 1.0,
      ]);
    };

    this._boundaryVertices = tags
      .findAll(10)
      .map((tag) => new Vec2(tag.value as UVec));
    const matrixValues = tags.findAll(40).map((tag) => Number(tag.value));
    // use only last 24 values
    const tail = matrixValues.slice(-24);
    this._inverseInsertMatrix = toMatrix(tail.slice(0, 12));
    this._transformMatrix = toMatrix(tail.slice(12));
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    const writeMatrix = (m: Matrix44): void => {
      for (let index = 0; index < 3; index++) {
        for (const value of m.getCol(index)) {
          tagwriter.writeTag2(40, value);
        }
      }
    };

    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, AcDbFilter);
    tagwriter.writeTag2(SUBCLASS_MARKER, AcDbSpatialFilter);
    tagwriter.writeTag2(70, this._boundaryVertices.length);
    for (const vertex of this._boundaryVertices) {
      tagwriter.writeVertex(10, vertex);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "extrusion",
      "origin",
      "is_clipping_enabled",
    ]);
    const hasFrontClipping = this.dxf.has_front_clipping_plane as number;
    tagwriter.writeTag2(72, hasFrontClipping);
    if (hasFrontClipping) {
      // AutoCAD does not accept tag 40, if front clipping is disabled
      tagwriter.writeTag2(40, this.dxf.front_clipping_plane_distance);
    }
    const hasBackClipping = this.dxf.has_back_clipping_plane as number;
    tagwriter.writeTag2(73, hasBackClipping);
    if (hasBackClipping) {
      // AutoCAD does not accept tag 41, if back clipping is disabled
      tagwriter.writeTag2(41, this.dxf.back_clipping_plane_distance);
    }

    writeMatrix(this._inverseInsertMatrix);
    writeMatrix(this._transformMatrix);
  }
}

// PORT: `@factory.register_entity` — self-register at module load.
factory.registerEntity(SpatialFilter as unknown as typeof DXFEntity);
