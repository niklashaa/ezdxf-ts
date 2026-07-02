// Port of upstream/tests/test_01_dxf_entities/test_127_raster_variables.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { RasterVariables } from "../../src/entities/image.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const RASTERVARIABLES = `0
RASTERVARIABLES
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
AcDbRasterVariables
90
0
70
0
71
1
72
3
`;

function makeEntity(): RasterVariables {
  return RasterVariables.fromText(RASTERVARIABLES) as RasterVariables;
}

describe("RasterVariables", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("RASTERVARIABLES")).toBe(true);
  });

  it("default init", () => {
    const entity = new RasterVariables();
    expect(entity.dxftype()).toBe("RASTERVARIABLES");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = RasterVariables.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {},
    }) as RasterVariables;
    expect(entity.dxf.class_version).toBe(0);
    expect(entity.dxf.frame).toBe(0);
    expect(entity.dxf.quality).toBe(1);
    expect(entity.dxf.units).toBe(3);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.class_version).toBe(0);
    expect(entity.dxf.frame).toBe(0);
    expect(entity.dxf.quality).toBe(1);
    expect(entity.dxf.units).toBe(3);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(RASTERVARIABLES);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});
