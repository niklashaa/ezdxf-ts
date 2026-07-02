// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
// Port of ezdxf/src/ezdxf/math/transformtools.py
import { Vec3, Vec2, X_AXIS, Y_AXIS, Z_AXIS, ZeroDivisionError } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { sign } from "./construct2d.js";
import { OCS } from "./ucs.js";
import { arcAngleSpanRad } from "./construct.js";
import { isClose } from "../python.js";

const _PLACEHOLDER_OCS = new OCS();
const DEG = 180.0 / Math.PI; // radians to degrees
const RADIANS = Math.PI / 180.0; // degrees to radians
const TAU = 2.0 * Math.PI;

export class TransformError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "TransformError";
  }
}

export class NonUniformScalingError extends TransformError {
  constructor(message?: string) {
    super(message);
    this.name = "NonUniformScalingError";
  }
}

export class InsertTransformationError extends TransformError {
  constructor(message?: string) {
    super(message);
    this.name = "InsertTransformationError";
  }
}

// PORT: `transform_thickness_and_extrusion_without_ocs` operates on a
// DXFGraphic entity. Upstream imports `DXFGraphic` only under TYPE_CHECKING; to
// keep the math package free of a runtime dependency on `entities`, the entity
// is typed structurally by the DXF-namespace surface it actually touches
// (hasattr/get/set on the extrusion & thickness attributes).
interface ThicknessExtrusionEntity {
  dxf: {
    hasattr(name: string): boolean;
    get(name: string, def?: unknown): unknown;
    set(name: string, value: unknown): void;
  };
}

/**
 * Transforms the `thickness` and `extrusion` DXF attributes of a WCS entity
 * (e.g. LINE, POINT) inplace by transformation matrix `m`. These entities carry
 * an `extrusion` attribute but do not establish an OCS.
 */
export function transformThicknessAndExtrusionWithoutOcs(
  entity: ThicknessExtrusionEntity,
  m: Matrix44,
): void {
  let extrusion = Z_AXIS;
  if (entity.dxf.hasattr("extrusion")) {
    extrusion = new Vec3(entity.dxf.get("extrusion") as UVec);
  }

  if (extrusion.isNull) {
    // invalid extrusion vector
    extrusion = Z_AXIS;
  }

  if (entity.dxf.hasattr("thickness")) {
    const thickness = entity.dxf.get("thickness") as number;
    if (thickness) {
      const reflection = sign(thickness);
      const thicknessVec = m.transformDirection(extrusion.mul(thickness));
      entity.dxf.set("thickness", thicknessVec.magnitude * reflection);
    }
  }
  const newExtrusion = m.transformDirection(extrusion);
  try {
    entity.dxf.set("extrusion", newExtrusion.normalize());
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      entity.dxf.set("extrusion", Z_AXIS);
    } else {
      throw e;
    }
  }
}

/**
 * Transforms the old `extrusion` vector into a new extrusion vector. Returns the
 * new extrusion vector and a boolean value: `true` if the new OCS established by
 * the new extrusion vector has a uniform scaled xy-plane, else `false`.
 *
 * The new extrusion vector is perpendicular to the plane defined by the
 * transformed x- and y-axis.
 */
export function transformExtrusion(extrusion: UVec, m: Matrix44): [Vec3, boolean] {
  const ocs = new OCS(extrusion);
  const ocsXAxisInWcs = ocs.toWcs(X_AXIS);
  const ocsYAxisInWcs = ocs.toWcs(Y_AXIS);
  const [xAxis, yAxis] = [...m.transformDirections([ocsXAxisInWcs, ocsYAxisInWcs])];

  // Check for uniform scaled xy-plane:
  const isUniform = isClose(xAxis!.magnitudeSquare, yAxis!.magnitudeSquare, 1e-9, 1e-9);
  const newExtrusion = xAxis!.cross(yAxis!).normalize();
  return [newExtrusion, isUniform];
}

export class OCSTransform {
  m: Matrix44;
  scaleUniform = true;
  oldOcs!: OCS;
  newOcs!: OCS;

  constructor(extrusion: Vec3 | null = null, m: Matrix44 | null = null) {
    if (m === null) {
      this.m = new Matrix44();
    } else {
      this.m = m;
    }
    if (extrusion === null) {
      // fill in dummy values
      this._resetOcs(_PLACEHOLDER_OCS, _PLACEHOLDER_OCS, true);
    } else {
      const [newExtrusion, scaleUniform] = transformExtrusion(extrusion, this.m);
      this._resetOcs(new OCS(extrusion), new OCS(newExtrusion), scaleUniform);
    }
  }

  private _resetOcs(oldOcs: OCS, newOcs: OCS, scaleUniform: boolean): void {
    this.oldOcs = oldOcs;
    this.newOcs = newOcs;
    this.scaleUniform = scaleUniform;
  }

