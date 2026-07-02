// Port of upstream/tests/test_00_dxf_low_level_structs/test_054_dxfattr.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFAttr, RETURN_DEFAULT } from "../../src/lldxf/attributes.js";

describe("DXFAttr RETURN_DEFAULT fixer", () => {
  it("returns the attribute default value", () => {
    const attr = new DXFAttr(62, {
      default: 12,
      validator: () => false,
      fixer: RETURN_DEFAULT,
    });
    expect(attr.fixer!(7)).toBe(12);

    const attr2 = new DXFAttr(63, {
      default: 13,
      validator: () => false,
      fixer: RETURN_DEFAULT,
    });
    expect(attr2.fixer!(7)).toBe(13);
  });
});
