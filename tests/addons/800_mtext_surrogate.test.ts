// Port of upstream/tests/test_08_addons/test_800_mtext_surrogate.py
// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import * as const_ from "../../src/lldxf/const.js";
import { MTextEntityAlignment } from "../../src/enums.js";
import { MTextSurrogate } from "../../src/addons/mtextsurrogate.js";
import { expectVecApprox } from "../helpers.js";

describe("MTextSurrogate", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc("R12");
  });

  it("horiz top", () => {
    const layout = doc.blocks.new("test_horiz_top");
    const text = "lineA\nlineB";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0], {
      line_spacing: 1.0,
    });
    mtext.render(layout);
    expect(layout.length).toBe(2);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expect(lines[1]!.dxftype()).toBe("TEXT");
    expect(lines[0]!.dxf.get("text")).toBe("lineA");
    expect(lines[1]!.dxf.get("text")).toBe("lineB");
    expectVecApprox(lines[0]!.dxf.get("align_point") as never, [0, 0, 0]);
    expectVecApprox(lines[1]!.dxf.get("align_point") as never, [0, -1, 0]);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.TOP);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("horiz bottom", () => {
    const layout = doc.blocks.new("test_horiz_bottom");
    const text = "lineA\nlineB";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0], {
      line_spacing: 1.0,
      align: MTextEntityAlignment.BOTTOM_LEFT,
    });
    mtext.render(layout);
    expect(layout.length).toBe(2);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expect(lines[1]!.dxftype()).toBe("TEXT");
    expect(lines[0]!.dxf.get("text")).toBe("lineA");
    expect(lines[1]!.dxf.get("text")).toBe("lineB");
    expectVecApprox(lines[0]!.dxf.get("align_point") as never, [0, 1, 0]);
    expectVecApprox(lines[1]!.dxf.get("align_point") as never, [0, 0, 0]);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.BOTTOM);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("horiz middle", () => {
    const layout = doc.blocks.new("test_horiz_middle");
    const text = "lineA\nlineB";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0], {
      line_spacing: 1.0,
      align: MTextEntityAlignment.MIDDLE_LEFT,
    });
    mtext.render(layout);
    expect(layout.length).toBe(2);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expect(lines[1]!.dxftype()).toBe("TEXT");
    expect(lines[0]!.dxf.get("text")).toBe("lineA");
    expect(lines[1]!.dxf.get("text")).toBe("lineB");
    expectVecApprox(lines[0]!.dxf.get("align_point") as never, [0, 0.5, 0]);
    expectVecApprox(lines[1]!.dxf.get("align_point") as never, [0, -0.5, 0]);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.MIDDLE);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("45deg top", () => {
    const layout = doc.blocks.new("test_45deg_top");
    const text = "lineA\nlineB\nlineC";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0], {
      line_spacing: 1.0,
      align: MTextEntityAlignment.TOP_LEFT,
      rotation: 45,
    });
    mtext.render(layout);
    expect(layout.length).toBe(3);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expect(lines[1]!.dxftype()).toBe("TEXT");
    expect(lines[2]!.dxftype()).toBe("TEXT");
    expect(lines[0]!.dxf.get("text")).toBe("lineA");
    expect(lines[1]!.dxf.get("text")).toBe("lineB");
    expect(lines[2]!.dxf.get("text")).toBe("lineC");
    expectVecApprox(lines[0]!.dxf.get("align_point") as never, [0, 0, 0]);
    expectVecApprox(
      lines[1]!.dxf.get("align_point") as never,
      [0.707107, -0.707107, 0],
    );
    expectVecApprox(
      lines[2]!.dxf.get("align_point") as never,
      [1.414214, -1.414214, 0],
    );
    expect(lines[0]!.dxf.get("rotation")).toBe(45);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.TOP);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("45deg bottom", () => {
    const layout = doc.blocks.new("test_45deg_bottom");
    const text = "lineA\nlineB\nlineC";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0], {
      line_spacing: 1.0,
      align: MTextEntityAlignment.BOTTOM_LEFT,
      rotation: 45,
    });
    mtext.render(layout);
    expect(layout.length).toBe(3);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expect(lines[1]!.dxftype()).toBe("TEXT");
    expect(lines[2]!.dxftype()).toBe("TEXT");
    expect(lines[0]!.dxf.get("text")).toBe("lineA");
    expect(lines[1]!.dxf.get("text")).toBe("lineB");
    expect(lines[2]!.dxf.get("text")).toBe("lineC");
    expectVecApprox(
      lines[0]!.dxf.get("align_point") as never,
      [-1.414214, 1.414214, 0],
    );
    expectVecApprox(
      lines[1]!.dxf.get("align_point") as never,
      [-0.707107, 0.707107, 0],
    );
    expectVecApprox(lines[2]!.dxf.get("align_point") as never, [0, 0, 0]);
    expect(lines[0]!.dxf.get("rotation")).toBe(45);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.BOTTOM);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("one liner", () => {
    const layout = doc.blocks.new("test_one_liner");
    const text = "OneLine";
    const mtext = new MTextSurrogate(text, [0.0, 0.0, 0.0]);
    mtext.render(layout);
    expect(layout.length).toBe(1);
    const lines = [...layout];
    expect(lines[0]!.dxftype()).toBe("TEXT");
    expectVecApprox(lines[0]!.dxf.get("align_point") as never, [0, 0, 0]);
    expect(lines[0]!.dxf.get("valign")).toBe(const_.TOP);
    expect(lines[0]!.dxf.get("halign")).toBe(const_.LEFT);
  });

  it("get attribute by subscript", () => {
    // PORT: Python subscript `mtext["layer"]` → SubscriptAttributes.getItem.
    const mtext = new MTextSurrogate("Test\nTest", [0, 0]);
    const layer = mtext.getItem("layer");
    expect(layer).toBe(mtext.layer);
  });

  it("set attribute by subscript", () => {
    // PORT: Python subscript `mtext["layer"] = ...` → SubscriptAttributes.setItem.
    const mtext = new MTextSurrogate("Test\nTest", [0, 0]);
    mtext.setItem("layer", "modified");
    expect(mtext.layer).toBe("modified");
  });
});
