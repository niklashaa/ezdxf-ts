// Ported from ezdxf/tests/test_06_math/test_642_construction_line.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { ConstructionLine } from "../../src/math/line.js";

describe("ConstructionLine", () => {
  it("is_vertical", () => {
    expect(new ConstructionLine([0, 0], [10, 0]).isVertical).toBe(false);
    expect(new ConstructionLine([5, -5], [5, 5]).isVertical).toBe(true);
  });

  it("left of line", () => {
    let line = new ConstructionLine([0, 0], [0.1, 1]);
    expect(line.isPointLeftOfLine(new Vec2(-1, 0))).toBe(true);
    expect(line.isPointLeftOfLine(new Vec2(1, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(-1, -1))).toBe(true);

    line = new ConstructionLine([0, 0], [0, -1]);
    expect(line.isPointLeftOfLine(new Vec2(1, 0))).toBe(true);

    line = new ConstructionLine([0, 0], [-1, 0.1]);
    expect(line.isPointLeftOfLine(new Vec2(-1, 0))).toBe(true);

    line = new ConstructionLine([0, 0], [10, 0]);
    expect(line.isPointLeftOfLine(new Vec2(0, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(10, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(10, 1))).toBe(true);
    expect(line.isPointLeftOfLine(new Vec2(10, -1))).toBe(false);

    line = new ConstructionLine([10, 0], [0, 0]);
    expect(line.isPointLeftOfLine(new Vec2(0, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(10, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(10, 1))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(10, -1))).toBe(true);

    line = new ConstructionLine([0, 0], [0, 10]);
    expect(line.isPointLeftOfLine(new Vec2(0, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(0, 10))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(1, 10))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(-1, 10))).toBe(true);

    line = new ConstructionLine([0, 10], [0, 0]);
    expect(line.isPointLeftOfLine(new Vec2(0, 0))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(0, 10))).toBe(false);
    expect(line.isPointLeftOfLine(new Vec2(1, 10))).toBe(true);
    expect(line.isPointLeftOfLine(new Vec2(-1, 10))).toBe(false);
  });

  it("intersect horizontal line", () => {
    const line = new ConstructionLine([0, 0], [10, 0]);
    expect(line.intersect(new ConstructionLine([0, 0], [10, 0]))).toBeNull();
    expect(line.intersect(new ConstructionLine([0, 1], [10, 1]))).toBeNull();
    expect(
      line.intersect(new ConstructionLine([0, -1], [10, 1]))!.isEqual([5, 0]),
    ).toBe(true);
    expect(
      line.intersect(new ConstructionLine([5, 5], [5, -5]))!.isEqual([5, 0]),
    ).toBe(true);
    expect(line.intersect(new ConstructionLine([5, 5], [5, 1]))).toBeNull();
    expect(
      line.intersect(new ConstructionLine([0, 0], [5, 5]))!.isEqual([0, 0]),
    ).toBe(true);
  });

  it("intersect vertical line", () => {
    const line = new ConstructionLine([0, 0], [0, 10]);
    expect(line.intersect(new ConstructionLine([0, 0], [0, 10]))).toBeNull();
    expect(line.intersect(new ConstructionLine([1, 0], [1, 10]))).toBeNull();
    expect(
      line.intersect(new ConstructionLine([-1, 0], [1, 10]))!.isEqual([0, 5]),
    ).toBe(true);
    expect(
      line.intersect(new ConstructionLine([-1, 0], [1, 0]))!.isEqual([0, 0]),
    ).toBe(true);
    expect(
      line.intersect(new ConstructionLine([-1, 10], [1, 10]))!.isEqual([0, 10]),
    ).toBe(true);
    expect(line.intersect(new ConstructionLine([-1, 11], [1, 11]))).toBeNull();
  });

  it("bounding box", () => {
    const line = new ConstructionLine([0, 0], [7, 10]);
    const bbox = line.boundingBox;
    expect(bbox.extmin.isEqual([0, 0])).toBe(true);
    expect(bbox.extmax.isEqual([7, 10])).toBe(true);
  });

  it("translate", () => {
    const line = new ConstructionLine([0, 0], [0, 10]);
    line.translate(3, 7);
    expect(line.start.isEqual([3, 7])).toBe(true);
    expect(line.end.isEqual([3, 17])).toBe(true);
    const bbox = line.boundingBox;
    expect(bbox.extmin.isEqual([3, 7])).toBe(true);
    expect(bbox.extmax.isEqual([3, 17])).toBe(true);
  });
});
