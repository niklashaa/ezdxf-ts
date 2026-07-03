// Port of upstream/tests/test_04_dxf_high_level_structs/test_425_limits_and_extents.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Paperspace } from "../../src/layouts/layout.js";
import type { VPort } from "../../src/entities/vport.js";

// PORT: upstream parametrizes the module-scoped `doc` fixture over R12 and R2000.
describe.each(["R12", "R2000"])("limits and extents (%s)", (dxfversion) => {
  const doc = newDoc(dxfversion);

  it("new doc extents", () => {
    const extmin = doc.header.getItem("$EXTMIN");
    const extmax = doc.header.getItem("$EXTMAX");
    expect(extmin).toEqual([1e20, 1e20, 1e20]);
    expect(extmax).toEqual([-1e20, -1e20, -1e20]);
  });

  it("new doc limits", () => {
    const limmin = doc.header.getItem("$LIMMIN");
    const limmax = doc.header.getItem("$LIMMAX");
    expect(limmin).toEqual([0, 0]);
    expect(limmax).toEqual([420, 297]);
  });

  it("default modelspace extents", () => {
    const msp = doc.modelspace();
    expect(msp.dxf.extmin.isEqual([1e20, 1e20, 1e20])).toBe(true);
    expect(msp.dxf.extmax.isEqual([-1e20, -1e20, -1e20])).toBe(true);
  });

  it("default modelspace limits", () => {
    const msp = doc.modelspace();
    expect(msp.dxf.limmin.isEqual([0, 0])).toBe(true);
    expect(msp.dxf.limmax.isEqual([420, 297])).toBe(true);
  });

  it("default layout1 extents", () => {
    const layout1 = doc.layout("Layout1");
    expect(layout1.dxf.extmin.isEqual([1e20, 1e20, 1e20])).toBe(true);
    expect(layout1.dxf.extmax.isEqual([-1e20, -1e20, -1e20])).toBe(true);
  });

  it("default layout1 limits", () => {
    const layout1 = doc.layout("Layout1") as Paperspace;
    // PORT: upstream captures limmin/limmax into locals before reset and
    // re-asserts those immutable values (it does NOT re-read after reset).
    const limmin = layout1.dxf.limmin;
    const limmax = layout1.dxf.limmax;
    expect(limmin.isEqual([0, 0])).toBe(true);
    expect(limmax.isEqual([420, 297])).toBe(true);

    layout1.resetPaperLimits();
    expect(limmin.isEqual([0, 0])).toBe(true);
    expect(limmax.isEqual([420, 297])).toBe(true);
  });

  it("reset modelspace extents", () => {
    const extmin: [number, number, number] = [-100, -100, -100];
    const extmax: [number, number, number] = [100, 100, 100];
    const msp = doc.modelspace();
    msp.resetExtents(extmin, extmax);
    expect(msp.dxf.extmin.isEqual(extmin)).toBe(true);
    expect(msp.dxf.extmax.isEqual(extmax)).toBe(true);
    doc.updateExtents(); // is automatically called by Drawing.write()
    expect(doc.header.getItem("$EXTMIN")).toEqual(extmin);
    expect(doc.header.getItem("$EXTMAX")).toEqual(extmax);

    // reset to default values:
    msp.resetExtents();
    expect(msp.dxf.extmin.isEqual([1e20, 1e20, 1e20])).toBe(true);
    expect(msp.dxf.extmax.isEqual([-1e20, -1e20, -1e20])).toBe(true);
  });

  it("reset modelspace limits", () => {
    const limmin: [number, number] = [-10, -10];
    const limmax: [number, number] = [300, 50];
    const msp = doc.modelspace();
    msp.resetLimits(limmin, limmax);
    expect(msp.dxf.limmin.isEqual(limmin)).toBe(true);
    expect(msp.dxf.limmax.isEqual(limmax)).toBe(true);
    doc.updateLimits(); // is automatically called by Drawing.write()
    expect(doc.header.getItem("$LIMMIN")).toEqual(limmin);
    expect(doc.header.getItem("$LIMMAX")).toEqual(limmax);

    // reset to default values:
    msp.resetLimits();
    const width = msp.dxf.paper_width as number;
    const height = msp.dxf.paper_height as number;
    expect(msp.dxf.limmin.isEqual([0, 0])).toBe(true);
    expect(msp.dxf.limmax.isEqual([width, height])).toBe(true);
  });

  it("default active msp vport config", () => {
    // A viewport configuration is always a list of one or more VPORT entities:
    const vportConfig = doc.viewports.get("*ACTIVE") as unknown as VPort[];
    expect(vportConfig.length).toBe(1);
    const vport = vportConfig[0]!;

    expect(vport.dxf.center.isEqual([0, 0])).toBe(true);
    expect(vport.dxf.height).toBe(1000);
  });

  it("default active layout1 viewport", () => {
    const layout1 = doc.layout("Layout1") as Paperspace;
    expect(layout1.viewports().length).toBe(0); // no default viewport expected
  });
});

it("reset layout1 active viewport", () => {
  const doc = newDoc();
  const layout1 = doc.layout("Layout1") as Paperspace;
  const viewport = layout1.resetMainViewport();
  expect(viewport.dxf.center.isEqual([202.5, 128.5])).toBe(true);
  const paperWidth = layout1.dxf.paper_width as number;
  const paperHeight = layout1.dxf.paper_height as number;
  expect(viewport.dxf.width).toBeCloseTo(paperWidth * 1.1, 9); // AutoCAD default factor
  expect(viewport.dxf.height).toBeCloseTo(paperHeight * 1.1, 9); // AutoCAD default factor
});
