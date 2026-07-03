// Port of upstream/tests/test_02_dxf_graphics/test_209_vertex.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFVertex } from "../../src/entities/polyline.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";

const TEST_TYPE = "VERTEX";

const ENTITY_R12 = `0
VERTEX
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
70
0
`;

const ENTITY_R2000 = `0
VERTEX
5
0
330
0
100
AcDbEntity
8
0
100
AcDbVertex
100
AcDb2dVertex
10
0.0
20
0.0
30
0.0
70
0
`;

function vertexFromText(text: string): DXFVertex {
  return DXFVertex.fromText(text) as DXFVertex;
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
  const entity = new DXFVertex();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("default new", () => {
  const entity = DXFVertex.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      location: [1, 2, 3],
    },
  }) as DXFVertex;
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
});

describe.each([
  ["R12", ENTITY_R12],
  ["R2000", ENTITY_R2000],
])("load from text (%s)", (_name, txt) => {
  it("load from text", () => {
    const entity = vertexFromText(txt);
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect(entity.dxf.location.isEqual([0, 0, 0])).toBe(true);
  });
});

it.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("write dxf", (txt, ver) => {
  const expected = basicTagsFromText(txt);
  const vertex = vertexFromText(txt);
  const collector = new TagCollector(ver, true, true);
  vertex.exportDxf(collector);
  expectTagsEqual(collector.tags, expected);

  const collector2 = new TagCollector(ver, true, false);
  vertex.exportDxf(collector2);
  expect(collector.hasAllTags(collector2)).toBe(true);
});

const MALFORMED_VERTEX = `0
VERTEX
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
100
AcDbVertex
10
1.0
20
2.0
30
3.0
100
AcDbEntity
70
0
100
AcDb2dVertex
`;

it("load malformed vertex", () => {
  const vertex = vertexFromText(MALFORMED_VERTEX);
  expect(vertex.dxf.layer).toBe("LY_EZDXF");
  expect(vertex.dxf.linetype).toBe("LT_EZDXF");
  expect(vertex.dxf.color).toBe(7);
  expect(vertex.dxf.location.isclose([1, 2, 3])).toBe(true);
});
