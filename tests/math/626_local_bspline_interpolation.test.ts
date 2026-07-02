// Ported from ezdxf/tests/test_06_math/test_626_local_bspline_interpolation.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { estimateTangents } from "../../src/math/parametrize.js";
import {
  localCubicBsplineInterpolation,
  localCubicBsplineInterpolationFromTangents,
} from "../../src/math/bspline.js";

const POINTS1: [number, number][] = [
  [1, 1],
  [2, 4],
  [4, 1],
  [7, 6],
];

describe("local bspline interpolation", () => {
  it("estimate tangents 3p", () => {
    const tangents = estimateTangents(Vec3.list(POINTS1), "3-points");
    expect(tangents.length).toBe(4);
  });

  it("estimate tangents 5p", () => {
    const tangents = estimateTangents(Vec3.list(POINTS1), "5-points");
    expect(tangents.length).toBe(4);
  });

  it("local cubic bspline interpolation from tangents", () => {
    const points = Vec3.list(POINTS1);
    const tangents = estimateTangents(points);
    const [controlPoints, knots] = localCubicBsplineInterpolationFromTangents(
      points,
      tangents,
    );
    expect(controlPoints.length).toBe(8);
    expect(knots.length).toBe(8 + 4); // count + order
  });

  it("local cubic bspline interpolation", () => {
    const bspline = localCubicBsplineInterpolation(POINTS1, "5-points");
    expect(bspline.degree).toBe(3);
    expect(bspline.controlPoints.length).toBe(8);
    expect(bspline.knots().length).toBe(8 + 4); // count + order
  });
});
