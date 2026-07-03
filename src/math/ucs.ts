// Port of upstream/src/ezdxf/math/ucs.py
// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License

import { Vec3, X_AXIS, Y_AXIS, Z_AXIS } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { RGB } from "../colors.js";

// __all__ = ["OCS", "UCS", "PassTroughUCS"]

/**
 * Minimal structural stand-in for `ezdxf.layouts.BaseLayout` (unported).
 *
 * PORT: upstream `render_axis` draws into a `BaseLayout` via `add_line`; only
 * the `addLine` method used here is modelled so the render helpers compile
 * without the (not-yet-ported) entities/layouts stack.
 */
export interface RenderLayout {
  addLine(start: UVec, end: UVec, dxfattribs: { color: number }): void;
}

function renderAxis(
  layout: RenderLayout,
  start: UVec,
  points: readonly UVec[],
  colors: RGB = new RGB(1, 3, 5),
): void {
  const colorList = [...colors];
  const count = Math.min(points.length, colorList.length);
  for (let i = 0; i < count; i++) {
    layout.addLine(start, points[i]!, { color: colorList[i]! });
  }
}

const _1_OVER_64 = 1.0 / 64.0;

/**
 * Establish an OCS for a given extrusion vector.
 */
export class OCS {
  /** True if the extrusion differs from the WCS z-axis. */
  transform: boolean;
  /** Transformation matrix, only defined when {@link transform} is true. */
  matrix!: Matrix44;

  /**
   * @param extrusion extrusion vector
   */
  constructor(extrusion: UVec = Z_AXIS) {
    const Az = new Vec3(extrusion).normalize();
    this.transform = !Az.isclose(Z_AXIS);
    if (this.transform) {
      let Ax: Vec3;
      if (Math.abs(Az.x) < _1_OVER_64 && Math.abs(Az.y) < _1_OVER_64) {
        Ax = Y_AXIS.cross(Az);
      } else {
        Ax = Z_AXIS.cross(Az);
      }
      Ax = Ax.normalize();
      const Ay = Az.cross(Ax).normalize();
      this.matrix = Matrix44.ucs(Ax, Ay, Az);
    }
  }

  /** x-axis unit vector */
  get ux(): Vec3 {
    return this.transform ? this.matrix.ux : X_AXIS;
  }

  /** y-axis unit vector */
  get uy(): Vec3 {
    return this.transform ? this.matrix.uy : Y_AXIS;
  }

  /** z-axis unit vector */
  get uz(): Vec3 {
    return this.transform ? this.matrix.uz : Z_AXIS;
  }

  /** Returns OCS vector for WCS `point`. */
  fromWcs(point: UVec): Vec3 {
    const p3 = new Vec3(point);
    if (this.transform) {
      return this.matrix.ocsFromWcs(p3);
    } else {
      return p3;
    }
  }

  /** Returns iterable of OCS vectors from WCS `points`. */
  *pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    const _points = Vec3.generate(points);
    if (this.transform) {
      for (const point of _points) {
        yield this.matrix.ocsFromWcs(point);
      }
    } else {
      yield* _points;
    }
  }

  /** Returns WCS vector for OCS `point`. */
  toWcs(point: UVec): Vec3 {
    if (this.transform) {
      return this.matrix.ocsToWcs(point);
    } else {
      return new Vec3(point);
    }
  }

  /** Returns iterable of WCS vectors for OCS `points`. */
  *pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    const _points = Vec3.generate(points);
    if (this.transform) {
      for (const point of _points) {
        yield this.matrix.ocsToWcs(point);
      }
    } else {
      yield* _points;
    }
  }

  /** Render axis as 3D lines into a `layout`. */
  renderAxis(layout: RenderLayout, length = 1, colors: RGB = new RGB(1, 3, 5)): void {
    renderAxis(
      layout,
      [0, 0, 0],
      [
        this.toWcs(X_AXIS.mul(length)),
        this.toWcs(Y_AXIS.mul(length)),
        this.toWcs(Z_AXIS.mul(length)),
      ],
      colors,
    );
  }
}

