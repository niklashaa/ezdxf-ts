// Ported from ezdxf/tests/test_06_math/test_613_is_point_in_polygon_2d.py
// PORT: upstream also parametrizes a Cython variant (`is_point_in_polygon_cy`);
// dropped — only the pure-Python path exists here. The `is_convex_polygon_2d`
// assertions (construct2d, not yet ported) are dropped from
// `test_shape_c_is_not_convex`.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { isPointInPolygon2d } from "../../src/math/construct.js";

describe("is_point_in_polygon_2d", () => {
  it("inside horizontal box", () => {
    const square = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(isPointInPolygon2d(new Vec2(0.5, 0.5), square)).toBe(1);
  });

  it("outside horizontal box", () => {
    const square = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(isPointInPolygon2d(new Vec2(-0.5, 0.5), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(1.5, 0.5), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(0.5, -0.5), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(0.5, 1.5), square)).toBe(-1);
  });

  it("colinear outside horizontal box", () => {
    const square = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(isPointInPolygon2d(new Vec2(1.5, 0), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(-0.5, 0), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(0, 1.5), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(0, -0.5), square)).toBe(-1);
  });

  it("corners horizontal box", () => {
    const square = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(isPointInPolygon2d(new Vec2(0, 0), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(0, 1), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(1, 1), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(0, 1), square)).toBe(0);
  });

  it("inside slanted box", () => {
    const square = Vec2.list([[0, 0], [1, 1], [0, 2], [-1, 1]]);
    expect(isPointInPolygon2d(new Vec2(0, 1), square)).toBe(1);
  });

  it("outside slanted box", () => {
    const square = Vec2.list([[0, 0], [1, 1], [0, 2], [-1, 1]]);
    expect(isPointInPolygon2d(new Vec2(-1, 0), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(1, 0), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(1, 2), square)).toBe(-1);
    expect(isPointInPolygon2d(new Vec2(-1, 2), square)).toBe(-1);
  });

  it("corners slanted box", () => {
    const square = Vec2.list([[0, 0], [1, 1], [0, 2], [-1, 1]]);
    expect(isPointInPolygon2d(new Vec2(0, 0), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(1, 1), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(0, 2), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(-1, 1), square)).toBe(0);
  });

  it("borders slanted box stable", () => {
    const square = Vec2.list([[0, 0], [1, 1], [0, 2], [-1, 1]]);
    expect(isPointInPolygon2d(new Vec2(0.5, 0.5), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(0.5, 1.5), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(-0.5, 1.5), square)).toBe(0);
    expect(isPointInPolygon2d(new Vec2(-0.5, 0.5), square)).toBe(0);
  });

  // Concave "C" shape polygon (see upstream ASCII diagram).
  const SHAPE_C_CCW = Vec2.list([
    [1, 1], [5, 1], [5, 3], [3, 3], [3, 5], [5, 5], [5, 7], [1, 7],
  ]);
  const SHAPE_C_CW = [...SHAPE_C_CCW].reverse();

  const POINTS_INSIDE = Vec2.list([
    [2, 2], [3, 2], [4, 2], [2, 3], [2, 4], [2, 5], [2, 6], [3, 6], [4, 6],
  ]);

  const POINTS_OUTSIDE = Vec2.list([
    [0, 0], [2, 0], [4, 0], [6, 0], [0, 2], [6, 2], [0, 4], [4, 4], [6, 2],
    [0, 6], [6, 6], [0, 8], [2, 8], [4, 8], [6, 8],
  ]);

  const POINTS_ON_BOUNDARY = Vec2.list([
    [1, 3], [5, 2], [4, 3], [3, 4], [4, 5], [5, 6], [3, 7], [1, 4],
  ]);

  it.each(POINTS_INSIDE.map((p) => [p] as const))(
    "is inside ccw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CCW)).toBe(1);
    },
  );

  it.each(POINTS_ON_BOUNDARY.map((p) => [p] as const))(
    "is on boundary ccw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CCW)).toBe(0);
    },
  );

  it.each(POINTS_OUTSIDE.map((p) => [p] as const))(
    "is outside ccw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CCW)).toBe(-1);
    },
  );

  it.each(POINTS_INSIDE.map((p) => [p] as const))(
    "is inside cw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CW)).toBe(1);
    },
  );

  it.each(POINTS_ON_BOUNDARY.map((p) => [p] as const))(
    "is on boundary cw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CW)).toBe(0);
    },
  );

  it.each(POINTS_OUTSIDE.map((p) => [p] as const))(
    "is outside cw polygon (%o)",
    (point) => {
      expect(isPointInPolygon2d(point, SHAPE_C_CW)).toBe(-1);
    },
  );
});
