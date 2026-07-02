// Port of upstream/tests/test_02_dxf_graphics/test_229a_hatch_dxf_interface.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Hatch } from "../../src/entities/hatch.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import {
  BoundaryPathState,
  BOUNDARY_PATH_EXTERNAL,
  BOUNDARY_PATH_DERIVED,
  BOUNDARY_PATH_TEXTBOX,
  BOUNDARY_PATH_OUTERMOST,
} from "../../src/lldxf/const.js";
import type { DXFTag } from "../../src/lldxf/types.js";

// PORT: `TagCollector.dxftags(entity)` — deferred static; inline the classmethod.
function dxftags(entity: Hatch, dxfversion?: string): Tags {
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

const HATCH = `0
HATCH
5
0
330
0
100
AcDbEntity
8
0
62
1
100
AcDbHatch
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
SOLID
70
1
71
0
91
0
75
1
76
1
98
1
10
0.0
20
0.0
`;

function makeEntity(): Hatch {
  return Hatch.fromText(HATCH) as Hatch;
}

it("test if registered", () => {
  expect(ENTITY_CLASSES.has("HATCH")).toBe(true);
});

it("test default init", () => {
  const entity = new Hatch();
  expect(entity.dxftype()).toBe("HATCH");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("test default new", () => {
  const entity = Hatch.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: { color: 7 },
  }) as Hatch;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
});

it("test load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(1); // default color is 1
});

it("test seeds", () => {
  const entity = makeEntity();
  // seeds is a list of (x, y) tuples
  expect(entity.seeds.map((s) => [...s])).toEqual([[0, 0]]);
});

it("test write dxf", () => {
  const entity = Hatch.fromText(HATCH) as Hatch;
  const result = dxftags(entity);
  const expected = basicTagsFromText(HATCH);
  expectTagsEqual(result, expected);
});

it("test write correct polyline path tag order", () => {
  const entity = Hatch.fromText(HATCH) as Hatch;
  entity.paths.addPolylinePath(
    [
      [0, 0],
      [1, 0],
      [1, 1],
    ],
    true,
  );
  const result = dxftags(entity);
  const tags = [...result.popTags([92, 72, 73])];
  // 92 = path type 3: external polyline path
  // 72 = has_bulge; 73 = is_closed
  // The group codes 72 and 73 are swapped in comparison to MPOLYGON
  expectTagsEqual(tags, basicTagsFromText("92\n3\n72\n0\n73\n1\n"));
});

it("test hatch boundary state", () => {
  const state = BoundaryPathState.fromFlags(
    BOUNDARY_PATH_EXTERNAL +
      BOUNDARY_PATH_DERIVED +
      BOUNDARY_PATH_TEXTBOX +
      BOUNDARY_PATH_OUTERMOST,
  );
  expect(state.external).toBe(true);
  expect(state.derived).toBe(true);
  expect(state.textbox).toBe(true);
  expect(state.outermost).toBe(true);
  expect(state.default).toBe(false);
});

it("test hatch boundary default state", () => {
  const state = new BoundaryPathState();
  expect(state.external).toBe(false);
  expect(state.derived).toBe(false);
  expect(state.textbox).toBe(false);
  expect(state.outermost).toBe(false);
  expect(state.default).toBe(true);
});
