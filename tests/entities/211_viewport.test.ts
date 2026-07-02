// Port of upstream/tests/test_02_dxf_graphics/test_211_viewport.py
// Copyright (c) 2019-2025 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Viewport } from "../../src/entities/viewport.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec2, Vec3, Z_AXIS } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";

const TEST_TYPE = "VIEWPORT";

const ENTITY_R12 = `0
VIEWPORT
5
0
8
VIEWPORTS
10
0.0
20
0.0
30
0.0
40
1.0
41
1.0
68
1
1001
ACAD
1000
MVIEW
1002
{
1070
16
1010
0.0
1020
0.0
1030
0.0
1010
0.0
1020
0.0
1030
0.0
1040
0.0
1040
1.0
1040
0.0
1040
0.0
1040
50.0
1040
0.0
1040
0.0
1070
0
1070
100
1070
1
1070
3
1070
0
1070
0
1070
0
1070
0
1040
0.0
1040
0.0
1040
0.0
1040
0.1
1040
0.1
1040
0.1
1040
0.1
1070
0
1002
{
1002
}
1002
}
`;

const ENTITY_R2000 = `0
VIEWPORT
5
0
330
0
100
AcDbEntity
67
1
8
VIEWPORTS
100
AcDbViewport
10
0.0
20
0.0
30
0.0
40
1.0
41
1.0
68
2
69
2
12
0.0
22
0.0
13
0.0
23
0.0
14
0.1
24
0.1
15
0.1
25
0.1
16
0.0
26
0.0
36
0.0
17
0.0
27
0.0
37
0.0
42
50.0
43
0.0
44
0.0
45
1.0
50
0.0
51
0.0
72
100
90
32864
1

281
0
71
0
74
0
110
0.0
120
0.0
130
0.0
111
1.0
121
0.0
131
0.0
112
0.0
122
1.0
132
0.0
79
0
146
0.0
`;

it("test registered", () => {
  expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
});

it("test default init", () => {
  const entity = new Viewport();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("test default new", () => {
  const entity = Viewport.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      view_direction_vector: [1, 2, 3],
    },
  }) as Viewport;
  expect(entity.dxf.layer).toBe("0");
  const vdv = entity.dxf.view_direction_vector as Vec3;
  expect(vdv.isEqual([1, 2, 3])).toBe(true);
  expect(vdv.x).toBe(1); // is not Vec3 compatible
  expect(vdv.y).toBe(2); // is not Vec3 compatible
  expect(vdv.z).toBe(3); // is not Vec3 compatible
  expect((entity.dxf.view_target_point as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(entity.dxf.view_twist_angle).toBe(0);
  expect(entity.dxf.view_height).toBe(1);
  expect((entity.dxf.view_center_point as Vec2).isEqual([0, 0])).toBe(true);
  expect(entity.dxf.perspective_lens_length).toBe(50);
  expect(entity.dxf.front_clip_plane_z_value).toBe(0);
  expect(entity.dxf.back_clip_plane_z_value).toBe(0);
  expect(entity.dxf.flags).toBe(0);
  expect(entity.dxf.circle_zoom).toBe(100);
  expect(entity.dxf.ucs_icon).toBe(0);
  expect(entity.dxf.snap_angle).toBe(0);
  expect((entity.dxf.snap_base_point as Vec2).isEqual([0, 0])).toBe(true);
  expect((entity.dxf.snap_spacing as Vec2).isEqual([10, 10])).toBe(true);
  expect((entity.dxf.grid_spacing as Vec2).isEqual([10, 10])).toBe(true);
  expect(entity.frozenLayers.length).toBe(0);
});

it("test get view direction vector defaults to z axis", () => {
  const vp = Viewport.new({
    dxfattribs: { view_direction_vector: [0, 0, 0] },
  }) as Viewport;
  expect(vp.getViewDirection().isclose(Z_AXIS)).toBe(true);
});

it("test get view direction vector is normalized", () => {
  const vp = Viewport.new({
    dxfattribs: { view_direction_vector: [0, 0, 100] },
  }) as Viewport;
  expect(vp.getViewDirection().isclose(Z_AXIS)).toBe(true);
});

describe.each([
  ["R12", ENTITY_R12],
  ["R2000", ENTITY_R2000],
])("test load from text (%s)", (_name, source) => {
  it("layer and center", () => {
    const entity = Viewport.fromText(source) as Viewport;
    expect(entity.dxf.layer).toBe("VIEWPORTS");
    expect((entity.dxf.center as Vec3).isEqual([0, 0, 0])).toBe(true);
  });
});

it("test write dxf r2000", () => {
  const expected = basicTagsFromText(ENTITY_R2000);
  const viewport = Viewport.fromText(ENTITY_R2000) as Viewport;
  const collector = new TagCollector(DXF2000, true, true);
  viewport.exportDxf(collector);
  // todo: tag checking
  expect(collector.tags.length).toBe(expected.length);

  const collector2 = new TagCollector(DXF2000, true, false);
  viewport.exportDxf(collector2);
  expect(collector.hasAllTags(collector2)).toBe(true);
});

it("test write dxf r12", () => {
  const viewport = Viewport.fromText(ENTITY_R12) as Viewport;
  const collector = new TagCollector(DXF12, true, true);
  viewport.exportDxf(collector);
  const xdata = new ExtendedTags(collector.tags).xdata[0]!;
  expect([xdata[0]!.code, xdata[0]!.value]).toEqual([1001, "ACAD"]);
  expect([xdata[1]!.code, xdata[1]!.value]).toEqual([1000, "MVIEW"]);
  expect([xdata[2]!.code, xdata[2]!.value]).toEqual([1002, "{"]);
  const last = xdata[xdata.length - 1]!;
  expect([last.code, last.value]).toEqual([1002, "}"]);
});

it("test post load hook resolves frozen layer handles into names", () => {
  const doc = newDoc("R2000");
  const l1 = doc.layers.new("Layer1");
  const l2 = doc.layers.new("Layer2");
  const handles = [l1.dxf.handle as string, l2.dxf.handle as string];
  const viewport = Viewport.fromText(ENTITY_R2000) as Viewport;
  // implant some handles
  viewport.frozenLayers = handles;
  const result = viewport.postLoadHook(doc as never);
  expect(result).toBeNull();
  expect(viewport.frozenLayers).toEqual(["Layer1", "Layer2"]); // Layer handles must be resolved
});

describe("TestFrozenLayers", () => {
  const vp = (): Viewport => Viewport.new({ handle: "F000" }) as Viewport;

  it("test set and get frozen layer names", () => {
    const v = vp();
    const layerNames = ["bricks", "steel", "glass"];
    v.frozenLayers = layerNames;
    expect(v.frozenLayers).toEqual(layerNames);
  });

  it("test freeze a specific layer", () => {
    const v = vp();
    v.freeze("MyLayer");
    expect(v.frozenLayers).toEqual(["MyLayer"]);
  });

  it("test freezing a layer twice does not duplicate entry", () => {
    const v = vp();
    v.freeze("MyLayer");
    v.freeze("MYLAYER");
    expect(v.frozenLayers).toEqual(["MyLayer"]);
  });

  it("test is a specific layer frozen", () => {
    const v = vp();
    v.freeze("MyLayer");
    expect(v.isFrozen("MyLayer")).toBe(true);
    expect(v.isFrozen("MYLAYER")).toBe(true); // layer names are case insensitive!
    expect(v.isFrozen("OTHER_LAYER")).toBe(false);
  });

  it("test thaw a specific layer", () => {
    const v = vp();
    v.freeze("MyLayer");
    v.thaw("MYLAYER");
    expect(v.frozenLayers.length).toBe(0); // layer names are case insensitive!
  });

  it("test ignore thawing non frozen layers silently", () => {
    const v = vp();
    v.freeze("MyLayer");
    v.thaw("LayerA");
    v.thaw("LayerB");
    expect(v.frozenLayers).toEqual(["MyLayer"]);
  });
});

it("test is top view", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  expect(vp.isTopView).toBe(true);
});

