// Port of upstream/tests/test_02_dxf_graphics/test_203_arc.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3, Matrix44, arcAngleSpanDeg } from "../../src/math/index.js";
import { Arc } from "../../src/entities/arc.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { expectApprox } from "../helpers.js";
import { makePath } from "../../src/path/converter.js";

const TEST_CLASS = Arc;
const TEST_TYPE = "ARC";

const ENTITY_R12 = `0
ARC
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
50
0
51
360
`;

const ENTITY_R2000 = `0
ARC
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
100
AcDbArc
50
0
51
360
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

it("test default new", () => {
  const entity = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      center: [1, 2, 3],
      radius: 2.5,
      start_angle: 30,
      end_angle: 290,
    },
  }) as Arc;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");

  expect((entity.dxf.center as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect(entity.dxf.center.x).toBe(1); // is not Vec3 compatible
  expect(entity.dxf.center.y).toBe(2); // is not Vec3 compatible
  expect(entity.dxf.center.z).toBe(3); // is not Vec3 compatible
  expect(entity.dxf.radius).toBe(2.5);
  expect(entity.dxf.start_angle).toBe(30);
  expect(entity.dxf.end_angle).toBe(290);
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
  expect((entity.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
});

it("test get start and end vertices with ocs", () => {
  const arc = TEST_CLASS.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      center: [1, 2, 3],
      radius: 2.5,
      start_angle: 90,
      end_angle: 180,
      extrusion: [0, 0, -1],
    },
  }) as Arc;
  // convenient properties
  expect(arc.startPoint.isclose(new Vec3(-1, 4.5, -3), 1e-9, 1e-6)).toBe(true);
  expect(arc.endPoint.isclose(new Vec3(1.5, 2, -3), 1e-9, 1e-6)).toBe(true);

  // more efficient method:
  const [start, end] = [...arc.vertices([arc.dxf.start_angle, arc.dxf.end_angle])];
  expect(start!.isclose(new Vec3(-1, 4.5, -3), 1e-9, 1e-6)).toBe(true);
  expect(end!.isclose(new Vec3(1.5, 2, -3), 1e-9, 1e-6)).toBe(true);
});

describe.each([ENTITY_R12, ENTITY_R2000])("test load from text", (txt) => {
  it("loads default values", () => {
    const entity = TEST_CLASS.fromText(txt) as Arc;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.center as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect(entity.dxf.radius).toBe(1);
    expect(entity.dxf.start_angle).toBe(0);
    expect(entity.dxf.end_angle).toBe(360);
  });
});

describe.each([
  [ENTITY_R2000, DXF2000],
  [ENTITY_R12, DXF12],
])("test write dxf", (txt, ver) => {
  it(`exports for ${ver}`, () => {
    const expected = basicTagsFromText(txt);
    const arc = TEST_CLASS.fromText(txt) as Arc;
    const collector = new TagCollector(ver, true, true);
    arc.exportDxf(collector);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );

    const collector2 = new TagCollector(ver, true, false);
    arc.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });
});

it("test angles", () => {
  const arc = Arc.new({
    dxfattribs: { radius: 1, start_angle: 30, end_angle: 60 },
  }) as Arc;
  expect([...arc.angles(2)]).toEqual([30, 60]);
  expect([...arc.angles(3)]).toEqual([30, 45, 60]);

  arc.dxf.start_angle = 180;
  arc.dxf.end_angle = 0;
  expect([...arc.angles(2)]).toEqual([180, 0]);
  expect([...arc.angles(3)]).toEqual([180, 270, 0]);

  arc.dxf.start_angle = -90;
  arc.dxf.end_angle = -180;
  expect([...arc.angles(2)]).toEqual([270, 180]);
  expect([...arc.angles(4)]).toEqual([270, 0, 90, 180]);
});

it("test arc default ocs", () => {
  const arc = Arc.new({
    dxfattribs: {
      center: [2, 3, 4],
      thickness: 2,
      start_angle: 30,
      end_angle: 60,
    },
  }) as Arc;
  // 1. rotation - 2. scaling - 3. translation
  const m = Matrix44.chain(Matrix44.scale(2, 2, 3), Matrix44.translate(1, 1, 1));
  // default extrusion is (0, 0, 1), therefore scale(2, 2, ..) is a uniform
  // scaling in the xy-play of the OCS
  arc.transform(m);

  expect((arc.dxf.center as Vec3).isEqual([5, 7, 13])).toBe(true);
  expect((arc.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect(arc.dxf.thickness).toBe(6);
  expectApprox(arc.dxf.start_angle, 30, 1e-9, 1e-9);
  expectApprox(arc.dxf.end_angle, 60, 1e-9, 1e-9);

  arc.transform(Matrix44.zRotate((30 * Math.PI) / 180));
  expectApprox(arc.dxf.start_angle, 60, 1e-9, 1e-9);
  expectApprox(arc.dxf.end_angle, 90, 1e-9, 1e-9);
});

// See also ConstructionArc(): test suite 645 - test_flattening()
describe.each([
  [1, 0, 180, 0.1, 5],
  [0, 0, 360, 0.1, 0], // radius 0 works but yields nothing
  [-1, 0, 180, 0.35, 3], // negative radius same as positive radius
  [1, 270, 90, 0.1, 5], // start angle > end angle
])("test arc flattening", (r, s, e, sagitta, count) => {
  it(`r=${r} s=${s} e=${e}`, () => {
    const arc = Arc.new({
      dxfattribs: { radius: r, start_angle: s, end_angle: e },
    }) as Arc;
    const points = [...arc.flattening(sagitta)];
    expect(points.length).toBe(count);
  });
});

it("test arc 3d flattening parallel to xy plane", () => {
  const arc = Arc.new({
    dxfattribs: {
      center: new Vec3(1, 1, 1),
      radius: 1,
      start_angle: 0,
      end_angle: 90,
    },
  }) as Arc;
  const points = [...arc.flattening(0.01)];
  const expected = [
    new Vec3(2.0, 1.0, 1.0),
    new Vec3(1.9659258262890682, 1.2588190451025207, 1.0),
    new Vec3(1.8660254037844388, 1.5, 1.0),
    new Vec3(1.7071067811865475, 1.7071067811865475, 1.0),
    new Vec3(1.5, 1.8660254037844386, 1.0),
    new Vec3(1.2588190451025207, 1.9659258262890682, 1.0),
    new Vec3(1.0, 2.0, 1.0),
  ];
  points.forEach((p, i) => {
    expect(p.isclose(expected[i]!)).toBe(true);
  });
});

it("test arc 3d flattening", () => {
  const arc = Arc.new({
    dxfattribs: {
      center: new Vec3(1, 1, 1),
      radius: 1,
      start_angle: 30,
      end_angle: 120,
      extrusion: new Vec3(1, 0, 0),
    },
  }) as Arc;
  const points = [...arc.flattening(0.01)];
  const expected = [
    new Vec3(1.0, 1.866025403784, 1.5),
    new Vec3(1.0, 1.707106781187, 1.707106781187),
    new Vec3(1.0, 1.5, 1.866025403784),
    new Vec3(1.0, 1.258819045103, 1.965925826289),
    new Vec3(1.0, 1.0, 2.0),
    new Vec3(1.0, 0.741180954897, 1.965925826289),
    new Vec3(1.0, 0.5, 1.866025403784),
  ];
  points.forEach((p, i) => {
    expect(p.isclose(expected[i]!)).toBe(true);
  });
});

it("test arc flattening returns Vec3", () => {
  const arc = Arc.new({
    dxfattribs: { radius: 1, start_angle: 0, end_angle: 180 },
  }) as Arc;
  const points = [...arc.flattening(0.1)];
  expect(points[0]).toBeInstanceOf(Vec3); // must return Vec3() instances
});

it("test 360 deg arc transformation", () => {
  const arc = Arc.new({
    dxfattribs: { radius: 1, start_angle: 0, end_angle: 360 },
  }) as Arc;
  const count1 = [...makePath(arc).flattening(0.01)].length;
  arc.transform(Matrix44.translate(1, 0, 0));
  const count2 = [...makePath(arc).flattening(0.01)].length;
  expect(count1).toBe(count2);

  arc.transform(Matrix44.zRotate(Math.PI / 2));
  const p = makePath(arc);
  const count3 = [...p.flattening(0.01)].length;
  expect(count1).toBe(count3);
});

describe("test 30 deg arc reflexion", () => {
  const reflexions: Array<[string, [number, number, number]]> = [
    ["x", [-1, 1, 1]],
    ["y", [1, -1, 1]],
    ["z", [1, 1, -1]],
  ];
  for (const [id, [x, y, z]] of reflexions) {
    for (const angle of [30, 180, 360]) {
      it(`${id} angle=${angle}`, () => {
        const arc = Arc.new({
          dxfattribs: { radius: 1, start_angle: 0, end_angle: angle },
        }) as Arc;
        arc.transform(Matrix44.scale(x, y, z));
        expectApprox(
          arcAngleSpanDeg(arc.dxf.start_angle, arc.dxf.end_angle),
          angle,
        );
      });
    }
  }
});

const MALFORMED_ARC = `0
ARC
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
50
30
51
330
`;

it("test load malformed circle", () => {
  const arc = Arc.fromText(MALFORMED_ARC) as Arc;
  expect(arc.dxf.layer).toBe("LY_EZDXF");
  expect(arc.dxf.linetype).toBe("LT_EZDXF");
  expect(arc.dxf.color).toBe(7);
  expect((arc.dxf.center as Vec3).isclose([1, 2, 3])).toBe(true);
  expect(arc.dxf.radius).toBe(2.0);
  expect(arc.dxf.start_angle).toBe(30.0);
  expect(arc.dxf.end_angle).toBe(330.0);
});
