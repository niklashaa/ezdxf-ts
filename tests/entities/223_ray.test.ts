// Port of upstream/tests/test_02_dxf_graphics/test_223_ray.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { Ray } from "../../src/entities/xline.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const RAY = `0
RAY
5
0
330
0
100
AcDbEntity
8
0
100
AcDbRay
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

function entity(): Ray {
  return Ray.fromText(RAY) as Ray;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("RAY")).toBe(true);
});

it("test default init", () => {
  const e = new Ray();
  expect(e.dxftype()).toBe("RAY");
  expect(e.dxf.handle).toBeNull();
  expect(e.dxf.owner).toBeNull();
});

it("test default new", () => {
  const e = Ray.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      start: [1, 2, 3],
      unit_vector: [4, 5, 6],
    },
  }) as Ray;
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
  const e = Ray.fromText(RAY) as Ray;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(RAY);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});
