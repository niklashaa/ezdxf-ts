// Port of upstream/tests/test_08_addons/test_810_drawing_properties.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../../src/filemanagement.js";
import type { Drawing } from "../../../src/document.js";
import {
  RenderContext,
  isValidColor,
} from "../../../src/addons/drawing/properties.js";
import { ColorDependentPlotStyles } from "../../../src/addons/acadctb.js";
import * as factory from "../../../src/entities/factory.js";
import { Layer } from "../../../src/entities/index.js";
import type { Line } from "../../../src/entities/index.js";
import type { DXFGraphic } from "../../../src/entities/dxfgfx.js";
import type { Insert } from "../../../src/entities/index.js";
import * as const_ from "../../../src/lldxf/const.js";
import { rgb2int } from "../../../src/colors.js";

function makeDoc(): Drawing {
  const d = newDoc(undefined, { setup: true });
  d.layers.add("Test", { color: 5, linetype: "DOT", lineweight: 70 });
  const msp = d.modelspace();
  msp.addLine([0, 0], [1, 0], {
    color: 256, // by layer
    linetype: "BYLAYER",
    lineweight: -1, // by layer
    layer: "Test",
  });
  msp.addLine([0, 0], [1, 0], {
    color: 1, // red: ff0000
    linetype: "DASHED",
    lineweight: 50, // 0.50
    layer: "Test",
  });
  const blk = d.blocks.new("MyBlock");
  blk.addLine([0, 0], [1, 0], {
    color: 0, // by block
    linetype: "BYBLOCK",
    lineweight: -2, // by block
    layer: "Test",
  });
  blk.addLine([0, 0], [1, 0], {
    color: 1, // red: ff0000
    linetype: "DASHED",
    lineweight: 50, // 0.50
    layer: "Test",
  });
  blk.addLine([0, 0], [1, 0], {
    color: 256, // by layer
    linetype: "BYLAYER",
    lineweight: -1, // by layer
    layer: "Test",
  });
  msp.addBlockref("MyBlock", [0, 0], {
    color: 3, // green: 00ff00
    linetype: "CENTER",
    lineweight: 13, // 0.13
  });
  return d;
}

describe("RenderContext plot styles", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = makeDoc();
  });

  it("load default ctb", () => {
    const ctx = new RenderContext(doc, { ctb: "color.ctb" });
    expect(Boolean(ctx.plotStyles)).toBe(true);
    expect(ctx.plotStyles.get(1).color).toEqual([255, 0, 0]);
  });

  it("set color dependent plot style as object instance", () => {
    const ctb = new ColorDependentPlotStyles("my_style");
    ctb.newStyle(1).color = [22, 33, 44];
    const ctx = new RenderContext(doc, { ctb });
    expect(Boolean(ctx.plotStyles)).toBe(true);
    expect(ctx.plotStyles.get(1).color).toEqual([22, 33, 44]);
  });

  it("new ctb", () => {
    const ctx = new RenderContext(doc);
    expect(Boolean(ctx.plotStyles)).toBe(true);
    expect(ctx.plotStyles.get(1).color).toEqual([255, 0, 0]);
  });
});

