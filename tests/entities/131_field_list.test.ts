// Port of upstream/tests/test_01_dxf_entities/test_131_field_list.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { FieldList } from "../../src/entities/idbuffer.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const FIELDLIST = `0
FIELDLIST
5
0
102
{ACAD_REACTORS
330
0
102
}
330
0
100
AcDbIdSet
90
12
100
AcDbFieldList
`;

function makeEntity(): FieldList {
  return FieldList.fromText(FIELDLIST) as FieldList;
}

describe("FieldList", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("FIELDLIST")).toBe(true);
  });

  it("default init", () => {
    const entity = new FieldList();
    expect(entity.dxftype()).toBe("FIELDLIST");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = FieldList.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {},
    }) as FieldList;
    expect(entity.dxf.flags).toBe(0);
    expect(entity.handles.length).toBe(0);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.flags).toBe(12);
    expect(entity.handles.length).toBe(0);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(FIELDLIST);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });

  describe("with document", () => {
    let doc: Drawing;
    beforeAll(() => {
      doc = newDoc("R2007");
    });

    it("generic field list", () => {
      const fieldList = doc.objects.newEntity("FIELDLIST", {}) as unknown as FieldList;
      expect(fieldList.dxftype()).toBe("FIELDLIST");
      expect(fieldList.handles.length).toBe(0);
    });

    it("set/get field list", () => {
      const fieldList = doc.objects.newEntity("FIELDLIST", {}) as unknown as FieldList;
      expect(fieldList.dxftype()).toBe("FIELDLIST");
      fieldList.handles = ["FF", "EE", "DD"];
      const handles = fieldList.handles;
      expect(handles.length).toBe(3);
      expect(handles).toEqual(["FF", "EE", "DD"]);

      handles.push("FFFF");
      expect(handles.at(-1)).toBe("FFFF");
    });

    it("dxf tags", () => {
      const buffer = doc.objects.newEntity("FIELDLIST", {}) as unknown as FieldList;
      buffer.handles = ["FF", "EE", "DD", "CC"];
      const collector = new TagCollector();
      buffer.exportDxf(collector);
      const tags = collector.tags;

      expect(tags.length).toBe(10);
      expect([tags[5]!.code, tags[5]!.value]).toEqual([330, "FF"]);
      expect([tags[8]!.code, tags[8]!.value]).toEqual([330, "CC"]);
      expect([tags.at(-1)!.code, tags.at(-1)!.value]).toEqual([100, "AcDbFieldList"]);
    });

    it("clone", () => {
      const buffer = doc.objects.newEntity("FIELDLIST", {}) as unknown as FieldList;
      buffer.handles = ["FF", "EE", "DD", "CC"];
      const buffer2 = buffer.copy() as FieldList;
      buffer2.handles[buffer2.handles.length - 1] = "ABCD";
      expect(buffer.handles.slice(0, -1)).toEqual(buffer2.handles.slice(0, -1));
      expect(buffer.handles.at(-1)).not.toBe(buffer2.handles.at(-1));
    });
  });
});
