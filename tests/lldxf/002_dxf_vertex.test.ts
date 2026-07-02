// Port of upstream/tests/test_00_dxf_low_level_structs/test_002_dxf_vertex.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFVertex } from "../../src/lldxf/types.js";

describe("DXFVertex", () => {
  it("init", () => {
    const v = new DXFVertex(10, [1, 2, 3]);
    expect(v.value).toEqual([1.0, 2.0, 3.0]);
  });

  it("clone", () => {
    const v = new DXFVertex(10, [1, 2, 3]);
    const v2 = v.clone();
    expect(v2.code).toBe(v.code);
    expect(v2.value).toEqual(v.value);
  });

  it("dxf tags", () => {
    const v = new DXFVertex(10, [1, 2, 3]);
    const tags = [...v.dxftags()];
    expect(tags[0]!.isEqual([10, 1.0])).toBe(true);
    expect(tags[1]!.isEqual([20, 2.0])).toBe(true);
    expect(tags[2]!.isEqual([30, 3.0])).toBe(true);
  });

  it("dxf string", () => {
    const v = new DXFVertex(10, [1, 2, 3]);
    expect(v.dxfstr()).toBe(" 10\n1.0\n 20\n2.0\n 30\n3.0\n");
  });

  it("xdata string", () => {
    const v = new DXFVertex(1011, [1, 2, 3]);
    expect(v.dxfstr()).toBe("1011\n1.0\n1021\n2.0\n1031\n3.0\n");
  });
});
