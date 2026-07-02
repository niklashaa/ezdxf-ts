// Port of upstream/tests/test_02_dxf_graphics/test_202_circle.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Circle } from "../../src/entities/circle.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3, Matrix44, OCS, NonUniformScalingError } from "../../src/math/index.js";

const TEST_CLASS = Circle;
const TEST_TYPE = "CIRCLE";

const ENTITY_R12 = `0
CIRCLE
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
`;

const ENTITY_R2000 = `0
CIRCLE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbCircle
10
0.0
20
0.0
30
0.0
40
1.0
`;

it("test registered", () => {
  expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
});

it("test default init", () => {
  const entity = new TEST_CLASS();
  expect(entity.dxftype()).toBe(TEST_TYPE);
  expect(entity.dxf.handle).toBe(null);
  expect(entity.dxf.owner).toBe(null);
});

it("test negative radius", () => {
  const circle = Circle.new({ dxfattribs: { radius: -1 } }) as Circle;
  expect(circle.dxf.radius).toBe(-1); // Radius < 0 is valid
});

it("test zero radius", () => {
  const circle = Circle.new({ dxfattribs: { radius: 0 } }) as Circle;
  expect(circle.dxf.radius).toBe(0); // Radius == 0 is valid
});

it("test extrusion can not be a null vector", () => {
  const circle = Circle.new({ dxfattribs: { extrusion: [0, 0, 0] } }) as Circle;
  expect((circle.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true); // expected default extrusion
});

it("test default new", () => {
  const entity = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      center: [1, 2, 3],
      radius: 2.5,
    },
  }) as Circle;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");

  expect((entity.dxf.center as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.center.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.center.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.center.z).toBe(3); // is not Vec3 compatible
  expect(entity.dxf.radius).toBe(2.5);
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
  expect((entity.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
});

describe.each([ENTITY_R12, ENTITY_R2000])("test load from text", (txt) => {
  it("loads default values", () => {
    const entity = TEST_CLASS.fromText(txt) as Circle;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.center as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect(entity.dxf.radius).toBe(1);
  });
});

it("test get point 2d circle", () => {
  const radius = 2.5;
  const z = 3.0;
  const circle = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      center: [1, 2, z],
      radius,
    },
  }) as Circle;
  const vertices = [...circle.vertices([90])];
  expect(vertices[0]!.isclose(new Vec3(1, 2 + radius, z))).toBe(true);
});

it("test get point with ocs", () => {
  const circle = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      center: [1, 2, 3],
      radius: 2.5,
      extrusion: [0, 0, -1],
    },
  }) as Circle;
  const vertices = [...circle.vertices([90, 180])];
  expect(vertices[0]!.isclose(new Vec3(-1, 4.5, -3), 1e-9, 1e-6)).toBe(true);
  expect(vertices[1]!.isclose(new Vec3(1.5, 2, -3), 1e-9, 1e-6)).toBe(true);
});

describe.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("test write dxf", (txt, ver) => {
  it(`exports for ${ver}`, () => {
    const expected = basicTagsFromText(txt);
    const circle = TEST_CLASS.fromText(txt) as Circle;
    const collector = new TagCollector(ver, true, true);
    circle.exportDxf(collector);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );

    const collector2 = new TagCollector(ver, true, false);
    circle.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });
});

it("test circle default ocs", () => {
  const circle = Circle.new({ dxfattribs: { center: [2, 3, 4], thickness: 2 } }) as Circle;
  // 1. rotation - 2. scaling - 3. translation
  const m = Matrix44.chain(Matrix44.scale(2, 2, 3), Matrix44.translate(1, 1, 1));
  // default extrusion is (0, 0, 1), therefore scale(2, 2, ..) is a uniform
  // scaling in the xy-play of the OCS
  circle.transform(m);

  expect((circle.dxf.center as Vec3).isEqual([5, 7, 13])).toBe(true);
  expect((circle.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect(circle.dxf.thickness).toBe(6);
});

it("test circle fast translation", () => {
  const circle = Circle.new({
    dxfattribs: { center: [2, 3, 4], extrusion: Vec3.random() },
  }) as Circle;
  const ocs = circle.ocs();
  const offset = new Vec3(1, 2, 3);
  const center = ocs.toWcs(circle.dxf.center).add(offset);
  circle.translate(offset.x, offset.y, offset.z);
  expect(ocs.toWcs(circle.dxf.center).isclose(center, 1e-9, 1e-9)).toBe(true);
});

it("test circle non uniform scaling", () => {
  const circle = Circle.new({
    dxfattribs: { center: [2, 3, 4], extrusion: [0, 1, 0], thickness: 2 },
  }) as Circle;
  // extrusion in WCS y-axis, therefore scale(2, ..., 3) is a non uniform
  // scaling in the xy-play of the OCS which is the xz-plane of the WCS
  expect(() => circle.transform(Matrix44.scale(2, 2, 3))).toThrow(NonUniformScalingError);

  // source values unchanged after exception
  expect((circle.dxf.center as Vec3).isEqual([2, 3, 4])).toBe(true);
  expect((circle.dxf.extrusion as Vec3).isEqual([0, 1, 0])).toBe(true);
  expect(circle.dxf.thickness).toBe(2);
});

it("test circle user ocs", () => {
  const center: [number, number, number] = [2, 3, 4];
  const extrusion: [number, number, number] = [0, 1, 0];

  const circle = Circle.new({
    dxfattribs: { center, extrusion, thickness: 2 },
  }) as Circle;
  const ocs = new OCS(extrusion);
  let v = ocs.toWcs(center); // (-2, 4, 3)
  v = new Vec3(v.x * 2, v.y * 4, v.z * 2);
  v = v.add([1, 1, 1]);
  // and back to OCS, extrusion is unchanged
  const result = ocs.fromWcs(v);

  const m = Matrix44.chain(Matrix44.scale(2, 4, 2), Matrix44.translate(1, 1, 1));
  circle.transform(m);
  expect((circle.dxf.center as Vec3).isEqual(result)).toBe(true);
  expect((circle.dxf.extrusion as Vec3).isEqual([0, 1, 0])).toBe(true);
  expect(circle.dxf.thickness).toBe(8); // in WCS y-axis
});

describe.each([
  [1, 0.35, 5],
  [1, 0.1, 8],
  [0, 0.35, 0],
  [0, 0.1, 0], // radius 0 works but yields nothing
  [-1, 0.35, 5],
  [-1, 0.1, 8], // negative radius same as positive radius
])("test circle flattening", (radius, sagitta, count) => {
  it(`radius=${radius} sagitta=${sagitta}`, () => {
    const circle = Circle.new({ dxfattribs: { radius } }) as Circle;
    expect([...circle.flattening(sagitta)].length).toBe(count);
  });
});

const MALFORMED_CIRCLE = `0
CIRCLE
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
AcDbCircle
10
1.0
20
2.0
30
3.0
100
AcDbEntity
40
2.0
`;

it("test load malformed circle", () => {
  const circle = Circle.fromText(MALFORMED_CIRCLE) as Circle;
  expect(circle.dxf.layer).toBe("LY_EZDXF");
  expect(circle.dxf.linetype).toBe("LT_EZDXF");
  expect(circle.dxf.color).toBe(7);
  expect((circle.dxf.center as Vec3).isclose([1, 2, 3])).toBe(true);
  expect(circle.dxf.radius).toBe(2.0);
});
