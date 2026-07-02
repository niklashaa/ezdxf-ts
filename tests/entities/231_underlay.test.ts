// Port of upstream/tests/test_02_dxf_graphics/test_231_underlay.py
// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { PdfUnderlay, DwfUnderlay, DgnUnderlay } from "../../src/entities/underlay.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";

const PDFUNDERLAY = `0
PDFUNDERLAY
5
0
330
0
100
AcDbEntity
8
0
100
AcDbUnderlayReference
340
0
10
0.0
20
0.0
30
0.0
41
1.0
42
1.0
43
1.0
50
0.0
280
2
281
100
282
0
`;

function makeEntity(): PdfUnderlay {
  return PdfUnderlay.fromText(PDFUNDERLAY) as unknown as PdfUnderlay;
}

it("registered", () => {
  expect(ENTITY_CLASSES.has("PDFUNDERLAY")).toBe(true);
});

it("default init", () => {
  const entity = new PdfUnderlay();
  expect(entity.dxftype()).toBe("PDFUNDERLAY");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("default new", () => {
  const entity = PdfUnderlay.new({ handle: "ABBA", owner: "0", dxfattribs: {} }) as unknown as PdfUnderlay;
  expect(entity.dxf.layer).toBe("0");
  expect((entity.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  // PORT: unset attr → undefined (upstream `is None`); set by add_underlay().
  expect(entity.dxf.underlay_def_handle).toBeUndefined();
  expect(entity.dxf.scale_x).toBe(1);
  expect(entity.dxf.scale_y).toBe(1);
  expect(entity.dxf.rotation).toBe(0);
  expect((entity.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect(entity.dxf.flags).toBe(10);
  expect(entity.dxf.contrast).toBe(100);
  expect(entity.dxf.fade).toBe(0);
  expect(entity.boundaryPath).toEqual([]);
});

it("load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("0");
  expect((entity.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(entity.dxf.underlay_def_handle).toBe("0");
  expect(entity.dxf.scale_x).toBe(1);
  expect(entity.dxf.scale_y).toBe(1);
  expect(entity.dxf.rotation).toBe(0);
  expect((entity.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect(entity.dxf.flags).toBe(2);
  expect(entity.dxf.contrast).toBe(100);
  expect(entity.dxf.fade).toBe(0);
  expect(entity.boundaryPath).toEqual([]);
});

it("write dxf", () => {
  const entity = makeEntity();
  const collector = new TagCollector();
  entity.exportDxf(collector);
  const expected = basicTagsFromText(PDFUNDERLAY);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("dwf underlay", () => {
  expect(DwfUnderlay.DXFTYPE).toBe("DWFUNDERLAY");
});

it("dgn underlay", () => {
  expect(DgnUnderlay.DXFTYPE).toBe("DGNUNDERLAY");
});
