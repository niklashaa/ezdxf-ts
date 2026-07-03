// Port of upstream/tests/test_02_dxf_graphics/test_215_dimension.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Vec3, Matrix44 } from "../../src/math/index.js";
import { Dimension, linear_measurement } from "../../src/entities/dimension.js";
import { DXF12, DXF2000, DXFValueError } from "../../src/lldxf/const.js";
import { format_text, apply_dimpost } from "../../src/render/dimBase.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { expectApprox } from "../helpers.js";

const TEST_TYPE = "DIMENSION";

const ENTITY_R12 = `0
DIMENSION
5
0
8
0
2
*D0
3
Standard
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
70
0
1

13
0.0
23
0.0
33
0.0
14
0.0
24
0.0
34
0.0
15
0.0
25
0.0
35
0.0
16
0.0
26
0.0
36
0.0
40
1.0
50
0.0
`;

const ENTITY_R2000 = `  0
DIMENSION
5
0
330
0
100
AcDbEntity
8
0
100
AcDbDimension
2
*D0
3
Standard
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
70
32
71
5
42
0.0
100
AcDbAlignedDimension
 13
0.0
 23
0.0
 33
0.0
 14
0.0
 24
0.0
 34
0.0
50
0
100
AcDbRotatedDimension
`;

it("test registered", () => {
  expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
});

it("test default init", () => {
  const entity = new Dimension();
  expect(entity.dxftype()).toBe(TEST_TYPE);
});

it("test default new", () => {
  const entity = Dimension.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: "7",
      defpoint: [1, 2, 3],
    },
  }) as Dimension;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.linetype).toBe("BYLAYER");
  expect((entity.dxf.defpoint as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((entity.dxf.defpoint as Vec3).x).toBe(1); // is not Vec3 compatible
  expect((entity.dxf.defpoint as Vec3).y).toBe(2); // is not Vec3 compatible
  expect((entity.dxf.defpoint as Vec3).z).toBe(3); // is not Vec3 compatible
  // can set DXF R2007 value
  entity.dxf.shadow_mode = 1;
  expect(entity.dxf.shadow_mode).toBe(1);
});

describe("test load from text", () => {
  it.each([
    ["R12", ENTITY_R12],
    ["R2000", ENTITY_R2000],
  ])("loads %s", (_name, txt) => {
    const entity = Dimension.fromText(txt) as Dimension;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect((entity.dxf.defpoint as Vec3).isEqual([0, 0, 0])).toBe(true);
  });
});

describe("test write dxf", () => {
  it.each([
    [ENTITY_R2000, DXF2000],
    [ENTITY_R12, DXF12],
  ])("round-trips version %#", (txt, ver) => {
    const expected = basicTagsFromText(txt);
    const dimension = Dimension.fromText(txt) as Dimension;
    const collector = new TagCollector(ver, true, true);
    dimension.exportDxf(collector);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );

    const collector2 = new TagCollector(ver, true, false);
    dimension.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });
});

it("test missing block geometry name", () => {
  const doc = newDoc();
  const dim = Dimension.new({ doc }) as Dimension;
  expect(dim.get_geometry_block()).toBeNull();
});

it("test format text", () => {
  expect(format_text(0, 0, 1, 0)).toBe("0.0");
  expect(format_text(0, 0, 1, 4)).toBe("0");
  expect(format_text(0, 0, 1, 8)).toBe("0");
  expect(format_text(100, 0.0, 0, 8)).toBe("100");
  expect(format_text(100, null, 0, 8)).toBe("100");
  expect(format_text(100, 0, 2, 8)).toBe("100");
  expect(format_text(100, null, 2, 8)).toBe("100");
  expect(format_text(1.23, 0.5, 1, 0)).toBe("1.0");
  expect(format_text(1.23, 0.5, 1, 8)).toBe("1");
  expect(format_text(1.23, 0.5, 1, 12)).toBe("1");
  expect(format_text(10.51, 0.5, 2, 0)).toBe("10.50");
  expect(format_text(10.51, 0.5, 2, 8)).toBe("10.5");
  // PORT: upstream line reads `dimzin=0 == "0.50"` — a typo that binds the
  // comparison inside the call, so dimzin=(0 == "0.50")=false=0 and the assert
  // only checks the result is truthy. Replicated faithfully.
  expect(format_text(0.51, 0.5, 2, 0)).toBeTruthy();
  expect(format_text(0.51, 0.5, 2, 4)).toBe(".50");
  expect(format_text(-0.51, 0.5, 2, 4)).toBe("-.50");
  expect(format_text(-0.11, 0.1, 2, 4)).toBe("-.10");
  expect(format_text(-0.51, null, 2, 0, ",")).toBe("-0,51");
});

