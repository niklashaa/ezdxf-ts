// Ported from ezdxf/tests/test_06_math/test_663_is_axes_aligned_rectange.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { isAxesAlignedRectangle2d } from "../../src/math/construct2d.js";

describe("is axes aligned rectangle 2d", () => {
  it.each([
    [[[0, 0], [1, 0], [1, 1], [0, 1]]], // ccw start horizontal
    [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]], // ccw start horizontal closed
    [[[1, 0], [1, 1], [0, 1], [0, 0]]], // ccw start vertical
    [[[1, 0], [1, 1], [0, 1], [0, 0], [1, 0]]], // ccw start vertical closed
    [[[0, 1], [1, 1], [1, 0], [0, 0]]], // cw start horizontal
    [[[0, 0], [0, 1], [1, 1], [1, 0]]], // cw start vertical
  ])("is aligned rectangle %#", (points) => {
    expect(isAxesAlignedRectangle2d(Vec2.list(points as number[][]))).toBe(true);
  });

  it.each([
    [[[0, 0], [1, 0], [1, 1]]], // less than 4 vertices
    [[[0, 0], [1, 0], [1, 1], [0.1, 1]]], // nearly aligned quadliteral
    [[[0, 0], [1, 0], [1.1, 1], [0.1, 1]]], // parallelogram
  ])("is not aligned rectangle %#", (points) => {
    expect(isAxesAlignedRectangle2d(Vec2.list(points as number[][]))).toBe(false);
  });
});
