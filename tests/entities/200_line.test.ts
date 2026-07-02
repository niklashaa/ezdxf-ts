// Port of upstream/tests/test_02_dxf_graphics/test_200_line.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Line } from "../../src/entities/line.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000, DXFValueError } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { Matrix44, Z_AXIS, Y_AXIS } from "../../src/math/index.js";

const TEST_TYPE = "LINE";

const ENTITY_R12 = `0
LINE
5
0
8
0
10
0.0
20
0.0
30
0.0
11
1.0
21
1.0
31
1.0
`;

const ENTITY_R2000 = `0
LINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbLine
10
0.0
20
0.0
30
0.0
11
1.0
21
1.0
31
1.0
`;

function newLine(dxfattribs: Record<string, unknown>): Line {
  return Line.new({ dxfattribs }) as Line;
}

function lineFromText(text: string): Line {
  return Line.fromText(text) as Line;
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
  const entity = new Line();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("default new", () => {
  const entity = Line.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      start: [1, 2, 3],
      end: [4, 5, 6],
    },
  }) as Line;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.start.isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.start.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.start.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.start.z).toBe(3); // is not Vec3 compatible
  expect(entity.dxf.end.isEqual([4, 5, 6])).toBe(true);
  expect(entity.dxf.extrusion.isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value

  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
});

describe.each([
  ["R12", ENTITY_R12],
  ["R2000", ENTITY_R2000],
])("load from text (%s)", (_name, txt) => {
  it("load from text", () => {
    const line = lineFromText(txt);
    expect(line.dxf.layer).toBe("0");
    expect(line.dxf.color).toBe(256); // default color is 256 (by layer)
    expect(line.dxf.start.isEqual([0, 0, 0])).toBe(true);
    expect(line.dxf.end.isEqual([1, 1, 1])).toBe(true);
  });
});

it.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("write dxf", (txt, ver) => {
  const expected = basicTagsFromText(txt);
  const line = lineFromText(txt);
  const collector = new TagCollector(ver, true, true);
  line.exportDxf(collector);
  expectTagsEqual(collector.tags, expected);

  const collector2 = new TagCollector(ver, true, false);
  line.exportDxf(collector2);
  expect(collector.hasAllTags(collector2)).toBe(true);
});

it("get pass through ocs", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 0, -1],
  });
  const ocs = line.ocs();
  expect(ocs.toWcs([0, 0, 0]).isEqual([0, 0, 0])).toBe(true);
  expect(ocs.toWcs([1, 0, 0]).isEqual([1, 0, 0])).toBe(true);
});

it("transform", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 1, 0],
  });
  const m = Matrix44.translate(1, 2, 3);
  line.transform(m);

  // simple 3D entity - no OCS transformation,
  expect(line.dxf.start.isEqual([1, 2, 3])).toBe(true);
  expect(line.dxf.end.isEqual([2, 2, 3])).toBe(true);
  // extrusion direction without translation - not an OCS extrusion vector!
  expect(line.dxf.extrusion.isEqual(Y_AXIS)).toBe(true);

  // Create new entity by transformation:
  const newLine2 = line.copy();
  newLine2.transform(m);

  expect(newLine2.dxf.start.isEqual([2, 4, 6])).toBe(true);
  expect(newLine2.dxf.end.isEqual([3, 4, 6])).toBe(true);
  expect(Y_AXIS.isclose(newLine2.dxf.extrusion)).toBe(true);
});

it("transform thickness of 0", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    thickness: 0,
  });
  const m = Matrix44.translate(1, 2, 3);
  line.transform(m);
  expect(line.dxf.thickness).toBe(0);
});

it("transform invalid extrusion vector", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 0, 0],
  });
  const m = Matrix44.translate(1, 2, 3);
  line.transform(m);
  expect(Z_AXIS.isclose(line.dxf.extrusion)).toBe(true);
});

it("translation", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 1, 0],
  });
  line.translate(1, 2, 3);
  expect(line.dxf.start.isEqual([1, 2, 3])).toBe(true);
  expect(line.dxf.end.isEqual([2, 2, 3])).toBe(true);
});

it("rotation", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 1, 0],
  });
  const angle = Math.PI / 4;
  const m = Matrix44.zRotate(angle);
  line.transform(m);
  expect(line.dxf.start.isEqual([0, 0, 0])).toBe(true);
  expect(line.dxf.end.isclose([Math.cos(angle), Math.sin(angle), 0], 1e-9, 1e-9)).toBe(true);
  expect(
    line.dxf.extrusion.isclose([-Math.cos(angle), Math.sin(angle), 0], 1e-9, 1e-9),
  ).toBe(true);
  expect(line.dxf.thickness).toBe(0);
});

it("scaling", () => {
  const line = newLine({
    start: [0, 0, 0],
    end: [1, 0, 0],
    extrusion: [0, 1, 0],
    thickness: 2,
  });
  const m = Matrix44.scale(2, 2, 0);
  line.transform(m);
  expect(line.dxf.start.isEqual([0, 0, 0])).toBe(true);
  expect(line.dxf.end.isEqual([2, 0, 0])).toBe(true);
  expect(line.dxf.extrusion.isEqual([0, 1, 0])).toBe(true);
  expect(line.dxf.thickness).toBe(4);
});

it("copy entity transparency", () => {
  const line = new Line();
  let line2 = line.copy();
  expect(line2.dxf.hasattr("transparency")).toBe(false);

  line.transparency = 0.5;
  line2 = line.copy();
  expect(line2.dxf.transparency).toBe(0x0200007f);
});

it("setting invalid transparency value raises exception", () => {
  const line = new Line();
  expect(() => {
    line.dxf.transparency = 0;
  }).toThrow(DXFValueError);
});

it("load entity with invalid transparency", () => {
  const line = lineFromText(ENTITY_INVALID_TRANSPARENCY);
  // No auto fix in normal loading mode - Auditor fixes this issue at DXF
  // attribute level!
  expect(line.dxf.transparency).toBe(268435456);
  // should replace invalid transparency by opaque
  expect(line.transparency).toBe(0.0);
});

const ERR_LINE = `0
LINE
5
0
330
0
100
AcDbEntity
100
AcDbLine
8
0
62
1
6
Linetype
10
0.0
20
0.0
30
0.0
11
1.0
21
1.0
31
1.0
`;

const ENTITY_INVALID_TRANSPARENCY = `0
LINE
5
0
330
0
100
AcDbEntity
8
0
440
268435456
100
AcDbLine
10
0.0
20
0.0
30
0.0
11
1.0
21
1.0
31
1.0
`;

it("recover acdb entity tags", () => {
  const line = lineFromText(ERR_LINE);
  expect(line.dxf.layer).toBe("0");
  expect(line.dxf.color).toBe(1);
  expect(line.dxf.linetype).toBe("Linetype");
});

const MALFORMED_LINE = `0
LINE
5
0
62
7
330
0
6
LT_EZDXF
8
LY_EZDXF
100
AcDbEntity
10
1.0
20
1.0
30
1.0
100
AcDbLine
11
2.0
21
2.0
31
2.0
100
AcDbInvalidSubclass
`;

it("malformed line", () => {
  const line = lineFromText(MALFORMED_LINE);
  expect(line.dxf.layer).toBe("LY_EZDXF");
  expect(line.dxf.linetype).toBe("LT_EZDXF");
  expect(line.dxf.color).toBe(7);
  expect(line.dxf.start.isclose([1, 1, 1])).toBe(true);
  expect(line.dxf.end.isclose([2, 2, 2])).toBe(true);
});
