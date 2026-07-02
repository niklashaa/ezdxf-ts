// Port of upstream/tests/test_00_dxf_low_level_structs/test_001_dxf_types.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  DXFTag,
  getXcodeFor,
  isValidHandle,
} from "../../src/lldxf/types.js";

describe("DXFTag", () => {
  it("init", () => {
    const tag = new DXFTag(1, "text");
    expect(tag.isEqual([1, "text"])).toBe(true);

    const tag2 = new DXFTag(2, "text2");
    expect(tag2.isEqual([2, "text2"])).toBe(true);
  });

  it("immutability", () => {
    const tag = new DXFTag(1, "text");
    // PORT: getter-only properties in a strict ES module throw TypeError on
    // assignment, mirroring Python's AttributeError.
    expect(() => {
      (tag as unknown as { code: number }).code = 2;
    }).toThrow();
    expect(() => {
      (tag as unknown as { value: string }).value = "string";
    }).toThrow();
  });

  it("equality", () => {
    expect(new DXFTag(1, "text").isEqual([1, "text"])).toBe(true);
    expect(new DXFTag(1, "text").isEqual([1, "text"])).not.toBe(false);

    expect(new DXFTag(1, "text").isEqual([1, "text2"])).toBe(false);
    expect(new DXFTag(1, "text").isEqual([1, "text"])).toBe(true);
    expect(new DXFTag(1, "text").isEqual([1, "text2"])).toBe(false);
    expect(new DXFTag(1, "text").isEqual(new DXFTag(1, "text"))).toBe(true);
    expect(new DXFTag(1, "text").isEqual(new DXFTag(1, "text2"))).toBe(false);
  });

  it("index able", () => {
    const tag = new DXFTag(1, "text");
    expect(tag.at(0)).toBe(1);
    expect(tag.at(1)).toBe("text");
  });

  it("unpack", () => {
    const [code, value] = new DXFTag(1, "text");
    expect(code).toBe(1);
    expect(value).toBe("text");
  });

  it("iterable", () => {
    const tag = [...new DXFTag(1, "text")];
    expect(tag).toEqual([1, "text"]);
  });

  it("public attributes", () => {
    const tag = new DXFTag(1, "text");
    expect(tag.code).toBe(1);
    expect(tag.value).toBe("text");
  });

  it("dxf str", () => {
    expect(new DXFTag(1, "text").dxfstr()).toBe("  1\ntext\n");
  });
});

describe("getXcodeFor", () => {
  it("xcode for", () => {
    expect(getXcodeFor(3)).toBe(1000);
    expect(getXcodeFor(70)).toBe(1070);
    expect(getXcodeFor(71)).toBe(1070);
    expect(getXcodeFor(40)).toBe(1040);
    expect(getXcodeFor(5)).toBe(1005);
    expect(getXcodeFor(344)).toBe(1005);
  });
});

describe("isValidHandle", () => {
  it("is valid handle", () => {
    expect(isValidHandle("0")).toBe(true); // 0 is a valid handle
    expect(isValidHandle("ABBA")).toBe(true);
    expect(isValidHandle("FEFE")).toBe(true);
    expect(isValidHandle(null)).toBe(false); // None is not a valid handle
    expect(isValidHandle("X")).toBe(false); // Not a valid hex value
    expect(isValidHandle(1)).toBe(false); // Integer is not a valid handle
    expect(isValidHandle(1.0)).toBe(false); // Float is not a valid handle
  });
});
