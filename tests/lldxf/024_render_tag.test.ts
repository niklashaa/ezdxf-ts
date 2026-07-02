// Port of upstream/tests/test_00_dxf_low_level_structs/test_024_render_tag.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { dxftag, renderTag } from "../../src/lldxf/types.js";
import { Vec3 } from "../../src/math/index.js";

describe("render tag", () => {
  it("render string type", () => {
    const tag = dxftag(1, "text");
    expect(renderTag(tag, 0)).toBe("1");
    expect(renderTag(tag, 1)).toBe("<str>");
    expect(renderTag(tag, 2)).toBe("text");
  });

  it("render int type", () => {
    const tag = dxftag(70, 1);
    expect(renderTag(tag, 0)).toBe("70");
    expect(renderTag(tag, 1)).toBe("<int>");
    expect(renderTag(tag, 2)).toBe("1");
  });

  it("render float type", () => {
    const tag = dxftag(40, 1.1);
    expect(renderTag(tag, 0)).toBe("40");
    expect(renderTag(tag, 1)).toBe("<float>");
    expect(renderTag(tag, 2)).toBe("1.1");
  });

  it("render handle type", () => {
    const tag = dxftag(5, "ABBA");
    expect(renderTag(tag, 0)).toBe("5");
    expect(renderTag(tag, 1)).toBe("<handle>");
    expect(renderTag(tag, 2)).toBe("ABBA");
  });

  it("render reference type", () => {
    const tag = dxftag(330, "ABBA");
    expect(renderTag(tag, 0)).toBe("330");
    expect(renderTag(tag, 1)).toBe("<ref>");
    expect(renderTag(tag, 2)).toBe("ABBA");
  });

  it("render ctrl type", () => {
    const tag = dxftag(0, "LINE");
    expect(renderTag(tag, 0)).toBe("0");
    expect(renderTag(tag, 1)).toBe("<ctrl>");
    expect(renderTag(tag, 2)).toBe("LINE");
  });

  it("render point type", () => {
    const tag = dxftag(10, new Vec3(1, 2, 3));
    expect(renderTag(tag, 0)).toBe("10");
    expect(renderTag(tag, 1)).toBe("<point>");
    expect(renderTag(tag, 2)).toBe("(1.0, 2.0, 3.0)");
  });

  it("render binary data type", () => {
    const tag = dxftag(310, "FEFE");
    expect(renderTag(tag, 0)).toBe("310");
    expect(renderTag(tag, 1)).toBe("<bin>");
    expect(renderTag(tag, 2)).toBe("FEFE");
  });

  it("raise index error for invalid column index", () => {
    // PORT: Python `IndexError` -> native `RangeError` (see renderTag).
    const tag = dxftag(1, "text");
    expect(() => renderTag(tag, 3)).toThrow(RangeError);
  });
});
