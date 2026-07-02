// Port of upstream/tests/test_07_render/test_707_trace.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { TraceBuilder, LinearTrace, CurvedTrace } from "../../src/render/trace.js";
import { BSpline, Vec2, BoundingBox } from "../../src/math/index.js";
import { new as newDoc } from "../../src/filemanagement.js";
import * as factory from "../../src/entities/factory.js";
import type { LWPolyline } from "../../src/entities/index.js";

function expectVec2Close(a: Vec2, b: Vec2): void {
  expect(a.isclose(b)).toBe(true);
}

it("trace builder init", () => {
  const t = new TraceBuilder();
  expect(t.length).toBe(0);
});

it("add station 2d", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 2);
  expect(t.length).toBe(1);
  expect(t.at(0).vertex.isclose(new Vec2(0, 0))).toBe(true);
  expect(t.at(0).startWidth).toBe(1);
  expect(t.at(0).endWidth).toBe(2);
  t.addStation([1, 0], 1);
  expect(t.length).toBe(2);
  expect(t.at(1).vertex.isclose(new Vec2(1, 0))).toBe(true);
  expect(t.at(1).startWidth).toBe(1);
  expect(t.at(1).endWidth).toBe(1);
});

it("add station 3d", () => {
  // z-axis is ignored
  const t = new LinearTrace();
  t.addStation([0, 0, 0], 1, 2);
  expect(t.at(0).vertex.isclose(new Vec2(0, 0))).toBe(true);
});

it("add spline segment", () => {
  const t = CurvedTrace.fromSpline(
    BSpline.fromFitPoints([[1, 0], [3, 1], [5, -1], [6, 0]]),
    2,
    1,
    10,
  );
  expect(t.length).toBe(11);
});

it("square face", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 1);
  t.addStation([1, 0], 0, 0);
  const face = [...t.faces()][0]!;
  expect(face[0].isclose(new Vec2(0, +0.5))).toBe(true);
  expect(face[1].isclose(new Vec2(0, -0.5))).toBe(true);
  expect(face[2].isclose(new Vec2(1, -0.5))).toBe(true);
  expect(face[3].isclose(new Vec2(1, +0.5))).toBe(true);
});

it("closed linear path", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 1);
  t.addStation([1, 0], 1, 1);
  t.addStation([1, 1], 1, 1);
  t.addStation([0, 1], 1, 1);
  t.addStation([0, 0], 1, 1);
  const faces = [...t.faces()];
  expect(faces.length).toBe(4);
  const f0 = faces[0]!;
  expectVec2Close(f0[0], new Vec2(0.5, 0.5));
  expectVec2Close(f0[1], new Vec2(-0.5, -0.5));
  expectVec2Close(f0[2], new Vec2(1.5, -0.5));
  expectVec2Close(f0[3], new Vec2(0.5, 0.5));
  const f3 = faces[3]!;
  expectVec2Close(f3[0], new Vec2(0.5, 0.5));
  expectVec2Close(f3[1], new Vec2(-0.5, 1.5));
  expectVec2Close(f3[2], new Vec2(-0.5, -0.5));
  expectVec2Close(f3[3], new Vec2(0.5, 0.5));
});

it("two straight faces", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 1);
  t.addStation([2, 0], 1, 1);
  t.addStation([4, 0], 1, 1);
  const [face1, face2] = [...t.faces()];
  expect(face1![0].isclose(new Vec2(0, +0.5))).toBe(true);
  expect(face1![1].isclose(new Vec2(0, -0.5))).toBe(true);
  expect(face1![2].isclose(new Vec2(2, -0.5))).toBe(true);
  expect(face1![3].isclose(new Vec2(2, +0.5))).toBe(true);
  expect(face2![0].isclose(new Vec2(2, +0.5))).toBe(true);
  expect(face2![1].isclose(new Vec2(2, -0.5))).toBe(true);
  expect(face2![2].isclose(new Vec2(4, -0.5))).toBe(true);
  expect(face2![3].isclose(new Vec2(4, +0.5))).toBe(true);
});

