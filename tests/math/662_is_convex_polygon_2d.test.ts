// Ported from ezdxf/tests/test_06_math/test_662_is_convex_polygon_2d.py
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { isConvexPolygon2d } from "../../src/math/construct2d.js";

// Local ports of ezdxf.render.forms helpers used by the parametrized tests
// (render.forms is not ported). See upstream forms.ngon / forms.star.
function ngon(count: number, radius: number, rotation = 0.0): Vec3[] {
  const delta = (2.0 * Math.PI) / count;
  let angle = rotation;
  const out: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    out.push(new Vec3(radius * Math.cos(angle), radius * Math.sin(angle), 0.0));
    angle += delta;
  }
  return out;
}

function star(count: number, r1: number, r2: number): Vec3[] {
  const corners1 = ngon(count, r1, 0.0);
  const corners2 = ngon(count, r2, Math.PI / count);
  const out: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    out.push(corners1[i]!);
    out.push(corners2[i]!);
  }
  return out;
}

describe("is convex polygon 2d", () => {
  it("open triangle", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [1, 1]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it("closed triangle", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 0]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it("open square", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it("closed square", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it.each([
    [[[0, 0]]],
    [[[0, 0], [1, 0]]],
    [[[0, 0], [1, 0], [0, 0]]],
  ])("irregular polygons %#", (points) => {
    const polygon = Vec2.list(points as number[][]);
    expect(isConvexPolygon2d(polygon)).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(false);
  });

  it("two colinear edges", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [2, 0], [0, 1]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it("strict mode for two colinear edges", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [2, 0], [0, 1]]);
    expect(isConvexPolygon2d(polygon, { strict: true })).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon, { strict: true })).toBe(false);
  });

  it("all colinear edges", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [2, 0], [3, 0]]);
    expect(isConvexPolygon2d(polygon)).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(false);
  });

  it("some coincident vertices", () => {
    const polygon = Vec2.list([[0, 0], [1, 0], [1, 0], [0, 1]]);
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it("all coincident vertices", () => {
    const polygon = Vec2.list([[0, 0], [0, 0], [0, 0], [0, 0]]);
    expect(isConvexPolygon2d(polygon)).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(false);
  });

  it.each([3, 4, 11])("regular convex ngons n=%i", (n) => {
    const polygon = Vec2.list(ngon(n, 1.0));
    expect(isConvexPolygon2d(polygon)).toBe(true);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(true);
  });

  it.each([4, 5, 11])("star is concave n=%i", (n) => {
    const polygon = Vec2.list(star(n, 1.0, 2.0));
    expect(isConvexPolygon2d(polygon)).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(false);
  });

  it("concave quadrilateral", () => {
    const polygon = Vec2.list([[0, 0], [1, 1], [2, 0], [1, 2]]);
    expect(isConvexPolygon2d(polygon)).toBe(false);
    polygon.reverse();
    expect(isConvexPolygon2d(polygon)).toBe(false);
  });

  // Folded in from test_613_is_point_in_polygon_2d.py::test_shape_c_is_not_convex
  // (a wave-1 agent dropped it; it targets is_convex_polygon_2d). SHAPE_C is a
  // C-shaped concave polygon.
  it("shape C is not convex", () => {
    const shapeCCcw = Vec2.list([
      [1, 1], [5, 1], [5, 3], [3, 3], [3, 5], [5, 5], [5, 7], [1, 7],
    ]);
    const shapeCCw = [...shapeCCcw].reverse();
    expect(isConvexPolygon2d(shapeCCcw)).toBe(false);
    expect(isConvexPolygon2d(shapeCCw)).toBe(false);
  });
});
