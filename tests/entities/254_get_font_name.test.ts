// Port of upstream/tests/test_02_dxf_graphics/test_254_get_font_name.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { getFontName, DXFEntity } from "../../src/entities/index.js";
import { DEFAULT_TEXT_FONT } from "../../src/lldxf/const.js";
import type { Modelspace } from "../../src/layouts/layout.js";

it("get font name for entity without font support", () => {
  const e = new DXFEntity();
  expect(getFontName(e)).toBe(DEFAULT_TEXT_FONT); // should return the default font
});

describe("get font name (with text styles)", () => {
  let msp: Modelspace;
  beforeAll(() => {
    const doc = newDoc();
    doc.styles.add("ARIAL", { font: "arial.ttf" });
    msp = doc.modelspace();
  });

  it("get font name for text", () => {
    const text = msp.addText("abc", { dxfattribs: { style: "ARIAL" } });
    expect(getFontName(text)).toBe("arial.ttf");
  });

  it("undefined text style", () => {
    const text = msp.addText("abc", { dxfattribs: { style: "UNDEFINED" } });
    expect(getFontName(text)).toBe(DEFAULT_TEXT_FONT);
  });

  it("get font name for mtext", () => {
    const mtext = msp.addMtext("abc", { style: "ARIAL" });
    expect(getFontName(mtext)).toBe("arial.ttf");
  });
});
