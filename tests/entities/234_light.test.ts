// Port of upstream/tests/test_02_dxf_graphics/test_234_light.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Light } from "../../src/entities/light.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const LIGHT = `0
LIGHT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbLight
90
0
1
NAME
70
1
290
1
291
0
40
1.0
72
2
292
0
293
1
73
0
`;

function entity(): Light {
  return Light.fromText(LIGHT) as Light;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("LIGHT")).toBe(true);
});

it("test default init", () => {
  const e = new Light();
  expect(e.dxftype()).toBe("LIGHT");
  expect(e.dxf.handle).toBeNull();
  expect(e.dxf.owner).toBeNull();
});

it("test default new", () => {
  const e = Light.new({ handle: "ABBA", owner: "0", dxfattribs: {} }) as Light;
  expect(e.dxf.version).toBe(0);
  expect(e.dxf.name).toBe("");
  expect(e.dxf.type).toBe(1);
  expect(e.dxf.status).toBe(1);
  expect(e.dxf.plot_glyph).toBe(0);
  expect(e.dxf.intensity).toBe(1);
  expect(e.dxf.attenuation_type).toBe(2);
  expect(e.dxf.use_attenuation_limits).toBe(0);
  expect(e.dxf.cast_shadows).toBe(1);
  expect(e.dxf.shadow_type).toBe(0);
});

it("test load from text", () => {
  const e = entity();
  expect(e.dxf.version).toBe(0);
  expect(e.dxf.name).toBe("NAME");
  expect(e.dxf.type).toBe(1);
  expect(e.dxf.status).toBe(1);
  expect(e.dxf.plot_glyph).toBe(0);
  expect(e.dxf.intensity).toBe(1);
  expect(e.dxf.attenuation_type).toBe(2);
  expect(e.dxf.use_attenuation_limits).toBe(0);
  expect(e.dxf.cast_shadows).toBe(1);
  expect(e.dxf.shadow_type).toBe(0);
});

it("test write dxf", () => {
  const e = Light.fromText(LIGHT) as Light;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(LIGHT);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("test add light", () => {
  const doc = newDoc("R2007");
  const msp = doc.modelspace();
  const light = msp.newEntity("LIGHT", { name: "Licht" }) as unknown as Light;
  expect(light.dxftype()).toBe("LIGHT");
  expect(light.dxf.name).toBe("Licht");
});
