// Port of upstream/tests/test_01_dxf_entities/test_132_layer_filter.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { LayerFilter } from "../../src/entities/idbuffer.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const LAYERFILTER = `0
LAYER_FILTER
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
AcDbFilter
100
AcDbLayerFilter
`;

function makeEntity(): LayerFilter {
  return LayerFilter.fromText(LAYERFILTER) as LayerFilter;
}

describe("LayerFilter", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("LAYER_FILTER")).toBe(true);
  });

  it("default init", () => {
    const entity = new LayerFilter();
    expect(entity.dxftype()).toBe("LAYER_FILTER");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = LayerFilter.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {},
    }) as LayerFilter;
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
    const expected = basicTagsFromText(LAYERFILTER);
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
      const layers = doc.objects.newEntity("LAYER_FILTER", {}) as unknown as LayerFilter;
      expect(layers.dxftype()).toBe("LAYER_FILTER");
      expect(layers.handles.length).toBe(0);
    });

    it("set/get field list", () => {
      const fieldList = doc.objects.newEntity(
        "LAYER_FILTER",
        {},
      ) as unknown as LayerFilter;
      expect(fieldList.dxftype()).toBe("LAYER_FILTER");
      fieldList.handles = ["FF", "EE", "DD"];
      const handles = fieldList.handles;
      expect(handles.length).toBe(3);
      expect(handles).toEqual(["FF", "EE", "DD"]);

      handles.push("FFFF");
      expect(handles.at(-1)).toBe("FFFF");
    });

    it("dxf tags", () => {
      const buffer = doc.objects.newEntity(
        "LAYER_FILTER",
        {},
      ) as unknown as LayerFilter;
      buffer.handles = ["FF", "EE", "DD", "CC"];
      const collector = new TagCollector();
      buffer.exportDxf(collector);
      const tags = collector.tags.slice(-4);

      expect(tags.length).toBe(4);
      expect([tags[0]!.code, tags[0]!.value]).toEqual([330, "FF"]);
      expect([tags.at(-1)!.code, tags.at(-1)!.value]).toEqual([330, "CC"]);
    });

    it("clone", () => {
      const layers = doc.objects.newEntity(
        "LAYER_FILTER",
        {},
      ) as unknown as LayerFilter;
      layers.handles = ["FF", "EE", "DD", "CC"];
      const layers2 = layers.copy() as LayerFilter;
      layers2.handles[layers2.handles.length - 1] = "ABCD";
      expect(layers.handles.slice(0, -1)).toEqual(layers2.handles.slice(0, -1));
      expect(layers.handles.at(-1)).not.toBe(layers2.handles.at(-1));
    });
  });
});