/**
 * Establish a user coordinate system (UCS). The UCS is defined by the origin
 * and two unit vectors for the x-, y- or z-axis, all axes in WCS. The missing
 * axis is the cross product of the given axes.
 *
 * Unit vectors don't have to be normalized, normalization is done at
 * initialization; this is also the reason why scaling gets lost by copying or
 * rotating.
 */
export class UCS {
  matrix: Matrix44;

  /**
   * @param origin defines the UCS origin in world coordinates
   * @param ux defines the UCS x-axis as vector in WCS
   * @param uy defines the UCS y-axis as vector in WCS
   * @param uz defines the UCS z-axis as vector in WCS
   */
  constructor(
    origin: UVec = [0, 0, 0],
    ux: UVec | null = null,
    uy: UVec | null = null,
    uz: UVec | null = null,
  ) {
    let _ux: Vec3;
    let _uy: Vec3;
    let _uz: Vec3;
    if (ux === null && uy === null) {
      _ux = X_AXIS;
      _uy = Y_AXIS;
      _uz = Z_AXIS;
    } else if (ux === null) {
      _uy = new Vec3(uy!).normalize();
      _uz = new Vec3(uz!).normalize();
      _ux = new Vec3(uy!).cross(uz!).normalize();
    } else if (uy === null) {
      _ux = new Vec3(ux).normalize();
      _uz = new Vec3(uz!).normalize();
      _uy = new Vec3(uz!).cross(ux).normalize();
    } else if (uz === null) {
      _ux = new Vec3(ux).normalize();
      _uy = new Vec3(uy).normalize();
      _uz = new Vec3(ux).cross(uy).normalize();
    } else {
      // all axes are given
      _ux = new Vec3(ux).normalize();
      _uy = new Vec3(uy).normalize();
      _uz = new Vec3(uz).normalize();
    }
    this.matrix = Matrix44.ucs(_ux, _uy, _uz, new Vec3(origin));
  }

  /** x-axis unit vector */
  get ux(): Vec3 {
    return this.matrix.ux;
  }

  /** y-axis unit vector */
  get uy(): Vec3 {
    return this.matrix.uy;
  }

  /** z-axis unit vector */
  get uz(): Vec3 {
    return this.matrix.uz;
  }

  /** Returns the origin */
  get origin(): Vec3 {
    return this.matrix.origin;
  }

  /** Set origin. */
  set origin(v: UVec) {
    this.matrix.origin = v;
  }

  /** Returns a copy of this UCS. */
  copy(): UCS {
    return new UCS(this.origin, this.ux, this.uy, this.uz);
  }

  /** Returns WCS point for UCS `point`. */
  toWcs(point: UVec): Vec3 {
    return this.matrix.transform(point);
  }

