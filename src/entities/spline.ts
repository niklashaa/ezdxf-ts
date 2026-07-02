// Copyright (c) 2019-2025 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/spline.py — the `Spline` DXF entity (a subclass of
// `DXFGraphic`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Packed storage — `control_points` / `fit_points` use `VertexArray`
//   (packedtags.ts, `number[][]` rows), exactly like `LWPolyline`. `knots` /
//   `weights` are Python `array.array("d", ...)` → `number[]` (float array; the
//   int/float distinction has no runtime effect in JS).
// * Callback attributes `n_knots` / `n_control_points` / `n_fit_points` (group
//   codes 72/73/74) route through DXFNamespace's callback path, which invokes
//   `entity[getter]()`. Upstream getter names are snake_case ("knot_count",
//   ...); per CONVENTIONS methods are camelCase, so the getters and the methods
//   are both camelCase here (`knotCount`, `controlPointCount`, `fitPointCount`).
//   No serialized value depends on the getter name, so this is a safe rename.
// * `apply_construction_tool` — the Python `try: s.control_points except
//   AttributeError:` (geomdl fallback) becomes an explicit `controlPoints ===
//   undefined` check; NURBS-Python curves are still routed through
//   `BSpline.fromNurbsPythonCurve`.
// * `from_arc` type-refers to `Ellipse` only (no runtime import); the concrete
//   `ellipse.constructionTool()` is reached through the instance.
// * `audit` uses the `AuditError` codes 217-221 (spline stub in audit.ts).
// ============================================================================

import {
  Vec3,
  Matrix44,
  ConstructionEllipse,
  Z_AXIS,
  NULLVEC,
  OCS,
  uniformKnotVector,
  openUniformKnotVector,
  BSpline,
  requiredKnotValues,
  requiredFitPoints,
  requiredControlPoints,
  fitPointsToCadCv,
  roundKnots,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import { isNotNullVector, isPositive } from "../lldxf/validator.js";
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
  SUBCLASS_MARKER,
  DXF2000,
  DXFValueError,
  DXFStructureError,
} from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFTag } from "../lldxf/types.js";
import { VertexArray } from "../lldxf/packedtags.js";
import { AuditError, type Auditor } from "../audit.js";
import { DXFEntity, base_class } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import * as factory from "./factory.js";

export const acdb_spline: DefSubclass = new DefSubclass("AcDbSpline", {
  // Spline flags:
  // 1 = Closed spline
  // 2 = Periodic spline
  // 4 = Rational spline
  // 8 = Planar
  // 16 = Linear (planar bit is also set)
  flags: new DXFAttr(70, { default: 0 }),
  // degree: The degree can't be higher than 11 according to the Autodesk
  // ObjectARX reference.
  degree: new DXFAttr(71, { default: 3, validator: isPositive as ValidatorFn }),
  n_knots: new DXFAttr(72, { xtype: XType.callback, getter: "knotCount" }),
  n_control_points: new DXFAttr(73, {
    xtype: XType.callback,
    getter: "controlPointCount",
  }),
  n_fit_points: new DXFAttr(74, { xtype: XType.callback, getter: "fitPointCount" }),
  knot_tolerance: new DXFAttr(42, { default: 1e-10, optional: true }),
  control_point_tolerance: new DXFAttr(43, { default: 1e-10, optional: true }),
  fit_tolerance: new DXFAttr(44, { default: 1e-10, optional: true }),
  // Start- and end tangents should be normalized, but CAD applications do not
  // crash if they are not normalized.
  start_tangent: new DXFAttr(12, {
    xtype: XType.point3d,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
  }),
  end_tangent: new DXFAttr(13, {
    xtype: XType.point3d,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
  }),
  // Extrusion is the normal vector (omitted if the spline is non-planar)
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 10: Control points (in WCS); one entry per control point
  // 11: Fit points (in WCS); one entry per fit point
  // 40: Knot value (one entry per knot)
  // 41: Weight (if not 1); with multiple group pairs, they are present if all
  //     are not 1
});

export const acdb_spline_group_codes = groupCodeMapping(acdb_spline);

