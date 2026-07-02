// Ported from ezdxf/tests/test_06_math/test_609_point_on_line.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import {
  distancePointLine2d,
  isPointOnLine2d,
} from "../../src/math/construct2d.js";

describe("distance point line 2d", () => {
  it("distance point horiz line", () => {
    const start = new Vec2(0, 0);
    const end = new Vec2(10, 0);
    expect(distancePointLine2d(new Vec2(5, 2), start, end)).toBe(2);
    expect(distancePointLine2d(new Vec2(5, -3), start, end)).toBe(3);
    expect(distancePointLine2d(new Vec2(0, 0), start, end)).toBe(0);
  });

  it("distance point vertical line", () => {
    const start = new Vec2(0, 0);
    const end = new Vec2(0, 10);
    expect(distancePointLine2d(new Vec2(2, 0), start, end)).toBe(2);
    expect(distancePointLine2d(new Vec2(-3, 0), start, end)).toBe(3);
    expect(distancePointLine2d(new Vec2(0, 0), start, end)).toBe(0);
  });
});

describe("is point on line 2d", () => {
  it("is point on horiz line", () => {
    expect(
      isPointOnLine2d(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(1, 0)),
    ).toBe(true);
    expect(
      isPointOnLine2d(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(1, 0.0001)),
    ).toBe(false);
    expect(
      isPointOnLine2d(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(1, 0), false),
    ).toBe(false);
  });

  it("is point on vertical line", () => {
    expect(
      isPointOnLine2d(new Vec2(0, -1), new Vec2(0, 0), new Vec2(0, 1)),
    ).toBe(true);
    expect(
      isPointOnLine2d(new Vec2(0, -1), new Vec2(0, 0), new Vec2(0.00001, 1)),
    ).toBe(false);
    expect(
      isPointOnLine2d(new Vec2(0, -1), new Vec2(0, 0), new Vec2(0, 1), false),
    ).toBe(false);
  });

  it("is point on diag line", () => {
    expect(
      isPointOnLine2d(new Vec2(-1, -1), new Vec2(0, 0), new Vec2(1, 1)),
    ).toBe(true);
    expect(
      isPointOnLine2d(new Vec2(-1, -1), new Vec2(0, 0), new Vec2(1, 1), false),
    ).toBe(false);
  });
});
