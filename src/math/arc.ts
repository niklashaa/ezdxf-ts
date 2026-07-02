// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/arc.py — ConstructionArc.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
import { enclosingAngles } from "./construct2d.js";
import { ConstructionCircle } from "./circle.js";
import { ConstructionRay, ConstructionLine } from "./line.js";
import type { UCS } from "./ucs.js";
import { pyMod } from "../python.js";

// Upstream `__all__` is mirrored as this module's named exports.

const QUARTER_ANGLES = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];

const radians = (deg: number): number => (deg * Math.PI) / 180.0;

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
 * Construction tool for 2D arcs.
 *
 * `ConstructionArc` represents a 2D arc in the xy-plane, use an UCS to place a
 * DXF Arc entity in 3D space, see method `addToLayout`.
 */
export class ConstructionArc {
  center: Vec2;
  radius: number;
  startAngle!: number;
  endAngle!: number;

  /**
   * @param center center point as `Vec2` compatible object
   * @param radius radius
   * @param startAngle start angle in degrees
   * @param endAngle end angle in degrees
   * @param isCounterClockwise swaps start- and end angle if `false`
   */
  constructor(
    center: UVec = [0, 0],
    radius = 1.0,
    startAngle = 0.0,
    endAngle = 360.0,
    isCounterClockwise: boolean | null = true,
  ) {
    this.center = new Vec2(center);
    this.radius = radius;
    if (isCounterClockwise) {
      this.startAngle = startAngle;
      this.endAngle = endAngle;
    } else {
      this.startAngle = endAngle;
      this.endAngle = startAngle;
    }
  }

  /** start point of arc as `Vec2`. */
  get startPoint(): Vec2 {
    return this.center.add(Vec2.fromDegAngle(this.startAngle, this.radius));
  }

  /** end point of arc as `Vec2`. */
  get endPoint(): Vec2 {
    return this.center.add(Vec2.fromDegAngle(this.endAngle, this.radius));
  }

  /** Returns `true` if the arc passes the x-axis (== 0 degree). */
  get isPassingZero(): boolean {
    return this.startAngle > this.endAngle;
  }

  get circle(): ConstructionCircle {
    return new ConstructionCircle(this.center, this.radius);
  }

  /** bounding box of arc as `BoundingBox2d`. */
  get boundingBox(): BoundingBox2d {
    const bbox = new BoundingBox2d([this.startPoint, this.endPoint]);
    bbox.extend(this.mainAxisPoints());
    return bbox;
  }

  /**
   * Returns `num` angles from start- to end angle in degrees in
   * counter-clockwise order.
   *
   * All angles are normalized in the range from [0, 360).
   */
  *angles(num: number): IterableIterator<number> {
    if (num < 2) {
      throw new Error("num >= 2");
    }
    const start = pyMod(this.startAngle, 360);
    let stop = pyMod(this.endAngle, 360);
    if (stop <= start) {
      stop += 360;
    }
    for (const angle of linspace(start, stop, num)) {
      yield pyMod(angle, 360);
    }
  }

  /** Returns angle span of arc from start- to end param. */
  get angleSpan(): number {
    let end = this.endAngle;
    if (end < this.startAngle) {
      end += 360.0;
    }
    return end - this.startAngle;
  }

  /**
   * Yields vertices on arc for angles in iterable `a` in WCS as location
   * vectors.
   *
   * @param a angles in the range from 0 to 360 in degrees, arc goes
   *   counter clockwise around the z-axis, WCS x-axis = 0 deg.
   */
  *vertices(a: Iterable<number>): IterableIterator<Vec2> {
    const center = this.center;
    const radius = this.radius;
    for (const angle of a) {
      yield center.add(Vec2.fromDegAngle(angle, radius));
    }
  }

  /**
   * Approximate the arc by vertices in WCS, argument `sagitta` is the max.
   * distance from the center of an arc segment to the center of its chord.
   */
  *flattening(sagitta: number): IterableIterator<Vec2> {
    const radius = Math.abs(this.radius);
    if (radius > 0) {
      let start = this.startAngle;
      let stop = this.endAngle;
      if (isClose(start, stop)) {
        return;
      }
      start = pyMod(start, 360);
      stop = pyMod(stop, 360);
      if (stop <= start) {
        stop += 360;
      }
      const angleSpan = radians(stop - start);
      const count = arcSegmentCount(radius, angleSpan, sagitta);
      yield* this.vertices(linspace(start, stop, count + 1));
    }
  }