/** PORT: upstream `VertexArray(Vec3.list(points))` — Vec3 → `[x, y, z]` rows. */
function vertexArrayFrom(points: Iterable<UVec>): VertexArray {
  return new VertexArray(Vec3.list(points).map((v) => [v.x, v.y, v.z]));
}

/** DXF SPLINE entity */
export class Spline extends DXFGraphic {
  static override DXFTYPE = "SPLINE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_spline);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
  static CLOSED = 1; // closed b-spline
  static PERIODIC = 2; // uniform b-spline
  static RATIONAL = 4; // rational b-spline
  // planar bit, don't read or set this bit, just ignore like AutoCAD:
  static PLANAR = 8;
  // always set with PLANAR, don't read or set this bit, just ignore like AutoCAD:
  static LINEAR = 16;

  private _controlPoints: VertexArray;
  private _fitPoints: VertexArray;
  private _knots: number[];
  private _weights: number[];

  constructor() {
    super();
    this._fitPoints = new VertexArray();
    this._controlPoints = new VertexArray();
    this._knots = [];
    this._weights = [];
  }

  /** Copy data: control_points, fit_points, weights, knot_values. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity._controlPoints = this._controlPoints.clone();
    entity._fitPoints = this._fitPoints.clone();
    entity._knots = [...this._knots];
    entity._weights = [...this._weights];
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      let tags = processor.subclassByIndex(2);
      if (tags) {
        tags = new Tags(this.loadSplineData(tags));
        processor.fastLoadDxfattribs(dxf, acdb_spline_group_codes, tags, {
          recover: true,
        });
      } else {
        throw new DXFStructureError(
          `missing 'AcDbSpline' subclass in SPLINE(#${dxf.handle})`,
        );
      }
    }
    return dxf;
  }

  /**
   * Load and set spline data (fit points, control points, weights, knots) and
   * remove invalid start- and end tangents. Returns the remaining unprocessed
   * tags.
   */
  loadSplineData(tags: Iterable<DXFTag>): DXFTag[] {
    const controlPoints: unknown[] = [];
    const fitPoints: unknown[] = [];
    const knots: number[] = [];
    const weights: number[] = [];
    const unprocessed: DXFTag[] = [];
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 10) {
        controlPoints.push(value);
      } else if (code === 11) {
        fitPoints.push(value);
      } else if (code === 40) {
        knots.push(value as number);
      } else if (code === 41) {
        weights.push(value as number);
      } else if ((code === 12 || code === 13) && NULLVEC.isclose(new Vec3(value as UVec))) {
        // Tangent values equal to (0, 0, 0) are invalid and ignored at the
        // loading stage!
      } else {
        unprocessed.push(tag);
      }
    }
    this.controlPoints = controlPoints as Iterable<UVec>;
    this.fitPoints = fitPoints as Iterable<UVec>;
    this.knots = knots;
    this.weights = weights;
    return unprocessed;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_spline.name as string);
    this.dxf.exportDxfAttribs(tagwriter, ["extrusion", "flags", "degree"]);
    tagwriter.writeTag2(72, this.knotCount());
    tagwriter.writeTag2(73, this.controlPointCount());
    tagwriter.writeTag2(74, this.fitPointCount());
    this.dxf.exportDxfAttribs(tagwriter, [
      "knot_tolerance",
      "control_point_tolerance",
      "fit_tolerance",
      "start_tangent",
      "end_tangent",
    ]);
    this.exportSplineData(tagwriter);
  }

  exportSplineData(tagwriter: AbstractTagWriter): void {
    for (const value of this._knots) {
      tagwriter.writeTag2(40, value);
    }
    if (this._weights.length) {
      for (const value of this._weights) {
        tagwriter.writeTag2(41, value);
      }
    }
    this._controlPoints.exportDxf(tagwriter, 10);
    this._fitPoints.exportDxf(tagwriter, 11);
  }

  /**
   * `true` if spline is closed. A closed spline has a connection from the last
   * control point to the first control point. (read/write)
   */
  get closed(): boolean {
    return this.getFlagState(Spline.CLOSED, "flags");
  }

  set closed(status: boolean) {
    this.setFlagState(Spline.CLOSED, status, "flags");
  }

  /** Knot values as float array. */
  get knots(): number[] {
    return this._knots;
  }

  set knots(values: Iterable<number>) {
    this._knots = Array.from(values, Number);
  }

  // DXF callback attribute Spline.dxf.n_knots
  /** Count of knot values. */
  knotCount(): number {
    return this._knots.length;
  }

  /** Control point weights as float array. */
  get weights(): number[] {
    return this._weights;
  }

  set weights(values: Iterable<number>) {
    this._weights = Array.from(values, Number);
  }

  /** {@link VertexArray} of control points in WCS. */
  get controlPoints(): VertexArray {
    return this._controlPoints;
  }

  set controlPoints(points: Iterable<UVec>) {
    this._controlPoints = vertexArrayFrom(points);
  }

  // DXF callback attribute Spline.dxf.n_control_points
  /** Count of control points. */
  controlPointCount(): number {
    return this.controlPoints.length;
  }

  /** {@link VertexArray} of fit points in WCS. */
  get fitPoints(): VertexArray {
    return this._fitPoints;
  }

  set fitPoints(points: Iterable<UVec>) {
    this._fitPoints = vertexArrayFrom(points);
  }

  // DXF callback attribute Spline.dxf.n_fit_points
  /** Count of fit points. */
  fitPointCount(): number {
    return this.fitPoints.length;
  }

  /** Returns the construction tool {@link BSpline}. */
  constructionTool(): BSpline {
    if (this.controlPointCount()) {
      const weights = this.weights.length ? this.weights : undefined;
      let knots: number[] | undefined;
      if (this.knots.length) {
        knots = roundKnots(this.knots, this.dxf.knot_tolerance as number);
      } else {
        knots = undefined;
      }
      return new BSpline(
        this.controlPoints,
        (this.dxf.degree as number) + 1,
        knots,
        weights,
      );
    } else if (this.fitPointCount()) {
      let tangents: Vec3[] | undefined = undefined;
      if (this.dxf.hasattr("start_tangent") && this.dxf.hasattr("end_tangent")) {
        tangents = [this.dxf.start_tangent as Vec3, this.dxf.end_tangent as Vec3];
      }
      // SPLINE from fit points has always a degree of 3!
      return fitPointsToCadCv(this.fitPoints, tangents);
    } else {
      throw new Error("Construction tool requires control- or fit points.");
    }
  }

  /**
   * Apply SPLINE data from a {@link BSpline} construction tool or from a
   * NURBS-Python `Curve` object.
   */
  applyConstructionTool(s: BSpline | unknown): this {
    let bs = s as BSpline;
    if ((bs as { controlPoints?: unknown }).controlPoints === undefined) {
      // maybe a geomdl.BSpline.Curve class
      bs = BSpline.fromNurbsPythonCurve(s as never);
    }
    this.controlPoints = bs.controlPoints;
    this.dxf.degree = bs.degree;
    this.fitPoints = []; // remove fit points
    this.knots = bs.knots();
    this.weights = bs.weights();
    this.setFlagState(Spline.RATIONAL, this.weights.length > 0);
    return this; // floating interface
  }

  /**
   * Adaptive recursive flattening. The argument `segments` is the minimum
   * count of approximation segments between two knots, if the distance from the
   * center of the approximation segment to the curve is bigger than `distance`
   * the segment will be subdivided.
   */
  flattening(distance: number, segments = 4): IterableIterator<Vec3> {
    return this.constructionTool().flattening(distance, segments);
  }

  /** Create a new SPLINE entity from a CIRCLE, ARC or ELLIPSE entity. */
  static fromArc(entity: DXFGraphic): Spline {
    const dxftype = entity.dxftype();
    let ellipse: ConstructionEllipse;
    if (dxftype === "ELLIPSE") {
      ellipse = (entity as unknown as { constructionTool(): ConstructionEllipse }).constructionTool();
    } else if (dxftype === "CIRCLE") {
      ellipse = ConstructionEllipse.fromArc(
        entity.dxf.get("center", NULLVEC) as Vec3,
        Math.abs(entity.dxf.get("radius", 1.0) as number),
        entity.dxf.get("extrusion", Z_AXIS) as Vec3,
      );
    } else if (dxftype === "ARC") {
      ellipse = ConstructionEllipse.fromArc(
        entity.dxf.get("center", NULLVEC) as Vec3,
        Math.abs(entity.dxf.get("radius", 1.0) as number),
        entity.dxf.get("extrusion", Z_AXIS) as Vec3,
        entity.dxf.get("start_angle", 0) as number,
        entity.dxf.get("end_angle", 360) as number,
      );
    } else {
      throw new TypeError("CIRCLE, ARC or ELLIPSE entity required.");
    }

    const spline = Spline.new({
      dxfattribs: entity.graphicProperties(),
      doc: entity.doc,
    }) as Spline;
    const s = BSpline.fromEllipse(ellipse);
    spline.dxf.degree = s.degree;
    spline.dxf.flags = Spline.RATIONAL;
    spline.controlPoints = s.controlPoints;
    spline.knots = s.knots();
    spline.weights = s.weights();
    return spline;
  }

  /**
   * Open B-spline with a uniform knot vector, start and end at your first and
   * last control points.
   */
  setOpenUniform(controlPoints: readonly UVec[], degree = 3): void {
    this.dxf.flags = 0;
    this.dxf.degree = degree;
    this.controlPoints = controlPoints;
    this.knots = openUniformKnotVector(controlPoints.length, degree + 1);
  }

  /**
   * B-spline with a uniform knot vector, does NOT start and end at your first
   * and last control points.
   */
  setUniform(controlPoints: readonly UVec[], degree = 3): void {
    this.dxf.flags = 0;
    this.dxf.degree = degree;
    this.controlPoints = controlPoints;
    this.knots = uniformKnotVector(controlPoints.length, degree + 1);
  }

  /**
   * Closed B-spline with a uniform knot vector, start and end at your first
   * control point.
   */
  setClosed(controlPoints: readonly UVec[], degree = 3): void {
    this.dxf.flags = Spline.PERIODIC | Spline.CLOSED;
    this.dxf.degree = degree;
    this.controlPoints = controlPoints;
    this.controlPoints.extend(
      Vec3.list(controlPoints.slice(0, degree)).map((v) => [v.x, v.y, v.z]),
    );
    // AutoDesk Developer Docs: If the spline is periodic, the length of knot
    // vector will be greater than length of the control array by 1, but this
    // does not work with BricsCAD.
    this.knots = uniformKnotVector(this.controlPoints.length, degree + 1);
  }

  /**
   * Open rational B-spline with a uniform knot vector, start and end at your
   * first and last control points, and has additional control possibilities by
   * weighting each control point.
   */
  setOpenRational(
    controlPoints: readonly UVec[],
    weights: readonly number[],
    degree = 3,
  ): void {
    this.setOpenUniform(controlPoints, degree);
    this.dxf.flags = (this.dxf.flags as number) | Spline.RATIONAL;
    if (weights.length !== this.controlPoints.length) {
      throw new DXFValueError("Control point count must be equal to weights count.");
    }
    this.weights = weights;
  }

  /**
   * Rational B-spline with a uniform knot vector, does NOT start and end at your
   * first and last control points, and has additional control possibilities by
   * weighting each control point.
   */
  setUniformRational(
    controlPoints: readonly UVec[],
    weights: readonly number[],
    degree = 3,
  ): void {
    this.setUniform(controlPoints, degree);
    this.dxf.flags = (this.dxf.flags as number) | Spline.RATIONAL;
    if (weights.length !== this.controlPoints.length) {
      throw new DXFValueError("Control point count must be equal to weights count.");
    }
    this.weights = weights;
  }

  /**
   * Closed rational B-spline with a uniform knot vector, start and end at your
   * first control point, and has additional control possibilities by weighting
   * each control point.
   */
  setClosedRational(
    controlPoints: readonly UVec[],
    weights: readonly number[],
    degree = 3,
  ): void {
    this.setClosed(controlPoints, degree);
    this.dxf.flags = (this.dxf.flags as number) | Spline.RATIONAL;
    const w = [...weights];
    w.push(...w.slice(0, degree));
    if (w.length !== this.controlPoints.length) {
      throw new DXFValueError("Control point count must be equal to weights count.");
    }
    this.weights = w;
  }

  /** Transform the SPLINE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    this._controlPoints.transform(m);
    this._fitPoints.transform(m);
    // Transform optional attributes if they exist
    const dxf = this.dxf;
    for (const name of ["start_tangent", "end_tangent", "extrusion"]) {
      if (dxf.hasattr(name)) {
        dxf.set(name, m.transformDirection(dxf.get(name) as UVec));
      }
    }
    this.postTransform(m);
    return this;
  }

  /** Audit the SPLINE entity. */
  override audit(auditor: Auditor): void {
    super.audit(auditor);
    const degree = this.dxf.degree as number;
    const name = String(this);

    if (degree < 1) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_DEFINITION,
        `Removed ${name} with invalid degree: ${degree} < 1.`,
      );
      auditor.trash(this);
      return;
    }

    const nControlPoints = this.controlPoints.length;
    const nFitPoints = this.fitPoints.length;

    if (nControlPoints === 0 && nFitPoints === 0) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_DEFINITION,
        `Removed ${name} without any points (no geometry).`,
      );
      auditor.trash(this);
      return;
    }

    if (nControlPoints > 0) {
      this._auditControlPoints(auditor);
      // Ignore fit points if defined by control points
    } else if (nFitPoints > 0) {
      this._auditFitPoints(auditor);
    }
  }

  _auditControlPoints(auditor: Auditor): void {
    const name = String(this);
    const order = (this.dxf.degree as number) + 1;
    const nControlPoints = this.controlPoints.length;

    // Splines with to few control points can't be processed:
    const nControlPointsRequired = requiredControlPoints(order);
    if (nControlPoints < nControlPointsRequired) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_CONTROL_POINT_COUNT,
        `Removed ${name} with invalid control point count: ` +
          `${nControlPoints} < ${nControlPointsRequired}`,
      );
      auditor.trash(this);
      return;
    }

    const nWeights = this.weights.length;
    const nKnots = this.knots.length;
    const nKnotsRequired = requiredKnotValues(nControlPoints, order);

    if (nKnots < nKnotsRequired) {
      // Can not fix entity: because the knot values are basic values which
      // define the geometry of SPLINE.
      auditor.fixedError(
        AuditError.INVALID_SPLINE_KNOT_VALUE_COUNT,
        `Removed ${name} with invalid knot value count: ` +
          `${nKnots} < ${nKnotsRequired}`,
      );
      auditor.trash(this);
      return;
    }

    if (nWeights && nWeights !== nControlPoints) {
      // Can not fix entity: because the weights are basic values which define
      // the geometry of SPLINE.
      auditor.fixedError(
        AuditError.INVALID_SPLINE_WEIGHT_COUNT,
        `Removed ${name} with invalid weight count: ` +
          `${nWeights} != ${nControlPoints}`,
      );
      auditor.trash(this);
      return;
    }
  }

  _auditFitPoints(auditor: Auditor): void {
    const name = String(this);
    const order = (this.dxf.degree as number) + 1;
    // Assuming end tangents will be estimated if not present, like by ezdxf:
    const nFitPointsRequired = requiredFitPoints(order, true);

    // Splines with to few fit points can't be processed:
    const nFitPoints = this.fitPoints.length;
    if (nFitPoints < nFitPointsRequired) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_FIT_POINT_COUNT,
        `Removed ${name} with invalid fit point count: ` +
          `${nFitPoints} < ${nFitPointsRequired}`,
      );
      auditor.trash(this);
      return;
    }

    // Knot values have no meaning for splines defined by fit points:
    if (this.knots.length) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_KNOT_VALUE_COUNT,
        `Removed unused knot values for ${name} defined by fit points.`,
      );
      this.knots = [];
    }

    // Weights have no meaning for splines defined by fit points:
    if (this.weights.length) {
      auditor.fixedError(
        AuditError.INVALID_SPLINE_WEIGHT_COUNT,
        `Removed unused weights for ${name} defined by fit points.`,
      );
      this.weights = [];
    }
  }

  override ocs(): OCS {
    // WCS entity which supports the "extrusion" attribute in a different way!
    return new OCS();
  }
}

// PORT: `@register_entity` — mirrors upstream spline.py.
factory.registerEntity(Spline as unknown as typeof DXFEntity);
