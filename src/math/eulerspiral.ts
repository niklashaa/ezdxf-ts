// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
// Port of ezdxf/src/ezdxf/math/eulerspiral.py
import { Vec3 } from "./vector.js";
import { globalBsplineInterpolation, BSpline } from "./bspline.js";

function powers(base: number, count: number): number[] {
  if (!(count > 2)) {
    throw new Error("requires count > 2");
  }
  const values: number[] = [1.0, base];
  let nextValue = base;
  for (let i = 0; i < count - 2; i++) {
    nextValue *= base;
    values.push(nextValue);
  }
  return values;
}

function* params(length: number, segments: number): Generator<number> {
  const deltaL = length / segments;
  for (let index = 0; index <= segments; index++) {
    yield deltaL * index;
  }
}

/**
 * This class represents an euler spiral (clothoid) for `curvature` (radius of
 * curvature).
 *
 * This is a parametric curve, which always starts at the origin = (0, 0).
 */
export class EulerSpiral {
  curvature: number;
  curvaturePowers: number[];
  private _cache: Map<number, Vec3> = new Map();

  constructor(curvature = 1.0) {
    this.curvature = curvature; // Radius of curvature
    this.curvaturePowers = powers(curvature, 19);
  }

  /** Get radius of circle at distance `t`. */
  radius(t: number): number {
    if (t > 0.0) {
      return this.curvaturePowers[2]! / t;
    }
    return 0.0; // radius = infinite
  }

  /** Get tangent at distance `t` as `Vec3` object. */
  tangent(t: number): Vec3 {
    const angle = t ** 2 / (2.0 * this.curvaturePowers[2]!);
    return Vec3.fromAngle(angle);
  }

  /** Get distance L from origin for `radius`. */
  distance(radius: number): number {
    return this.curvaturePowers[2]! / radius;
  }

  /** Get point at distance `t` as `Vec3`. */
  point(t: number): Vec3 {
    const term = (lengthPower: number, curvaturePower: number, constant: number): number =>
      t ** lengthPower / (constant * this.curvaturePowers[curvaturePower]!);

    let cached = this._cache.get(t);
    if (cached === undefined) {
      const y =
        term(3, 2, 6.0) -
        term(7, 6, 336.0) +
        term(11, 10, 42240.0) -
        term(15, 14, 9676800.0) +
        term(19, 18, 3530096640.0);
      const x =
        t -
        term(5, 4, 40.0) +
        term(9, 8, 3456.0) -
        term(13, 12, 599040.0) +
        term(17, 16, 175472640.0);
      cached = new Vec3(x, y);
      this._cache.set(t, cached);
    }
    return cached;
  }

  /**
   * Approximate curve of length with line segments. Generates segments+1
   * vertices as `Vec3` objects.
   */
  *approximate(length: number, segments: number): Generator<Vec3> {
    for (const t of params(length, segments)) {
      yield this.point(t);
    }
  }

  /** Get circle center at distance `t`. */
  circleCenter(t: number): Vec3 {
    const p = this.point(t);
    const r = this.radius(t);
    return p.add(this.tangent(t).normalize(r).orthogonal());
  }

  /**
   * Approximate euler spiral as B-spline.
   *
   * @param length length of euler spiral
   * @param segments count of fit points for B-spline calculation
   * @param degree degree of BSpline
   * @param method calculation method for parameter vector t
   */
  bspline(length: number, segments = 10, degree = 3, method = "uniform"): BSpline {
    const fitPoints = [...this.approximate(length, segments)];
    const derivatives: Vec3[] = [];
    for (const t of params(length, segments)) {
      // Scaling derivatives by chord length (< real length) is suggested by
      // Piegl & Tiller.
      derivatives.push(this.tangent(t).normalize(length));
    }
    const spline = globalBsplineInterpolation(fitPoints, degree, derivatives, method);
    return new BSpline(
      spline.controlPoints,
      spline.order,
      // Scale knot values to length:
      spline.knots().map((v) => v * length),
    );
  }
}
