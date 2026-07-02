// Port of upstream/tests/test_02_dxf_graphics/test_204_shape.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Shape } from "../../src/entities/shape.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const TEST_CLASS = Shape;
const TEST_TYPE = "SHAPE";

const ENTITY_R12 = `0
SHAPE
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
40
1.0
2
NAME
50
0.0
41
1.0
51
0.0
`;

const ENTITY_R2000 = `0
SHAPE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbShape
10
0.0
20
0.0
30
0.0
40
1.0
2
NAME
50
0.0
41
1.0
51
0.0
`;

it("test registered", () => {
  expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
});

it("test default init", () => {
  const entity = new TEST_CLASS();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("test default new", () => {
  const entity = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      insert: [1, 2, 3],
    },
  }) as Shape;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");
  expect((entity.dxf.insert as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.insert.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.insert.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.insert.z).toBe(3); // is not Vec3 compatible
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
  expect((entity.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
});

describe.each([ENTITY_R12, ENTITY_R2000])("test load from text", (txt) => {
  it("loads default values", () => {
    const entity = TEST_CLASS.fromText(txt) as Shape;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  });
});

describe.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("test write dxf", (txt, ver) => {
  it(`exports for ${ver}`, () => {
    const expected = basicTagsFromText(txt);
    const shape = TEST_CLASS.fromText(txt) as Shape;
    const collector = new TagCollector(ver, true, true);
    shape.exportDxf(collector);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );

    const collector2 = new TagCollector(ver, true, false);
    shape.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });
});

const MALFORMED_SHAPE = `0
SHAPE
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
AcDbShape
10
1.0
20
2.0
30
3.0
40
1.0
2
NAME
50
0.0
41
1.0
100
AcDbEntity
51
7.0
`;

it("test load malformed shape", () => {
  const shape = Shape.fromText(MALFORMED_SHAPE) as Shape;
  expect(shape.dxf.layer).toBe("LY_EZDXF");
  expect(shape.dxf.linetype).toBe("LT_EZDXF");
  expect(shape.dxf.color).toBe(7);
  expect((shape.dxf.insert as Vec3).isclose([1, 2, 3])).toBe(true);
  expect(shape.dxf.oblique).toBe(7.0);
});
