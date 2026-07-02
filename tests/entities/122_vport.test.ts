// Port of upstream/tests/test_01_dxf_entities/test_122_vport_table_entry.py
// Created: 16.03.2011, 2018 rewritten for pytest
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { VPort } from "../../src/entities/vport.js";

function newVport(): VPort {
  return VPort.new({
    handle: "FFFF",
    dxfattribs: {
      name: "VP1",
    },
  }) as VPort;
}

describe("VPort table entry", () => {
  it("test name", () => {
    const vport = newVport();
    expect(vport.dxf.name).toBe("VP1");
  });
});
