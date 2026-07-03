// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/ellipse.py — ConstructionEllipse.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec3, NULLVEC, X_AXIS, Z_AXIS } from "./vector.js";
import type { UVec } from "./vector.js";
import { Matrix44 } from "./matrix44.js";
import { OCS } from "./ucs.js";
import { arcAngleSpanRad } from "./construct.js";
import { distancePointLine3d } from "./construct3d.js";
import { enclosingAngles } from "./construct2d.js";
import { isClose } from "../python.js";
import type { Ellipse } from "../entities/ellipse.js";
import type { BaseLayout } from "../layouts/base.js";

// Upstream `__all__` is mirrored as this module's named exports.

const TAU = 2.0 * Math.PI; // math.tau
const QUARTER_PARAMS = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
const HALF_PI = Math.PI / 2.0;

const radians = (deg: number): number => (deg * Math.PI) / 180.0;

/** CPython float.__mod__: result has the sign of the divisor, exact fmod-based. */
function pyFloatMod(a: number, b: number): number {
  let mod = a % b;
  if (mod !== 0 && b < 0 !== mod < 0) {
    mod += b;
  }
  return mod;
}

/** np.linspace(start, stop, num) with endpoint=True. */
function* linspace(
  start: number,
  stop: number,
  num: number,
): IterableIterator<number> {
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

/**
 * Construction tool for 3D ellipsis.
 */
export class ConstructionEllipse {
  center: Vec3;
  majorAxis: Vec3;
  extrusion: Vec3;
  ratio: number;
  startParam: number;
  endParam: number;
  minorAxis: Vec3;

  /**
   * @param center 3D center point
   * @param majorAxis major axis as 3D vector
   * @param extrusion normal vector of ellipse plane
   * @param ratio ratio of minor axis to major axis
   * @param startParam start param in radians
   * @param endParam end param in radians
   * @param ccw is counter-clockwise flag - swaps start- and end param if `false`
   */
  constructor(
    center: UVec = NULLVEC,
    majorAxis: UVec = X_AXIS,
    extrusion: UVec = Z_AXIS,
    ratio = 1,
    startParam = 0,
    endParam = TAU,
    ccw = true,
  ) {
    this.center = new Vec3(center);
    this.majorAxis = new Vec3(majorAxis);
    if (this.majorAxis.isclose(NULLVEC)) {
      throw new Error("Invalid major axis (null vector).");
    }
    this.extrusion = new Vec3(extrusion);
    if (this.majorAxis.isclose(NULLVEC)) {
      throw new Error("Invalid extrusion vector (null vector).");
    }
    this.ratio = Number(ratio);
    this.startParam = Number(startParam);
    this.endParam = Number(endParam);
    if (!ccw) {
      [this.startParam, this.endParam] = [this.endParam, this.startParam];
    }
    this.minorAxis = minorAxis(this.majorAxis, this.extrusion, this.ratio);
  }

  /**
   * Returns `ConstructionEllipse` from arc or circle.
   *
   * Arc and Circle parameters defined in OCS.
   *
   * @param center center in OCS
   * @param radius arc or circle radius
   * @param extrusion OCS extrusion vector
   * @param startAngle start angle in degrees
   * @param endAngle end angle in degrees
   * @param ccw arc curve goes counter clockwise from start to end if `true`
   */
  static fromArc(
    center: UVec = NULLVEC,
    radius = 1,
    extrusion: UVec = Z_AXIS,
    startAngle = 0,
    endAngle = 360,
    ccw = true,
  ): ConstructionEllipse {
    radius = Math.abs(radius);
    if (NULLVEC.isclose(new Vec3(extrusion))) {
      throw new Error(`Invalid extrusion: ${new Vec3(extrusion).toString()}`);
    }
    const ratio = 1.0;
    const ocs = new OCS(extrusion);
    const wcsCenter = ocs.toWcs(center);
    // Major axis along the OCS x-axis.
    const wcsMajorAxis = ocs.toWcs(new Vec3(radius, 0, 0));
    // No further adjustment of start- and end angle required.
    const startParam = radians(startAngle);
    const endParam = radians(endAngle);
    return new ConstructionEllipse(
      wcsCenter,
      wcsMajorAxis,
      extrusion,
      ratio,
      startParam,
      endParam,
      Boolean(ccw),
    );
  }

  /** Returns a copy of this ellipse (Python `__copy__`). */
  copy(): ConstructionEllipse {
    return new ConstructionEllipse(
      this.center,
      this.majorAxis,
      this.extrusion,
      this.ratio,
      this.startParam,
      this.endParam,
    );
  }

  /** Returns start point of ellipse as Vec3. */
  get startPoint(): Vec3 {
    return vertex(
      this.startParam,
      this.majorAxis,
      this.minorAxis,
      this.center,
      this.ratio,
    );
  }

  /** Returns end point of ellipse as Vec3. */
  get endPoint(): Vec3 {
    return vertex(
      this.endParam,
      this.majorAxis,
      this.minorAxis,
      this.center,
      this.ratio,
    );
  }

  /**
   * Returns required DXF attributes to build an ELLIPSE entity.
   *
   * Entity ELLIPSE has always a ratio in range from 1e-6 to 1.
   */
  dxfattribs(): Record<string, unknown> {
    let e: ConstructionEllipse;
    if (this.ratio > 1) {
      e = this.copy();
      e.swapAxis();
    } else {
      e = this;
    }
    return {
      center: e.center,
      major_axis: e.majorAxis,
      extrusion: e.extrusion,
      ratio: Math.max(e.ratio, 1e-6),
      start_param: e.startParam,
      end_param: e.endParam,
    };
  }

  /**
   * Yields main axis points of ellipse in the range from start- to end param.
   */
  *mainAxisPoints(): IterableIterator<Vec3> {
    const start = this.startParam;
    const end = this.endParam;
    for (const param of QUARTER_PARAMS) {
      if (enclosingAngles(param, start, end)) {
        yield vertex(
          param,
          this.majorAxis,
          this.minorAxis,
          this.center,
          this.ratio,
        );
      }
    }
  }

  /** Transform ellipse in place by transformation matrix `m`. */
  transform(m: Matrix44): void {
    const newCenter = m.transform(this.center);
    // 2021-01-28 removed % math.tau
    const oldStartParam = this.startParam;
    let startParam = this.startParam;
    const oldEndParam = this.endParam;
    let endParam = this.endParam;
    const oldMinorAxis = minorAxis(this.majorAxis, this.extrusion, this.ratio);
    const transformed = [
      ...m.transformDirections([this.majorAxis, oldMinorAxis]),
    ];
    let newMajorAxis: Vec3 = transformed[0]!;
    let newMinorAxis: Vec3 = transformed[1]!;
    // Original ellipse parameters stay untouched until end of transformation
    const dotProduct = newMajorAxis
      .normalize()
      .dot(newMinorAxis.normalize());
    let newRatio: number;
    let newExtrusion: Vec3;
    let adjustParams: boolean;
    if (Math.abs(dotProduct) > 1e-6) {
      let r: number;
      [newMajorAxis, newMinorAxis, r] = rytzAxisConstruction(
        newMajorAxis,
        newMinorAxis,
      );
      newRatio = r;
      newExtrusion = newMajorAxis.cross(newMinorAxis).normalize();
      adjustParams = true;
    } else {
      // New axis are nearly orthogonal:
      newRatio = newMinorAxis.magnitude / newMajorAxis.magnitude;
      // New normal vector:
      newExtrusion = newMajorAxis.cross(newMinorAxis).normalize();
      // Calculate exact minor axis:
      newMinorAxis = minorAxis(newMajorAxis, newExtrusion, newRatio);
      adjustParams = false;
    }

    if (adjustParams && !isClose(startParam, endParam, 1e-9, 1e-9)) {
      // open ellipse, adjusting start- and end parameter
      const xAxis = newMajorAxis.normalize();
      const yAxis = newMinorAxis.normalize();
      // TODO: use ellipse_param_span()?
      //  2021-01-28 this is possibly the source of errors!
      const oldParamSpan = pyFloatMod(endParam - startParam, TAU);

      const param = (vec: Vec3): number => {
        const dy = yAxis.dot(vec) / newRatio; // adjust to circle
        const dx = xAxis.dot(vec);
        return pyFloatMod(Math.atan2(dy, dx), TAU);
      };

      // transformed start- and end point of old ellipse
      const startPoint = m.transform(
        vertex(
          startParam,
          this.majorAxis,
          oldMinorAxis,
          this.center,
          this.ratio,
        ),
      );
      const endPoint = m.transform(
        vertex(
          endParam,
          this.majorAxis,
          oldMinorAxis,
          this.center,
          this.ratio,
        ),
      );

      startParam = param(startPoint.sub(newCenter));
      endParam = param(endPoint.sub(newCenter));

      // Test if drawing the correct side of the curve
      if (!isClose(oldParamSpan, Math.PI, 1e-9, 1e-9)) {
        // Equal param span check works well, except for a span of exact pi
        // (180 deg).
        const newParamSpan = pyFloatMod(endParam - startParam, TAU);
        if (!isClose(oldParamSpan, newParamSpan, 1e-9, 1e-9)) {
          [startParam, endParam] = [endParam, startParam];
        }
      } else {
        // param span is exact pi (180 deg)
        // expensive but it seem to work:
        const oldChkPoint = m.transform(
          vertex(
            midParam(oldStartParam, oldEndParam),
            this.majorAxis,
            oldMinorAxis,
            this.center,
            this.ratio,
          ),
        );
        const newChkPoint = vertex(
          midParam(startParam, endParam),
          newMajorAxis,
          newMinorAxis,
          newCenter,
          newRatio,
        );
        if (!oldChkPoint.isclose(newChkPoint, 1e-9, 1e-9)) {
          [startParam, endParam] = [endParam, startParam];
        }
      }
    }

    if (newRatio > 1) {
      newMajorAxis = minorAxis(newMajorAxis, newExtrusion, newRatio);
      newRatio = 1.0 / newRatio;
      newMinorAxis = minorAxis(newMajorAxis, newExtrusion, newRatio);
      if (!(isClose(startParam, 0) && isClose(endParam, TAU))) {
        startParam -= HALF_PI;
        endParam -= HALF_PI;
      }
    }

    // TODO: remove normalize start- and end params?
    //  2021-01-28 this is possibly the source of errors!
    startParam = pyFloatMod(startParam, TAU);
    endParam = pyFloatMod(endParam, TAU);
    if (isClose(startParam, endParam)) {
      startParam = 0.0;
      endParam = TAU;
    }

    this.center = newCenter;
    this.majorAxis = newMajorAxis;
    this.minorAxis = newMinorAxis;
    this.extrusion = newExtrusion;
    this.ratio = newRatio;
    this.startParam = startParam;
    this.endParam = endParam;
  }

  /**
   * Returns the counter-clockwise params span from start- to end param, see
   * also `ellipseParamSpan` for more information.
   */
  get paramSpan(): number {
    return arcAngleSpanRad(this.startParam, this.endParam);
  }

  /**
   * Returns `num` params from start- to end param in counter-clockwise order.
   *
   * All params are normalized in the range from [0, 2π).
   */
  *params(num: number): IterableIterator<number> {
    yield* getParams(this.startParam, this.endParam, num);
  }

  /**
   * Yields vertices on ellipse for iterable `params` in WCS.
   *
   * @param params param values in the range from [0, 2π) in radians, param
   *   goes counter-clockwise around the extrusion vector, major_axis = local
   *   x-axis = 0 rad.
   */
  *vertices(params: Iterable<number>): IterableIterator<Vec3> {
    const center = this.center;
    const ratio = this.ratio;
    const xAxis = this.majorAxis.normalize();
    const yAxis = this.minorAxis.normalize();
    const radiusX = this.majorAxis.magnitude;
    const radiusY = radiusX * ratio;

    for (const param of params) {
      const x = xAxis.mul(Math.cos(param) * radiusX);
      const y = yAxis.mul(Math.sin(param) * radiusY);
      yield center.add(x).add(y);
    }
  }

  /**
   * Adaptive recursive flattening. The argument `segments` is the minimum
   * count of approximation segments, if the distance from the center of the
   * approximation segment to the curve is bigger than `distance` the segment
   * will be subdivided. Returns a closed polygon for a full ellipse:
   * start vertex == end vertex.
   *
   * @param distance maximum distance from the projected curve point onto the
   *   segment chord.
   * @param segments minimum segment count
   */
  *flattening(distance: number, segments = 4): IterableIterator<Vec3> {
    const xAxis = this.majorAxis.normalize();
    const yAxis = this.minorAxis.normalize();
    const radiusX = this.majorAxis.magnitude;
    const radiusY = radiusX * this.ratio;

    const vertex_ = (p: number): Vec3 => {
      const x = xAxis.mul(Math.cos(p) * radiusX);
      const y = yAxis.mul(Math.sin(p) * radiusY);
      return this.center.add(x).add(y);
    };

    function* subdiv(
      s: Vec3,
      e: Vec3,
      sParam: number,
      eParam: number,
    ): IterableIterator<Vec3> {
      const mParam = (sParam + eParam) * 0.5;
      const mid = vertex_(mParam);
      const d = distancePointLine3d(mid, s, e);
      if (d < distance) {
        yield e;
      } else {
        yield* subdiv(s, mid, sParam, mParam);
        yield* subdiv(mid, e, mParam, eParam);
      }
    }

    const delta = this.paramSpan / segments;
    if (delta === 0.0) {
      return;
    }

    let param = pyFloatMod(this.startParam, TAU);
    let endParam: number;
    if (isClose(this.endParam, TAU)) {
      endParam = TAU;
    } else {
      endParam = pyFloatMod(this.endParam, TAU);
    }

    if (isClose(param, endParam)) {
      return;
    } else if (param > endParam) {
      endParam += TAU;
    }

    let startPoint = vertex_(param);
    yield startPoint;
    while (param < endParam) {
      let nextEndParam = param + delta;
      if (isClose(nextEndParam, endParam)) {
        nextEndParam = endParam;
      }
      const endPoint = vertex_(nextEndParam);
      yield* subdiv(startPoint, endPoint, param, nextEndParam);
      param = nextEndParam;
      startPoint = endPoint;
    }
  }

  /**
   * Yields ellipse params for all given `vertices`.
   *
   * The vertex don't have to be exact on the ellipse curve or in the range
   * from start- to end param or even in the ellipse plane. Param is calculated
   * from the intersection point of the ray projected on the ellipse plane from
   * the center of the ellipse through the vertex.
   *
   * Warning: An input for start- and end vertex at param 0 and 2π return
   * unpredictable results because of floating point inaccuracy, sometimes 0
   * and sometimes 2π.
   */
  *paramsFromVertices(vertices: Iterable<UVec>): IterableIterator<number> {
    const xAxis = this.majorAxis.normalize();
    const yAxis = this.minorAxis.normalize();
    const ratio = this.ratio;
    const center = this.center;
    for (let v of Vec3.generate(vertices)) {
      v = v.sub(center);
      yield pyFloatMod(Math.atan2(yAxis.dot(v) / ratio, xAxis.dot(v)), TAU);
    }
  }

  /**
   * Yields tangents on ellipse for iterable `params` in WCS as direction
   * vectors.
   *
   * @param params param values in the range from [0, 2π] in radians, param
   *   goes counter-clockwise around the extrusion vector, major_axis = local
   *   x-axis = 0 rad.
   */
  *tangents(params: Iterable<number>): IterableIterator<Vec3> {
    const ratio = this.ratio;
    const xAxis = this.majorAxis.normalize();
    const yAxis = this.minorAxis.normalize();

    for (const param of params) {
      const x = xAxis.mul(-Math.sin(param));
      const y = yAxis.mul(Math.cos(param) * ratio);
      yield x.add(y).normalize();
    }
  }

  /** Swap axis and adjust start- and end parameter. */
  swapAxis(): void {
    this.majorAxis = this.minorAxis;
    const ratio = 1.0 / this.ratio;
    this.ratio = Math.max(ratio, 1e-6);
    this.minorAxis = minorAxis(this.majorAxis, this.extrusion, this.ratio);

    const startParam = this.startParam;
    const endParam = this.endParam;
    if (isClose(startParam, 0) && isClose(endParam, TAU)) {
      return;
    }
    this.startParam = pyFloatMod(startParam - HALF_PI, TAU);
    this.endParam = pyFloatMod(endParam - HALF_PI, TAU);
  }

  /**
   * Add ellipse as DXF Ellipse entity to a layout.
   *
   * @param layout destination layout as `BaseLayout` object
   * @param dxfattribs additional DXF attributes for the ELLIPSE entity
   */
  addToLayout(
    layout: BaseLayout,
    dxfattribs?: Record<string, unknown>,
  ): Ellipse {
    // PORT: upstream builds `Ellipse.new(dxfattribs=self.dxfattribs())` and adds
    // it to the layout. A static `entities.Ellipse` import from `math/` would
    // create a math→entities import cycle, so — like `ConstructionArc` — the
    // ELLIPSE is created through the layout's `addEllipse` factory instead
    // (`self.dxfattribs()` overrides any user attribs, matching upstream).
    const attribs = this.dxfattribs();
    return layout.addEllipse(
      attribs.center as UVec,
      attribs.major_axis as UVec,
      attribs.ratio as number,
      attribs.start_param as number,
      attribs.end_param as number,
      { ...(dxfattribs ?? {}), extrusion: attribs.extrusion },
    ) as Ellipse;
  }

  /**
   * Returns ellipse parameters as OCS representation.
   *
   * OCS elevation is stored in `center.z`.
   */
  toOcs(): ConstructionEllipse {
    const ocs = new OCS(this.extrusion);
    return new ConstructionEllipse(
      ocs.fromWcs(this.center),
      ocs.fromWcs(this.majorAxis).replace(undefined, undefined, 0.0),
      Z_AXIS,
      this.ratio,
      this.startParam,
      this.endParam,
    );
  }
}

function midParam(start: number, end: number): number {
  if (end < start) {
    end += TAU;
  }
  return (start + end) / 2.0;
}

function minorAxis(major: Vec3, extrusion: Vec3, ratio: number): Vec3 {
  return extrusion.cross(major).normalize(major.magnitude * ratio);
}

function vertex(
  param: number,
  major: Vec3,
  minor: Vec3,
  center: Vec3,
  ratio: number,
): Vec3 {
  const xAxis = major.normalize();
  const yAxis = minor.normalize();
  const radiusX = major.magnitude;
  const radiusY = radiusX * ratio;
  const x = xAxis.mul(Math.cos(param) * radiusX);
  const y = yAxis.mul(Math.sin(param) * radiusY);
  return center.add(x).add(y);
}

/**
 * Returns `num` params from start- to end param in counter-clockwise order.
 *
 * All params are normalized in the range from [0, 2π).
 */
function* getParams(
  start: number,
  end: number,
  num: number,
): IterableIterator<number> {
  if (num < 2) {
    throw new Error("num >= 2");
  }
  if (end <= start) {
    end += TAU;
  }
  for (const param of linspace(start, end, num)) {
    yield pyFloatMod(param, TAU);
  }
}

/**
 * Returns ellipse parameter for argument `angle`.
 *
 * @param ratio minor axis to major axis ratio as stored in the ELLIPSE entity
 *   (always <= 1).
 * @param angle angle between major axis and line from center to point on the
 *   ellipse
 * @returns the ellipse parameter in the range [0, 2π)
 */
export function angleToParam(ratio: number, angle: number): number {
  return pyFloatMod(
    Math.atan2(Math.sin(angle) / ratio, Math.cos(angle)),
    TAU,
  );
}

/**
 * Returns circle angle from ellipse parameter for argument `angle`.
 *
 * @param ratio minor axis to major axis ratio as stored in the ELLIPSE entity
 *   (always <= 1).
 * @param param ellipse parameter between major axis and point on the ellipse
 *   curve
 * @returns the circle angle in the range [0, 2π)
 */
export function paramToAngle(ratio: number, param: number): number {
  return Math.atan2(Math.sin(param) * ratio, Math.cos(param));
}

/**
 * The Rytz’s axis construction is a basic method of descriptive Geometry to
 * find the axes, the semi-major axis and semi-minor axis, starting from two
 * conjugated half-diameters.
 *
 * Given conjugated diameter `d1` is the vector from center C to point P and the
 * given conjugated diameter `d2` is the vector from center C to point Q. Center
 * of ellipse is always `(0, 0, 0)`. This algorithm works for 2D/3D vectors.
 *
 * @param d1 conjugated semi-major axis as `Vec3`
 * @param d2 conjugated semi-minor axis as `Vec3`
 * @returns Tuple of (major axis, minor axis, ratio)
 */
export function rytzAxisConstruction(
  d1: Vec3,
  d2: Vec3,
): [Vec3, Vec3, number] {
  const Q = new Vec3(d1); // vector CQ
  // calculate vector CP', location P'
  let P1: Vec3;
  if (isClose(d1.z, 0, 1e-9, 1e-9) && isClose(d2.z, 0, 1e-9, 1e-9)) {
    // Vec3.orthogonal() works only for vectors in the xy-plane!
    P1 = new Vec3(d2).orthogonal(false);
  } else {
    const extrusion = d1.cross(d2);
    P1 = extrusion.cross(d2).normalize(d2.magnitude);
  }

  const D = P1.lerp(Q); // vector CD, location D, midpoint of P'Q
  const radius = D.magnitude;
  const radiusVector = Q.sub(P1).normalize(radius); // direction vector P'Q
  const A = D.sub(radiusVector); // vector CA, location A
  const B = D.add(radiusVector); // vector CB, location B
  if (A.isclose(NULLVEC) || B.isclose(NULLVEC)) {
    throw new ArithmeticError(
      "Conjugated axis required, invalid source data.",
    );
  }
  const majorAxisLength = A.sub(Q).magnitude;
  const minorAxisLength = B.sub(Q).magnitude;
  if (isClose(majorAxisLength, 0.0) || isClose(minorAxisLength, 0.0)) {
    throw new ArithmeticError(
      "Conjugated axis required, invalid source data.",
    );
  }
  const ratio = minorAxisLength / majorAxisLength;
  const major = B.normalize(majorAxisLength);
  const minor = A.normalize(minorAxisLength);
  return [major, minor, ratio];
}

/** Python's `ArithmeticError` — raised by rytzAxisConstruction. */
export class ArithmeticError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "ArithmeticError";
  }
}
