// Port of upstream/tests/test_01_dxf_entities/test_123_view_table_entry.py
// Copyright (c) 2011-2018, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { View } from "../../src/entities/view.js";

function newView(): View {
  return View.new({
    handle: "FFFF",
    dxfattribs: {
      name: "VIEW1",
      flags: 0,
      height: 1.0,
      width: 1.0,
      center: [0, 0],
      direction: [0, 0, -1],
      target: [0, 0, 0],
      focal_length: 1.0,
      front_clipping: 0.0,
      back_clipping: 0.0,
      view_twist: 0.0,
      view_mode: 0,
    },
  }) as View;
}

describe("View table entry", () => {
  it("test view attribute access", () => {
    const view = newView();
    expect(view.dxf.name).toBe("VIEW1");
    expect(view.dxf.flags).toBe(0);
    expect(view.dxf.height).toBe(1.0);
    expect(view.dxf.width).toBe(1.0);
    expect(view.dxf.center.isEqual([0, 0])).toBe(true);
    expect(view.dxf.direction.isEqual([0, 0, -1])).toBe(true);
    expect(view.dxf.target.isEqual([0, 0, 0])).toBe(true);
    expect(view.dxf.focal_length).toBe(1.0);
    expect(view.dxf.front_clipping).toBe(0);
    expect(view.dxf.back_clipping).toBe(0);
    expect(view.dxf.view_twist).toBe(0);
    expect(view.dxf.view_mode).toBe(0);
  });
});