it("two angled faces", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 0.5);
  t.addStation([2, 0], 1, 1);
  t.addStation([4, 2], 1, 1);
  const [face1, face2] = [...t.faces()];
  expect(face1![0].isclose(new Vec2(0, +0.5))).toBe(true);
  expect(face1![1].isclose(new Vec2(0, -0.5))).toBe(true);
  expect(face1![2].isclose(new Vec2(2.5224077499274835, -0.18469903125906456))).toBe(true);
  expect(face1![3].isclose(new Vec2(1.5936828611675133, 0.3007896423540608))).toBe(true);
  expect(face2![2].isclose(new Vec2(4.353553390593274, 1.6464466094067263))).toBe(true);
  expect(face2![3].isclose(new Vec2(3.646446609406726, 2.353553390593274))).toBe(true);
});

it("linear trace polygon", () => {
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 1);
  t.addStation([2, 0], 1, 1);
  t.addStation([4, 0], 1, 1);
  const polygon = t.polygon();
  expect(polygon.length).toBe(6);
  expect(polygon[0]!.isclose(new Vec2(0, -0.5))).toBe(true);
  expect(polygon[polygon.length - 1]!.isclose(new Vec2(0, +0.5))).toBe(true);
});

it("virtual entities added to entity database", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const t = new LinearTrace();
  t.addStation([0, 0], 1, 1);
  t.addStation([1, 0], 0, 0);

  const dxfattribs = { layer: "TEST" };
  const solid = [...t.virtualEntities("SOLID", dxfattribs, doc)][0]!;
  expect(solid.DXFTYPE).toBe("SOLID");
  expect(solid.dxf.layer).toBe("TEST");
  expect(doc.entitydb.has(solid.dxf.handle as string)).toBe(true);
  msp.addEntity(solid as never);

  const trace = [...t.virtualEntities("TRACE", dxfattribs, doc)][0]!;
  expect(trace.DXFTYPE).toBe("TRACE");
  expect(trace.dxf.layer).toBe("TEST");
  expect(doc.entitydb.has(trace.dxf.handle as string)).toBe(true);
  msp.addEntity(trace as never);

  const face = [...t.virtualEntities("3DFACE", dxfattribs, doc)][0]!;
  expect(face.DXFTYPE).toBe("3DFACE");
  expect(face.dxf.layer).toBe("TEST");
  expect(doc.entitydb.has(face.dxf.handle as string)).toBe(true);
  msp.addEntity(face as never);

  expect(msp.length).toBe(3);
});

it("issue 191", () => {
  const e = factory.new("LWPOLYLINE", { flags: 1 }) as unknown as LWPolyline;
  e.setPoints([
    [421846.9857097387, -36908.41493252141, 0.0, 50.0, 0.52056705],
    [421846.9857097387, -36908.41493252139, 0.0, 50.0, 0.52056705],
  ]);
  const trace = TraceBuilder.fromPolyline(e as never, 64);
  expect(trace.length).toBe(1);
  expect([...trace.faces()].length).toBe(32);
});

it("nearly horizontal parallel lines in linear trace builder", () => {
  const width = 30;
  const trace = new LinearTrace();
  trace.addStation([100, 0], width, width);
  trace.addStation([100_000, 0], width, width);
  trace.addStation([0, 0.001], width, width);
  const bbox = new BoundingBox();
  for (const face of trace.faces()) {
    bbox.extend(face);
  }
  expect(bbox.extmin.x).toBeGreaterThan(-100);
});

it("nearly vertical parallel lines in linear trace builder", () => {
  const width = 30;
  const trace = new LinearTrace();
  trace.addStation([0, 100], width, width);
  trace.addStation([0, 100_000], width, width);
  trace.addStation([0.001, 0], width, width);
  const bbox = new BoundingBox();
  for (const face of trace.faces()) {
    bbox.extend(face);
  }
  expect(bbox.extmin.y).toBeGreaterThan(-100);
});