it("test get scale", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  expect(vp.getScale()).toBe(1.0);
});

it("test get transformation matrix", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  const m = vp.getTransformationMatrix();
  expect(m.transform([1, 2, 3]).isclose([1, 2, 3])).toBe(true);
});

it("test has clipping path", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  expect(vp.hasExtendedClippingPath).toBe(false);
});

it("test clipping path corners", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  // the clipping rectangle as corner vertices
  expect(vp.clippingRectCorners().length).toBe(4);
});

it("test clipping rect", () => {
  const vp = Viewport.fromText(ENTITY_R2000) as Viewport;
  expect(vp.clippingRect().length).toBe(2);
});

it("test aspect ratio", () => {
  const vp = Viewport.new() as Viewport;
  vp.dxf.width = 2.0;
  vp.dxf.height = 1.0;
  expect(vp.getAspectRatio()).toBe(2.0);
});

it("test invalid aspect ratio", () => {
  const vp = Viewport.new() as Viewport;
  vp.dxf.width = 2.0;
  vp.dxf.height = 0.0;
  expect(vp.getAspectRatio()).toBe(0.0);
});

it("test modelspace limits", () => {
  const vp = Viewport.new({
    dxfattribs: {
      width: 3.0,
      height: 2.0,
      view_center_point: [5, 7],
      view_height: 6.0,
    },
  }) as Viewport;
  // view_width = 4.0
  const [x0, y0, x1, y1] = vp.getModelspaceLimits();
  expectApprox(x0, 0.5);
  expectApprox(y0, 4.0);
  expectApprox(x1, 9.5);
  expectApprox(y1, 10.0);
});

it("test modelspace limits rotated", () => {
  const vp = Viewport.new({
    dxfattribs: {
      width: 2.0,
      height: 1.0,
      view_center_point: [2, 2],
      view_height: 2.0,
      view_twist_angle: 90,
    },
  }) as Viewport;
  // view_width = 4.0
  const [x0, y0, x1, y1] = vp.getModelspaceLimits();
  expectApprox(x0, 1.0);
  expectApprox(y0, -4.0);
  expectApprox(x1, 3.0);
  expectApprox(y1, 0.0);
});
