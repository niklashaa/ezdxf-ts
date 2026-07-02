// Port of upstream/tests/test_07_render/test_708e_path_shapes.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  basicTransformation,
  BoundingBox,
  Matrix44,
  Vec3,
} from "../../src/math/index.js";
import * as shapes from "../../src/path/shapes.js";
import { bbox, triangulate } from "../../src/path/tools.js";

it("unit circle", () => {
  const circle = shapes.unitCircle();
  expect(circle.hasCurves).toBe(true);
  expect(circle.length).toBe(4); // expected 4 cubic Bézier segments
  expect(circle.start.isclose([1, 0, 0])).toBe(true);
  expect((circle.end as Vec3).isclose([1, 0, 0])).toBe(
    true,
  );
});

it("scale circle", () => {
  const m = shapes.ellipticTransformation([0, 0, 0], 2);
  const circle = shapes.unitCircle(0, 2 * Math.PI, 1, m);
  expect(circle.start.isclose([2, 0, 0])).toBe(true);
});

it("move circle", () => {
  const m = shapes.ellipticTransformation([-1, 0, 0]);
  const circle = shapes.unitCircle(0, 2 * Math.PI, 1, m);
  expect(circle.start.isclose([0, 0, 0])).toBe(true);
});

it("wedge", () => {
  const wedge = shapes.wedge(0, Math.PI / 2);
  expect(wedge.hasCurves).toBe(true);
  expect(wedge.hasLines).toBe(true);
  expect(wedge.isClosed).toBe(true);
  expect(wedge.length).toBe(3); // expected 2 lines and 1 cubic Bézier segment
  expect(wedge.start.isclose([0, 0, 0])).toBe(true); // has to start at the center
  expect((wedge.end as Vec3).isclose([0, 0, 0])).toBe(
    true,
  ); // has to end at the center
  const extends_ = bbox([wedge]);
  expect(extends_.extmin.isclose([0.0, 0.0])).toBe(true);
  expect(extends_.extmax.isclose([1.0, 1.0])).toBe(true);
});

it("ellipse", () => {
  const m = shapes.ellipticTransformation([0, 0, 0], 1, 0.5);
  const circle = shapes.unitCircle(0, 2 * Math.PI, 1, m);
  const extends_ = bbox([circle]);
  expect(extends_.extmin.isclose([-1.0, -0.5])).toBe(true);
  expect(extends_.extmax.isclose([1.0, 0.5])).toBe(true);
});

it("rotated ellipse", () => {
  const m = shapes.ellipticTransformation([0, 0, 0], 1, 0.5, Math.PI / 2);
  const circle = shapes.unitCircle(0, 2 * Math.PI, 1, m);
  const extends_ = bbox([circle]);
  expect(extends_.extmin.isclose([-0.5, -1.0])).toBe(true);
  expect(extends_.extmax.isclose([0.5, 1.0])).toBe(true);
});

describe("invalid rect dimensions", () => {
  it.each([
    [0, 0],
    [1, 0],
    [0, 1],
    [-1, 1],
    [1, -1],
  ])("rect(%d, %d) throws", (w, h) => {
    expect(() => shapes.rect(w, h)).toThrow();
  });
});

it("rectangle", () => {
  const rect = shapes.rect(3, 2);
  const extends_ = bbox([rect]);
  expect(extends_.extmin.isclose([-1.5, -1.0])).toBe(true);
  expect(extends_.extmax.isclose([1.5, 1.0])).toBe(true);
  expect(rect.isClosed).toBe(true);
});

it("transformed rectangle", () => {
  const m = basicTransformation([0, 0, 0], [1, 1, 1], Math.PI / 2);
  const rect = shapes.rect(3, 2, m);
  const extends_ = bbox([rect]);
  expect(extends_.extmin.isclose([-1.0, -1.5])).toBe(true);
  expect(extends_.extmax.isclose([1.0, 1.5])).toBe(true);
});

it("ngon", () => {
  // basic ngon tool is tested in test_702_render_forms
  const square = shapes.ngon(4, 1.0);
  // first vertex is on the x-axis => square is rotated about 45 deg:
  const extends_ = bbox([square]);
  const d = Math.sin(Math.PI / 4);
  expect(extends_.extmin.isclose([-d, -d])).toBe(true);
  expect(extends_.extmax.isclose([d, d])).toBe(true);
  expect(square.isClosed).toBe(true);
});

it("star", () => {
  // basic star tool is tested in test_702_render_forms
  const star4 = shapes.star(4, 1, 0.5);
  // first vertex is on the x-axis!
  const extends_ = bbox([star4]);
  expect(extends_.extmin.isclose([-1, -1])).toBe(true);
  expect(extends_.extmax.isclose([1, 1])).toBe(true);
  expect(star4.isClosed).toBe(true);
});

it("gear", () => {
  // basic gear tool is tested in test_702_render_forms
  const gear = shapes.gear(16, 0.1, 0.3, 0.2, 1.0);
  // first vertex is on the x-axis!
  const extends_ = bbox([gear]);
  expect(extends_.extmin.isclose([-0.999, -0.999], 1e-9, 1e-3)).toBe(true);
  expect(extends_.extmax.isclose([0.999, 0.999], 1e-9, 1e-3)).toBe(true);
  expect(gear.isClosed).toBe(true);
});

describe("helix positive pitch goes up", () => {
  it.each([[true], [false]])("ccw=%s", (ccw) => {
    const h = shapes.helix(2.0, 1.0, 10, ccw);
    const box = new BoundingBox(h.flattening(0.1));
    expect(box.extmax.isclose([2, 2, 10])).toBe(true);
    expect(box.extmin.isclose([-2, -2, 0])).toBe(true);
    expect((h.end as Vec3).isclose([2, 0, 10])).toBe(
      true,
    );
  });
});

describe("helix negative pitch goes down", () => {
  it.each([[true], [false]])("ccw=%s", (ccw) => {
    const h = shapes.helix(2.0, -1.0, 10, ccw);
    const box = new BoundingBox(h.flattening(0.1));
    expect(box.extmax.isclose([2, 2, 0])).toBe(true);
    expect(box.extmin.isclose([-2, -2, -10])).toBe(true);
    expect((h.end as Vec3).isclose([2, 0, -10])).toBe(
      true,
    );
  });
});

it("triangulate doughnut", () => {
  const circle0 = shapes.unitCircle(0, 2 * Math.PI, 8);
  const circle1 = circle0.transform(Matrix44.scale(3));
  const triangles = [...triangulate([circle1, circle0], 0.01)];
  expect(triangles.length).toBe(258);
});
