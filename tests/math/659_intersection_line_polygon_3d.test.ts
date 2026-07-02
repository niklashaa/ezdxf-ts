// Ported from ezdxf/tests/test_06_math/test_659_intersection_line_polygon_3d.py
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector";
import { intersectionLinePolygon3d } from "../../src/math/construct3d";

function polygon(): Vec3[] {
  return Vec3.list([
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ]);
}

describe("intersection_line_polygon_3d", () => {
  it("polygon with invalid normal", () => {
    const poly = Vec3.list([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    const ip = intersectionLinePolygon3d(new Vec3(0, 0, 0), new Vec3(0, 0, 5), poly);
    expect(ip).toBeNull();
  });

  it("intersection point inside", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(0, 0, 0),
      new Vec3(0, 0, 5),
      polygon(),
    );
    expect(ip!.isclose([0, 0, 1])).toBe(true);
  });

  it("intersection point at boundary line", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(1, 0, 0),
      new Vec3(1, 0, 5),
      polygon(),
      { boundary: true },
    );
    expect(ip!.isclose([1, 0, 1])).toBe(true);
  });

  it("ignore intersection point at boundary line", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(1, 0, 0),
      new Vec3(1, 0, 5),
      polygon(),
      { boundary: false },
    );
    expect(ip).toBeNull();
  });

  it("ignore coplanar start point as intersection point", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(0, 0, 1),
      new Vec3(0, 0, 5),
      polygon(),
      { coplanar: false },
    );
    expect(ip).toBeNull();
  });

  it("ignore coplanar end point as intersection point", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(0, 0, 0),
      new Vec3(0, 0, 1),
      polygon(),
      { coplanar: false },
    );
    expect(ip).toBeNull();
  });

  it("intersection point outside", () => {
    const poly = Vec3.list([
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ]);
    const ip = intersectionLinePolygon3d(new Vec3(2, 0, 0), new Vec3(2, 0, 5), poly);
    expect(ip).toBeNull();
  });

  it("ignore coplanar line", () => {
    const ip = intersectionLinePolygon3d(
      new Vec3(1, 0, 1),
      new Vec3(2, 0, 1),
      polygon(),
    );
    expect(ip).toBeNull();
  });
});
