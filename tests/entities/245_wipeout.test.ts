// Port of upstream/tests/test_02_dxf_graphics/test_245_wipeout.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Wipeout, type WipeoutVariables } from "../../src/entities/image.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import { Vec2, Vec3 } from "../../src/math/index.js";

const WIPEOUT = `0
WIPEOUT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbWipeout
90
0
10
0.0
20
0.0
30
0.0
11
0.0
21
0.0
31
0.0
12
0.0
22
0.0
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
1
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

describe("Wipeout", () => {
  it("default new", () => {
    const entity = Wipeout.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { image_size: [640, 200] },
    }) as Wipeout;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.insert).toBeUndefined(); // set by add_image()
    expect(entity.dxf.u_pixel).toBeUndefined(); // set by add_image()
    expect(entity.dxf.v_pixel).toBeUndefined(); // set by add_image()
    expect(entity.dxf.class_version).toBe(0);
    expect((entity.dxf.image_size as Vec3).isEqual([640, 200])).toBe(true);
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
    expect(entity.boundaryPath[1]!.isEqual([639.5, 199.5])).toBe(true);
  });

  it("write dxf", () => {
    const entity = Wipeout.fromText(WIPEOUT) as Wipeout;
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(WIPEOUT);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });

  it("creator interface", () => {
    const layout = new VirtualLayout();
    const wipeout = layout.addWipeout([
      [150, 100],
      [250, 100],
      [250, 200],
      [150, 200],
    ]);
    expect(wipeout.dxftype()).toBe("WIPEOUT");
    expect((wipeout.dxf.insert as Vec3).isEqual([150, 100, 0])).toBe(true);
    expect((wipeout.dxf.u_pixel as Vec3).isEqual([100, 0, 0])).toBe(true);
    expect((wipeout.dxf.v_pixel as Vec3).isEqual([0, 100, 0])).toBe(true);
    expect((wipeout.dxf.image_size as Vec3).isEqual([1, 1])).toBe(true);
    expect(wipeout.dxf.flags).toBe(7);
    expect(wipeout.dxf.clipping).toBe(1);
    expect(wipeout.dxf.clip_mode).toBe(0);

    let path = wipeout.boundaryPath;
    expect(path[0]!.isclose(new Vec2(-0.5, 0.5))).toBe(true);
    expect(path[1]!.isclose(new Vec2(0.5, 0.5))).toBe(true);
    expect(path[2]!.isclose(new Vec2(0.5, -0.5))).toBe(true);
    expect(path[3]!.isclose(new Vec2(-0.5, -0.5))).toBe(true);
    expect(path[4]!.isEqual(path[0]!)).toBe(true);

    const wcs = wipeout.boundaryPathWcs();
    expect(wcs[0]!.isEqual([150, 100])).toBe(true);
    expect(wcs[1]!.isEqual([250, 100])).toBe(true);
    expect(wcs[2]!.isEqual([250, 200])).toBe(true);
    expect(wcs[3]!.isEqual([150, 200])).toBe(true);
    expect(wcs[0]!.isEqual(wcs[wcs.length - 1]!)).toBe(true);
  });

  it("copy wipeout", () => {
    const layout = new VirtualLayout();
    const wipeout = layout.addWipeout([
      [150, 100],
      [250, 200],
    ]);
    const copy = wipeout.copy();
    layout.addEntity(copy);
    expect(layout.length).toBe(2);
  });

  it("wipeout vars", () => {
    const doc = newDoc();
    doc.setWipeoutVariables(1);
    const wipeoutVariables = doc.rootdict.at("ACAD_WIPEOUT_VARS") as unknown as WipeoutVariables;
    expect(wipeoutVariables.dxf.frame).toBe(1);
  });

  it("boundary path wcs", () => {
    const layout = new VirtualLayout();
    const e = layout.newEntity("WIPEOUT", {
      layer: "0",
      class_version: 0,
      insert: [150.0, 100.0, 0.0],
      u_pixel: [100.0, 0.0, 0.0],
      v_pixel: [0.0, 100.0, 0.0],
      image_size: [1.0, 1.0, 0.0],
      image_def_handle: "0",
      flags: 7,
      clipping: 1,
      brightness: 50,
      contrast: 50,
      fade: 0,
      image_def_reactor_handle: "0",
      clipping_boundary_type: 2,
      count_boundary_points: 5,
      clip_mode: 0,
    }) as unknown as Wipeout;
    e.setBoundaryPath([
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
      [-0.5, -0.5],
      [-0.5, 0.5],
    ]);
    const path = e.boundaryPathWcs();
    expect(path[0]!.isEqual([150, 100])).toBe(true);
    expect(path[1]!.isEqual([250, 100])).toBe(true);
    expect(path[2]!.isEqual([250, 200])).toBe(true);
    expect(path[3]!.isEqual([150, 200])).toBe(true);
    expect(path[0]!.isEqual(path[path.length - 1]!)).toBe(true);
  });
});
