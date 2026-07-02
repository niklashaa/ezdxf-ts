// Port of upstream/tests/test_01_dxf_entities/test_133_sun.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Sun } from "../../src/entities/sun.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const SUN = `0
SUN
5
0
330
0
100
AcDbSun
90
1
290
1
63
7
421
16777215
40
1.0
291
1
91
2456922
92
43200
292
0
70
0
71
256
280
1
`;

function makeEntity(): Sun {
  return Sun.fromText(SUN) as Sun;
}

describe("Sun", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("SUN")).toBe(true);
  });

  it("default init", () => {
    const entity = new Sun();
    expect(entity.dxftype()).toBe("SUN");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("default new", () => {
    const entity = Sun.new({ handle: "ABBA", owner: "0", dxfattribs: {} }) as Sun;
    expect(entity.dxf.version).toBe(1);
    expect(entity.dxf.status).toBe(1);
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.true_color).toBe(16777215);
    expect(entity.dxf.intensity).toBe(1);
    expect(entity.dxf.shadows).toBe(1);
    expect(entity.dxf.julian_day).toBe(2456922);
    expect(entity.dxf.time).toBe(43200);
    expect(entity.dxf.daylight_savings_time).toBe(0);
    expect(entity.dxf.shadow_type).toBe(0);
    expect(entity.dxf.shadow_map_size).toBe(256);
    expect(entity.dxf.shadow_softness).toBe(1);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.version).toBe(1);
    expect(entity.dxf.status).toBe(1);
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.true_color).toBe(16777215);
    expect(entity.dxf.intensity).toBe(1);
    expect(entity.dxf.shadows).toBe(1);
    expect(entity.dxf.julian_day).toBe(2456922);
    expect(entity.dxf.time).toBe(43200);
    expect(entity.dxf.daylight_savings_time).toBe(0);
    expect(entity.dxf.shadow_type).toBe(0);
    expect(entity.dxf.shadow_map_size).toBe(256);
    expect(entity.dxf.shadow_softness).toBe(1);
  });

  it("write dxf", () => {
    const entity = makeEntity();
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(SUN);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });

  it("sun via document", () => {
    const doc = newDoc("R2007");
    const sun = doc.objects.newEntity("SUN", {}) as unknown as Sun;
    expect(sun.dxftype()).toBe("SUN");
    expect(sun.dxf.version).toBe(1);
  });
});
