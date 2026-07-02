// Port of upstream/tests/test_01_dxf_entities/test_111_unknown_dxf_entity.py
// Copyright (c) 2021-2023 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { DXFEntity, DXFTagStorage } from "../../src/entities/dxfentity.js";
import type { DXFTag } from "../../src/lldxf/types.js";

// PORT: upstream imports `is_graphic_entity` (dxfgfx), `is_dxf_object` (dxfobj)
// and the `SupportsVirtualEntities` / `query_virtual_entities` protocol helpers
// (protocols.py). Those modules are ported in concurrent waves. For these tests
// the entities are always DXFTagStorage, so the DXFGraphic / DXFObject isinstance
// branches never decide the result — the local helpers below replicate the
// deciding DXFTagStorage branch. The virtual-entities protocol is a duck-typed
// `virtualEntities()` method (upstream `__virtual_entities__`).
function isGraphicEntity(e: DXFEntity): boolean {
  return e instanceof DXFTagStorage && e.isGraphicEntity;
}
function isDxfObject(e: DXFEntity): boolean {
  return e instanceof DXFTagStorage && !e.isGraphicEntity;
}
function supportsVirtualEntities(e: unknown): boolean {
  return typeof (e as { virtualEntities?: unknown }).virtualEntities === "function";
}
function queryVirtualEntities(e: DXFTagStorage): DXFEntity[] {
  return [...e.virtualEntities()];
}

function makeEntity(): DXFTagStorage {
  return DXFTagStorage.fromText(THE_KNOWN_UNKNOWN) as DXFTagStorage;
}

describe("DXFTagStorage", () => {
  let entity: DXFTagStorage;
  beforeEach(() => {
    entity = makeEntity();
  });

  it("default attribs", () => {
    expect(entity.dxftype()).toBe("MTEXT");
    expect(entity.dxf.handle).toBe("278");
    expect(entity.dxf.owner).toBe("1F");
    expect(entity.baseClass[0]!.isEqual([0, "MTEXT"])).toBe(true);
    expect(entity.baseClass[1]!.isEqual([5, "278"])).toBe(true);
  });

  it("wrapped mtext is a graphic entity", () => {
    expect(entity.isGraphicEntity).toBe(true);
    expect(isGraphicEntity(entity)).toBe(true);
  });

  it("wrapped mtext is not a dxf object", () => {
    expect(isDxfObject(entity)).toBe(false);
  });

  it("wrapped mtext returns dxfattribs dict", () => {
    const dxfattribs = entity.graphicProperties();
    expect(Object.keys(dxfattribs).length).toBe(1);
    expect(dxfattribs["layer"]).toBe("0");
  });

  it("dxf tag storage is a non graphical entity by default", () => {
    expect(new DXFTagStorage().isGraphicEntity).toBe(false);
    expect(isGraphicEntity(new DXFTagStorage())).toBe(false);
  });

  it("dxf tag storage returns empty dxfattribs dict for non graphical objects", () => {
    expect(Object.keys(new DXFTagStorage().graphicProperties()).length).toBe(0);
  });

  it("dxf export", () => {
    const controlTags = basicTagsFromText(THE_KNOWN_UNKNOWN);
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const result = collector.tags;
    expectTagsEqual(result, controlTags);
  });

  it("virtual entities", () => {
    expect([...entity.virtualEntities()].length).toBe(0);
  });

  it("supports virtual entities protocol", () => {
    expect(supportsVirtualEntities(entity)).toBe(true);
    expect(queryVirtualEntities(entity).length).toBe(0);
  });
});

function expectTagsEqual(actual: readonly DXFTag[], expected: readonly DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

const THE_KNOWN_UNKNOWN = String.raw`0
MTEXT
5
278
330
1F
100
AcDbEntity
8
0
100
AcDbMText
10
2762.147
20
2327.073
30
0.0
40
2.5
41
18.851
46
0.0
71
1
72
5
1
{\fArial|b0|i0|c162|p34;CHANGE;\P\P\PTEXT}
73
1
44
1.0
101
Embedded Object
70
1
10
1.0
20
0.0
30
0.0
11
2762.147
21
2327.073
31
0.0
40
18.851
41
0.0
42
15.428
43
15.042
71
2
72
1
44
18.851
45
12.5
73
0
74
0
46
0.0
`;