  /** Returns iterable of WCS vectors for UCS `points`. */
  pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    return this.matrix.transformVertices(points);
  }

  /** Returns WCS direction for UCS `vector` without origin adjustment. */
  directionToWcs(vector: UVec): Vec3 {
    return this.matrix.transformDirection(vector);
  }

  /** Returns UCS point for WCS `point`. */
  fromWcs(point: UVec): Vec3 {
    return this.matrix.ucsVertexFromWcs(new Vec3(point));
  }

  /** Returns iterable of UCS vectors from WCS `points`. */
  *pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    for (const point of points) {
      yield this.fromWcs(point);
    }
  }

  /** Returns UCS vector for WCS `vector` without origin adjustment. */
  directionFromWcs(vector: UVec): Vec3 {
    return this.matrix.ucsDirectionFromWcs(new Vec3(vector));
  }

  /**
   * Returns OCS vector for UCS `point`. The OCS is defined by the z-axis of the
   * UCS.
   */
  toOcs(point: UVec): Vec3 {
    const wpoint = this.toWcs(point);
    return new OCS(this.uz).fromWcs(wpoint);
  }

  /**
   * Returns iterable of OCS vectors for UCS `points`. The OCS is defined by the
   * z-axis of the UCS.
   *
   * @param points iterable of UCS vertices
   */
  *pointsToOcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    const ocs = new OCS(this.uz);
    for (const point of points) {
      yield ocs.fromWcs(this.toWcs(point));
    }
  }

  /**
   * Transforms `angle` from current UCS to the parent coordinate system (most
   * likely the WCS) including the transformation to the OCS established by the
   * extrusion vector {@link UCS.uz}.
   *
   * @param angle in UCS in degrees
   */
  toOcsAngleDeg(angle: number): number {
    return this.ucsDirectionToOcsDirection(Vec3.fromDegAngle(angle)).angleDeg;
  }

  /**
   * Transforms `angle` from current UCS to the parent coordinate system (most
   * likely the WCS) including the transformation to the OCS established by the
   * extrusion vector {@link UCS.uz}.
   *
   * @param angle in UCS in radians
   */
  toOcsAngleRad(angle: number): number {
    return this.ucsDirectionToOcsDirection(Vec3.fromAngle(angle)).angle;
  }

  /**
   * Transforms UCS `direction` vector into OCS direction vector of the parent
   * coordinate system (most likely the WCS), target OCS is defined by the UCS
   * z-axis.
   */
  ucsDirectionToOcsDirection(direction: Vec3): Vec3 {
    return new OCS(this.uz).fromWcs(this.directionToWcs(direction));
  }

  /**
   * Returns a new rotated UCS, with the same origin as the source UCS. The
   * rotation vector is located in the origin and has WCS coordinates e.g.
   * (0, 0, 1) is the WCS z-axis as rotation vector.
   *
   * @param axis arbitrary rotation axis as vector in WCS
   * @param angle rotation angle in radians
   */
  rotate(axis: UVec, angle: number): UCS {
    const t = Matrix44.axisRotate(new Vec3(axis), angle);
    const [ux, uy, uz] = [...t.transformVertices([this.ux, this.uy, this.uz])];
    return new UCS(this.origin, ux, uy, uz);
  }

  /**
   * Returns a new rotated UCS, rotation axis is the local x-axis.
   *
   * @param angle rotation angle in radians
   */
  rotateLocalX(angle: number): UCS {
    const t = Matrix44.axisRotate(this.ux, angle);
    const [uy, uz] = [...t.transformVertices([this.uy, this.uz])];
    return new UCS(this.origin, this.ux, uy, uz);
  }

  /**
   * Returns a new rotated UCS, rotation axis is the local y-axis.
   *
   * @param angle rotation angle in radians
   */
  rotateLocalY(angle: number): UCS {
    const t = Matrix44.axisRotate(this.uy, angle);
    const [ux, uz] = [...t.transformVertices([this.ux, this.uz])];
    return new UCS(this.origin, ux, this.uy, uz);
  }

  /**
   * Returns a new rotated UCS, rotation axis is the local z-axis.
   *
   * @param angle rotation angle in radians
   */
  rotateLocalZ(angle: number): UCS {
    const t = Matrix44.axisRotate(this.uz, angle);
    const [ux, uy] = [...t.transformVertices([this.ux, this.uy])];
    return new UCS(this.origin, ux, uy, this.uz);
  }

  /**
   * Shifts current UCS by `delta` vector and returns `self`.
   *
   * @param delta shifting vector
   */
  shift(delta: UVec): UCS {
    this.origin = this.origin.add(new Vec3(delta));
    return this;
  }

  /**
   * Place current UCS at new origin `location` and returns `self`.
   *
   * @param location new origin in WCS
   */
  moveto(location: UVec): UCS {
    this.origin = new Vec3(location);
    return this;
  }

  /**
   * General inplace transformation interface, returns `self` (floating
   * interface).
   *
   * @param m 4x4 transformation matrix ({@link Matrix44})
   */
  transform(m: Matrix44): UCS {
    this.matrix.imul(m);
    return this;
  }

  /** Returns `true` if cartesian coordinate system. */
  get isCartesian(): boolean {
    return this.matrix.isCartesian;
  }

  /**
   * Returns a new UCS defined by the origin, the x-axis vector and an arbitrary
   * point in the xy-plane.
   */
  static fromXAxisAndPointInXy(origin: UVec, axis: UVec, point: UVec): UCS {
    const xAxis = new Vec3(axis);
    const zAxis = xAxis.cross(new Vec3(point).sub(origin));
    return new UCS(origin, xAxis, null, zAxis);
  }

  /**
   * Returns a new UCS defined by the origin, the x-axis vector and an arbitrary
   * point in the xz-plane.
   */
  static fromXAxisAndPointInXz(origin: UVec, axis: UVec, point: UVec): UCS {
    const xAxis = new Vec3(axis);
    const xzVector = new Vec3(point).sub(origin);
    const yAxis = xzVector.cross(xAxis);
    return new UCS(origin, xAxis, yAxis);
  }

  /**
   * Returns a new UCS defined by the origin, the y-axis vector and an arbitrary
   * point in the xy-plane.
   */
  static fromYAxisAndPointInXy(origin: UVec, axis: UVec, point: UVec): UCS {
    const yAxis = new Vec3(axis);
    const xyVector = new Vec3(point).sub(origin);
    const zAxis = xyVector.cross(yAxis);
    return new UCS(origin, null, yAxis, zAxis);
  }

  /**
   * Returns a new UCS defined by the origin, the y-axis vector and an arbitrary
   * point in the yz-plane.
   */
  static fromYAxisAndPointInYz(origin: UVec, axis: UVec, point: UVec): UCS {
    const yAxis = new Vec3(axis);
    const yzVector = new Vec3(point).sub(origin);
    const xAxis = yzVector.cross(yAxis);
    return new UCS(origin, xAxis, yAxis);
  }

  /**
   * Returns a new UCS defined by the origin, the z-axis vector and an arbitrary
   * point in the xz-plane.
   */
  static fromZAxisAndPointInXz(origin: UVec, axis: UVec, point: UVec): UCS {
    const zAxis = new Vec3(axis);
    const yAxis = zAxis.cross(new Vec3(point).sub(origin));
    return new UCS(origin, null, yAxis, zAxis);
  }

  /**
   * Returns a new UCS defined by the origin, the z-axis vector and an arbitrary
   * point in the yz-plane.
   */
  static fromZAxisAndPointInYz(origin: UVec, axis: UVec, point: UVec): UCS {
    const zAxis = new Vec3(axis);
    const yzVector = new Vec3(point).sub(origin);
    const xAxis = yzVector.cross(zAxis);
    return new UCS(origin, xAxis, null, zAxis);
  }

  /** Render axis as 3D lines into a `layout`. */
  renderAxis(layout: RenderLayout, length = 1, colors: RGB = new RGB(1, 3, 5)): void {
    renderAxis(
      layout,
      this.origin,
      [
        this.toWcs(X_AXIS.mul(length)),
        this.toWcs(Y_AXIS.mul(length)),
        this.toWcs(Z_AXIS.mul(length)),
      ],
      colors,
    );
  }
}

