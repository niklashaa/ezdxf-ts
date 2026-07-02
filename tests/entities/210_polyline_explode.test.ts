// Copyright (c) 2020 Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_210_polyline_explode.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import { cube } from "../../src/render/forms.js";
import type { Vec3 } from "../../src/math/index.js";
import type { Polyline } from "../../src/entities/polyline.js";
import type { Arc } from "../../src/entities/arc.js";
import type { Face3d } from "../../src/entities/solid.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

const POINTS: number[][] = [
  [0, 0],
  [1, 0, 1],
  [2, 0],
  [3, 0],
];

const doc = newDoc();
const msp = doc.modelspace();

function makePolyline2d(): Polyline {
  return msp.addPolyline2d(POINTS, "xyb", {
    dxfattribs: { layer: "LAY", color: 1 },
  });
}

function get(entity: DXFGraphic, name: string): unknown {
  return entity.dxf.get(name);
}

describe("test_210_polyline_explode", () => {
  it("test polyline2d virtual entities", () => {
    const polyline2d = makePolyline2d();
    const result = [...polyline2d.virtualEntities()];
    expect(result.length).toBe(3);

    let e = result[0]!;
    expect(e.dxftype()).toBe("LINE");
    expect(get(e, "layer")).toBe("LAY");
    expect(get(e, "color")).toBe(1);
    expect((get(e, "start") as Vec3).isEqual([0, 0])).toBe(true);
    expect((get(e, "end") as Vec3).isEqual([1, 0])).toBe(true);

    e = result[1]!;
    expect(e.dxftype()).toBe("ARC");
    expect(get(e, "layer")).toBe("LAY");
    expect(get(e, "color")).toBe(1);
    expect((get(e, "center") as Vec3).isEqual([1.5, 0])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs((get(e, "start_angle") as number) - 180)).toBeLessThan(1e-12);
    expect(Math.abs(get(e, "end_angle") as number)).toBeLessThan(1e-12);

    expect((e as unknown as Arc).startPoint.isclose([1, 0])).toBe(true);
    expect((e as unknown as Arc).endPoint.isclose([2, 0])).toBe(true);

    e = result[2]!;
    expect(e.dxftype()).toBe("LINE");
    expect(get(e, "layer")).toBe("LAY");
    expect(get(e, "color")).toBe(1);
    expect((get(e, "start") as Vec3).isEqual([2, 0])).toBe(true);
    expect((get(e, "end") as Vec3).isEqual([3, 0])).toBe(true);
  });

  it("test virtual sub entities source tracking", () => {
    const polyline2d = makePolyline2d();
    const result = new Set(
      [...polyline2d.virtualEntities()].map((e) => e.sourceOfCopy),
    );
    expect(result.size).toBe(1);
    expect(result.has(polyline2d as unknown as DXFGraphic)).toBe(true);
  });

  it("test polyline2d elevation", () => {
    const polyline = makePolyline2d().translate(1, 1, 1) as unknown as Polyline;
    expect((get(polyline, "elevation") as Vec3).isEqual([0, 0, 1])).toBe(true);
    const result = [...polyline.virtualEntities()];
    expect(result.length).toBe(3);
    let e = result[0]!;
    expect(e.dxftype()).toBe("LINE");
    expect((get(e, "start") as Vec3).isEqual([1, 1, 1])).toBe(true);
    expect((get(e, "end") as Vec3).isEqual([2, 1, 1])).toBe(true);

    e = result[1]!;
    expect(e.dxftype()).toBe("ARC");
    expect((get(e, "center") as Vec3).isEqual([2.5, 1, 1])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs((get(e, "start_angle") as number) - 180)).toBeLessThan(1e-12);
    expect(Math.abs(get(e, "end_angle") as number)).toBeLessThan(1e-12);

    expect((e as unknown as Arc).startPoint.isclose([2, 1, 1])).toBe(true);
    expect((e as unknown as Arc).endPoint.isclose([3, 1, 1])).toBe(true);

    e = result[2]!;
    expect(e.dxftype()).toBe("LINE");
    expect((get(e, "start") as Vec3).isEqual([3, 1, 1])).toBe(true);
    expect((get(e, "end") as Vec3).isEqual([4, 1, 1])).toBe(true);
  });

  it("test polyline2d closed", () => {
    // Create a circle by 2D POLYLINE:
    const layout = new VirtualLayout();
    const polyline = layout.addPolyline2d(
      [
        [0, 0, 1],
        [1, 0, 1],
      ],
      "xyb",
    );
    polyline.close(true);

    const result = [...polyline.virtualEntities()];
    expect(result.length).toBe(2);

    let e = result[0]!;
    expect(e.dxftype()).toBe("ARC");
    expect((get(e, "center") as Vec3).isEqual([0.5, 0])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs((get(e, "start_angle") as number) - 180)).toBeLessThan(1e-12);
    expect(Math.abs(get(e, "end_angle") as number)).toBeLessThan(1e-12);

    e = result[1]!;
    expect((get(e, "center") as Vec3).isclose([0.5, 0])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs(get(e, "start_angle") as number)).toBeLessThan(1e-12);
    expect(Math.abs(Math.abs(get(e, "end_angle") as number) - 180)).toBeLessThan(1e-12);
  });

  it("test polyline2d explode", () => {
    // explode does not work with VirtualLayout()
    const polyline = msp.addPolyline2d(POINTS, "xyb");
    const count = msp.length;
    const result = polyline.explode();
    expect(polyline.isAlive).toBe(false);
    expect(msp.length).toBe(count + 2); // LINE, ARC, LINE
    expect(msp.at(-1)).toBe(result.entities[2]);
    expect(msp.at(-2)).toBe(result.entities[1]);
    expect(msp.at(-3)).toBe(result.entities[0]);
  });

  it("test polyline3d virtual entities", () => {
    const layout = new VirtualLayout();
    const polyline3d = layout.addPolyline3d([
      [0, 0, 0],
      [1, 0, 0],
      [2, 2, 2],
    ]);
    const result = [...polyline3d.virtualEntities()];
    expect(result.length).toBe(2);
    let line = result[0]!;
    expect(line.dxftype()).toBe("LINE");
    expect((get(line, "start") as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect((get(line, "end") as Vec3).isEqual([1, 0, 0])).toBe(true);
    line = result[1]!;
    expect(line.dxftype()).toBe("LINE");
    expect((get(line, "start") as Vec3).isEqual([1, 0, 0])).toBe(true);
    expect((get(line, "end") as Vec3).isEqual([2, 2, 2])).toBe(true);
  });

  it("test polyline3d closed", () => {
    const layout = new VirtualLayout();
    const polyline3d = layout.addPolyline3d(
      [
        [0, 0, 0],
        [1, 0, 0],
        [2, 2, 2],
      ],
      { close: true },
    );
    expect(polyline3d.isClosed).toBe(true);
    const result = [...polyline3d.virtualEntities()];
    expect(result.length).toBe(3);
    // The closing element is the first LINE entity.
    // This is an implementation detail and can change in the future!
    const line = result[0]!;
    expect(line.dxftype()).toBe("LINE");
    expect((get(line, "start") as Vec3).isEqual([2, 2, 2])).toBe(true);
    expect((get(line, "end") as Vec3).isEqual([0, 0, 0])).toBe(true);
  });

  it("test polyline3d explode", () => {
    // explode does not work with VirtualLayout()
    const polyline3d = msp.addPolyline3d([
      [0, 0, 0],
      [1, 0, 0],
      [2, 2, 2],
    ]);
    const count = msp.length;
    const result = polyline3d.explode();
    expect(polyline3d.isAlive).toBe(false);
    expect(msp.length).toBe(count + 1); // LINE, LINE
    expect(msp.at(-1)).toBe(result.entities[1]);
    expect(msp.at(-2)).toBe(result.entities[0]);
  });

  function makePolymesh() {
    const layout = new VirtualLayout();
    const polymesh = layout.addPolymesh([3, 3]);
    for (let m = 0; m < 3; m++) {
      for (let n = 0; n < 3; n++) {
        polymesh.setMeshVertex([m, n], [m, n]);
      }
    }
    return polymesh;
  }

  it("test polymesh virtual entities", () => {
    const polymesh = makePolymesh();
    const result = [...polymesh.virtualEntities()];
    expect(result.length).toBe(4);
    expect(result[0]!.dxftype()).toBe("3DFACE");
    // 1. columns, 2. rows / col=0, row=0
    expect((get(result[0]!, "vtx0") as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect((get(result[0]!, "vtx2") as Vec3).isEqual([1, 1, 0])).toBe(true);
    // col=0, row=1
    expect((get(result[1]!, "vtx0") as Vec3).isEqual([0, 1, 0])).toBe(true);
    expect((get(result[1]!, "vtx2") as Vec3).isEqual([1, 2, 0])).toBe(true);
    // col=1, row=0
    expect((get(result[2]!, "vtx0") as Vec3).isEqual([1, 0, 0])).toBe(true);
    expect((get(result[2]!, "vtx2") as Vec3).isEqual([2, 1, 0])).toBe(true);
    // col=1, row=1
    expect((get(result[3]!, "vtx0") as Vec3).isEqual([1, 1, 0])).toBe(true);
    expect((get(result[3]!, "vtx2") as Vec3).isEqual([2, 2, 0])).toBe(true);
  });

  it("test closed polymesh", () => {
    const polymesh = makePolymesh();
    polymesh.close(true, true);
    expect(polymesh.isMClosed).toBe(true);
    expect(polymesh.isNClosed).toBe(true);
    const result = [...polymesh.virtualEntities()];
    expect(result.length).toBe(9);
  });

  it("test polyface virtual entities", () => {
    const layout = new VirtualLayout();
    const polyface = cube().renderPolyface(layout) as unknown as Polyline;
    const result = [...polyface.virtualEntities()];

    expect(result.length).toBe(6);
    expect(result[0]!.dxftype()).toBe("3DFACE");
    // PORT: upstream builds a Python `set` of hashable Vec3; JS objects are not
    // value-hashable, so dedupe corner points by a rounded string key.
    const key = (v: Vec3) => `${v.x},${v.y},${v.z}`;
    const vertices = new Set<string>();
    for (const face of result) {
      for (const vertex of (face as unknown as Face3d).wcsVertices()) {
        vertices.add(key(vertex));
      }
    }
    expect(vertices.size).toBe(8);
    expect(vertices.has("-0.5,-0.5,-0.5")).toBe(true);
    expect(vertices.has("0.5,0.5,0.5")).toBe(true);
  });
});
