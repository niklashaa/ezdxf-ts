// Port of upstream/tests/test_02_dxf_graphics/test_210_polyline_vertex_attributes.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { vertexAttribs, DXFVertex } from "../../src/entities/polyline.js";
import { Vec3 } from "../../src/math/index.js";
import { VirtualLayout } from "../../src/layouts/index.js";

// Compares a vertex_attribs result object (which stores `location` as a Vec3 and
// numeric fields) against Python's dict equality.
function expectAttribs(
  actual: Record<string, unknown>,
  expected: { location: Vec3; bulge?: number; start_width?: number; end_width?: number },
): void {
  expect((actual["location"] as Vec3).isEqual(expected.location)).toBe(true);
  const keys = ["bulge", "start_width", "end_width"] as const;
  for (const key of keys) {
    if (expected[key] === undefined) {
      expect(key in actual).toBe(false);
    } else {
      expect(actual[key]).toBe(expected[key]);
    }
  }
}

describe("vertex attributes (test_210_polyline_vertex_attributes)", () => {
  it("test_vertext_attribs_xy", () => {
    const result = vertexAttribs([1, 2], "xy");
    expectAttribs(result, { location: new Vec3(1, 2) });
  });

  it("test_vertext_attribs_xyb", () => {
    const result = vertexAttribs([1, 2, 0.5], "xyb");
    expectAttribs(result, { location: new Vec3(1, 2), bulge: 0.5 });
  });

  it("test_vertext_attribs_xyseb", () => {
    const result = vertexAttribs([1, 2, 3, 4, 0.5], "xyseb");
    expectAttribs(result, {
      location: new Vec3(1, 2),
      bulge: 0.5,
      start_width: 3,
      end_width: 4,
    });
  });

  it("test_vertext_attribs_vseb", () => {
    const result = vertexAttribs([[1, 2], 3, 4, 0.5], "vseb");
    expectAttribs(result, {
      location: new Vec3(1, 2),
      bulge: 0.5,
      start_width: 3,
      end_width: 4,
    });
  });

  it("test_append_formatted_vertices", () => {
    const msp = new VirtualLayout();
    const p = msp.addPolyline2d(
      [
        [1, 2, 0.5],
        [3, 4, 0.7],
      ],
      "xyb",
    );
    expect(p.length).toBe(2);
    const v1 = p.vertices[0]!;
    expect((v1.dxf.location as Vec3).isEqual([1, 2])).toBe(true);
    expect(v1.dxf.bulge).toBe(0.5);
    const v2 = p.vertices[1]!;
    expect((v2.dxf.location as Vec3).isEqual([3, 4])).toBe(true);
    expect(v2.dxf.bulge).toBe(0.7);
  });

  it("test_vertex_format", () => {
    const v = DXFVertex.new({
      dxfattribs: {
        location: [1, 2, 3],
        bulge: 5,
        end_width: 7,
        start_width: 6,
      },
    }) as DXFVertex;
    expect(v.format("xyz")).toEqual([1, 2, 3]);
    expect(v.format("xyb")).toEqual([1, 2, 5]);
    // "vb" -> [(x, y, z) tuple, bulge]
    const vb = v.format("vb");
    expect((vb[0] as Vec3).isEqual([1, 2, 3])).toBe(true);
    expect(vb[1]).toBe(5);
    expect(v.format("se")).toEqual([6, 7]);
  });
});
