// Copyright (c) 2020 Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_220_lwpolyline_explode.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { LWPolyline } from "../../src/entities/lwpolyline.js";
import type { Vec3 } from "../../src/math/index.js";
import type { Arc } from "../../src/entities/arc.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

const POINTS: number[][] = [
  [0, 0],
  [1, 0, 1],
  [2, 0],
  [3, 0],
];

const doc = newDoc();
const msp = doc.modelspace();

function makeLwpolyline(): LWPolyline {
  const entity = LWPolyline.new({
    dxfattribs: { layer: "LAY", color: 1 },
  }) as unknown as LWPolyline;
  entity.setPoints(POINTS, "xyb");
  return entity;
}

function get(entity: DXFGraphic, name: string): unknown {
  return entity.dxf.get(name);
}

describe("test_220_lwpolyline_explode", () => {
  it("test virtual entities", () => {
    const lwpolyline = makeLwpolyline();
    const result = [...lwpolyline.virtualEntities()];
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
    const lwpolyline = makeLwpolyline();
    const result = new Set(
      [...lwpolyline.virtualEntities()].map((e) => e.sourceOfCopy),
    );
    expect(result.size).toBe(1);
    expect(result.has(lwpolyline as unknown as DXFGraphic)).toBe(true);
  });

  it("test virtual entities elevation", () => {
    const lwpolyline = makeLwpolyline().translate(1, 1, 1) as unknown as LWPolyline;
    expect(get(lwpolyline, "elevation")).toBe(1);
    const result = [...lwpolyline.virtualEntities()];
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

  it("test closed polyline", () => {
    const lwpolyline = LWPolyline.new() as unknown as LWPolyline;
    // Create a circle by LWPOLYLINE:
    lwpolyline.setPoints(
      [
        [0, 0, 1],
        [1, 0, 1],
      ],
      "xyb",
    );
    lwpolyline.close(true);

    const result = [...lwpolyline.virtualEntities()];
    expect(result.length).toBe(2);

    let e = result[0]!;
    expect(e.dxftype()).toBe("ARC");
    expect((get(e, "center") as Vec3).isclose([0.5, 0])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs((get(e, "start_angle") as number) - 180)).toBeLessThan(1e-12);
    expect(Math.abs(get(e, "end_angle") as number)).toBeLessThan(1e-12);

    e = result[1]!;
    expect(e.dxftype()).toBe("ARC");
    expect((get(e, "center") as Vec3).isclose([0.5, 0])).toBe(true);
    expect(get(e, "radius")).toBe(0.5);
    expect(Math.abs(get(e, "start_angle") as number)).toBeLessThan(1e-12);
    expect(Math.abs(Math.abs(get(e, "end_angle") as number) - 180)).toBeLessThan(1e-12);
  });

  it("test explode entities", () => {
    const lwpolyline = msp.addLwpolyline(POINTS, "xyb");
    expect(msp.length).toBe(1);
    const result = lwpolyline.explode();
    expect(lwpolyline.isAlive).toBe(false);
    expect(msp.length).toBe(3); // LINE, ARC, LINE
    expect(result.entities.length).toBe(3);
    expect(msp.at(-1)).toBe(result.entities[2]);
    expect(msp.at(-2)).toBe(result.entities[1]);
    expect(msp.at(-3)).toBe(result.entities[0]);
  });
});
