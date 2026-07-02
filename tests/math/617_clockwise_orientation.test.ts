// Ported from ezdxf/tests/test_06_math/test_617_clockwise_orientation.py
import { describe, it, expect } from "vitest";
import { hasClockwiseOrientation } from "../../src/math/construct.js";

describe("has_clockwise_orientation", () => {
  it.each([
    [[[0, 0], [1, 0], [1, 1]]],
    [[[0, 0], [1, 0], [1, 1], [0, 1]]],
  ])("has clockwise orientation (%o)", (vertices) => {
    expect(hasClockwiseOrientation(vertices as number[][])).toBe(false);
  });

  it.each([
    [[[1, 1], [1, 0], [0, 0]]],
    [[[0, 1], [1, 1], [1, 0], [0, 0]]],
  ])("has counter-clockwise orientation (%o)", (vertices) => {
    expect(hasClockwiseOrientation(vertices as number[][])).toBe(true);
  });
});
