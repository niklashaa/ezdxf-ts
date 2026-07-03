// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/circle.py — the `Circle` DXF entity (a subclass of
// `DXFGraphic`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` bypasses `DXFGraphic` (proxy graphic loading is skipped)
//   via `super(DXFGraphic, self).load_dxf_attribs(...)`. TypeScript has no
//   grandparent-super, so this calls `DXFEntity.prototype.loadDxfAttribs` on
//   `this` — the same trick `SeqEnd` uses in dxfgfx.ts.
// * `np.linspace(...)` → the local `linspace` helper (endpoint=True), mirroring
//   the one in src/math/arc.ts.
// * `transform`/`_transform` keep the polymorphic `this` return type instead of
//   upstream's concrete `Circle` so `Arc` (subclass) stays type-compatible; the
//   runtime behavior (returns self) is identical.
// * `to_ellipse`/`to_spline` build the target via `Ellipse.fromArc` /
//   `Spline.fromArc` and add or replace it in the source layout.
// ============================================================================

import { isNotNullVector } from "../lldxf/validator.js";
import {
  Vec3,
  Matrix44,
  NULLVEC,
  Z_AXIS,
  arcSegmentCount,
  OCSTransform,
  NonUniformScalingError,
} from "../math/index.js";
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
import { DXF12, SUBCLASS_MARKER, DXFValueError } from "../lldxf/const.js";
import { DXFEntity, base_class } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  acdb_entity_group_codes,
  elevationToZAxis,
  addEntity,
  replaceEntity,
} from "./dxfgfx.js";
import { Ellipse } from "./ellipse.js";
import type { Spline } from "./spline.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import * as factory from "./factory.js";

export const acdb_circle: DefSubclass = new DefSubclass("AcDbCircle", {
  center: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // AutCAD/BricsCAD: Radius is <= 0 is valid
  radius: new DXFAttr(40, { default: 1 }),
  // Elevation is a legacy feature from R11 and prior, do not use this
  // attribute, store the entity elevation in the z-axis of the vertices.
  // ezdxf does not export the elevation attribute!
  elevation: new DXFAttr(38, { default: 0, optional: true }),
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});

export const acdb_circle_group_codes = groupCodeMapping(acdb_circle);
export const merged_circle_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes,
  acdb_circle_group_codes,
);

/** np.linspace(start, stop, num) with endpoint=True. */
function* linspace(start: number, stop: number, num: number): IterableIterator<number> {
  if (num <= 0) return;
  if (num === 1) {
    yield start;
    return;
  }
  const step = (stop - start) / (num - 1);
  for (let i = 0; i < num - 1; i++) {
    yield start + step * i;
  }
  yield stop;
}