/**
 * UCS is equal to the WCS and OCS (extrusion = 0, 0, 1).
 *
 * PORT: upstream's pass-through methods return the *same* object they receive
 * (a plain tuple stays a tuple). To satisfy the `Vec3` return types the ports
 * normalize the input to a fresh `Vec3`; the result is value-identical.
 */
export class PassTroughUCS extends UCS {
  constructor() {
    super();
  }

  override toWcs(point: UVec): Vec3 {
    // PORT: upstream is a pure pass-through returning the point unchanged,
    // including a null/undefined "unset" point3d (e.g. an unset `text_midpoint`
    // round-tripped by DimensionRenderer.transform_ucs_to_wcs). Preserve that so
    // callers do not crash where upstream simply returns None.
    return (point == null ? point : new Vec3(point)) as Vec3;
  }

  override *pointsToWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    for (const point of points) {
      yield new Vec3(point);
    }
  }

  override toOcs(point: UVec): Vec3 {
    // PORT: pure pass-through, see `toWcs` above.
    return (point == null ? point : new Vec3(point)) as Vec3;
  }

  override *pointsToOcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    for (const point of points) {
      yield new Vec3(point);
    }
  }

  override toOcsAngleDeg(angle: number): number {
    return angle;
  }

  override toOcsAngleRad(angle: number): number {
    return angle;
  }

  override fromWcs(point: UVec): Vec3 {
    return new Vec3(point);
  }

  override *pointsFromWcs(points: Iterable<UVec>): IterableIterator<Vec3> {
    for (const point of points) {
      yield new Vec3(point);
    }
  }
}
