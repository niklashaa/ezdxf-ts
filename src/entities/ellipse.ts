// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/ellipse.py — the `Ellipse` DXF entity (a subclass of
// `DXFGraphic`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` bypasses `DXFGraphic` (proxy graphic loading is
//   skipped) via `super(DXFGraphic, self).load_dxf_attribs(...)`. TypeScript
//   has no grandparent-super, so this calls `DXFEntity.prototype.loadDxfAttribs`
//   on `this` — the same trick `Circle`/`SeqEnd` use.
// * `minor_axis()` / `get_params()` — upstream reaches for the module-level
//   helpers `ellipse.minor_axis` / `ellipse.get_params` in ezdxf.math.ellipse.
//   Those helpers are NOT in that module's `__all__` and the ported
//   src/math/ellipse.ts keeps them module-private (unexported), so they are
//   re-implemented here as the local `minorAxis` / `getParams` (identical
//   bodies to the math module's private helpers).
// * `assert` in export_entity → `throw new Error("AssertionError: ...")` per the
//   convention used across the ported entity modules.
// * `to_spline` imports Spline directly (ellipse → spline is a one-way runtime
//   dependency; spline.ts only *type*-refers to Ellipse, no runtime cycle).
// ============================================================================

import {
  Vec3,
  Matrix44,
  ConstructionEllipse,
  OCS,
  NULLVEC,
  X_AXIS,
  Z_AXIS,
} from "../math/index.js";
import { isNotNullVector } from "../lldxf/validator.js";
import { pyMod } from "../python.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  mergeGroupCodeMappings,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000 } from "../lldxf/const.js";
import { AuditError, type Auditor } from "../audit.js";
import { DXFEntity, base_class } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  acdb_entity_group_codes,
  addEntity,
  replaceEntity,
} from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { Spline } from "./spline.js";
import * as factory from "./factory.js";

export const MIN_RATIO = 1e-10; // tested with DWG TrueView 2022
export const MAX_RATIO = 1.0; // tested with DWG TrueView 2022
const TOL = 1e-9; // arbitrary choice

/**
 * Check if axis-ratio is in valid range, takes an upper bound tolerance into
 * account for floating point imprecision.
 */
export function isValidRatio(ratio: number): boolean {
  return MIN_RATIO <= Math.abs(ratio) && Math.abs(ratio) < MAX_RATIO + TOL;
}

/**
 * Clamp axis-ratio into valid range and remove possible floating point
 * imprecision.
 */
export function clampAxisRatio(ratio: number): number {
  const sign = ratio < 0 ? -1 : +1;
  ratio = Math.abs(ratio);
  if (ratio < MIN_RATIO) {
    return MIN_RATIO * sign;
  }
  if (ratio > MAX_RATIO) {
    return MAX_RATIO * sign;
  }
  return ratio * sign;
}

export const acdb_ellipse: DefSubclass = new DefSubclass("AcDbEllipse", {
  center: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Major axis vector from 'center':
  major_axis: new DXFAttr(11, {
    xtype: XType.point3d,
    default: X_AXIS,
    validator: isNotNullVector as ValidatorFn,
  }),
  // The extrusion vector does not establish an OCS, it is just the normal
  // vector of the ellipse plane:
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Ratio has to be in the range: -1.0 ... -1e-10 and +1e-10 ... +1.0:
  ratio: new DXFAttr(40, {
    default: MAX_RATIO,
    validator: isValidRatio as ValidatorFn,
    fixer: clampAxisRatio as FixerFn,
  }),
  // Start of ellipse, this value is 0.0 for a full ellipse:
  start_param: new DXFAttr(41, { default: 0 }),
  // End of ellipse, this value is 2π for a full ellipse:
  end_param: new DXFAttr(42, { default: 2 * Math.PI }),
});

export const acdb_ellipse_group_code = groupCodeMapping(acdb_ellipse);
export const merged_ellipse_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes,
  acdb_ellipse_group_code,
);

