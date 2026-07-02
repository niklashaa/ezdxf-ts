// Port of upstream/tests/test_02_dxf_graphics/test_235_leader.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// PORT: upstream imports `SupportsVirtualEntities` / `query_virtual_entities`
// from `ezdxf.protocols` (an unported phase-6 module). The protocol is
// replicated locally: `SupportsVirtualEntities` == "has a `virtualEntities`
// method"; `query_virtual_entities` collects `entity.virtualEntities()`.
import { describe, it, expect } from "vitest";
import { Leader } from "../../src/entities/leader.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import { Vec3 } from "../../src/math/index.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

function supportsVirtualEntities(e: unknown): boolean {
  return typeof (e as { virtualEntities?: unknown }).virtualEntities === "function";
}
function queryVirtualEntities(e: Leader): DXFEntity[] {
  return [...e.virtualEntities()] as unknown as DXFEntity[];
}

const LEADER = `0
LEADER
5
0
330
0
100
AcDbEntity
8
0
100
AcDbLeader
3
DIMSTYLE
73
3
40
1.0
41
1.0
76
3
10
0.0
20
0.0
30
0.0
10
0.0
20
0.0
30
0.0
10
0.0
20
0.0
30
0.0
340
FEFE
210
0.0
220
0.0
230
1.0
213
0.0
223
0.0
233
0.0
`;

const VERTICES: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [1, 1, 0],
  [2, 1, 0],
];

function expectVertices(
  actual: Vec3[],
  expected: readonly (readonly number[])[],
): void {
  expect(actual.length).toBe(expected.length);
  actual.forEach((v, i) => {
    expect(v.isEqual(expected[i]!)).toBe(true);
  });
}

function makeEntity(): Leader {
  return Leader.fromText(LEADER) as Leader;
}

it("registered", () => {
  expect(ENTITY_CLASSES.has("LEADER")).toBe(true);
});

it("default init", () => {
  const entity = new Leader();
  expect(entity.dxftype()).toBe("LEADER");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("default new", () => {
  const entity = Leader.new({ handle: "ABBA", owner: "0", dxfattribs: { color: 7 } }) as Leader;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.dimstyle).toBe("Standard");
  expect(entity.dxf.has_arrowhead).toBe(1);
  expect(entity.dxf.path_type).toBe(0);
  expect(entity.dxf.annotation_type).toBe(3);
  expect(entity.dxf.hookline_direction).toBe(1);
  expect(entity.dxf.has_hookline).toBe(1);
  expect(entity.dxf.text_height).toBe(1);
  expect(entity.dxf.text_width).toBe(1);
  expect(entity.dxf.block_color).toBe(7);
  expect(entity.dxf.annotation_handle).toBe("0");
  expect((entity.dxf.normal_vector as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect((entity.dxf.horizontal_direction as Vec3).isEqual([1, 0, 0])).toBe(true);
  expect((entity.dxf.leader_offset_block_ref as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect((entity.dxf.leader_offset_annotation_placement as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(entity.vertices.length).toBe(0);
});

it("load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
  expect(entity.dxf.dimstyle).toBe("DIMSTYLE");
  expect(entity.dxf.has_arrowhead).toBe(1);
  expect(entity.dxf.path_type).toBe(0);
  expect(entity.dxf.annotation_type).toBe(3);
  expect(entity.dxf.hookline_direction).toBe(1);
  expect(entity.dxf.has_hookline).toBe(1);
  expect(entity.dxf.text_height).toBe(1);
  expect(entity.dxf.text_width).toBe(1);
  expect(entity.dxf.block_color).toBe(7);
  expect(entity.dxf.annotation_handle).toBe("FEFE");
  expect((entity.dxf.normal_vector as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect((entity.dxf.horizontal_direction as Vec3).isEqual([1, 0, 0])).toBe(true);
  expect((entity.dxf.leader_offset_block_ref as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect((entity.dxf.leader_offset_annotation_placement as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(entity.vertices.length).toBe(3);
});

it("write dxf", () => {
  const entity = makeEntity();
  const collector = new TagCollector();
  entity.exportDxf(collector);
  const expected = basicTagsFromText(LEADER);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("add leader", () => {
  const msp = new VirtualLayout();
  const leader = msp.addLeader(VERTICES);
  expect(leader.dxftype()).toBe("LEADER");
  expect(leader.dxf.annotation_type).toBe(3);
  expect(leader.vertices.length).toBe(3);
  expectVertices(leader.vertices, VERTICES);
});

it("supports virtual entities protocol", () => {
  const leader = Leader.new() as Leader;
  leader.setVertices(VERTICES);
  expect(supportsVirtualEntities(leader)).toBe(true);
  expect(queryVirtualEntities(leader).length).toBe(2);
});

it("virtual sub entities source tracking", () => {
  const leader = Leader.new() as Leader;
  leader.setVertices(VERTICES);

  const result = new Set([...leader.virtualEntities()].map((e) => e.sourceOfCopy));
  expect(result.size).toBe(1); // only one source of copy expected
  expect(result.has(leader as unknown as DXFEntity)).toBe(true);
});
