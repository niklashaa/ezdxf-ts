// Port of upstream/tests/test_02_dxf_graphics/test_248_mpolygon.py
//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
import { it, expect } from "vitest";
import { MPolygon } from "../../src/entities/index.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import { BYLAYER, DXF2000, DXF2004 } from "../../src/lldxf/const.js";
import type { DXFTag } from "../../src/lldxf/types.js";

// PORT: `TagCollector.dxftags(entity, dxfversion)` — deferred static; inline it.
function dxftags(entity: MPolygon, dxfversion?: string): Tags {
  const collector =
    dxfversion === undefined ? new TagCollector() : new TagCollector(dxfversion);
  entity.exportDxf(collector);
  return new Tags(collector.tags);
}

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

function expectPairs(tags: DXFTag[], pairs: Array<[number, unknown]>): void {
  expect(tags.map((t) => [t.code, t.value])).toEqual(pairs);
}

function makeEntity(): MPolygon {
  return MPolygon.fromText(MPOLYGON_NO_FILL) as MPolygon;
}

it("test if registered", () => {
  expect(ENTITY_CLASSES.has("MPOLYGON")).toBe(true);
});

it("test default init", () => {
  const entity = new MPolygon();
  expect(entity.dxftype()).toBe("MPOLYGON");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("test default new", () => {
  const entity = MPolygon.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: { color: 7 }, // color of boundary paths!
  }) as MPolygon;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.version).toBe(1);
  expect(entity.dxf.solid_fill).toBe(0);
  expect(entity.dxf.fill_color).toBe(BYLAYER);
});

it("test fill properties without solid filling", () => {
  const entity = new MPolygon();
  entity.dxf.solid_fill = 0;
  expect(entity.hasSolidFill).toBe(false);
  expect(entity.hasPatternFill).toBe(true);
});

it("test fill properties with solid filling", () => {
  const entity = new MPolygon();
  entity.dxf.solid_fill = 1;
  expect(entity.hasSolidFill).toBe(true);
  expect(entity.hasPatternFill).toBe(false);
});

it("test load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("mpolygons");
  expect(entity.dxf.color).toBe(1);
  expect(entity.dxf.version).toBe(1);
  expect(entity.dxf.solid_fill).toBe(0);
  expect(entity.paths.length).toBe(2);
  expect(entity.dxf.pattern_name).toBe("");
});

it("test write dxf no fill", () => {
  const entity = MPolygon.fromText(MPOLYGON_NO_FILL) as MPolygon;
  const result = dxftags(entity, DXF2000);
  const expected = basicTagsFromText(MPOLYGON_NO_FILL);
  expectTagsEqual(result, expected);
  expect(result.getFirstValue(71)).toBe(0); // pattern fill
  const tags = [...result.popTags([52, 41, 77, 78])];
  expectPairs(tags, [
    [52, 0], // pattern_angle tag must be present
    [41, 1], // pattern_scale tag must be present
    [77, 0], // pattern_double tag must be present
    [78, 0], // pattern length tag must be present
  ]);

  expect(result.hasTag(450)).toBe(false); // gradient data unsupported for R2000
});

it("test write dxf r2004 no fill requires basic gradient data", () => {
  const entity = makeEntity();
  const result = dxftags(entity, DXF2004);
  const tags = [...result.popTags([450, 451, 460, 461, 452, 462, 453, 470])];
  expectPairs(tags, [
    [450, 0], // kind = solid fill
    [451, 0], // reserved for the future
    [460, 0], // angle in radians
    [461, 0], // centered
    [452, 0], // one color
    [462, 0], // tint
    [453, 0], // number of colors
    [470, ""], // gradient name
  ]);
});

it("test write dxf with fill", () => {
  const entity = makeEntity();
  entity.dxf.solid_fill = 1;
  entity.dxf.fill_color = 163;
  const result = dxftags(entity, DXF2000);
  expect(result.getFirstValue(71)).toBe(1); // solid_fill
  expect(result.hasTag(52)).toBe(false); // pattern_angle should not be present
  expect(result.hasTag(41)).toBe(false); // pattern_scale should not be present
  expect(result.hasTag(77)).toBe(false); // pattern_double should not be present
  expect(result.hasTag(78)).toBe(false); // pattern length should not be present
  expect(result.hasTag(63)).toBe(false); // fill color unsupported for R2000
});

it("test write dxf R2004 with fill", () => {
  const entity = makeEntity();
  entity.dxf.solid_fill = 1;
  entity.dxf.fill_color = 163;
  const result = dxftags(entity, DXF2004);
  expect(result.getFirstValue(63)).toBe(163); // missing fill color tag

  const tags = [...result.popTags([450, 451, 460, 461, 452, 462, 453, 470])];
  expectPairs(tags, [
    [450, 0],
    [451, 0],
    [460, 0],
    [461, 0],
    [452, 0],
    [462, 0],
    [453, 0],
    [470, ""],
  ]);
});

it("test write correct polyline path tag order", () => {
  const entity = makeEntity();
  const result = dxftags(entity);
  const tags = [...result.popTags([92, 72, 73])];
  // 92 = path type 2: polyline path; 73 = is_closed; 72 = has_bulge
  // The group codes 73 and 72 are swapped in comparison to HATCH
  // contains 2 polyline paths
  expectPairs(tags, [
    [92, 2],
    [73, 0],
    [72, 0],
    [92, 2],
    [73, 0],
    [72, 0],
  ]);
});

it("test write dxf with pattern fill", () => {
  const entity = makeEntity();
  entity.setPatternFill("ANSI33", { color: 7, scale: 0.01 });
  const result = dxftags(entity, DXF2000);
  expect(result.hasTag(75)).toBe(false); // hatch style tag not supported?!
});

it("test do not export mpolygon with edge paths", () => {
  const entity = makeEntity();
  // Edge paths are not supported by MPOLYGON as far as is known!
  entity.paths.addEdgePath();
  expect(entity.preprocessExport(new TagCollector())).toBe(false);
});

const MPOLYGON_NO_FILL = `0
MPOLYGON
5
ABBA
330
DEAD
100
AcDbEntity
8
mpolygons
62
1
100
AcDbMPolygon
70
1
10
0.0
20
0.0
30
0.0
210
0.0
220
0.0
230
1.0
2

71
0
91
2
92
2
73
0
72
0
93
5
10
-85.2
20
35.04
10
-85.2
20
35.04
10
-85.2
20
35.04
10
-85.2
20
35.04
10
-85.2
20
35.04
92
2
73
0
72
0
93
4
10
-85.2
20
35.04
10
-85.2
20
35.04
10
-85.2
20
35.04
10
-85.2
20
35.04
76
0
52
0.0
41
1.0
77
0
78
0
11
0.0
21
0.0
99
0
`;
