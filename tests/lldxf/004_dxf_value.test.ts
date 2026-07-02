// Port of upstream/tests/test_00_dxf_low_level_structs/test_004_dxf_value.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { HeaderVar } from "../../src/sections/header.js";

describe("DXFValue / HeaderVar", () => {
  it("single value code", () => {
    const var_ = new HeaderVar([0, "SECTION"]);
    expect(var_.code).toBe(0);
  });

  it("single value value", () => {
    const var_ = new HeaderVar([0, "SECTION"]);
    expect(var_.value).toBe("SECTION");
  });

  it("single value str", () => {
    const var_ = new HeaderVar([0, "SECTION"]);
    expect(var_.toString()).toBe("  0\nSECTION\n");
  });

  it("not ispoint", () => {
    const var_ = new HeaderVar([0, "SECTION"]);
    expect(var_.ispoint).toBe(false);
  });

  it("ispoint", () => {
    const var_ = new HeaderVar([10, [1, 1]]);
    expect(var_.ispoint).toBe(true);
  });

  it("point 2coords", () => {
    const var_ = new HeaderVar([10, [1, 1]]);
    expect(var_.value).toEqual([1, 1]);
  });

  it("point 3coords", () => {
    const var_ = new HeaderVar([10, [1, 2, 3]]);
    expect(var_.value).toEqual([1, 2, 3]);
  });

  it("point str", () => {
    const var_ = new HeaderVar([10, [1, 2, 3]]);
    expect(var_.toString()).toBe(" 10\n1\n 20\n2\n 30\n3\n");
  });
});
