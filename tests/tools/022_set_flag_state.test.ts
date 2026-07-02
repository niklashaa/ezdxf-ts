// Port of upstream/tests/test_00_dxf_low_level_structs/test_022_set_flag_state.py
// Copyright (C) 2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { setFlagState } from "../../src/tools/utils.js";

describe("set_flag_state", () => {
  it("set flag state", () => {
    expect(setFlagState(0, 1, true)).toBe(1);
    expect(setFlagState(0b10, 1, true)).toBe(0b11);
    expect(setFlagState(0b111, 0b010, false)).toBe(0b101);
    expect(setFlagState(0b010, 0b111, true)).toBe(0b111);
    expect(setFlagState(0b1111, 0b1001, false)).toBe(0b0110);
  });
});
