// Port of upstream/tests/test_02_dxf_graphics/test_201_point.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Point } from "../../src/entities/point.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { Matrix44 } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";
import { explodeEntity } from "../../src/explode.js";
import { DXFTypeError } from "../../src/lldxf/const.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

const TEST_TYPE = "POINT";

const ENTITY_R12 = `0
POINT
5
0
8
0
10
1.0
20
2.0
30
3.0
`;

const ENTITY_R2000 = `0
POINT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbPoint
10
1.0
20
2.0
30
3.0
`;

function newPoint(dxfattribs: Record<string, unknown>): Point {
  return Point.new({ dxfattribs }) as Point;
}

function pointFromText(text: string): Point {
  return Point.fromText(text) as Point;
}

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

it("registered", () => {
  expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
});

it("default init", () => {
  const entity = new Point();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("default new", () => {
  const entity = Point.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      location: [1, 2, 3],
    },
  }) as Point;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");
  expect(entity.dxf.location.isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.location.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.location.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.location.z).toBe(3); // is not Vec3 compatible
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
  expect(entity.dxf.extrusion.isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
});

describe.each([
  ["R12", ENTITY_R12],
  ["R2000", ENTITY_R2000],
])("load from text (%s)", (_name, txt) => {
  it("load from text", () => {
    const entity = pointFromText(txt);
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect(entity.dxf.location.isclose([1, 2, 3])).toBe(true);
  });
});

const MALFORMED_POINT = `0
POINT
5
0
330
0
62
7
8
MALFORMED
102
{MOZMAN
8
APP_DATA_LAYER_IGNORED
6
APP_DATA_LTYPE_IGNORED
62
0
102
}
100
AcDbEntity
10
1.0
20
2.0
30
3.0
100
AcDbPoint
6
DOTTED
100
AcDbInvalidSubclassMarker
`;

it("load malformed entity", () => {
  // Missing AcDbPoint subclass marker.
  const entity = pointFromText(MALFORMED_POINT);
  expect(entity.dxf.layer).toBe("MALFORMED");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("DOTTED");
  expect(entity.dxf.location.isclose([1, 2, 3])).toBe(true);
});

it.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("write dxf", (txt, ver) => {
  const expected = basicTagsFromText(txt);
  const point = pointFromText(txt);
  const collector = new TagCollector(ver, true, true);
  point.exportDxf(collector);
  expectTagsEqual(collector.tags, expected);

  const collector2 = new TagCollector(ver, true, false);
  point.exportDxf(collector2);
  expect(collector.hasAllTags(collector2)).toBe(true);
});

it("transform", () => {
  const point = newPoint({
    location: [2, 3, 4],
    extrusion: [0, 1, 0],
    thickness: 2,
  });
  // 1. rotation - 2. scaling - 3. translation
  const m = Matrix44.chain(Matrix44.scale(2, 3, 1), Matrix44.translate(1, 1, 1));
  point.transform(m);
  expect(point.dxf.location.isEqual([5, 10, 5])).toBe(true);
  expect(point.dxf.extrusion.isEqual([0, 1, 0])).toBe(true);
  expect(point.dxf.thickness).toBe(6);

  const angle = Math.PI / 4;
  point.transform(Matrix44.zRotate(Math.PI / 4));
  expect(
    point.dxf.extrusion.isclose([-Math.cos(angle), Math.sin(angle), 0]),
  ).toBe(true);
  expectApprox(point.dxf.thickness, 6);
});

it("fast translation", () => {
  const point = newPoint({
    location: [2, 3, 4],
    extrusion: [0, 1, 0],
    thickness: 2,
  });
  point.translate(1, 2, 3);
  expect(point.dxf.location.isEqual([3, 5, 7])).toBe(true);
});

it("do not explode point entity", () => {
  const point = new Point();
  // POINT is in EXCLUDE_FROM_EXPLODE, so explode_entity raises DXFTypeError
  // before the missing-document check.
  expect(() => explodeEntity(point as unknown as DXFGraphic)).toThrow(DXFTypeError);
});

it("virtual sub entities", () => {
  const point = new Point();
  const entities = [...point.virtualEntities()];
  expect(entities.length).toBe(1);
  const e = entities[0]!;
  expect(e.isCopy).toBe(true);
  expect(e.sourceOfCopy).toBe(point);
});