  /**
   * Yields tangents on arc for angles in iterable `a` in WCS as direction
   * vectors.
   *
   * @param a angles in the range from 0 to 360 in degrees, arc goes
   *   counter-clockwise around the z-axis, WCS x-axis = 0 deg.
   */
  *tangents(a: Iterable<number>): IterableIterator<Vec2> {
    for (const angle of a) {
      const r = radians(angle);
      yield new Vec2(-Math.sin(r), Math.cos(r));
    }
  }

  *mainAxisPoints(): IterableIterator<Vec2> {
    const center = this.center;
    const radius = this.radius;
    const start = radians(this.startAngle);
    const end = radians(this.endAngle);
    for (const angle of QUARTER_ANGLES) {
      if (enclosingAngles(angle, start, end)) {
        yield center.add(Vec2.fromAngle(angle, radius));
      }
    }
  }

  /**
   * Move arc about `dx` in x-axis and about `dy` in y-axis, returns `self`
   * (floating interface).
   */
  translate(dx: number, dy: number): ConstructionArc {
    this.center = this.center.add(new Vec2(dx, dy));
    return this;
  }

  /**
   * Scale arc inplace uniform about `s` in x- and y-axis, returns `self`
   * (floating interface).
   */
  scaleUniform(s: number): ConstructionArc {
    this.radius *= Number(s);
    return this;
  }

  /**
   * Rotate arc inplace about z-axis, returns `self` (floating interface).
   *
   * @param angle rotation angle in degrees
   */
  rotateZ(angle: number): ConstructionArc {
    this.startAngle += angle;
    this.endAngle += angle;
    return this;
  }

  /** Returns the start angle in radians. */
  get startAngleRad(): number {
    return radians(this.startAngle);
  }

  /** Returns the end angle in radians. */
  get endAngleRad(): number {
    return radians(this.endAngle);
  }

  static validateStartAndEndPoint(
    startPoint: UVec,
    endPoint: UVec,
  ): [Vec2, Vec2] {
    const _startPoint = new Vec2(startPoint);
    const _endPoint = new Vec2(endPoint);
    if (_startPoint.isEqual(_endPoint)) {
      throw new Error("Start- and end point have to be different points.");
    }
    return [_startPoint, _endPoint];
  }

  /**
   * Create arc from two points and enclosing angle. Additional precondition:
   * arc goes by default in counter-clockwise orientation from `startPoint` to
   * `endPoint`, can be changed by `ccw` = `false`.
   *
   * @param startPoint start point as `Vec2` compatible object
   * @param endPoint end point as `Vec2` compatible object
   * @param angle enclosing angle in degrees
   * @param ccw counter-clockwise direction if `true`
   */
  static from2pAngle(
    startPoint: UVec,
    endPoint: UVec,
    angle: number,
    ccw = true,
  ): ConstructionArc {
    let [_startPoint, _endPoint] = ConstructionArc.validateStartAndEndPoint(
      startPoint,
      endPoint,
    );
    angle = radians(angle);
    if (angle === 0) {
      throw new Error("Angle can not be 0.");
    }
    if (ccw === false) {
      [_startPoint, _endPoint] = [_endPoint, _startPoint];
    }
    const alpha2 = angle / 2.0;
    const distance = _endPoint.distance(_startPoint);
    const distance2 = distance / 2.0;
    const radius = distance2 / Math.sin(alpha2);
    const height = distance2 / Math.tan(alpha2);
    const midPoint = _endPoint.lerp(_startPoint, 0.5);

    const distanceVector = _endPoint.sub(_startPoint);
    const heightVector = distanceVector.orthogonal().normalize(height);
    const center = midPoint.add(heightVector);

    return new ConstructionArc(
      center,
      radius,
      _startPoint.sub(center).angleDeg,
      _endPoint.sub(center).angleDeg,
      true,
    );
  }