  get oldExtrusion(): Vec3 {
    return this.oldOcs.uz;
  }

  get newExtrusion(): Vec3 {
    return this.newOcs.uz;
  }

  static fromOcs(old: OCS, newOcs: OCS, m: Matrix44, scaleUniform = true): OCSTransform {
    const ocs = new OCSTransform(null, m);
    ocs._resetOcs(old, newOcs, scaleUniform);
    return ocs;
  }

  /**
   * Returns magnitude of `length` direction vector transformed from old OCS
   * into new OCS including `reflection` correction applied.
   */
  transformLength(length: UVec, reflection = 1.0): number {
    return (
      this.m.transformDirection(this.oldOcs.toWcs(length)).magnitude * sign(reflection)
    );
  }

  /** Alias of {@link transformLength}. */
  transformScaleFactor(length: UVec, reflection = 1.0): number {
    return this.transformLength(length, reflection);
  }

  /**
   * Transform the width of a linear OCS entity from the old OCS into the new
   * OCS. (LWPOLYLINE!)
   */
  transformWidth(width: number): number {
    const absWidth = Math.abs(width);
    if (absWidth > 1e-12) {
      // assume a uniform scaling!
      return Math.max(
        this.transformLength([absWidth, 0, 0]),
        this.transformLength([0, absWidth, 0]),
      );
    }
    return 0.0;
  }

  /** Transform an OCS direction from the old OCS into the new OCS. */
  transformOcsDirection(direction: Vec3): Vec3 {
    // OCS origin is ALWAYS the WCS origin!
    const oldWcsDirection = this.oldOcs.toWcs(direction);
    const newWcsDirection = this.m.transformDirection(oldWcsDirection);
    return this.newOcs.fromWcs(newWcsDirection);
  }

  /**
   * Transform the thickness attribute of an OCS entity from the old OCS into the
   * new OCS. Thickness is always applied in the z-axis direction of the OCS
   * a.k.a. extrusion vector.
   */
  transformThickness(thickness: number): number {
    // Only the z-component of the thickness vector transformed into the new OCS
    // is relevant for the extrusion in the direction of the new OCS z-axis.
    // Input and output thickness can be negative!
    const newOcsThickness = this.transformOcsDirection(new Vec3(0, 0, thickness));
    return newOcsThickness.z;
  }

  /** Returns vertex transformed from old OCS into new OCS. */
  transformVertex(vertex: UVec): Vec3 {
    return this.newOcs.fromWcs(this.m.transform(this.oldOcs.toWcs(vertex)));
  }

  /** Returns 2D vertex transformed from old OCS into new OCS. */
  transform2dVertex(vertex: UVec, elevation: number): Vec2 {
    const v = new Vec3(vertex).replace(undefined, undefined, elevation);
    return new Vec2(this.newOcs.fromWcs(this.m.transform(this.oldOcs.toWcs(v))));
  }

  /** Returns direction transformed from old OCS into new OCS. */
  transformDirection(direction: UVec): Vec3 {
    return this.newOcs.fromWcs(
      this.m.transformDirection(this.oldOcs.toWcs(direction)),
    );
  }

  /** Returns angle (in radians) from old OCS transformed into new OCS. */
  transformAngle(angle: number): number {
    return this.transformDirection(Vec3.fromAngle(angle)).angle;
  }

  /** Returns angle (in degrees) from old OCS transformed into new OCS. */
  transformDegAngle(angle: number): number {
    return this.transformAngle(angle * RADIANS) * DEG;
  }

  /**
   * Returns arc start- and end angle (in radians) from old OCS transformed into
   * new OCS in counter-clockwise orientation.
   */
  transformCcwArcAngles(start: number, end: number): [number, number] {
    let oldAngleSpan = arcAngleSpanRad(start, end); // always >= 0
    const newStart = this.transformAngle(start);
    const newEnd = this.transformAngle(end);
    let newAngleSpan: number;
    if (isClose(oldAngleSpan, Math.PI)) {
      // semicircle
      oldAngleSpan = 1.0; // arbitrary angle span
      const check = this.transformAngle(start + oldAngleSpan);
      newAngleSpan = arcAngleSpanRad(newStart, check);
    } else if (isClose(oldAngleSpan, TAU)) {
      // preserve full circle span
      return [newStart, newStart + TAU];
    } else {
      newAngleSpan = arcAngleSpanRad(newStart, newEnd);
    }

    // 2022-07-07: relative tolerance reduced from 1e-9 to 1e-8 for issue #702
    if (isClose(oldAngleSpan, newAngleSpan, 1e-8)) {
      return [newStart, newEnd];
    } else {
      // reversed angle orientation
      return [newEnd, newStart];
    }
  }

