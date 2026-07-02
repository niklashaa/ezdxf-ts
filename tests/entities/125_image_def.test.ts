// Port of upstream/tests/test_01_dxf_entities/test_125_image_def.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { ImageDef } from "../../src/entities/image.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec2, Vec3 } from "../../src/math/index.js";

const IMAGEDEF = `0
IMAGEDEF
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
AcDbRasterImageDef
 90
  0
  1
path/filename.jpg
 10
640
 20
480
 11
0.01
 21
0.01
280
  1
281
  0
`;

function makeEntity(): ImageDef {
  return ImageDef.fromText(IMAGEDEF) as ImageDef;
}

describe("ImageDef", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("IMAGEDEF")).toBe(true);
  });

  it("default init", () => {
    const entity = new ImageDef();
    expect(entity.dxftype()).toBe("IMAGEDEF");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = ImageDef.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { filename: "image.jpg" },
    }) as ImageDef;
    expect(entity.dxf.class_version).toBe(0);
    expect(entity.dxf.filename).toBe("image.jpg");
    expect(entity.dxf.image_size).toBeUndefined();
    expect((entity.dxf.pixel_size as Vec2).isEqual([0.01, 0.01])).toBe(true);
    expect(entity.dxf.loaded).toBe(1);
    expect(entity.dxf.resolution_units).toBe(0);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.class_version).toBe(0);
    expect(entity.dxf.filename).toBe("path/filename.jpg");
    expect((entity.dxf.image_size as Vec3).isEqual([640, 480])).toBe(true);
    expect((entity.dxf.pixel_size as Vec3).isEqual([0.01, 0.01])).toBe(true);
    expect(entity.dxf.loaded).toBe(1);
    expect(entity.dxf.resolution_units).toBe(0);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(IMAGEDEF);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});