  /**
   * Create arc from two points and arc radius. Additional precondition: arc
   * goes by default in counter-clockwise orientation from `startPoint` to
   * `endPoint` can be changed by `ccw` = `false`.
   *
   * The parameter `centerIsLeft` defines if the center of the arc is left or
   * right of the line from `startPoint` to `endPoint`. Parameter `ccw` =
   * `false` swaps start- and end point, which also inverts the meaning of
   * `centerIsLeft`.
   *
   * @param startPoint start point as `Vec2` compatible object
   * @param endPoint end point as `Vec2` compatible object
   * @param radius arc radius
   * @param ccw counter-clockwise direction if `true`
   * @param centerIsLeft center point of arc is left of line from start- to
   *   end point if `true`
   */
  static from2pRadius(
    startPoint: UVec,
    endPoint: UVec,
    radius: number,
    ccw = true,
    centerIsLeft = true,
  ): ConstructionArc {
    let [_startPoint, _endPoint] = ConstructionArc.validateStartAndEndPoint(
      startPoint,
      endPoint,
    );
    radius = Number(radius);
    if (radius <= 0) {
      throw new Error("Radius has to be > 0.");
    }
    if (ccw === false) {
      [_startPoint, _endPoint] = [_endPoint, _startPoint];
    }

    const midPoint = _endPoint.lerp(_startPoint, 0.5);
    const distance = _endPoint.distance(_startPoint);
    const distance2 = distance / 2.0;
    const height = Math.sqrt(radius ** 2 - distance2 ** 2);
    const center = midPoint.add(
      _endPoint
        .sub(_startPoint)
        .orthogonal(centerIsLeft)
        .normalize(height),
    );

    return new ConstructionArc(
      center,
      radius,
      _startPoint.sub(center).angleDeg,
      _endPoint.sub(center).angleDeg,
      true,
    );
  }

  /**
   * Create arc from three points. Additional precondition: arc goes in
   * counter-clockwise orientation from `startPoint` to `endPoint`.
   *
   * @param startPoint start point as `Vec2` compatible object
   * @param endPoint end point as `Vec2` compatible object
   * @param defPoint additional definition point as `Vec2` compatible object
   * @param ccw counter-clockwise direction if `true`
   */
  static from3p(
    startPoint: UVec,
    endPoint: UVec,
    defPoint: UVec,
    ccw = true,
  ): ConstructionArc {
    const [_startPoint, _endPoint] = ConstructionArc.validateStartAndEndPoint(
      startPoint,
      endPoint,
    );
    const _defPoint = new Vec2(defPoint);
    if (_defPoint.isEqual(_startPoint) || _defPoint.isEqual(_endPoint)) {
      throw new Error("def_point has to be different to start- and end point");
    }

    const circle = ConstructionCircle.from3p(_startPoint, _endPoint, _defPoint);
    const center = new Vec2(circle.center);
    return new ConstructionArc(
      center,
      circle.radius,
      _startPoint.sub(center).angleDeg,
      _endPoint.sub(center).angleDeg,
      ccw,
    );
  }

  /**
   * Add arc as DXF Arc entity to a layout.
   *
   * Supports 3D arcs by using an UCS. A `ConstructionArc` is always defined in
   * the xy-plane, but by using an arbitrary UCS, the arc can be placed in 3D
   * space, automatically OCS transformation included.
   *
   * @param layout destination layout as `BaseLayout` object
   * @param ucs place arc in 3D space by `UCS` object
   * @param dxfattribs additional DXF attributes for the ARC entity
   */
  // PORT: entities/layouts not ported yet — signature preserved, tests for this
  // method are skipped (need ezdxf.new / modelspace).
  addToLayout(layout: any, ucs: UCS | null = null, dxfattribs?: any): any {
    const arc = layout.addArc({
      center: this.center,
      radius: this.radius,
      startAngle: this.startAngle,
      endAngle: this.endAngle,
      dxfattribs,
    });
    return ucs === null ? arc : arc.transform(ucs.matrix);
  }

