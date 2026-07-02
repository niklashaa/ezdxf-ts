// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/cspline.py — cubic Hermite spline wrapper.
// Ported per CONVENTIONS.md — behavior matched exactly.
import { Vec3 } from "./vector.js";

/** Replicates `numpy.linspace(start, stop, num)` (endpoint included). */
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
 * A cubic Hermite spline or cubic Hermite interpolator is a spline where each
 * piece is a third-degree polynomial specified in Hermite form, that is, by its
 * values and first derivatives at the end points of the corresponding domain
 * interval.
 *
 * Source: https://en.wikipedia.org/wiki/Cubic_Hermite_spline
 */
export class CSpline {
  // https://de.wikipedia.org/wiki/Kubisch_Hermitescher_Spline
  constructor(
    public p0: Vec3,
    public p1: Vec3,
    public m0: Vec3,
    public m1: Vec3,
  ) {}

  point(t: number): Vec3 {
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = t3 * 2.0 - t2 * 3.0 + 1.0;
    const h10 = -t3 * 2.0 + t2 * 3.0;
    const h01 = t3 - t2 * 2.0 + t;
    const h11 = t3 - t2;
    return this.p0
      .mul(h00)
      .add(this.p1.mul(h10))
      .add(this.m0.mul(h01))
      .add(this.m1.mul(h11));
  }
}

export function* approximate(
  csplines: Iterable<CSpline>,
  count: number,
): IterableIterator<Vec3> {
  for (const cspline of csplines) {
    for (const t of linspace(0.0, 1.0, count)) {
      yield cspline.point(t);
    }
  }
}