  /**
   * Returns start- and end angle (in degrees) from old OCS transformed into new
   * OCS in counter-clockwise orientation.
   */
  transformCcwArcAnglesDeg(start: number, end: number): [number, number] {
    const [s, e] = this.transformCcwArcAngles(start * RADIANS, end * RADIANS);
    return [s * DEG, e * DEG];
  }

  transformScaleVector(vec: Vec3): Vec3 {
    const ocs = this.oldOcs;
    const [ux, uy, uz] = [...this.m.transformDirections([ocs.ux, ocs.uy, ocs.uz])];
    const xScale = ux!.magnitude * vec.x;
    let yScale = uy!.magnitude * vec.y;
    const zScale = uz!.magnitude * vec.z;
    const expectedUy = uz!.cross(ux!).normalize();
    if (!expectedUy.isclose(uy!.normalize(), 1e-9, 1e-12)) {
      // new y-axis points into opposite direction:
      yScale = -yScale;
    }
    return new Vec3(xScale, yScale, zScale);
  }
}

export class WCSTransform {
  m: Matrix44;
  hasUniformXyScaling: boolean;
  hasUniformXyzScaling: boolean;
  uniformScale: number;

  constructor(m: Matrix44) {
    this.m = m;
    const newX = m.transformDirection(X_AXIS);
    const newY = m.transformDirection(Y_AXIS);
    const newZ = m.transformDirection(Z_AXIS);
    const newXMagSqu = newX.magnitudeSquare;
    this.hasUniformXyScaling = isClose(newXMagSqu, newY.magnitudeSquare);
    this.hasUniformXyzScaling =
      this.hasUniformXyScaling && isClose(newXMagSqu, newZ.magnitudeSquare);
    this.uniformScale = this.transformLength(1.0);
  }

  transformLength(value: number, axis = "x"): number {
    let v: Vec3;
    if (axis === "x") {
      v = new Vec3(value, 0, 0);
    } else if (axis === "y") {
      v = new Vec3(0, value, 0);
    } else if (axis === "z") {
      v = new Vec3(0, 0, value);
    } else {
      throw new Error(`invalid axis '${axis}'`);
    }
    return this.m.transformDirection(v).magnitude;
  }
}

export class InsertCoordinateSystem {
  insert: Vec3;
  scaleFactorX: number;
  scaleFactorY: number;
  scaleFactorZ: number;
  rotation: number;
  extrusion: Vec3;

  /**
   * Defines an INSERT coordinate system.
   *
   * @param insert insertion location
   * @param scale scaling factors for x-, y- and z-axis
   * @param rotation rotation angle around the extrusion vector in degrees
   * @param extrusion extrusion vector which defines the OCS
   */
  constructor(
    insert: UVec,
    scale: [number, number, number],
    rotation: number,
    extrusion: UVec,
  ) {
    this.insert = new Vec3(insert);
    this.scaleFactorX = scale[0];
    this.scaleFactorY = scale[1];
    this.scaleFactorZ = scale[2];
    this.rotation = rotation;
    this.extrusion = new Vec3(extrusion);
  }

  /**
   * Returns the transformed INSERT coordinate system.
   *
   * @param m transformation matrix
   * @param tol tolerance value
   */
  transform(m: Matrix44, tol = 1e-9): InsertCoordinateSystem {
    const ocs = new OCS(this.extrusion);

    // Transform source OCS axis into the target coordinate system:
    let [ux, uy, uz] = [...m.transformDirections([ocs.ux, ocs.uy, ocs.uz])] as [
      Vec3,
      Vec3,
      Vec3,
    ];

    // Calculate new axis scaling factors:
    const xScale = ux.magnitude * this.scaleFactorX;
    const yScaleMag = uy.magnitude * this.scaleFactorY;
    const zScale = uz.magnitude * this.scaleFactorZ;

    ux = ux.normalize();
    uy = uy.normalize();
    uz = uz.normalize();
    // check for orthogonal x-, y- and z-axis
    if (
      Math.abs(ux.dot(uz)) > tol ||
      Math.abs(ux.dot(uy)) > tol ||
      Math.abs(uz.dot(uy)) > tol
    ) {
      throw new InsertTransformationError("Non-orthogonal target system.");
    }

    // expected y-axis for an orthogonal right-handed coordinate system:
    const expectedUy = uz.cross(ux);
    let yScale = yScaleMag;
    if (!expectedUy.isclose(uy, 1e-9, tol)) {
      // new y-axis points into opposite direction:
      yScale = -yScale;
    }

    const ocsTransform = OCSTransform.fromOcs(new OCS(this.extrusion), new OCS(uz), m);
    return new InsertCoordinateSystem(
      ocsTransform.transformVertex(this.insert),
      [xScale, yScale, zScale],
      ocsTransform.transformDegAngle(this.rotation),
      uz,
    );
  }
}