  /**
   * Returns intersection points of arc and `ray` as sequence of `Vec2`
   * objects.
   *
   * @param ray intersection ray
   * @param absTol absolute tolerance for tests (e.g. test for tangents)
   */
  intersectRay(ray: ConstructionRay, absTol = 1e-10): Vec2[] {
    if (!(ray instanceof ConstructionRay)) {
      throw new Error("ray must be a ConstructionRay");
    }
    return this.circle
      .intersectRay(ray, absTol)
      .filter((point) => this.isPointInArcRange(point));
  }

  /**
   * Returns intersection points of arc and `line` as sequence of `Vec2`
   * objects.
   *
   * @param line intersection line
   * @param absTol absolute tolerance for tests (e.g. test for tangents)
   */
  intersectLine(line: ConstructionLine, absTol = 1e-10): Vec2[] {
    if (!(line instanceof ConstructionLine)) {
      throw new Error("line must be a ConstructionLine");
    }
    return this.circle
      .intersectLine(line, absTol)
      .filter((point) => this.isPointInArcRange(point));
  }

  /**
   * Returns intersection points of arc and `circle` as sequence of `Vec2`
   * objects.
   *
   * @param circle intersection circle
   * @param absTol absolute tolerance for tests
   */
  intersectCircle(circle: ConstructionCircle, absTol = 1e-10): Vec2[] {
    if (!(circle instanceof ConstructionCircle)) {
      throw new Error("circle must be a ConstructionCircle");
    }
    return this.circle
      .intersectCircle(circle, absTol)
      .filter((point) => this.isPointInArcRange(point));
  }

  /**
   * Returns intersection points of two arcs as sequence of `Vec2` objects.
   *
   * @param other other intersection arc
   * @param absTol absolute tolerance for tests
   */
  intersectArc(other: ConstructionArc, absTol = 1e-10): Vec2[] {
    if (!(other instanceof ConstructionArc)) {
      throw new Error("other must be a ConstructionArc");
    }
    return this.circle
      .intersectCircle(other.circle, absTol)
      .filter(
        (point) =>
          this.isPointInArcRange(point) && other.isPointInArcRange(point),
      );
  }

  isPointInArcRange(point: Vec2): boolean {
    // The point has to be on the circle defined by the arc, this is not tested
    // here! Helper tools to check intersections.
    const start = pyMod(this.startAngle, 360.0);
    const end = pyMod(this.endAngle, 360.0);
    const angle = pyMod(point.sub(this.center).angleDeg, 360.0);
    if (start > end) {
      // arc passes 0 degree
      return angle >= start || angle <= end;
    }
    return start <= angle && angle <= end;
  }
}

// math.isclose default: rel_tol=1e-9, abs_tol=0.0
function isClose(a: number, b: number): boolean {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(a - b);
  return diff <= Math.abs(1e-9 * b) || diff <= Math.abs(1e-9 * a);
}

/**
 * Returns the chord length for an arc defined by `radius` and the sagitta.
 *
 * @param radius arc radius
 * @param sagitta distance from the center of the arc to the center of its base
 */
export function arcChordLength(radius: number, sagitta: number): number {
  const inner = 2.0 * radius * sagitta - sagitta * sagitta;
  if (inner < 0.0) {
    // math.sqrt raises ValueError for negative arguments -> upstream returns 0.0
    return 0.0;
  }
  return 2.0 * Math.sqrt(inner);
}

/**
 * Returns the count of required segments for the approximation of an arc for a
 * given maximum sagitta.
 *
 * @param radius arc radius
 * @param angle angle span of the arc in radians
 * @param sagitta max. distance from the center of an arc segment to the center
 *   of its chord
 */
export function arcSegmentCount(
  radius: number,
  angle: number,
  sagitta: number,
): number {
  const chordLength = arcChordLength(radius, sagitta);
  const arg = chordLength / 2.0 / radius;
  // math.asin raises ValueError for |arg| > 1; a zero chord makes alpha == 0
  // which then triggers a ZeroDivisionError in Python -> both -> return 1.
  if (arg < -1.0 || arg > 1.0 || arg === 0.0 || !Number.isFinite(arg)) {
    return 1;
  }
  const alpha = Math.asin(arg) * 2.0;
  return Math.ceil(angle / alpha);
}
