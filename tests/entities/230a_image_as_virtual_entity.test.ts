// Port of upstream/tests/test_02_dxf_graphics/test_230a_image_as_virtual_entity.py
// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Image } from "../../src/entities/image.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const IMAGE = `0
IMAGE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbRasterImage
90
0
10
0.0
20
0.0
30
0.0
11
1.0
21
0.0
31
0.0
12
0.0
22
1.0
32
0.0
13
640
23
320
340
0
70
3
280
0
281
50
282
50
283
0
360
0
71
1
91
2
`;

const EXPECTED = `0
IMAGE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbRasterImage
90
0
10
0.0
20
0.0
30
0.0
11
1.0
21
0.0
31
0.0
12
0.0
22
1.0
32
0.0
13
640
23
320
340
0
70
3
280
0
281
50
282
50
283
0
360
0
71
1
91
2
14
-0.5
24
-0.5
14
639.5
24
319.5
290
0
`;

function makeEntity(): Image {
  return Image.fromText(IMAGE) as Image;
}

describe("Image (virtual entity)", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("IMAGE")).toBe(true);
  });

  it("default init", () => {
    const entity = new Image();
    expect(entity.dxftype()).toBe("IMAGE");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = Image.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { image_size: [640, 200] },
    }) as Image;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.insert).toBeUndefined(); // set by add_image()
    expect(entity.dxf.u_pixel).toBeUndefined(); // set by add_image()
    expect(entity.dxf.v_pixel).toBeUndefined(); // set by add_image()
    expect(entity.dxf.class_version).toBe(0);
    expect((entity.dxf.image_size as Vec3).isEqual([640, 200])).toBe(true);
    expect(entity.dxf.image_def_handle).toBeUndefined(); // set by add_image()
    expect(entity.dxf.flags).toBe(3);
    expect(entity.dxf.clipping).toBe(0);
    expect(entity.dxf.brightness).toBe(50);
    expect(entity.dxf.contrast).toBe(50);
    expect(entity.dxf.fade).toBe(0);
    expect(entity.dxf.image_def_reactor_handle).toBeUndefined(); // set by add_image()
    expect(entity.dxf.clipping_boundary_type).toBe(1);
    expect(entity.dxf.clip_mode).toBe(0);
    expect(entity.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(entity.boundaryPath[1]!.isEqual([639.5, 199.5])).toBe(true);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect((entity.dxf.u_pixel as Vec3).isEqual([1, 0, 0])).toBe(true);
    expect((entity.dxf.v_pixel as Vec3).isEqual([0, 1, 0])).toBe(true);
    expect(entity.dxf.class_version).toBe(0);
    expect((entity.dxf.image_size as Vec3).isEqual([640, 320])).toBe(true);
    expect(entity.dxf.image_def_handle).toBe("0");
    expect(entity.dxf.flags).toBe(3);
    expect(entity.dxf.clipping).toBe(0);
    expect(entity.dxf.brightness).toBe(50);
    expect(entity.dxf.contrast).toBe(50);
    expect(entity.dxf.fade).toBe(0);
    expect(entity.dxf.image_def_reactor_handle).toBe("0");
    expect(entity.dxf.clipping_boundary_type).toBe(1);
    expect(entity.dxf.clip_mode).toBe(0);
    expect(entity.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(entity.boundaryPath[1]!.isEqual([639.5, 319.5])).toBe(true);
  });

  it("image write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(EXPECTED);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});
