// Port of upstream/tests/test_02_dxf_graphics/test_205_solid.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Solid, Trace, Face3d } from "../../src/entities/solid.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const TEST_CLASS = Solid;
const TEST_TYPE = "SOLID";

// Compares a list of Vec3 against a list of coordinate tuples like Python's
// `Vec3 == (x, y)` (short tuples are promoted to 3D vectors with z == 0).
function expectVertices(actual: Vec3[], expected: readonly (readonly number[])[]): void {
  expect(actual.length).toBe(expected.length);
  actual.forEach((v, i) => {
    expect(v.isEqual(expected[i]!)).toBe(true);
  });
}

const ENTITY_R12 = `0
SOLID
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
0.0
21
0.0
31
0.0
12
0.0
22
0.0
32
0.0
13
0.0
23
0.0
33
0.0
`;

const ENTITY_R2000 = `0
SOLID
5
0
330
0
100
AcDbEntity
8
0
100
AcDbTrace
10
0.0
20
0.0
30
0.0
11
0.0
21
0.0
31
0.0
12
0.0
22
0.0
32
0.0
13
0.0
23
0.0
33
0.0
`;

const ELEVATION = `0
SOLID
5
0
8
0
38
2.0
10
0.0
20
0.0
11
0.0
21
0.0
12
0.0
22
0.0
13
0.0
23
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
      vtx3: [1, 2, 3],
    },
  }) as Solid;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");
  expect((entity.dxf.vtx3 as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.vtx3.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.vtx3.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.vtx3.z).toBe(3); // is not Vec3 compatible
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
  expect((entity.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
});

describe.each([ENTITY_R12, ENTITY_R2000])("test load from text", (txt) => {
  it("loads default values", () => {
    const entity = TEST_CLASS.fromText(txt) as Solid;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.vtx3 as Vec3).isEqual([0, 0, 0])).toBe(true);
  });
});

describe.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("test write dxf", (txt, ver) => {
  it(`exports for ${ver}`, () => {
    const expected = basicTagsFromText(txt);
    const solid = TEST_CLASS.fromText(txt) as Solid;
    const collector = new TagCollector(ver, true, true);
    solid.exportDxf(collector);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );

    const collector2 = new TagCollector(ver, true, false);
    solid.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });
});

it("test trace", () => {
  const trace = new Trace();
  trace.set(0, [1, 2, 3]);
  trace.set(1, [4, 5, 6]);
  trace.set(2, [7, 8, 9]);
  trace.set(3, [5, 1, 0]);
  expect((trace.get(0) as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((trace.get(1) as Vec3).isEqual([4, 5, 6])).toBe(true);
  expect((trace.get(2) as Vec3).isEqual([7, 8, 9])).toBe(true);
  expect((trace.get(3) as Vec3).isEqual([5, 1, 0])).toBe(true);
  expect((trace.dxf.vtx0 as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((trace.dxf.vtx1 as Vec3).isEqual([4, 5, 6])).toBe(true);
  expect((trace.dxf.vtx2 as Vec3).isEqual([7, 8, 9])).toBe(true);
  expect((trace.dxf.vtx3 as Vec3).isEqual([5, 1, 0])).toBe(true);

  const collector = new TagCollector(DXF2000);
  trace.exportDxf(collector);
  expect([collector.tags[0]!.code, collector.tags[0]!.value]).toEqual([0, "TRACE"]);
  expect([collector.tags[5]!.code, collector.tags[5]!.value]).toEqual([100, "AcDbTrace"]);

  // Elevation tag should not be written by default
  expect(collector.tags.some((tag) => tag.code === 38)).toBe(false);
});

it("test 3dface", () => {
  const face = new Face3d();
  face.dxf.invisible_edges = 2 + 8;
  expect(face.isInvisibleEdge(0)).toBe(false);
  expect(face.isInvisibleEdge(1)).toBe(true);
  expect(face.isInvisibleEdge(2)).toBe(false);
  expect(face.isInvisibleEdge(3)).toBe(true);

  expect(face.getEdgesVisibility()).toEqual([true, false, true, false]);

  face.dxf.vtx3 = [1, 2, 3];
  expect(face.getEdgesVisibility()).toEqual([true, false, true, false]);

  face.dxf.invisible_edges = 0;
  face.setEdgeVisibility(3, false);
  expect(face.dxf.invisible_edges).toBe(8);
  face.setEdgeVisibility(1, false);
  expect(face.dxf.invisible_edges).toBe(10);
  face.setEdgeVisibility(3, true);
  expect(face.dxf.invisible_edges).toBe(2);

  const collector = new TagCollector(DXF2000);
  face.exportDxf(collector);
  expect([collector.tags[0]!.code, collector.tags[0]!.value]).toEqual([0, "3DFACE"]);
  expect([collector.tags[5]!.code, collector.tags[5]!.value]).toEqual([100, "AcDbFace"]);
});

it("test solid translate", () => {
  const solid = new Solid();
  solid.dxf.vtx1 = [3, 3, 0];
  solid.translate(1, 1, 0);
  expect((solid.dxf.vtx1 as Vec3).isEqual([4, 4, 0])).toBe(true);
});

it("test trace translate", () => {
  const face = new Face3d();
  face.dxf.vtx1 = [3, 3, 0];
  face.translate(1, 1, 0);
  expect((face.dxf.vtx1 as Vec3).isEqual([4, 4, 0])).toBe(true);
});

it("test solid reorder quad ocs vertices", () => {
  const solid = new Solid();
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach((vertex, index) => {
    solid.set(index, vertex);
  });
  // reorder weird vertex order:
  expectVertices(solid.vertices(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
});

it("test solid triangle ocs vertices", () => {
  const solid = new Solid();
  [[0, 0], [1, 0], [0, 1], [0, 1]].forEach((vertex, index) => {
    solid.set(index, vertex);
  });
  expectVertices(solid.vertices(), [[0, 0], [1, 0], [0, 1]]);
});

it("test solid close triangle ocs vertices", () => {
  const solid = new Solid();
  [[0, 0], [1, 0], [0, 1], [0, 1]].forEach((vertex, index) => {
    solid.set(index, vertex);
  });
  expectVertices(solid.vertices(true), [[0, 0], [1, 0], [0, 1], [0, 0]]);
});

it("test solid close quad ocs vertices", () => {
  const solid = new Solid();
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((vertex, index) => {
    solid.set(index, vertex);
  });
  expectVertices(solid.vertices(true), [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 0],
  ]);
});

it("test solid wcs vertices", () => {
  const solid = new Solid();
  [[0, 0], [1, 0], [0, 1], [1, 1]].forEach((vertex, index) => {
    solid.set(index, vertex);
  });
  // reorder weird vertex order:
  expectVertices(solid.wcsVertices(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
});

it("test 3dface quad vertices", () => {
  const face = new Face3d();
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach((vertex, index) => {
    face.set(index, vertex);
  });
  expect(face.getEdgesVisibility()).toEqual([true, true, true, true]);
  // no weird vertex order:
  expectVertices(face.wcsVertices(), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  expectVertices(face.wcsVertices(true), [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
    [0, 0],
  ]);
});

it("test 3dface triangle vertices", () => {
  const face = new Face3d();
  [[0, 0], [1, 0], [1, 1], [1, 1]].forEach((vertex, index) => {
    face.set(index, vertex);
  });
  expect(face.getEdgesVisibility()).toEqual([true, true, true, true]);
  // changed in v0.17.2: do not return duplicated vertices at the end
  expectVertices(face.wcsVertices(), [[0, 0], [1, 0], [1, 1]]);
  expectVertices(face.wcsVertices(true), [[0, 0], [1, 0], [1, 1], [0, 0]]);
});

it("test elevation group code support", () => {
  const solid = Solid.fromText(ELEVATION) as Solid;
  // elevation data is copied to z-axis of vertices:
  expect(solid.dxf.hasattr("elevation")).toBe(false);
  const vertices = solid.vertices();
  expect(vertices[0]!.isEqual([0, 0, 2])).toBe(true);
});

it("test do not write elevation group code", () => {
  const solid = Solid.fromText(ELEVATION) as Solid;
  const collector = new TagCollector(DXF12);
  solid.exportDxf(collector);
  // Elevation tag should be written:
  expect(collector.tags.some((tag) => tag.code === 38)).toBe(false);
});

const MALFORMED_SOLID = `0
SOLID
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
AcDbTrace
10
1.0
20
1.0
30
1.0
11
2.0
21
2.0
31
2.0
100
AcDbTrace
12
3.0
22
3.0
32
3.0
13
4.0
23
4.0
33
4.0
`;

describe.each([
  ["SOLID", MALFORMED_SOLID, Solid],
  ["TRACE", MALFORMED_SOLID.replaceAll("SOLID", "TRACE"), Trace],
  ["3DFACE", MALFORMED_SOLID.replaceAll("SOLID", "3DFACE"), Face3d],
] as const)("test load malformed solid", (id, text, cls) => {
  it(id, () => {
    const entity = cls.fromText(text);
    expect(text.includes(cls.DXFTYPE)).toBe(true);
    expect(entity.dxf.layer).toBe("LY_EZDXF");
    expect(entity.dxf.linetype).toBe("LT_EZDXF");
    expect(entity.dxf.color).toBe(7);
    expect((entity.dxf.vtx0 as Vec3).isclose([1, 1, 1])).toBe(true);
    expect((entity.dxf.vtx1 as Vec3).isclose([2, 2, 2])).toBe(true);
    expect((entity.dxf.vtx2 as Vec3).isclose([3, 3, 3])).toBe(true);
    expect((entity.dxf.vtx3 as Vec3).isclose([4, 4, 4])).toBe(true);
  });
});