/** DXF CIRCLE entity */
export class Circle extends DXFGraphic {
  static override DXFTYPE = "CIRCLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_circle);
  static MERGED_GROUP_CODES: ReadonlyMap<number, string> = merged_circle_group_codes;

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(
        dxf,
        (this.constructor as typeof Circle).MERGED_GROUP_CODES,
      );
      if (processor.r12) {
        // Transform elevation attribute from R11 to z-axis values:
        elevationToZAxis(dxf, ["center"]);
      }
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_circle.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, ["center", "radius", "thickness", "extrusion"]);
  }

  /**
   * Yields the vertices of the circle of all given `angles` as {@link Vec3}
   * instances in WCS.
   *
   * @param angles iterable of angles in OCS as degrees, angle goes
   *   counter-clockwise around the extrusion vector, and the OCS x-axis defines
   *   0-degree.
   */
  *vertices(angles: Iterable<number>): IterableIterator<Vec3> {
    const ocs = this.ocs();
    const radius: number = Math.abs(this.dxf.radius); // AutoCAD ignores the sign too
    const center = new Vec3(this.dxf.center);
    for (const angle of angles) {
      yield ocs.toWcs(Vec3.fromDegAngle(angle, radius).add(center));
    }
  }

  /**
   * Approximate the circle by vertices in WCS as {@link Vec3} instances. The
   * argument `sagitta` is the maximum distance from the center of an arc segment
   * to the center of its chord. Yields a closed polygon where the start vertex
   * is equal to the end vertex!
   */
  *flattening(sagitta: number): IterableIterator<Vec3> {
    const radius = Math.abs(this.dxf.radius);
    if (radius > 0.0) {
      const count = arcSegmentCount(radius, 2 * Math.PI, sagitta);
      yield* this.vertices(linspace(0.0, 360.0, count + 1));
    }
  }

  /**
   * Transform the CIRCLE entity by transformation matrix `m` inplace. Raises
   * `NonUniformScalingError()` for non-uniform scaling.
   */
  override transform(m: Matrix44): this {
    const circle = this._transform(new OCSTransform(this.dxf.extrusion, m));
    this.postTransform(m);
    return circle;
  }

  _transform(ocs: OCSTransform): this {
    const dxf = this.dxf;
    if (ocs.scaleUniform) {
      dxf.extrusion = ocs.newExtrusion;
      dxf.center = ocs.transformVertex(dxf.center);
      // old_ocs has a uniform scaled xy-plane, direction of radius-vector
      // in the xy-plane is not important, choose x-axis for no reason:
      dxf.radius = ocs.transformLength([dxf.radius, 0, 0]);
      if (dxf.hasattr("thickness")) {
        // thickness vector points in the z-direction of the old_ocs,
        // thickness can be negative
        dxf.thickness = ocs.transformThickness(dxf.thickness);
      }
    } else {
      // Caller has to catch this Exception and convert this
      // CIRCLE/ARC into an ELLIPSE.
      throw new NonUniformScalingError("CIRCLE/ARC does not support non uniform scaling");
    }

    return this;
  }

  /**
   * Optimized CIRCLE/ARC translation about `dx` in x-axis, `dy` in y-axis and
   * `dz` in z-axis, returns `self` (floating interface).
   */
  override translate(dx: number, dy: number, dz: number): this {
    const ocs = this.ocs();
    this.dxf.center = ocs.fromWcs(new Vec3(dx, dy, dz).add(ocs.toWcs(this.dxf.center)));
    // Avoid Matrix44 instantiation if not required:
    if (this.isPostTransformRequired) {
      this.postTransform(Matrix44.translate(dx, dy, dz));
    }
    return this;
  }

  /**
   * Convert the CIRCLE/ARC entity to an Ellipse entity.
   *
   * Adds the new ELLIPSE entity to the entity database and to the same layout as
   * the source entity.
   *
   * @param replace replace (delete) source entity by ELLIPSE entity if `true`
   */
  toEllipse(replace = true): Ellipse {
    const layout = this.getLayout();
    if (layout === null) {
      throw new DXFValueError("valid layout required");
    }
    const ellipse = Ellipse.fromArc(this);
    if (replace) {
      replaceEntity(this, ellipse, layout);
    } else {
      addEntity(ellipse, layout);
    }
    return ellipse;
  }

  /**
   * Convert the CIRCLE/ARC entity to a Spline entity.
   *
   * Adds the new SPLINE entity to the entity database and to the same layout as
   * the source entity.
   *
   * @param replace replace (delete) source entity by SPLINE entity if `true`
   */
  toSpline(replace = true): Spline {
    const layout = this.getLayout();
    if (layout === null) {
      throw new DXFValueError("valid layout required");
    }
    // PORT: a static `import { Spline }` here creates a circle→spline→dxfgfx
    // init cycle ("Class extends value undefined"); circle.ts is a core entity
    // loaded before spline.ts. Resolve the registered SPLINE class at call time
    // via the factory instead, keeping `Spline.fromArc` the single source.
    const SplineClass = factory.cls("SPLINE") as unknown as typeof Spline;
    const spline = SplineClass.fromArc(this);
    if (replace) {
      replaceEntity(this, spline, layout);
    } else {
      addEntity(spline, layout);
    }
    return spline;
  }
}

// PORT: `@register_entity` — mirrors upstream circle.py.
factory.registerEntity(Circle as unknown as typeof DXFEntity);
