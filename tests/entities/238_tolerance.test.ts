// Port of upstream/tests/test_02_dxf_graphics/test_238_tolerance.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Tolerance } from "../../src/entities/tolerance.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const TOLERANCE = `0
TOLERANCE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbFcf
3
Standard
10
0.0
20
0.0
30
0.0
1

11
1.0
21
0.0
31
0.0
`;

function entity(): Tolerance {
  return Tolerance.fromText(TOLERANCE) as Tolerance;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("TOLERANCE")).toBe(true);
});

it("test default init", () => {
  const e = new Tolerance();
  expect(e.dxftype()).toBe("TOLERANCE");
  expect(e.dxf.handle).toBeNull();
  expect(e.dxf.owner).toBeNull();
});

it("test default new", () => {
  const e = Tolerance.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      dimstyle: "EZDXF",
      insert: [1, 2, 3],
      extrusion: [4, 5, 6],
      x_axis_vector: [7, 8, 9],
      content: "abcdef",
    },
  }) as Tolerance;
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(7);
  expect(e.dxf.dimstyle).toBe("EZDXF");
  expect((e.dxf.insert as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((e.dxf.extrusion as Vec3).isEqual([4, 5, 6])).toBe(true);
  expect((e.dxf.x_axis_vector as Vec3).isEqual([7, 8, 9])).toBe(true);
  expect(e.dxf.content).toBe("abcdef");
});

it("test load from text", () => {
  const e = entity();
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(256); // default color is 256 (by layer)
  expect(e.dxf.dimstyle).toBe("Standard");
  expect((e.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect((e.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true); // default value
  expect((e.dxf.x_axis_vector as Vec3).isEqual([1, 0, 0])).toBe(true);
  expect(e.dxf.content).toBe("");
});

it("test write dxf", () => {
  const e = Tolerance.fromText(TOLERANCE) as Tolerance;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(TOLERANCE);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("test add tolerance", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const tol = msp.newEntity("TOLERANCE", {}) as unknown as Tolerance;
  expect(tol.dxftype()).toBe("TOLERANCE");
  expect(tol.dxf.dimstyle).toBe("Standard");
  expect((tol.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(tol.dxf.content).toBe("");
  expect((tol.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect((tol.dxf.x_axis_vector as Vec3).isEqual([1, 0, 0])).toBe(true);
});
