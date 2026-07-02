// Port of upstream/tests/test_01_dxf_entities/test_126_image_def_reactor.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { ImageDefReactor } from "../../src/entities/image.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const IMAGEDEF_REACTOR = `0
IMAGEDEF_REACTOR
5
0
330
0
100
AcDbRasterImageDefReactor
90
2
330
0
`;

function makeEntity(): ImageDefReactor {
  return ImageDefReactor.fromText(IMAGEDEF_REACTOR) as ImageDefReactor;
}

describe("ImageDefReactor", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("IMAGEDEF_REACTOR")).toBe(true);
  });

  it("default init", () => {
    const entity = new ImageDefReactor();
    expect(entity.dxftype()).toBe("IMAGEDEF_REACTOR");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = ImageDefReactor.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { image_handle: "FEFE" },
    }) as ImageDefReactor;
    expect(entity.dxf.class_version).toBe(2);
    expect(entity.dxf.image_handle).toBe("FEFE");
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.class_version).toBe(2);
    expect(entity.dxf.image_handle).toBe("0");
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(IMAGEDEF_REACTOR);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});