describe("RenderContext resolve", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = makeDoc();
  });

  it("resolve entity color", () => {
    const ctx = new RenderContext(doc);
    const msp = doc.modelspace();
    const lines = msp.query("LINE");
    const line1 = ctx.resolveAll(lines.at(0)! as unknown as DXFGraphic);
    expect(line1.color).toBe("#0000ff"); // by layer
    const line2 = ctx.resolveAll(lines.at(1)! as unknown as DXFGraphic);
    expect(line2.color).toBe("#ff0000");
  });

  it("resolve entity linetype", () => {
    const ctx = new RenderContext(doc);
    const lines = doc.modelspace().query("LINE");
    expect(ctx.resolveAll(lines.at(0)! as unknown as DXFGraphic).linetypeName).toBe("DOT"); // by layer
    expect(ctx.resolveAll(lines.at(1)! as unknown as DXFGraphic).linetypeName).toBe("DASHED");
  });

  it("resolve entity lineweight", () => {
    const ctx = new RenderContext(doc);
    const lines = doc.modelspace().query("LINE");
    expect(ctx.resolveAll(lines.at(0)! as unknown as DXFGraphic).lineweight).toBe(0.7); // by layer
    expect(ctx.resolveAll(lines.at(1)! as unknown as DXFGraphic).lineweight).toBe(0.5);
  });

  it("resolve block entities", () => {
    const ctx = new RenderContext(doc);
    const msp = doc.modelspace();
    const blockref = msp.query("INSERT").first! as unknown as Insert;
    ctx.pushState(ctx.resolveAll(blockref));
    expect(ctx.insideBlockReference).toBe(true);
    const lines = [...blockref.virtualEntities()];

    // properties by block
    const line1 = ctx.resolveAll(lines[0]!);
    expect(lines[0]!.dxf.linetype).toBe("BYBLOCK");
    expect(line1.color).toBe("#00ff00");
    expect(line1.linetypeName).toBe("CENTER");
    expect(line1.lineweight).toBe(0.13);

    // explicit properties
    const line2 = ctx.resolveAll(lines[1]!);
    expect(lines[1]!.dxf.linetype).toBe("DASHED");
    expect(line2.color).toBe("#ff0000");
    expect(line2.linetypeName).toBe("DASHED");
    expect(line2.lineweight).toBe(0.5);

    // properties by layer 'Test'
    const line3 = ctx.resolveAll(lines[2]!);
    expect(lines[2]!.dxf.linetype).toBe("BYLAYER");
    expect(line3.color).toBe("#0000ff");
    expect(line3.linetypeName).toBe("DOT");
    expect(line3.lineweight).toBe(0.7);

    ctx.popState();
    expect(ctx.insideBlockReference).toBe(false);
  });

  it("existing true color overrides any aci color", () => {
    const ctx = new RenderContext(doc);
    const line = factory.new("LINE") as unknown as Line;
    line.rgb = [255, 1, 1];
    for (let color = 0; color <= const_.BYLAYER; color++) {
      line.dxf.color = color;
      const props = ctx.resolveAll(line);
      expect(props.color).toBe("#ff0101");
    }
  });
});

describe("resolve visibility", () => {
  it("resolve entity visibility", () => {
    const doc = newDoc();
    const layout = doc.modelspace();
    doc.layers.new("visible", { color: 0 });
    doc.layers.new("invisible", { color: -1 }); // color < 0 => invisible
    doc.layers.new("frozen", { flags: Layer.FROZEN }); // also invisible
    doc.layers.new("noplot", { plot: 0 }); // not plotted when exported

    for (const exportMode of [false, true]) {
      const ctx = new RenderContext(layout.doc as unknown as Drawing, {
        exportMode,
      });

      let text = layout.addText("a", {
        dxfattribs: { invisible: 0, layer: "non_existent" },
      });
      expect(ctx.resolveVisible(text)).toBe(true);

      text = layout.addText("a", {
        dxfattribs: { invisible: 0, layer: "visible" },
      });
      expect(ctx.resolveVisible(text)).toBe(true);

      for (const layer of ["invisible", "frozen"]) {
        text = layout.addText("a", {
          dxfattribs: { invisible: 0, layer },
        });
        expect(ctx.resolveVisible(text)).toBe(false);
      }

      for (const layer of [
        "non_existent",
        "visible",
        "invisible",
        "frozen",
        "noplot",
      ]) {
        text = layout.addText("a", {
          dxfattribs: { invisible: 1, layer },
        });
        expect(ctx.resolveVisible(text)).toBe(false);
      }
    }

    let ctx = new RenderContext(layout.doc as unknown as Drawing, {
      exportMode: false,
    });
    let text = layout.addText("a", {
      dxfattribs: { invisible: 0, layer: "noplot" },
    });
    expect(ctx.resolveVisible(text)).toBe(true);

    ctx = new RenderContext(layout.doc as unknown as Drawing, {
      exportMode: true,
    });
    text = layout.addText("a", {
      dxfattribs: { invisible: 0, layer: "noplot" },
    });
    expect(ctx.resolveVisible(text)).toBe(false);
  });

  it("resolve attrib visibility", () => {
    const doc = newDoc();
    const layout = doc.modelspace();
    const block = doc.blocks.new("block");
    doc.layers.new("invisible", { color: -1 });

    block.addAttdef("att1", [0, 0], "", { dxfattribs: {} });
    block.addAttdef("att2", [0, 0], "", {
      dxfattribs: { flags: const_.ATTRIB_INVISIBLE },
    });
    block.addAttdef("att3", [0, 0], "", { dxfattribs: { layer: "invisible" } });

    const i = layout.addBlockref("block", [0, 0]);
    i.addAutoAttribs({ att1: "abc", att2: "def", att3: "hij" });

    expect(i.attribs[0]!.isInvisible).toBe(false);
    expect(i.attribs[1]!.isInvisible).toBe(true);
    expect(i.attribs[2]!.isInvisible).toBe(false);

    const ctx = new RenderContext(layout.doc as unknown as Drawing);
    expect(ctx.resolveVisible(i.attribs[0]!)).toBe(true);
    expect(ctx.resolveVisible(i.attribs[1]!)).toBe(false);
    expect(ctx.resolveVisible(i.attribs[2]!)).toBe(false);
  });
});

