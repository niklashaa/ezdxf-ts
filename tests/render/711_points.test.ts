// Ported from ezdxf/tests/test_07_render/test_711_points.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { virtualEntities } from "../../src/render/point.js";
import { Point } from "../../src/entities/point.js";
import { Shape2d, Vec3 } from "../../src/math/index.js";

function pnt(location: readonly number[] = [0, 0], angle = 0): Point {
  return Point.new({ dxfattribs: { angle, location } }) as Point;
}

describe("render point", () => {
  it("dimensionless point", () => {
    const loc = [2, 3];
    const p = pnt(loc);
    const result = virtualEntities(p, 1, 0);
    const line = result[0]!;
    expect(line.dxftype()).toBe("LINE");
    expect((line.dxf.get("start") as Vec3).isclose(loc)).toBe(true);
    expect((line.dxf.get("end") as Vec3).isclose(loc)).toBe(true);
  });

  it("none point", () => {
    const p = pnt();
    const result = virtualEntities(p, 1, 1);
    expect(result.length).toBe(0);
  });

  it("cross point", () => {
    const p = pnt();
    const [line1, line2] = virtualEntities(p, 1, 2);
    expect((line1!.dxf.get("start") as Vec3).isEqual([-1, 0])).toBe(true);
    expect((line1!.dxf.get("end") as Vec3).isEqual([+1, 0])).toBe(true);
    expect((line2!.dxf.get("start") as Vec3).isEqual([0, -1])).toBe(true);
    expect((line2!.dxf.get("end") as Vec3).isEqual([0, +1])).toBe(true);
  });

  it("x cross point", () => {
    const p = pnt();
    const [line1, line2] = virtualEntities(p, 1, 3);
    expect((line1!.dxf.get("start") as Vec3).isEqual([-1, -1])).toBe(true);
    expect((line1!.dxf.get("end") as Vec3).isEqual([+1, +1])).toBe(true);
    expect((line2!.dxf.get("start") as Vec3).isEqual([-1, +1])).toBe(true);
    expect((line2!.dxf.get("end") as Vec3).isEqual([+1, -1])).toBe(true);
  });

  it("tick point", () => {
    const p = pnt();
    const result = virtualEntities(p, 1, 4);
    const line1 = result[0]!;
    expect((line1.dxf.get("start") as Vec3).isEqual([0, 0])).toBe(true);
    expect((line1.dxf.get("end") as Vec3).isEqual([0, 0.5])).toBe(true);
  });

  it("square point", () => {
    const p = pnt();
    const [line1, line2, line3, line4] = virtualEntities(p, 1, 65);
    const lowerLeft = [-0.5, -0.5];
    expect((line1!.dxf.get("start") as Vec3).isEqual(lowerLeft)).toBe(true);
    const lowerRight = [0.5, -0.5];
    expect((line1!.dxf.get("end") as Vec3).isEqual(lowerRight)).toBe(true);
    expect((line2!.dxf.get("start") as Vec3).isEqual(lowerRight)).toBe(true);
    const upperRight = [0.5, 0.5];
    expect((line2!.dxf.get("end") as Vec3).isEqual(upperRight)).toBe(true);
    expect((line3!.dxf.get("start") as Vec3).isEqual(upperRight)).toBe(true);
    const upperLeft = [-0.5, 0.5];
    expect((line3!.dxf.get("end") as Vec3).isEqual(upperLeft)).toBe(true);
    expect((line4!.dxf.get("start") as Vec3).isEqual(upperLeft)).toBe(true);
    expect((line4!.dxf.get("end") as Vec3).isEqual(lowerLeft)).toBe(true);
  });

  it("circle point", () => {
    const p = pnt();
    const result = virtualEntities(p, 1, 33);
    const circle = result[0]!;
    expect((circle.dxf.get("center") as Vec3).isEqual([0, 0])).toBe(true);
    expect(circle.dxf.get("radius")).toBe(0.5);
  });

  it("rotated cross point", () => {
    const expected = new Shape2d([
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]);
    expected.rotate(-30); // count-clockwise rotation
    const [s1, e1, s2, e2] = expected.vertices;

    const p = pnt([0, 0], 30); // clockwise angle!!
    const [line1, line2] = virtualEntities(p, 1, 2);
    expect((line1!.dxf.get("start") as Vec3).isclose(s1!)).toBe(true);
    expect((line1!.dxf.get("end") as Vec3).isclose(e1!)).toBe(true);
    expect((line2!.dxf.get("start") as Vec3).isclose(s2!)).toBe(true);
    expect((line2!.dxf.get("end") as Vec3).isclose(e2!)).toBe(true);
  });
});
