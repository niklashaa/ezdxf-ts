// Ported from ezdxf/tests/test_06_math/test_653_polyline_intersection.py
//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import {
  intersectPolylines2d,
  intersectPolylines3d,
} from "../../src/math/polyline.js";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { ConstructionEllipse } from "../../src/math/ellipse.js";
import { BSpline } from "../../src/math/bspline.js";

// Inlined ezdxf.render.forms helpers (render module is phase 5); these three
// are trivial pure-geometry helpers.
function square(size = 1.0): Vec3[] {
  return [new Vec3(0, 0), new Vec3(size, 0), new Vec3(size, size), new Vec3(0, size)];
}
function closePolygon(vertices: Vec3[]): Vec3[] {
  const polygon = [...vertices];
  if (!polygon[0]!.isclose(polygon[polygon.length - 1]!)) {
    polygon.push(polygon[0]!);
  }
  return polygon;
}
function translate(vertices: Iterable<Vec3>, vec: Vec3): Vec3[] {
  return [...vertices].map((p) => vec.add(p));
}

// Python list.sort() on Vec2 uses the lexicographic __lt__.
function sortVecs<T extends { lt(o: T): boolean }>(arr: T[]): T[] {
  return arr.sort((a, b) => (a.lt(b) ? -1 : b.lt(a) ? 1 : 0));
}

describe("TestIntersectPolylines2d", () => {
  it("intersecting single segments", () => {
    const pline1 = Vec2.list([
      [0, 1],
      [2, 1],
    ]);
    const pline2 = Vec2.list([
      [1, 0],
      [1, 2],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
  });

  it("none intersecting single segments", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [2, 0],
    ]);
    const pline2 = Vec2.list([
      [0, 1],
      [2, 1],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(0);
  });

  it("intersecting cross", () => {
    const pline1 = Vec2.list([
      [0, 1],
      [1, 1],
      [2, 1],
    ]);
    const pline2 = Vec2.list([
      [1, 0],
      [1, 1],
      [1, 2],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
  });

  it("intersecting x cross", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    const pline2 = Vec2.list([
      [2, 0],
      [1, 1],
      [0, 2],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
  });

  it("intersecting zig zag lines", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [2, 2],
      [4, 0],
      [6, 2],
      [8, 0],
    ]);
    const pline2 = Vec2.list([
      [0, 2],
      [2, 0],
      [4, 2],
      [6, 0],
      [8, 2],
    ]);
    const res = sortVecs(intersectPolylines2d(pline1, pline2));
    expect(res.length).toBe(4);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
    expect(res[1]!.isclose(new Vec2(3, 1))).toBe(true);
    expect(res[2]!.isclose(new Vec2(5, 1))).toBe(true);
    expect(res[3]!.isclose(new Vec2(7, 1))).toBe(true);
  });

  it("zig zag lines with common vertices", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [2, 2],
      [4, 0],
      [6, 2],
      [8, 0],
    ]);
    const pline2 = Vec2.list([
      [0, 4],
      [2, 2],
      [4, 4],
      [6, 2],
      [8, 4],
    ]);
    const res = sortVecs(intersectPolylines2d(pline1, pline2));
    expect(res.length).toBe(2);
    expect(res[0]!.isclose(new Vec2(2, 2))).toBe(true);
    expect(res[1]!.isclose(new Vec2(6, 2))).toBe(true);
  });

  it("complex ellipse with spline intersection", () => {
    const ellipse = new ConstructionEllipse([0, 0], [3, 0], undefined, 0.5);
    const bspline = new BSpline([
      [-4, -4],
      [-2, -1],
      [2, 1],
      [4, 4],
    ]);
    const p1 = ellipse.flattening(0.01);
    const p2 = bspline.flattening(0.01);
    const res = intersectPolylines2d(Vec2.list(p1), Vec2.list(p2));
    expect(res.length).toBe(2);
  });

  it("intersecting squares", () => {
    const square1 = closePolygon(square(2.0));
    const square2 = translate(square1, new Vec3(1, 1));
    const res = sortVecs(intersectPolylines2d(Vec2.list(square1), Vec2.list(square2)));
    expect(res.length).toBe(2);
    expect(res[0]!.isclose(new Vec2(1, 2))).toBe(true);
    expect(res[1]!.isclose(new Vec2(2, 1))).toBe(true);
  });

  it("squares with common corner vertex", () => {
    const square1 = closePolygon(square(2.0));
    const square2 = translate(square1, new Vec3(2, 2));
    const res = intersectPolylines2d(Vec2.list(square1), Vec2.list(square2));
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec2(2, 2))).toBe(true);
  });

  it("coincident common segment", () => {
    // The common segment does not create intersection points.
    const pline1 = Vec2.list([
      [1, 1],
      [2, 1],
    ]);
    const pline2 = Vec2.list([
      [1, 1],
      [2, 1],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(0);
  });

  it("coincident common last segment", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [1, 1],
      [2, 1],
    ]);
    const pline2 = Vec2.list([
      [0, 2],
      [1, 1],
      [2, 1],
    ]);
    const res = intersectPolylines2d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
  });

  it("coincident common intermediate segment", () => {
    const pline1 = Vec2.list([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 0],
    ]);
    const pline2 = Vec2.list([
      [0, 2],
      [1, 1],
      [2, 1],
      [3, 2],
    ]);
    const res = sortVecs(intersectPolylines2d(pline1, pline2));
    expect(res.length).toBe(2);
    expect(res[0]!.isclose(new Vec2(1, 1))).toBe(true);
    expect(res[1]!.isclose(new Vec2(2, 1))).toBe(true);
  });
});

describe("TestIntersectPolylines3d", () => {
  it("intersecting single segments", () => {
    const pline1 = Vec3.list([
      [0, 1],
      [2, 1],
    ]);
    const pline2 = Vec3.list([
      [1, 0],
      [1, 2],
    ]);
    const res = intersectPolylines3d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec3(1, 1))).toBe(true);
  });

  it("intersecting single vertical segment", () => {
    const pline1 = Vec3.list([
      [0, 0, 0],
      [2, 0, 0],
    ]);
    const pline2 = Vec3.list([
      [1, 0, 0],
      [1, 0, 1],
    ]);
    const res = intersectPolylines3d(pline1, pline2);
    expect(res.length).toBe(1);
    expect(res[0]!.isclose(new Vec3(1, 0))).toBe(true);
  });

  it("none intersecting single segments", () => {
    const pline1 = Vec3.list([
      [0, 0],
      [2, 0],
    ]);
    const pline2 = Vec3.list([
      [0, 1],
      [2, 1],
    ]);
    const res = intersectPolylines3d(pline1, pline2);
    expect(res.length).toBe(0);
  });
});
