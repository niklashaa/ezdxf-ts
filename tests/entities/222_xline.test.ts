// Port of upstream/tests/test_02_dxf_graphics/test_222_xline.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { XLine } from "../../src/entities/xline.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Matrix44, Vec3 } from "../../src/math/index.js";

const XLINE = `0
XLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbXline
10
0.0
20
0.0
30
0.0
11
1.0
21
0.0
31
0.0
`;

function entity(): XLine {
  return XLine.fromText(XLINE) as XLine;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("XLINE")).toBe(true);
});

it("test default init", () => {
  const e = new XLine();
  expect(e.dxftype()).toBe("XLINE");
  expect(e.dxf.handle).toBeNull();
  expect(e.dxf.owner).toBeNull();
});

it("test default new", () => {
  const e = XLine.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      start: [1, 2, 3],
      unit_vector: [4, 5, 6],
    },
  }) as XLine;
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(7);
  expect((e.dxf.start as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((e.dxf.unit_vector as Vec3).isEqual([4, 5, 6])).toBe(true);
});

it("test load from text", () => {
  const e = entity();
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(256); // default color is 256 (by layer)
  expect((e.dxf.start as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect((e.dxf.unit_vector as Vec3).isEqual([1, 0, 0])).toBe(true);
});

it("test write dxf", () => {
  const e = XLine.fromText(XLINE) as XLine;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(XLINE);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("test xline transform", () => {
  // same implementation for Ray()
  const xline = XLine.new({
    dxfattribs: { start: [2, 3, 4], unit_vector: [1, 0, 0] },
  }) as XLine;
  // 1. scaling - 2. rotation - 3. translation
  const m = Matrix44.chain(Matrix44.scale(2, 2, 3), Matrix44.translate(1, 1, 1));
  xline.transform(m);

  expect((xline.dxf.start as Vec3).isEqual([5, 7, 13])).toBe(true);
  expect((xline.dxf.unit_vector as Vec3).isEqual([1, 0, 0])).toBe(true);
});

it("test xline fast translation", () => {
  // same implementation for Ray()
  const xline = XLine.new({
    dxfattribs: { start: [2, 3, 4], unit_vector: [1, 0, 0] },
  }) as XLine;
  xline.translate(1, 2, 3);
  expect((xline.dxf.start as Vec3).isEqual([3, 5, 7])).toBe(true);
  expect((xline.dxf.unit_vector as Vec3).isEqual([1, 0, 0])).toBe(true);
});