// PORT: local copies of the module-private helpers in src/math/ellipse.ts
// (upstream `ezdxf.math.ellipse.minor_axis` / `.get_params`).
function minorAxis(major: Vec3, extrusion: Vec3, ratio: number): Vec3 {
  return extrusion.cross(major).normalize(major.magnitude * ratio);
}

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

const TAU = 2 * Math.PI;

/**
 * Returns `num` params from start- to end param in counter-clockwise order.
 * All params are normalized in the range from [0, 2π).
 */
function* getParams(start: number, end: number, num: number): IterableIterator<number> {
  if (num < 2) {
    throw new Error("num >= 2");
  }
  if (end <= start) {
    end += TAU;
  }
  for (const param of linspace(start, end, num)) {
    yield pyMod(param, TAU);
  }
}

/** DXF ELLIPSE entity */
export class Ellipse extends DXFGraphic {
  static override DXFTYPE = "ELLIPSE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_ellipse);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(
        dxf,
        merged_ellipse_group_codes as ReadonlyMap<number, string>,
      );
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_ellipse.name as string);
    // is_valid_ratio() takes floating point imprecision on the upper bound of
    // +/- 1.0 into account:
    if (!isValidRatio(this.dxf.ratio as number)) {
      throw new Error(
        `AssertionError: axis-ratio out of range [${MIN_RATIO}, ${MAX_RATIO}]`,
      );
    }
    this.dxf.ratio = clampAxisRatio(this.dxf.ratio as number);
    this.dxf.exportDxfAttribs(tagwriter, [
      "center",
      "major_axis",
      "extrusion",
      "ratio",
      "start_param",
      "end_param",
    ]);
  }

  get minorAxis(): Vec3 {
    const dxf = this.dxf;
    return minorAxis(
      new Vec3(dxf.major_axis),
      new Vec3(dxf.extrusion),
      dxf.ratio as number,
    );
  }

  get startPoint(): Vec3 {
    return [...this.vertices([this.dxf.start_param as number])][0]!;
  }

  get endPoint(): Vec3 {
    return [...this.vertices([this.dxf.end_param as number])][0]!;
  }

  /** Returns construction tool {@link ConstructionEllipse}. */
  constructionTool(): ConstructionEllipse {
    const dxf = this.dxf;
    return new ConstructionEllipse(
      dxf.center as Vec3,
      dxf.major_axis as Vec3,
      dxf.extrusion as Vec3,
      dxf.ratio as number,
      dxf.start_param as number,
      dxf.end_param as number,
    );
  }

  /** Set ELLIPSE data from construction tool {@link ConstructionEllipse}. */
  applyConstructionTool(e: ConstructionEllipse): this {
    this.updateDxfAttribs(e.dxfattribs());
    return this; // floating interface
  }

  /**
   * Returns `num` params from start- to end param in counter-clockwise order.
   * All params are normalized in the range [0, 2π).
   */
  *params(num: number): IterableIterator<number> {
    const start = pyMod(this.dxf.start_param as number, TAU);
    const end = pyMod(this.dxf.end_param as number, TAU);
    yield* getParams(start, end, num);
  }

  /**
   * Yields vertices on ellipse for iterable `params` in WCS.
   *
   * @param params param values in the range from 0 to 2π in radians, param
   *   goes counter-clockwise around the extrusion vector, major_axis =
   *   local x-axis = 0 rad.
   */
  *vertices(params: Iterable<number>): IterableIterator<Vec3> {
    yield* this.constructionTool().vertices(params);
  }

  /**
   * Adaptive recursive flattening. The argument `segments` is the minimum
   * count of approximation segments, if the distance from the center of the
   * approximation segment to the curve is bigger than `distance` the segment
   * will be subdivided. Returns a closed polygon for a full ellipse where the
   * start vertex has the same value as the end vertex.
   */
  flattening(distance: number, segments = 8): IterableIterator<Vec3> {
    return this.constructionTool().flattening(distance, segments);
  }

  /** Swap axis and adjust start- and end parameter. */
  swapAxis(): void {
    const e = this.constructionTool();
    e.swapAxis();
    this.updateDxfAttribs(e.dxfattribs());
  }

  /** Create a new virtual ELLIPSE entity from an ARC or a CIRCLE entity. */
  static fromArc(entity: DXFGraphic): Ellipse {
    const dxftype = entity.dxftype();
    if (dxftype !== "ARC" && dxftype !== "CIRCLE") {
      throw new Error("AssertionError: ARC or CIRCLE entity required");
    }
    const attribs = entity.dxfattribs(new Set(["owner", "handle", "thickness"]));
    const pop = (key: string, dflt: unknown): unknown => {
      if (key in attribs) {
        const v = attribs[key];
        delete attribs[key];
        return v;
      }
      return dflt;
    };
    const e = ConstructionEllipse.fromArc(
      ("center" in attribs ? attribs["center"] : NULLVEC) as Vec3,
      // Remove all not ELLIPSE attributes:
      pop("radius", 1.0) as number,
      ("extrusion" in attribs ? attribs["extrusion"] : Z_AXIS) as Vec3,
      pop("start_angle", 0) as number,
      pop("end_angle", 360) as number,
    );
    Object.assign(attribs, e.dxfattribs());
    return Ellipse.new({ dxfattribs: attribs, doc: entity.doc }) as Ellipse;
  }

  /** Transform the ELLIPSE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const e = this.constructionTool();
    e.transform(m);
    this.updateDxfAttribs(e.dxfattribs());
    this.postTransform(m);
    return this;
  }

  /**
   * Optimized ELLIPSE translation about `dx` in x-axis, `dy` in y-axis and
   * `dz` in z-axis, returns `self` (floating interface).
   */
  override translate(dx: number, dy: number, dz: number): this {
    this.dxf.center = new Vec3(dx, dy, dz).add(this.dxf.center as Vec3);
    // Avoid Matrix44 instantiation if not required:
    if (this.isPostTransformRequired) {
      this.postTransform(Matrix44.translate(dx, dy, dz));
    }
    return this;
  }

  /**
   * Convert ELLIPSE to a {@link Spline} entity. Adds the new SPLINE entity to
   * the entity database and to the same layout as the source entity.
   *
   * @param replace replace (delete) source entity by SPLINE entity if `true`
   */
  toSpline(replace = true): Spline {
    const spline = Spline.fromArc(this);
    const layout = this.getLayout();
    if (layout === null) {
      throw new Error("AssertionError: valid layout required");
    }
    if (replace) {
      replaceEntity(this, spline as unknown as DXFGraphic, layout);
    } else {
      addEntity(spline as unknown as DXFGraphic, layout);
    }
    return spline;
  }

  override ocs(): OCS {
    // WCS entity which supports the "extrusion" attribute in a different way!
    return new OCS();
  }

  override audit(auditor: Auditor): void {
    if (!this.isAlive) {
      return;
    }
    super.audit(auditor);
    const entity = String(this);
    const majorAxisVec = new Vec3(this.dxf.major_axis);
    if (majorAxisVec.isNull) {
      auditor.trash(this);
      auditor.fixedError(
        AuditError.INVALID_MAJOR_AXIS,
        `Removed ${entity} with invalid major axis: (0, 0, 0).`,
      );
      return;
    }
    const axisRatio = this.dxf.ratio as number;
    if (isValidRatio(axisRatio)) {
      // remove possible floating point imprecision:
      this.dxf.ratio = clampAxisRatio(axisRatio);
      return;
    }
    if (Math.abs(axisRatio) > MAX_RATIO) {
      this.swapAxis();
      auditor.fixedError(
        AuditError.INVALID_ELLIPSE_RATIO,
        `Fixed invalid axis-ratio in ${entity} by swapping axis.`,
      );
    } else if (Math.abs(axisRatio) < MIN_RATIO) {
      this.dxf.ratio = clampAxisRatio(axisRatio);
      auditor.fixedError(
        AuditError.INVALID_ELLIPSE_RATIO,
        `Fixed invalid axis-ratio in ${entity}, set to ${MIN_RATIO}.`,
      );
    }
  }
}

// PORT: `@register_entity` — mirrors upstream ellipse.py.
factory.registerEntity(Ellipse as unknown as typeof DXFEntity);
