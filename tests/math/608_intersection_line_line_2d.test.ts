// Ported from ezdxf/tests/test_06_math/test_608_intersection_line_line_2d.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { intersectionLineLine2d } from "../../src/math/construct.js";

function vec2(x: number, y: number): Vec2 {
  return new Vec2([x, y]);
}

describe("intersection_line_line_2d", () => {
  it("intersect virtual", () => {
    const ray1: [Vec2, Vec2] = [vec2(10, 1), vec2(20, 10)];
    const ray2: [Vec2, Vec2] = [vec2(17, -7), vec2(-10, 3)];
    const point = intersectionLineLine2d(ray1, ray2)!;
    expect(point.isclose(vec2(5.7434, -2.8309), 1e-9, 1e-4)).toBe(true);
  });

  it("intersect with vertical", () => {
    const ray1: [Vec2, Vec2] = [vec2(10, 1), vec2(10, -7)];
    const ray2: [Vec2, Vec2] = [vec2(-10, 3), vec2(17, -7)];
    const point = intersectionLineLine2d(ray1, ray2)!;
    expect(point.x).toBe(10);
    expect(point.isclose(vec2(10.0, -4.4074), 1e-9, 1e-4)).toBe(true);
  });

  it("intersect with horizontal", () => {
    const ray1: [Vec2, Vec2] = [vec2(-10, 10), vec2(10, 10)];
    const ray2: [Vec2, Vec2] = [vec2(-10, 20), vec2(10, 0)];
    const point = intersectionLineLine2d(ray1, ray2)!;
    expect(point.y).toBe(10);
    expect(point.isclose(vec2(0.0, 10.0), 1e-9, 1e-4)).toBe(true);
  });

  it("intersect with vertical and horizontal", () => {
    const ray1: [Vec2, Vec2] = [vec2(-10, 10), vec2(10, 10)];
    const ray2: [Vec2, Vec2] = [vec2(5, 0), vec2(5, 20)];
    const point = intersectionLineLine2d(ray1, ray2)!;
    expect(point.y).toBe(10);
    expect(point.x).toBe(5);
    expect(point.isclose(vec2(5.0, 10.0), 1e-9, 1e-4)).toBe(true);
  });

  it("intersect parallel vertical", () => {
    const ray1: [Vec2, Vec2] = [vec2(10, 1), vec2(10, -7)];
    const ray2: [Vec2, Vec2] = [vec2(12, -10), vec2(12, 7)];
    expect(intersectionLineLine2d(ray1, ray2)).toBeNull();
  });

  it("intersect parallel horizontal", () => {
    const ray3: [Vec2, Vec2] = [vec2(11, 0), vec2(-11, 0)];
    const ray4: [Vec2, Vec2] = [vec2(0, 0), vec2(1, 0)];
    expect(intersectionLineLine2d(ray3, ray4)).toBeNull();
  });

  it("intersect normal vertical", () => {
    const ray: [Vec2, Vec2] = [vec2(10, 1), vec2(10, -7)];
    const ortho: [Vec2, Vec2] = [vec2(0, 3), vec2(10, 3)];
    const point = intersectionLineLine2d(ray, ortho)!;
    expect(point.isclose(vec2(10, 3))).toBe(true);
  });

  it("intersection by line end points", () => {
    const hor: [Vec2, Vec2] = [vec2(1, 1), vec2(3, 1)];
    let vert: [Vec2, Vec2] = [vec2(2, 1), vec2(2, 5)];
    let point = intersectionLineLine2d(hor, vert)!;
    expect(point.isclose(vec2(2, 1))).toBe(true);

    vert = [vec2(2, 5), vec2(2, 1)];
    point = intersectionLineLine2d(hor, vert)!;
    expect(point.isclose(vec2(2, 1))).toBe(true);
  });

  it("intersect real", () => {
    const line1: [Vec2, Vec2] = [vec2(0, 0), vec2(4, 4)];
    const line2: [Vec2, Vec2] = [vec2(3, 2), vec2(5, 0)];
    const point = intersectionLineLine2d(line1, line2, false);
    expect(point).toBeNull();
  });

  it("intersect real colinear", () => {
    const line1: [Vec2, Vec2] = [vec2(0, 0), vec2(4, 4)];
    // intersection point, is endpoint of ray2
    const line2: [Vec2, Vec2] = [vec2(2, 2), vec2(4, 0)];
    const point = intersectionLineLine2d(line1, line2, false)!;
    expect(point.isclose(vec2(2, 2))).toBe(true);
  });

  it.each([
    { p2: [4, 0] as [number, number], id: "horiz" },
    { p2: [0, 4] as [number, number], id: "vert" },
    { p2: [4, 4] as [number, number], id: "diag" },
  ])("intersect coincident lines ($id)", ({ p2 }) => {
    const line1: [Vec2, Vec2] = [new Vec2(0, 0), new Vec2(p2)];
    const point = intersectionLineLine2d(line1, line1, false);
    expect(point).toBeNull();
  });

  it("issue 128", () => {
    const line1: [Vec2, Vec2] = [vec2(175.0, 5.0), vec2(175.0, 50.0)];
    const line2: [Vec2, Vec2] = [
      vec2(-10.1231, 30.1235),
      vec2(300.2344, 30.1235),
    ];
    const point = intersectionLineLine2d(line1, line2, false);
    expect(point).not.toBeNull();
    expect(point!.isclose(vec2(175.0, 30.1235))).toBe(true);
  });

  it("issue 664", () => {
    const p1 = new Vec2(16399619.87946683, -199438.8133075837);
    const p2 = new Vec2(16399700.34999472, -199438.8133075837);
    const p3 = new Vec2(16399659.76235549, -199423.8133075837);
    const p4 = new Vec2(16399659.76235549, -199463.8133075837);
    const expected = new Vec2(16399659.76235549, -199438.8133075837);

    const point = intersectionLineLine2d([p1, p2], [p3, p4], false)!;
    expect(point.isclose(expected)).toBe(true);
    // PORT: ConstructionLine (line.py) not yet ported — the cl1/cl2.intersect()
    // portion of upstream test_issue_664 is dropped.
  });
});