it("test apply dimpost", () => {
  expect(apply_dimpost("0°", "<>")).toBe("0°");
  expect(apply_dimpost("30°", "x <>")).toBe("x 30°");
  expect(apply_dimpost("30°", "<> x")).toBe("30° x");
  expect(apply_dimpost("30°", "x <> x")).toBe("x 30° x");
  expect(apply_dimpost("-0,51", "! <> m")).toBe("! -0,51 m");
  expect(apply_dimpost("-0,51", "><>")).toBe(">-0,51");
  expect(apply_dimpost("-0,51", "<><>")).toBe("-0,51<>"); // ignore stupid
});

it("test apply dimpost raises exception for invalid text format", () => {
  expect(() => apply_dimpost("x", "")).toThrow(DXFValueError);
  expect(() => apply_dimpost("x", "<")).toThrow(DXFValueError);
});

it("test linear measurement without ocs", () => {
  let measurement = linear_measurement(new Vec3(0, 0, 0), new Vec3(1, 0, 0));
  expect(measurement).toBe(1);

  measurement = linear_measurement(
    new Vec3(0, 0, 0),
    new Vec3(1, 0, 0),
    Math.PI / 4,
  );
  expectApprox(measurement, 1.0 / Math.sqrt(2.0));

  measurement = linear_measurement(
    new Vec3(0, 0, 0),
    new Vec3(1, 0, 0),
    Math.PI / 2,
  );
  expectApprox(measurement, 0, 1e-6, 1e-12);
});

it("test dimension transform interface", () => {
  const dim = new Dimension();
  dim.dxf.insert = [1, 0, 0]; // OCS point
  dim.dxf.defpoint = [0, 1, 0]; // WCS point
  dim.dxf.angle = 45;

  dim.transform(Matrix44.translate(1, 2, 3));
  expect(new Vec3(2, 2, 3).isclose(dim.dxf.insert as Vec3)).toBe(true);
  expect(new Vec3(1, 3, 3).isclose(dim.dxf.defpoint as Vec3)).toBe(true);
  expectApprox(dim.dxf.angle as number, 45);

  dim.transform(Matrix44.zRotate(Math.PI / 4));
  expectApprox(dim.dxf.angle as number, 90);
});

it("test audit invalid dimstyle", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const dim = msp.addLinearDim([5, 2], [0, 0], [10, 0]);
  dim.render();

  dim.dimension.dxf.dimstyle = "XYZ";
  const auditor = doc.audit();
  expect(auditor.fixes.length).toBe(1);
  expect(dim.dimension.dxf.dimstyle).toBe("Standard");
});

it("test audit invalid geometry block", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const dim = msp.addLinearDim([5, 2], [0, 0], [10, 0]);
  // no geometry block was created without calling dim.render()

  const auditor = doc.audit();
  expect(auditor.fixes.length).toBe(1);
  expect(dim.dimension.isAlive).toBe(false); // DIMENSION should be destroyed
});

it("test audit fake dimensional constraints", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const dim = msp.addLinearDim([5, 2], [0, 0], [10, 0]);
  // fake a dimensional constraint
  const dimension = dim.dimension;
  dimension.dxf.layer = "*ADSK_CONSTRAINTS";
  // no geometry block was created without calling dim.render()

  const auditor = doc.audit();
  expect(auditor.fixes.length).toBe(0);
  expect(dim.dimension.isAlive).toBe(true); // dimensional constraint should be preserved
});
