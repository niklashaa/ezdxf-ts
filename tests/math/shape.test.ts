// Hand-written tests for the ported ezdxf/math/shape.py (Shape2d).
// No upstream test file exists for shape.py; these cover the public API:
// construction, translation, scaling, rotation, indexing, bbox/inside and
// convex hull.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { Shape2d } from "../../src/math/shape.js";

const square = (): Shape2d =>
  new Shape2d([
    [0, 0],
    [2, 0],
    [2, 2],
    [0, 2],
  ]);

describe("Shape2d", () => {
  it("constructs from vertices and reports length", () => {
    const s = square();
    expect(s.length).toBe(4);
    expect(s.vertices.map((v) => [v.x, v.y])).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]);
  });

  it("constructs empty and appends/extends vertices", () => {
    const s = new Shape2d();
    expect(s.length).toBe(0);
    s.append([1, 2]);
    s.extend([
      [3, 4],
      [5, 6],
    ]);
    expect(s.length).toBe(3);
    expect(s.at(0).isclose([1, 2])).toBe(true);
    expect(s.at(2).isclose([5, 6])).toBe(true);
  });

  it("translates all vertices", () => {
    const s = square();
    s.translate([10, 5]);
    expect(s.at(0).isclose([10, 5])).toBe(true);
    expect(s.at(2).isclose([12, 7])).toBe(true);
  });

  it("scales x and y independently", () => {
    const s = square();
    s.scale(2, 3);
    expect(s.at(2).isclose([4, 6])).toBe(true);
  });

  it("scales uniformly", () => {
    const s = square();
    s.scaleUniform(2.5);
    expect(s.at(2).isclose([5, 5])).toBe(true);
  });

  it("rotates about the origin by degrees", () => {
    const s = new Shape2d([[1, 0]]);
    s.rotate(90);
    expect(s.at(0).isclose([0, 1])).toBe(true);
  });

  it("rotates about the origin by radians", () => {
    const s = new Shape2d([[1, 0]]);
    s.rotateRad(Math.PI);
    expect(s.at(0).isclose([-1, 0])).toBe(true);
  });

  it("rotates around a center point", () => {
    const s = new Shape2d([[2, 1]]);
    s.rotate(90, [1, 1]);
    expect(s.at(0).isclose([1, 2])).toBe(true);
  });

  it("supports negative indexing", () => {
    const s = square();
    expect(s.at(-1).isclose([0, 2])).toBe(true);
    expect(() => s.at(4)).toThrow(RangeError);
  });

  it("is iterable in vertex order", () => {
    const s = square();
    const collected = [...s].map((v) => [v.x, v.y]);
    expect(collected).toEqual([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]);
  });

  it("copy is an independent clone", () => {
    const s = square();
    const clone = s.copy();
    clone.translate([100, 100]);
    expect(s.at(0).isclose([0, 0])).toBe(true);
    expect(clone.at(0).isclose([100, 100])).toBe(true);
  });

  it("computes bounding box with inside checks", () => {
    const bbox = square().boundingBox;
    expect(bbox.extmin.isclose(new Vec2(0, 0))).toBe(true);
    expect(bbox.extmax.isclose(new Vec2(2, 2))).toBe(true);
    expect(bbox.inside([1, 1])).toBe(true);
    expect(bbox.inside([3, 3])).toBe(false);
  });

  it("offsets an open shape to the left of its segments", () => {
    // derived from offset_vertices_2d: a horizontal segment offset +1 moves up.
    const s = new Shape2d([
      [1, 2],
      [5, 2],
    ]);
    const off = s.offset(1);
    expect(off).toBeInstanceOf(Shape2d);
    expect(off.length).toBe(2);
    expect(off.at(0).isclose([1, 3])).toBe(true);
    expect(off.at(1).isclose([5, 3])).toBe(true);
    // source shape is unmodified
    expect(s.at(0).isclose([1, 2])).toBe(true);
  });

  it("offsets a closed square inward", () => {
    // closed square offset +1 shrinks it (offset is 'left' of each segment).
    const s = new Shape2d([
      [0, 0],
      [5, 0],
      [5, 5],
      [0, 5],
    ]);
    const off = s.offset(1, true);
    expect(off.length).toBe(4);
    expect(off.at(0).isclose([1, 1])).toBe(true);
    expect(off.at(1).isclose([4, 1])).toBe(true);
    expect(off.at(2).isclose([4, 4])).toBe(true);
    expect(off.at(3).isclose([1, 4])).toBe(true);
  });

  it("offsets an open shape with collinear vertices", () => {
    const s = new Shape2d([
      [1, 2],
      [5, 2],
      [9, 2],
    ]);
    const off = s.offset(1);
    expect(off.length).toBe(3);
    expect(off.at(0).isclose([1, 3])).toBe(true);
    expect(off.at(1).isclose([5, 3])).toBe(true);
    expect(off.at(2).isclose([9, 3])).toBe(true);
  });

  it("computes the convex hull as a new shape", () => {
    // interior point (1,1) must be dropped from the hull of the unit square
    const s = new Shape2d([
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
      [1, 1],
    ]);
    const hull = s.convexHull();
    expect(hull).toBeInstanceOf(Shape2d);
    // Andrew's monotone chain returns a closed polygon (first vertex repeated).
    expect(hull.length).toBe(5);
    expect(hull.at(0).isclose(hull.at(-1))).toBe(true);
    for (const v of hull) {
      expect(v.isclose([1, 1])).toBe(false);
    }
  });
});
