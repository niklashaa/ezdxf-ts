// Ported from ezdxf/tests/test_06_math/test_628_bspline_tools.py
//  Copyright (c) 2025, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { isClose } from "../../src/python.js";
import {
  BSpline,
  toHomogeneousPoints,
  fromHomogeneousPoints,
} from "../../src/math/bspline.js";

const CONTROL_POINTS: [number, number][] = [
  [0, 0],
  [1, -1],
  [2, 0],
  [3, 2],
  [4, 0],
  [5, -2],
];
const WEIGHTS = [1, 2, 3, 3, 2, 1];

// visually checked in BricsCAD
const EXPECTED_POINTS: [number, number, number][] = [
  [0.0, 0.0, 0.0],
  [0.75, -0.75, 0.0],
  [1.25, -0.75, 0.0],
  [1.9583333333333335, 0.04166666666666663, 0.0],
  [2.5, 1.0, 0.0],
  [3.041666666666666, 1.583333333333333, 0.0],
  [3.75, 0.5, 0.0],
  [4.25, -0.5, 0.0],
  [5.0, -2.0, 0.0],
];
const EXPECTED_KNOTS = [
  0.0, 0.0, 0.0, 0.0, 0.0, 0.3333333333333333, 0.3333333333333333,
  0.6666666666666666, 0.6666666666666666, 1.0, 1.0, 1.0, 1.0, 1.0,
];

const EXPECTED_POINTS_RATIONAL: [number, number, number][] = [
  [0.0, 0.0, 0.0],
  [0.8571428571428571, -0.8571428571428571, 0.0],
  [1.3333333333333333, -0.6666666666666666, 0.0],
  [2.0, 0.08695652173913043, 0.0],
  [2.5, 1.0, 0.0],
  [2.999999999999999, 1.6521739130434785, 0.0],
  [3.6666666666666665, 0.6666666666666666, 0.0],
  [4.142857142857143, -0.2857142857142857, 0.0],
  [5.0, -2.0, 0.0],
];

const EXPECTED_WEIGHTS = [1.0, 1.75, 2.25, 2.875, 3.0, 2.8749999999999996, 2.25, 1.75, 1.0];

describe("TestDegreeElevationNonRationalBSpline", () => {
  const result = (): BSpline => new BSpline(CONTROL_POINTS).degreeElevation(1);

  it("degree is elevated", () => {
    expect(result().degree).toBe(4);
  });

  it("clamped start and end points are preserved", () => {
    const r = result();
    expect(r.controlPoints[0]!.isclose(CONTROL_POINTS[0]!)).toBe(true);
    expect(
      r.controlPoints[r.controlPoints.length - 1]!.isclose(
        CONTROL_POINTS[CONTROL_POINTS.length - 1]!,
      ),
    ).toBe(true);
  });

  it("expected control points", () => {
    const r = result();
    expect(
      r.controlPoints.every((cp, i) => cp.isclose(EXPECTED_POINTS[i]!)),
    ).toBe(true);
  });

  it("expected knot values", () => {
    const r = result();
    expect(r.knots().every((k, i) => isClose(k, EXPECTED_KNOTS[i]!))).toBe(true);
  });

  it("elevation 0 times", () => {
    const spline = new BSpline(CONTROL_POINTS);
    expect(spline.degreeElevation(0)).toBe(spline);
    expect(spline.degreeElevation(-1)).toBe(spline);
  });
});

describe("TestDegreeElevationRationalBSpline", () => {
  const result = (): BSpline =>
    new BSpline(CONTROL_POINTS, 4, undefined, WEIGHTS).degreeElevation(1);

  it("degree is elevated", () => {
    expect(result().degree).toBe(4);
  });

  it("clamped start and end points are preserved", () => {
    const r = result();
    expect(r.controlPoints[0]!.isclose(CONTROL_POINTS[0]!)).toBe(true);
    expect(
      r.controlPoints[r.controlPoints.length - 1]!.isclose(
        CONTROL_POINTS[CONTROL_POINTS.length - 1]!,
      ),
    ).toBe(true);
  });

  it("expected control points", () => {
    const r = result();
    expect(
      r.controlPoints.every((cp, i) => cp.isclose(EXPECTED_POINTS_RATIONAL[i]!)),
    ).toBe(true);
  });

  it("expected knot values", () => {
    const r = result();
    expect(r.knots().every((k, i) => isClose(k, EXPECTED_KNOTS[i]!))).toBe(true);
  });

  it("expected weights", () => {
    const r = result();
    expect(r.weights().every((w, i) => isClose(w, EXPECTED_WEIGHTS[i]!))).toBe(
      true,
    );
  });
});

