// Ported from ezdxf/tests/test_06_math/test_601_bulge.py
import { describe, it, expect } from "vitest";
import { isClose } from "../../src/python.js";
import {
  bulgeRadius,
  bulgeCenter,
  arcToBulge,
  bulge3Points,
  bulgeToArc,
  bulgeFromRadiusAndChord,
  bulgeFromArcAngle,
} from "../../src/math/bulge.js";

const radians = (deg: number): number => (deg * Math.PI) / 180;

describe("bulge", () => {
  it("bulge_radius", () => {
    expect(bulgeRadius([0, 0], [1, 0], 1)).toBe(0.5);
    expect(bulgeRadius([0, 0], [1, 0], -1)).toBe(0.5);
  });

  it("bulge_center", () => {
    expect(bulgeCenter([0, 0], [1, 0], 1).isclose([0.5, 0])).toBe(true);
    expect(bulgeCenter([0, 0], [1, 0], -1).isclose([0.5, 0])).toBe(true);
  });

  it("arc_to_bulge", () => {
    const [start, end, bulge] = arcToBulge([0.5, 0], Math.PI, 0, 0.5);
    expect(start.isclose([0.0, 0.0, 0.0])).toBe(true);
    expect(end.isclose([1.0, 0.0, 0.0])).toBe(true);
    expect(isClose(bulge, 1.0)).toBe(true);
  });

  it("bulge_3_points", () => {
    expect(isClose(bulge3Points([0, 0], [1, 0], [0.5, -0.5]), 1.0)).toBe(true);
  });

  it("bulge_to_arc", () => {
    const [center, startAngle, endAngle, radius] = bulgeToArc([0, 0], [1, 0], -1);
    expect(center.isclose([0.5, 0.0, 0.0])).toBe(true);
    expect(isClose(startAngle, 0, 1e-9, 1e-15)).toBe(true);
    expect(isClose(endAngle, Math.PI)).toBe(true);
    expect(radius).toBe(0.5);
  });

  describe("BulgeFromRadiusAndChord", () => {
    it("semi circle bulge", () => {
      expect(isClose(bulgeFromRadiusAndChord(5.0, 10), 1.0)).toBe(true);
    });

    it("half bulge", () => {
      expect(isClose(bulgeFromRadiusAndChord(6.25, 10), 0.5)).toBe(true);
    });

    it("radius of zero", () => {
      expect(bulgeFromRadiusAndChord(0, 10)).toBe(0.0);
    });

    it("too small radius for chord", () => {
      expect(bulgeFromRadiusAndChord(1, 10)).toBe(0.0);
    });
  });

  it.each([
    [180, 1.0],
    [-180, -1.0],
    [106.26020471, 0.5],
    [-106.26020471, -0.5],
    [56.14497387, 0.25],
    [-56.14497387, -0.25],
  ])("bulge_from_arc_angle(%f) == %f", (angle, bulge) => {
    expect(isClose(bulgeFromArcAngle(radians(angle)), bulge)).toBe(true);
  });
});
