// Port of upstream/tests/test_01_dxf_entities/test_129_xrecord.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFTag } from "../../src/lldxf/types.js";
import { XRecord } from "../../src/entities/dxfobj.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

// PORT: upstream `TagCollector.dxftags(entity)` classmethod — the static factory
// is deferred in tagwriter.ts, so replicate it locally.
function dxftags(entity: DXFEntity): DXFTag[] {
  const collector = new TagCollector();
  entity.exportDxf(collector);
  return collector.tags;
}

function expectTagsEqual(
  actual: readonly DXFTag[],
  expected: readonly (DXFTag | readonly [number, unknown])[],
): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

const XRECORD = `  0
XRECORD
5
0
330
0
100
AcDbXrecord
280
1
`;

function makeEntity(): XRecord {
  return XRecord.fromText(XRECORD) as XRecord;
}

describe("XRecord", () => {
  it("registered", () => {
    expect(ENTITY_CLASSES.has("XRECORD")).toBe(true);
  });

  it("default init", () => {
    const entity = new XRecord();
    expect(entity.dxftype()).toBe("XRECORD");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = XRecord.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {},
    }) as XRecord;
    expect(entity.dxf.cloning).toBe(1);
    expect(entity.tags.length).toBe(0);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.cloning).toBe(1);
    expect(entity.tags.length).toBe(0);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const result = dxftags(entity);
    const expected = basicTagsFromText(XRECORD);
    expectTagsEqual(result, expected);
  });
});

const XRECORD1 = `  0
XRECORD
  5
43A
102
{ACAD_REACTORS
330
28C
102
}
330
28C
100
AcDbXrecord
280
     1
102
SHADEPLOT
 70
     0
`;

function makeXrecord(): XRecord {
  return XRecord.fromText(XRECORD1) as XRecord;
}

describe("XRecord loaded data", () => {
  it("handle", () => {
    expect(makeXrecord().dxf.handle).toBe("43A");
  });

  it("parent handle", () => {
    expect(makeXrecord().dxf.owner).toBe("28C");
  });

  it("cloning parameter", () => {
    expect(makeXrecord().dxf.cloning).toBe(1);
  });

  it("get data", () => {
    const xrecord = makeXrecord();
    expect(xrecord.tags[0]!.isEqual(new DXFTag(102, "SHADEPLOT"))).toBe(true);
    expect(xrecord.tags[1]!.isEqual(new DXFTag(70, 0))).toBe(true);
  });

  it("last data", () => {
    const xrecord = makeXrecord();
    expect(xrecord.tags[xrecord.tags.length - 1]!.isEqual(new DXFTag(70, 0))).toBe(true);
  });

  it("iter data", () => {
    const tags = [...makeXrecord().tags];
    expect(tags[0]!.isEqual(new DXFTag(102, "SHADEPLOT"))).toBe(true);
    expect(tags[1]!.isEqual(new DXFTag(70, 0))).toBe(true);
  });

  it("len", () => {
    expect(makeXrecord().tags.length).toBe(2);
  });

  it("set data", () => {
    const xrecord = makeXrecord();
    xrecord.tags[0] = new DXFTag(103, "MOZMAN");
    expect(xrecord.tags[0]!.isEqual(new DXFTag(103, "MOZMAN"))).toBe(true);
    expect(xrecord.tags[1]!.isEqual(new DXFTag(70, 0))).toBe(true);
  });

  it("append data", () => {
    const xrecord = makeXrecord();
    xrecord.tags.push(new DXFTag(103, "MOZMAN"));
    expect(xrecord.tags[xrecord.tags.length - 1]!.isEqual(new DXFTag(103, "MOZMAN"))).toBe(true);
  });

  it("extend", () => {
    const xrecord = makeXrecord();
    xrecord.extend([[103, "MOZMAN"]]);
    const tag = xrecord.tags[xrecord.tags.length - 1]!;
    expect(tag instanceof DXFTag).toBe(true);
    expect(tag.isEqual(new DXFTag(103, "MOZMAN"))).toBe(true);
  });

  it("clear", () => {
    const xrecord = makeXrecord();
    xrecord.clear();
    expect(xrecord.tags.length).toBe(0);
  });

  it("reset", () => {
    const xrecord = makeXrecord();
    xrecord.reset([
      [1, "text"],
      [2, "text"],
    ]);
    expect(xrecord.tags.length).toBe(2);
    expectTagsEqual(xrecord.tags, [
      [1, "text"],
      [2, "text"],
    ]);
  });
});
