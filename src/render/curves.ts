// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/curves.py — Bezier / Spline / EulerSpiral render
// helpers plus the random_2d_path / random_3d_path generators. See
// CONVENTIONS.md.

import {
  Vec3,
  Vec2,
  Matrix44,
  Bezier4P,
  globalBsplineInterpolation,
  BSpline,
  openUniformBspline,
  closedUniformBspline,
  EulerSpiral as _EulerSpiral,
  snoise2,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";

// PORT: upstream types the `layout` params as `ezdxf.layouts.BaseLayout`; here
// the shared creation interface (`CreatorInterface`) carries the add_* methods.
type BaseLayout = CreatorInterface;

// PORT: Python's `random.random()` → `Math.random()` (a different PRNG; the
// random_*_path helpers are non-deterministic either way, no seedable API).
function rnd(maxValue: number): number {
  return maxValue / 2.0 - Math.random() * maxValue;
}

function rndPerlin(maxValue: number, walker: Vec2 | Vec3): number {
  const r = snoise2(walker.x, walker.y);
  return maxValue / 2.0 - r * maxValue;
}

/**
 * Returns a random 2D path as iterable of `Vec2` objects.
 *
 * @param steps count of vertices to generate
 * @param maxStepSize max step size
 * @param maxHeading limit heading angle change per step to ± maxHeading/2 in
 *   radians
 * @param retarget specifies steps before changing global walking target
 */
export function* random2dPath(
  steps = 100,
  maxStepSize = 1.0,
  maxHeading: number = Math.PI / 2,
  retarget = 20,
): IterableIterator<Vec2> {
  const max_ = maxStepSize * steps;

  const nextGlobalTarget = (): Vec2 => new Vec2(rnd(max_), rnd(max_));

  let walker = new Vec2(0, 0);
  let target = nextGlobalTarget();
  for (let i = 0; i < steps; i++) {
    if (i % retarget === 0) {
      target = target.add(nextGlobalTarget());
    }
    const angle = target.sub(walker).angle;
    const heading = angle + rndPerlin(maxHeading, walker);
    const length = maxStepSize * Math.random();
    walker = walker.add(Vec2.fromAngle(heading, length));
    yield walker;
  }
}

/**
 * Returns a random 3D path as iterable of `Vec3` objects.
 *
 * @param steps count of vertices to generate
 * @param maxStepSize max step size
 * @param maxHeading limit heading angle change per step to ± maxHeading/2,
 *   rotation about the z-axis in radians
 * @param maxPitch limit pitch angle change per step to ± maxPitch/2, rotation
 *   about the x-axis in radians
 * @param retarget specifies steps before changing global walking target
 */
export function* random3dPath(
  steps = 100,
  maxStepSize = 1.0,
  maxHeading: number = Math.PI / 2.0,
  maxPitch: number = Math.PI / 8.0,
  retarget = 20,
): IterableIterator<Vec3> {
  const max_ = maxStepSize * steps;

  const nextGlobalTarget = (): Vec3 => new Vec3(rnd(max_), rnd(max_), rnd(max_));

  let walker = new Vec3();
  let target = nextGlobalTarget();
  for (let i = 0; i < steps; i++) {
    if (i % retarget === 0) {
      target = target.add(nextGlobalTarget());
    }
    const angle = target.sub(walker).angle;
    const length = maxStepSize * Math.random();
    const headingAngle = angle + rndPerlin(maxHeading, walker);
    const nextStep = Vec3.fromAngle(headingAngle, length);
    const pitchAngle = rndPerlin(maxPitch, walker);
    walker = walker.add(Matrix44.xRotate(pitchAngle).transform(nextStep));
    yield walker;
  }
}

/**
 * Render a bezier curve as 2D/3D `Polyline`.
 *
 * The `Bezier` class is implemented with multiple segments, each segment is an
 * optimized 4 point bezier curve, the 4 control points of the curve are: the
 * start point (1) and the end point (4), point (2) is start point + start
 * vector and point (3) is end point + end vector. Each segment has its own
 * approximation count.
 */
export class Bezier {
  // fit point, first control vector, second control vector, segment count
  points: Array<[Vec3, Vec3 | null, UVec | null, number | null]> = [];

  static Segment = class Segment {
    start: Vec3;
    end: Vec3;
    startTangent: Vec3;
    endTangent: Vec3;
    segments: number;

    constructor(
      start: UVec,
      end: UVec,
      startTangent: UVec,
      endTangent: UVec,
      segments: number,
    ) {
      this.start = new Vec3(start);
      this.end = new Vec3(end);
      this.startTangent = new Vec3(startTangent); // as vector, from start point
      this.endTangent = new Vec3(endTangent); // as vector, from end point
      this.segments = segments;
    }

    approximate(): Iterable<Vec3> {
      const controlPoints = [
        this.start,
        this.start.add(this.startTangent),
        this.end.add(this.endTangent),
        this.end,
      ];
      const bezier = new Bezier4P(controlPoints);
      return bezier.approximate(this.segments);
    }
  };

  /**
   * Set start point and start tangent.
   *
   * @param point start point
   * @param tangent start tangent as vector, example: (5, 0, 0) means a
   *   horizontal tangent with a length of 5 drawing units
   */
  start(point: UVec, tangent: UVec): void {
    this.points.push([new Vec3(point), null, tangent, null]);
  }

  /**
   * Append a control point with two control tangents.
   *
   * @param point control point
   * @param tangent1 first tangent as vector "left" of the control point
   * @param tangent2 second tangent as vector "right" of the control point, if
   *   omitted `tangent2` = `-tangent1`
   * @param segments count of line segments for the polyline approximation,
   *   count of line segments from the previous control point to the appended
   *   control point.
   */
  append(
    point: UVec,
    tangent1: UVec,
    tangent2: UVec | null = null,
    segments = 20,
  ): void {
    const t1 = new Vec3(tangent1);
    let t2: Vec3;
    if (tangent2 === null) {
      t2 = t1.negate();
    } else {
      t2 = new Vec3(tangent2);
    }
    this.points.push([new Vec3(point), t1, t2, Math.trunc(segments)]);
  }

  private *_buildBezierSegments(): IterableIterator<InstanceType<typeof Bezier.Segment>> {
    if (this.points.length > 1) {
      for (let i = 0; i < this.points.length - 1; i++) {
        const fromPoint = this.points[i]!;
        const toPoint = this.points[i + 1]!;
        const startPoint = fromPoint[0];
        const startTangent = fromPoint[2]; // tangent2
        const endPoint = toPoint[0];
        const endTangent = toPoint[1]; // tangent1
        const count = toPoint[3];
        yield new Bezier.Segment(
          startPoint,
          endPoint,
          startTangent as UVec,
          endTangent as UVec,
          count as number,
        );
      }
    } else {
      throw new Error("Two or more points needed!");
    }
  }

  /**
   * Render Bezier curve as 2D/3D `Polyline`.
   *
   * @param layout `BaseLayout` object
   * @param force3d force 3D polyline rendering
   * @param dxfattribs DXF attributes for `Polyline`
   */
  render(
    layout: BaseLayout,
    force3d = false,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const points: Vec3[] = [];
    for (const segment of this._buildBezierSegments()) {
      points.push(...segment.approximate());
    }
    if (force3d || points.some((p) => p.z)) {
      layout.addPolyline3d(points, { dxfattribs });
    } else {
      layout.addPolyline2d(points, null, { dxfattribs });
    }
  }
}

/**
 * This class can be used to render B-splines into DXF R12 files as approximated
 * `Polyline` entities. The advantage of this class over the `R12Spline` class
 * is that this is a real 3D curve, which means that the B-spline vertices do
 * not have to be located in a flat plane, and no UCS class is needed to place
 * the curve in 3D space.
 */
export class Spline {
  points: Vec3[];
  segments: number;

  /**
   * @param points spline definition points
   * @param segments count of line segments for approximation, vertex count is
   *   `segments` + 1
   */
  constructor(points: Iterable<UVec> | null = null, segments = 100) {
    if (points === null) {
      points = [];
    }
    this.points = Vec3.list(points);
    this.segments = Math.trunc(segments);
  }

  /**
   * Calculate overall segment count, where segments is the sub-segment count,
   * `segments` = 4, means 4 line segments between two definition points e.g. 4
   * definition points and 4 segments = 12 overall segments, useful for fit
   * point rendering.
   *
   * @param segments sub-segments count between two definition points
   */
  subdivide(segments = 4): void {
    this.segments = (this.points.length - 1) * segments;
  }

  /**
   * Render a B-spline as 2D/3D `Polyline`, where the definition points are fit
   * points.
   *
   * @param layout `BaseLayout` object
   * @param degree degree of B-spline (order = `degree` + 1)
   * @param method "uniform", "distance"/"chord", "centripetal"/"sqrt_chord" or
   *   "arc" calculation method for parameter t
   * @param dxfattribs DXF attributes for `Polyline`
   */
  renderAsFitPoints(
    layout: BaseLayout,
    degree = 3,
    method = "chord",
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = globalBsplineInterpolation(this.points, degree, undefined, method);
    const vertices = [...spline.approximate(this.segments)];
    if (vertices.some((vertex) => vertex.z !== 0.0)) {
      layout.addPolyline3d(vertices, { dxfattribs });
    } else {
      layout.addPolyline2d(vertices, null, { dxfattribs });
    }
  }

  // PORT: upstream `render = render_as_fit_points` alias.
  render(
    layout: BaseLayout,
    degree = 3,
    method = "chord",
    dxfattribs?: Record<string, unknown>,
  ): void {
    this.renderAsFitPoints(layout, degree, method, dxfattribs);
  }

  /**
   * Render an open uniform B-spline as 3D `Polyline`. Definition points are
   * control points.
   */
  renderOpenBspline(
    layout: BaseLayout,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = new BSpline(this.points, degree + 1);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }

  /**
   * Render a uniform B-spline as 3D `Polyline`. Definition points are control
   * points.
   */
  renderUniformBspline(
    layout: BaseLayout,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = openUniformBspline(this.points, degree + 1);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }

  /**
   * Render a closed uniform B-spline as 3D `Polyline`. Definition points are
   * control points.
   */
  renderClosedBspline(
    layout: BaseLayout,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = closedUniformBspline(this.points, degree + 1);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }

  /**
   * Render a rational open uniform BSpline as 3D `Polyline`. Definition points
   * are control points.
   */
  renderOpenRbspline(
    layout: BaseLayout,
    weights: Iterable<number>,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = new BSpline(this.points, degree + 1, undefined, weights);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }

  /**
   * Render a rational uniform B-spline as 3D `Polyline`. Definition points are
   * control points.
   */
  renderUniformRbspline(
    layout: BaseLayout,
    weights: Iterable<number>,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = closedUniformBspline(this.points, degree + 1, weights);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }

  /**
   * Render a rational B-spline as 3D `Polyline`. Definition points are control
   * points.
   */
  renderClosedRbspline(
    layout: BaseLayout,
    weights: Iterable<number>,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const spline = closedUniformBspline(this.points, degree + 1, weights);
    layout.addPolyline3d([...spline.approximate(this.segments)], { dxfattribs });
  }
}

/**
 * Render an
 * [euler spiral](https://en.wikipedia.org/wiki/Euler_spiral) as a 3D `Polyline`
 * or a `Spline` entity.
 *
 * This is a parametric curve, which always starts at the origin (0, 0).
 */
export class EulerSpiral {
  spiral: _EulerSpiral;

  /**
   * @param curvature Radius of curvature
   */
  constructor(curvature = 1) {
    this.spiral = new _EulerSpiral(curvature);
  }

  /**
   * Render curve as `Polyline`.
   *
   * @param layout `BaseLayout` object
   * @param length length measured along the spiral curve from its initial
   *   position
   * @param segments count of line segments to use, vertex count is `segments` +
   *   1
   * @param matrix transformation matrix as `Matrix44`
   * @param dxfattribs DXF attributes for `Polyline`
   * @returns `Polyline`
   */
  renderPolyline(
    layout: BaseLayout,
    length = 1,
    segments = 100,
    matrix: Matrix44 | null = null,
    dxfattribs?: Record<string, unknown>,
  ) {
    let points: Iterable<Vec3> = this.spiral.approximate(length, segments);
    if (matrix !== null) {
      points = matrix.transformVertices(points);
    }
    return layout.addPolyline3d([...points], { dxfattribs });
  }

  /**
   * Render curve as `Spline`.
   *
   * @param layout `BaseLayout` object
   * @param length length measured along the spiral curve from its initial
   *   position
   * @param fitPoints count of spline fit points to use
   * @param degree degree of B-spline
   * @param matrix transformation matrix as `Matrix44`
   * @param dxfattribs DXF attributes for `Spline`
   * @returns `Spline`
   */
  renderSpline(
    layout: BaseLayout,
    length = 1,
    fitPoints = 10,
    degree = 3,
    matrix: Matrix44 | null = null,
    dxfattribs?: Record<string, unknown>,
  ) {
    const spline = this.spiral.bspline(length, fitPoints, degree);
    let points: Iterable<Vec3> = spline.controlPoints;
    if (matrix !== null) {
      points = matrix.transformVertices(points);
    }
    return layout.addOpenSpline([...points], spline.degree, spline.knots(), dxfattribs);
  }
}
