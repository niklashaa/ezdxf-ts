// Port of upstream/tests/test_03_dxf_layouts/test_300_layout.py
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
//
// PORT — skips:
//   * the `layout.page_setup()` assertion in "create layout" needs the VIEWPORT
//     entity (phase 5) — the layout-creation part is ported, the viewport-count
//     assertion is `it.skip`.

import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { Vec3 } from "../../src/math/index.js";

describe("layout (shared module doc)", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc();
  });
  const modelspace = () => doc.modelspace();
  const paperspace = () => doc.layout();

  it("default properties", () => {
    expect(modelspace().units).toBe(0);
  });

  it("set units", () => {
    const msp = modelspace();
    expect(msp.units).toBe(0);
    msp.units = 6;
    expect(msp.units).toBe(6);
    msp.units = 0; // reset - because module scope
  });

  it("delete entity", () => {
    const d = newDoc("R12");
    const layout = d.modelspace();
    for (let i = 0; i < 5; i++) {
      layout.addLine([0, 0], [10, 0]);
    }
    const lines = layout.query("LINE");
    expect(lines.length).toBe(5);
    const line3 = lines.at(2);
    layout.deleteEntity(line3 as never);
    expect(line3.isAlive).toBe(false);
  });

  it("delete all entities", () => {
    const psp = doc.layout();
    const paperspaceCount = psp.length;
    const msp = doc.modelspace();
    const modelspaceCount = msp.length;
    for (let i = 0; i < 5; i++) {
      msp.addLine([0, 0], [1, 1]);
      psp.addLine([0, 0], [1, 1]);
    }
    expect(msp.length).toBe(modelspaceCount + 5);
    expect(psp.length).toBe(paperspaceCount + 5);

    msp.deleteAllEntities();
    expect(msp.length).toBe(0);
    expect(psp.length).toBe(paperspaceCount + 5);
  });

  it("paper space", () => {
    const line = paperspace().addLine([0, 0], [1, 1]);
    expect(line.dxf.paperspace).toBe(1);
  });

  it("iter layout", () => {
    const psp = doc.layout();
    psp.deleteAllEntities();
    psp.addLine([0, 0], [1, 1]);
    psp.addLine([0, 0], [1, 1]);
    const entities = [...psp];
    expect(entities.length).toBe(2);
    expect(entities[0]!.isAlive).toBe(true);
  });

  it("query entities", () => {
    const psp = doc.layout();
    psp.addLine([0, 0], [1, 1], { layer: "lay_lines" });
    psp.addLine([0, 0], [1, 1], { layer: "lay_lines" });
    const entities = psp.query('*[layer ? "lay_.*"]');
    expect(entities.length).toBe(2);
    expect(entities.at(0).doc).toBe(doc);
  });

  it("modelspace get_layout_for_entity", () => {
    const msp = doc.modelspace();
    const line = msp.addLine([0, 0], [1, 1]);
    const layout = doc.layouts.getLayoutForEntity(line);
    expect(layout).toBe(msp);
  });

  it("paperspace get_layout_for_entity", () => {
    const psp = doc.layout();
    const line = psp.addLine([0, 0], [1, 1]);
    const layout = doc.layouts.getLayoutForEntity(line);
    expect(layout).toBe(psp);
  });

  it("default entity settings", () => {
    const line = doc.modelspace().addLine([0, 0], [1, 1]);
    expect(line.dxf.layer).toBe("0");
    expect(line.dxf.color).toBe(256);
    expect(line.dxf.linetype).toBe("BYLAYER");
    expect((line.dxf.extrusion as Vec3).isclose([0, 0, 1])).toBe(true);
  });

  it("clone dxfattribs", () => {
    const line = doc.modelspace().addLine([0, 0], [1, 1]);
    const attribs = line.dxfattribs();
    // Don't clone unset attribs with default values.
    expect("extrusion" in attribs).toBe(false);
  });

  it("invalid layer name", () => {
    expect(() =>
      doc.modelspace().addLine([0, 0], [1, 1], { layer: "InvalidName*" }),
    ).toThrow(DXFValueError);
  });

  it("create layout", () => {
    expect(doc.layouts.length).toBe(2); // 1 model space + 1 paper space

    const layout = doc.layouts.new("ezdxf");
    expect(doc.layouts.has("ezdxf")).toBe(true);
    expect(layout.length).toBe(0); // New layout should contain no entities

    expect(() => doc.layouts.new('invalid characters: <>/":;?*|=`')).toThrow(
      DXFValueError,
    );
  });

  // PORT: page_setup() adds the "main" viewport entity — needs VIEWPORT (phase 5).
  it.skip("create layout — page_setup adds a viewport (needs VIEWPORT, phase 5)", () => {
    const layout = doc.layouts.new("ezdxf2");
    layout.pageSetup();
    expect(layout.length).toBe(1);
  });
});

describe("acquire layouts", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc();
    doc.layouts.new("Layout2");
    doc.layouts.new("Layout3");
    doc.layouts.setActiveLayout("Layout3");
  });

  it("get modelspace", () => {
    expect(doc.modelspace().name).toBe("Model");
  });

  it("layout returns first layout in tab order", () => {
    const psp = doc.layout();
    expect(psp.name).toBe("Layout1");
    expect(psp.isActivePaperspace).toBe(false);
  });

  it("paperspace returns active paperspace by default", () => {
    const psp = doc.paperspace();
    expect(psp.name).toBe("Layout3");
    expect(psp.isActivePaperspace).toBe(true);
  });

  it("paperspace returns paperspace by name", () => {
    const psp = doc.paperspace("Layout2");
    expect(psp.name).toBe("Layout2");
    expect(psp.isActivePaperspace).toBe(false);
  });

  it("paperspace raises KeyError if not exists", () => {
    expect(() => doc.paperspace("DoesNotExist")).toThrow();
  });

  it("paperspace raises KeyError for modelspace", () => {
    expect(() => doc.paperspace("Model")).toThrow();
  });
});
