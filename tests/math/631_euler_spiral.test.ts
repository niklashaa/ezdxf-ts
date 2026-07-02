// Ported from ezdxf/tests/test_06_math/test_631_euler_spiral.py
// Copyright (c) 2010-2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { EulerSpiral } from "../../src/math/eulerspiral.js";
import { isClose } from "../../src/python.js";

const expectedPoints: [number, number][] = [
  [0.0, 0.0],
  [0.4999511740825297, 0.0052079700401204106],
  [0.99843862987320509, 0.041620186803547267],
  [1.4881781381789292, 0.13983245006538086],
  [1.9505753764262783, 0.32742809475246343],
  [2.3516635639763064, 0.62320387651494735],
  [2.6419212729287223, 1.0273042715153904],
  [2.7637635905799862, 1.5086926753401932],
  [2.6704397998515645, 1.9952561538526452],
  [2.3566156629790327, 2.3766072153088964],
  [1.8936094203448928, 2.5322897289776636],
];

it("approximate", () => {
  const spiral = new EulerSpiral(2.0);
  const results = [...spiral.approximate(5, 10)];
  expectedPoints.forEach((expected, i) => {
    expect(new Vec3(expected).isclose(results[i]!)).toBe(true);
  });
});

it("radius", () => {
  const spiral = new EulerSpiral(2.0);
  expect(isClose(spiral.radius(1), 4.0)).toBe(true);
  expect(isClose(spiral.radius(0), 0.0)).toBe(true);
});

it("tangent", () => {
  const spiral = new EulerSpiral(2.0);
  expect(isClose(spiral.tangent(1).angle, 0.125)).toBe(true);
});

it("distance", () => {
  const spiral = new EulerSpiral(2.0);
  expect(isClose(spiral.distance(10), 0.4)).toBe(true);
});

it("circle midpoint", () => {
  const spiral = new EulerSpiral(2.0);
  const m = spiral.circleCenter(2.0);
  expect(m.isclose([0.9917242992178723, 2.082593218533209, 0])).toBe(true);
});

it("as bspline", () => {
  const spiral = new EulerSpiral(2.0);
  const spline = spiral.bspline(5, 10);
  expect(spline.degree).toBe(3);
  expect(spline.maxT).toBe(5);
  const results = [...spline.approximate(10)];
  expectedPoints.forEach((expected, i) => {
    expect(new Vec3(expected).isclose(results[i]!)).toBe(true);
  });
});
