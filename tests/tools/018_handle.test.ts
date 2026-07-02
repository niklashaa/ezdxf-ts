// Port of upstream/tests/test_00_dxf_low_level_structs/test_018_handle.py
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { HandleGenerator } from "../../src/tools/handle.js";

describe("HandleGenerator", () => {
  it("next", () => {
    const handles = new HandleGenerator("100");
    expect(handles.next()).toBe("100");
  });

  it("next function", () => {
    // Python `next(handles)` -> the `next()` method.
    const handles = new HandleGenerator("100");
    expect(handles.next()).toBe("100");
  });

  it("seed", () => {
    const handles = new HandleGenerator("200");
    handles.next();
    expect(handles.toString()).toBe("201");
  });

  it("returns not zero", () => {
    const handles = new HandleGenerator("0");
    expect(handles.next()).not.toBe("0");
  });

  it("returns not negative", () => {
    const handles = new HandleGenerator("-2");
    expect(Number.parseInt(handles.next(), 16)).toBeGreaterThan(0);
  });

  it("reset", () => {
    const handles = new HandleGenerator("200");
    handles.reset("300");
    expect(handles.toString()).toBe("300");
  });

  it("init and reset rejects invalid ints", () => {
    expect(() => new HandleGenerator("XXXX")).toThrow();
    const handles = new HandleGenerator();
    expect(() => handles.reset("xyz")).toThrow();
  });

  it("copy handle generator", () => {
    const h0 = new HandleGenerator("1");
    const h1 = h0.copy();
    expect(h0.next()).toBe(h1.next());
    h1.next();
    expect(h0.toString()).not.toBe(h1.toString());
  });

  it("copied handle generators are independent", () => {
    const h0 = new HandleGenerator("1");
    const h1 = h0.copy();
    h1.next();
    expect(h0.toString()).not.toBe(h1.toString());
  });
});