describe("TestResolveLayerACIColor7", () => {
  const entity = () => factory.new("LINE") as unknown as Line;
  function makeCtx(): RenderContext {
    const doc = newDoc();
    doc.layers.new("TrueColor", {
      true_color: rgb2int([0xb0, 0xb0, 0xb0]),
    });
    const context = new RenderContext(doc);
    context.setCurrentLayout(doc.modelspace());
    return context;
  }

  it("dark background", () => {
    const ctx = makeCtx();
    ctx.currentLayoutProperties.setColors("#000000");
    expect(ctx.resolveColor(entity()).toUpperCase()).toBe("#FFFFFF");
  });

  it("light background", () => {
    const ctx = makeCtx();
    ctx.currentLayoutProperties.setColors("#FFFFFF");
    expect(ctx.resolveColor(entity())).toBe("#000000");
  });

  it("switch layout colors", () => {
    const ctx = makeCtx();
    const e = entity();
    ctx.currentLayoutProperties.setColors("#FFFFFF", "#A0A0A0");
    expect(ctx.resolveColor(e)).toBe("#A0A0A0");
    ctx.currentLayoutProperties.setColors("#EEEEEE", "#010101");
    expect(ctx.resolveColor(e)).toBe("#010101");
  });

  it("color from true color layer", () => {
    const ctx = makeCtx();
    const e = entity();
    e.dxf.layer = "TrueColor";
    expect(ctx.resolveColor(e).toUpperCase()).toBe("#B0B0B0");
    expect(e.dxf.color).toBe(const_.BYLAYER);
    ctx.currentLayoutProperties.setColors("#EEEEEE", "#010101");
    expect(ctx.resolveColor(e).toUpperCase()).toBe("#B0B0B0");
  });
});

describe("is_valid_color", () => {
  it.each([
    ["#012345", true],
    ["#456789", true],
    ["#ABCDEF", true],
    ["#abcdef", true],
    ["#ghijkl", false],
    ["000000", false],
    ["ABCDEF", false],
  ] as [string, boolean][])("%s -> %s", (color, result) => {
    expect(isValidColor(color)).toBe(result);
  });

  it.each([0, 1.0, [1, 2, 3]])("invalid type %s throws", (color) => {
    expect(() => isValidColor(color as unknown as string)).toThrow();
  });

  it.each([
    ["#00000000", true],
    ["#000000FF", true],
    ["#000000ff", true],
    ["#000000gh", false],
  ] as [string, boolean][])("transparent %s -> %s", (color, result) => {
    expect(isValidColor(color)).toBe(result);
  });

  it.each([
    ["", false],
    ["#", false],
    ["#0", false],
    ["#00", false],
    ["#000", false],
    ["#0000", false],
    ["#00000", false],
    ["#000000", true],
    ["#0000000", false],
    ["#00000000", true],
    ["#000000000", false],
    ["  #0000", false],
    ["  #000000", false],
  ] as [string, boolean][])("length %s -> %s", (color, result) => {
    expect(isValidColor(color)).toBe(result);
  });
});

describe("transparency and bylayer linetype", () => {
  it("resolve transparency from layer", () => {
    const doc = newDoc();
    doc.layers.add("Layer_T50", { color: 1, transparency: 0.5 });
    const msp = doc.modelspace();
    const line = msp.addLine([0, 0], [1, 0], { color: 5, layer: "Layer_T50" });
    const context = new RenderContext(doc);
    context.setCurrentLayout(msp);
    const prop = context.resolveAll(line);
    expect(prop.color).toBe("#0000ff7f");
  });

  it("bylayer linetype properties", () => {
    const doc = newDoc();
    doc.linetypes.add("CUSTOM_DASH", [1, 12.0, -3.0]);
    doc.layers.add("CustomLayer", { linetype: "CUSTOM_DASH" });
    const msp = doc.modelspace();
    const line = msp.addLine([0, 1], [1, 0], { layer: "CustomLayer" });
    const ctx = new RenderContext(doc);
    const properties = ctx.resolveAll(line);

    expect(properties.linetypeName).toBe("CUSTOM_DASH");
    expect([...properties.linetypePattern]).toEqual([12.0, 3.0]);
  });
});
