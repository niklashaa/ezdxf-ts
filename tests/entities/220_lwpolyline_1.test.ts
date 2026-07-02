// Port of upstream/tests/test_02_dxf_graphics/test_220_lwpolyline_1.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { LWPolyline } from "../../src/entities/lwpolyline.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { DXFAttributeError, DXFStructureError } from "../../src/lldxf/const.js";
import type { DXFTag } from "../../src/lldxf/types.js";

// PORT: `result == expected` on two tag lists → elementwise tuple equality.
function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

const LWPOLYLINE = `0
LWPOLYLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbPolyline
90
0
70
0
43
0.0
`;

const LWPOLYLINE_ERR = `0
LWPOLYLINE
5
0
330
0
100
AcDbEntity
8
0
`;

function makeEntity(): LWPolyline {
  return LWPolyline.fromText(LWPOLYLINE) as LWPolyline;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("LWPOLYLINE")).toBe(true);
});

it("test default init", () => {
  const dxfclass = new LWPolyline();
  expect(dxfclass.dxftype()).toBe("LWPOLYLINE");
  expect(dxfclass.dxf.handle).toBe(null);
  expect(dxfclass.dxf.owner).toBe(null);
  expect(dxfclass.dxf.hasattr("const_width")).toBe(false);
});

it("test default new", () => {
  const entity = LWPolyline.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      const_width: 2,
    },
  }) as LWPolyline;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.const_width).toBe(2.0);
  expect(entity.length).toBe(0);
  entity.append([1, 2]);
  expect(entity.length).toBe(1);
  expect(entity.dxf.count).toBe(1);
  expect(() => {
    // count not writeable
    entity.dxf.count = 2;
  }).toThrow(DXFAttributeError);
});

it("test load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
  expect(entity.dxf.count).toBe(0);
  expect(entity.dxf.const_width).toBe(0);
});

it("test write dxf", () => {
  const entity = LWPolyline.fromText(LWPOLYLINE) as LWPolyline;
  const collector = new TagCollector();
  entity.exportDxf(collector);
  expect(collector.tags.length).toBe(0); // do not export empty polylines
  entity.append([1, 2]);
  entity.exportDxf(collector);
  const result = collector.tags;
  const expected = basicTagsFromText(RESULT1);
  expectTagsEqual(result, expected);
});

it("test has const width", () => {
  const pline = new LWPolyline();
  expect(pline.hasWidth).toBe(false);
  pline.dxf.const_width = 1;
  expect(pline.hasWidth).toBe(true);
});

it("test has any start width", () => {
  const pline = new LWPolyline();
  expect(pline.hasWidth).toBe(false);
  pline.lwpoints.append([0, 0, 0.1, 0, 0]);
  expect(pline.hasWidth).toBe(true);
});

it("test has any end width", () => {
  const pline = new LWPolyline();
  expect(pline.hasWidth).toBe(false);
  pline.lwpoints.append([0, 0, 0, 0.1, 0]);
  expect(pline.hasWidth).toBe(true);
});

it("test has arc", () => {
  const pline = new LWPolyline();
  expect(pline.hasArc).toBe(false);
  pline.lwpoints.append([0, 0, 0, 0, 1]);
  expect(pline.hasArc).toBe(true);
});

it("test raises dxf structure error for missing AcDbPolyline subclass", () => {
  expect(() => LWPolyline.fromText(LWPOLYLINE_ERR)).toThrow(DXFStructureError);
});

const RESULT1 = `0
LWPOLYLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbPolyline
90
1
70
0
43
0.0
10
1.
20
2.
`;
