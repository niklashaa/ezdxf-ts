// Port of upstream/tests/test_01_dxf_entities/test_130_id_buffer.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { IDBuffer } from "../../src/entities/idbuffer.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const IDBUFFER = `0
IDBUFFER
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
AcDbIdBuffer
`;

function makeEntity(): IDBuffer {
  return IDBuffer.fromText(IDBUFFER) as IDBuffer;
}

describe("IDBuffer", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("IDBUFFER")).toBe(true);
  });

  it("default init", () => {
    const entity = new IDBuffer();
    expect(entity.dxftype()).toBe("IDBUFFER");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = IDBuffer.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {},
    }) as IDBuffer;
    expect(entity.handles.length).toBe(0);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.handles.length).toBe(0);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(IDBUFFER);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });

  describe("with document", () => {
    let doc: Drawing;
    beforeAll(() => {
      doc = newDoc("R2007");
    });

    it("generic id buffer", () => {
      const idBuffer = doc.objects.newEntity("IDBUFFER", {}) as unknown as IDBuffer;
      expect(idBuffer.dxftype()).toBe("IDBUFFER");
      expect(idBuffer.handles.length).toBe(0);
    });

    it("set/get id buffer", () => {
      const idBuffer = doc.objects.newEntity("IDBUFFER", {}) as unknown as IDBuffer;
      expect(idBuffer.dxftype()).toBe("IDBUFFER");
      idBuffer.handles = ["FF", "EE", "DD"];
      const handles = idBuffer.handles;
      expect(handles.length).toBe(3);
      expect(handles).toEqual(["FF", "EE", "DD"]);

      handles.push("FFFF");
      expect(handles.at(-1)).toBe("FFFF");

      handles.length = 0;
      expect(handles.length).toBe(0);
    });

    it("dxf tags", () => {
      const idBuffer = doc.objects.newEntity("IDBUFFER", {}) as unknown as IDBuffer;
      idBuffer.handles = ["FF", "EE", "DD", "CC"];
      const collector = new TagCollector();
      idBuffer.exportDxf(collector);
      const tags = collector.tags.slice(-4);

      expect(tags.length).toBe(4);
      expect([tags[0]!.code, tags[0]!.value]).toEqual([330, "FF"]);
      expect([tags.at(-1)!.code, tags.at(-1)!.value]).toEqual([330, "CC"]);
    });

    it("clone", () => {
      const idBuffer = doc.objects.newEntity("IDBUFFER", {}) as unknown as IDBuffer;
      idBuffer.handles = ["FF", "EE", "DD", "CC"];
      const buffer2 = idBuffer.copy() as IDBuffer;
      buffer2.handles[buffer2.handles.length - 1] = "ABCD";
      expect(idBuffer.handles.slice(0, -1)).toEqual(buffer2.handles.slice(0, -1));
      expect(idBuffer.handles.at(-1)).not.toBe(buffer2.handles.at(-1));
    });
  });
});
