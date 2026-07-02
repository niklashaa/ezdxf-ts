// Port of upstream/tests/test_02_dxf_graphics/test_233_helix.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import * as ezdxf from "../../src/index.js";
import { Helix } from "../../src/entities/helix.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";

const HELIX = `0
HELIX
5
0
330
0
100
AcDbEntity
8
0
100
AcDbSpline
70
0
71
3
72
0
73
0
74
0
100
AcDbHelix
90
29
91
63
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
12
0.0
22
0.0
32
1.0
40
1.0
41
1.0
42
1.0
290
1
280
1
`;

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

function entity(): Helix {
  return Helix.fromText(HELIX) as Helix;
}

it("registered", () => {
  expect(ENTITY_CLASSES.has("HELIX")).toBe(true);
});

it("default init", () => {
  const e = new Helix();
  expect(e.dxftype()).toBe("HELIX");
  expect(e.dxf.handle).toBe(null);
  expect(e.dxf.owner).toBe(null);
});

it("default new", () => {
  const e = Helix.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      axis_base_point: [1, 2, 3],
      start_point: [4, 5, 6],
      axis_vector: [7, 7, 7],
      radius: 20,
      turns: 5,
      handedness: 0,
      constrain: 2,
    },
  }) as Helix;
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(7);
  expect(e.dxf.major_release_number).toBe(29);
  expect(e.dxf.maintenance_release_number).toBe(63);
  expect((e.dxf.axis_base_point as { isclose(o: number[]): boolean }).isclose([1, 2, 3])).toBe(true);
  expect((e.dxf.start_point as { isclose(o: number[]): boolean }).isclose([4, 5, 6])).toBe(true);
  expect((e.dxf.axis_vector as { isclose(o: number[]): boolean }).isclose([7, 7, 7])).toBe(true);
  expect(e.dxf.radius).toBe(20);
  expect(e.dxf.turns).toBe(5);
  expect(e.dxf.handedness).toBe(0);
  expect(e.dxf.constrain).toBe(2);
});

it("load from text", () => {
  const e = entity();
  expect(e.dxf.layer).toBe("0");
  expect(e.dxf.color).toBe(256); // default color is 256 (by layer)
  expect(e.dxf.major_release_number).toBe(29);
  expect(e.dxf.maintenance_release_number).toBe(63);
  expect((e.dxf.axis_base_point as { isclose(o: number[]): boolean }).isclose([0, 0, 0])).toBe(true);
  expect((e.dxf.start_point as { isclose(o: number[]): boolean }).isclose([1, 0, 0])).toBe(true);
  expect((e.dxf.axis_vector as { isclose(o: number[]): boolean }).isclose([0, 0, 1])).toBe(true);
  expect(e.dxf.radius).toBe(1);
  expect(e.dxf.turns).toBe(1);
  expect(e.dxf.handedness).toBe(1);
  expect(e.dxf.constrain).toBe(1);
});

it("write dxf", () => {
  const e = Helix.fromText(HELIX) as Helix;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(HELIX);
  expectTagsEqual(collector.tags, expected);
});

it("generic helix", () => {
  const doc = ezdxf.new();
  const msp = doc.modelspace();
  const helix = msp.newEntity("HELIX", {}) as Helix;
  expect(helix.dxftype()).toBe("HELIX");
  expect(helix.dxf.major_release_number).toBe(29);
  expect(helix.dxf.degree).toBe(3);
});