describe("TestHomogeneousPoints", () => {
  it("to hg points", () => {
    const bsp = new BSpline(CONTROL_POINTS, 4, undefined, WEIGHTS);
    const hp = toHomogeneousPoints(bsp);
    expect(hp.length).toBe(CONTROL_POINTS.length);
    expect(hp[0]!.length).toBe(4);
    expect(hp[1]).toEqual([2, -2, 0, 2]);
  });

  it("to hg points non rational", () => {
    const bsp = new BSpline(CONTROL_POINTS);
    const hp = toHomogeneousPoints(bsp);
    expect(hp.length).toBe(CONTROL_POINTS.length);
    expect(hp[0]!.length).toBe(4);
    expect(hp[1]).toEqual([1, -1, 0, 1]);
  });

  it("revert hg points", () => {
    const bsp = new BSpline(CONTROL_POINTS, 4, undefined, WEIGHTS);
    const hp = toHomogeneousPoints(bsp);
    const [points, weights] = fromHomogeneousPoints(hp);
    expect(points.length).toBe(CONTROL_POINTS.length);
    expect(weights.length).toBe(WEIGHTS.length);
    expect(points.every((v, i) => v.isclose(CONTROL_POINTS[i]!))).toBe(true);
    expect(weights.every((w, i) => isClose(w, WEIGHTS[i]!))).toBe(true);
  });
});

describe("TestPointInversion", () => {
  const spline = (): BSpline => new BSpline(CONTROL_POINTS);

  it("start point", () => {
    expect(isClose(0, spline().pointInversion([0, 0]))).toBe(true);
  });

  it("end point", () => {
    const s = spline();
    const result = s.pointInversion(CONTROL_POINTS[CONTROL_POINTS.length - 1]!);
    expect(isClose(s.maxT, result)).toBe(true);
  });

  it("many points", () => {
    const s = spline();
    // np.linspace(0, max_t, 13)
    const t = Array.from({ length: 13 }, (_, i) => (i * s.maxT) / 12);
    const points = [...s.points(t)];
    expect(
      points.every((p, i) => isClose(s.pointInversion(p), t[i]!)),
    ).toBe(true);
  });
});

describe("TestSplineMeasurement", () => {
  // measurements done in BricsCAD v25
  const totalLength = 7.7842;
  const midLength = totalLength / 2;
  const midParam = 0.6251460418169124;

  const spline = (): BSpline => new BSpline(CONTROL_POINTS);

  it("measure length", () => {
    const mtool = spline().measure(100);
    expect(mtool.length / totalLength > 0.99).toBe(true);
  });

  it("measure length by 0 segments", () => {
    expect(() => spline().measure(0)).toThrow();
  });

  it("get param for mid point", () => {
    const mtool = spline().measure(100);
    const t = mtool.paramAt(midLength);
    expect(0.99 < t / midParam && t / midParam <= 1.0).toBe(true);
  });

  it("params out of range", () => {
    const s = spline();
    const mtool = s.measure(100);
    expect(mtool.paramAt(-1)).toBe(0.0);
    expect(mtool.paramAt(100)).toBe(s.maxT);
  });

  it("distance from start", () => {
    const mtool = spline().measure(100);
    const ratio = mtool.distance(midParam) / midLength;
    expect(0.99 < ratio && ratio <= 1.0).toBe(true);
  });

  it("distance out of range", () => {
    const mtool = spline().measure(100);
    expect(mtool.distance(-1)).toBe(0.0);
    expect(mtool.distance(100)).toBe(mtool.length);
  });

  it("divide", () => {
    const s = spline();
    const mtool = s.measure(100);
    const params = mtool.divide(7);
    expect(params.length).toBe(6);
    expect(params[0]).not.toBe(0.0);
    expect(params[params.length - 1]).not.toBe(s.maxT);
  });

  it("extents", () => {
    const mtool = spline().measure();
    expect(mtool.extmin.isclose([0, -2])).toBe(true);
    expect(mtool.extmax.isclose([5, 1.19263675])).toBe(true);
  });
});

describe("split spline", () => {
  it("split_spline", () => {
    const spline = new BSpline(CONTROL_POINTS);
    const midT = spline.measure().divide(2)[0]!;
    const [sp1, sp2] = spline.split(midT);
    const l1 = sp1.measure().length;
    const l2 = sp2.measure().length;
    expect(Math.abs(l1 - l2) < 0.01).toBe(true);
  });
});
