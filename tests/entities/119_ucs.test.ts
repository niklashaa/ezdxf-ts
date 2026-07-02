// Port of upstream/tests/test_01_dxf_entities/test_119_ucs_table_entry.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { UCSTableEntry } from "../../src/entities/ucsentry.js";

function newUcs(): UCSTableEntry {
  return UCSTableEntry.new({
    handle: "FFFF",
    dxfattribs: {
      name: "UCS+90",
      origin: [1.0, 1.0, 1.0],
      xaxis: [0.0, 1.0, 0.0],
      yaxis: [-1.0, 0.0, 0.0],
    },
  }) as UCSTableEntry;
}

describe("UCS table entry", () => {
  let ucs: UCSTableEntry;
  beforeEach(() => {
    ucs = newUcs();
  });

  it("test name", () => {
    expect(ucs.dxf.name).toBe("UCS+90");
  });

  it("test origin", () => {
    expect(ucs.dxf.origin.isEqual([1.0, 1.0, 1.0])).toBe(true);
  });

  it("test xaxis", () => {
    expect(ucs.dxf.xaxis.isEqual([0.0, 1.0, 0.0])).toBe(true);
  });

  it("test yaxis", () => {
    expect(ucs.dxf.yaxis.isEqual([-1.0, 0.0, 0.0])).toBe(true);
  });

  it("test ucs", () => {
    const coords = ucs.ucs();
    expect(coords.origin.isEqual([1, 1, 1])).toBe(true);
    expect(coords.ux.isEqual([0, 1, 0])).toBe(true);
    expect(coords.uy.isEqual([-1, 0, 0])).toBe(true);
    expect(coords.isCartesian).toBe(true);
  });

  it("test default vales", () => {
    const u = UCSTableEntry.new() as UCSTableEntry;
    expect(u.dxf.origin.isEqual([0, 0, 0])).toBe(true);
    expect(u.dxf.xaxis.isEqual([1, 0, 0])).toBe(true);
    expect(u.dxf.yaxis.isEqual([0, 1, 0])).toBe(true);
  });
});
