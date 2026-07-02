// Ported from ezdxf/tests/test_06_math/test_660_intersection_ray_polygon_3d.py
import { describe, it, expect } from "vitest";
import { Vec3, Z_AXIS } from "../../src/math/vector";
import { intersectionRayPolygon3d } from "../../src/math/construct3d";

function polygon(): Vec3[] {
  return Vec3.list([
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ]);
}

describe("intersection_ray_polygon_3d", () => {
  it("polygon with invalid normal", () => {
    const poly = Vec3.list([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    const ip = intersectionRayPolygon3d(new Vec3(0, 0, 0), Z_AXIS, poly);
    expect(ip).toBeNull();
  });

  it("intersection point inside", () => {
    const ip = intersectionRayPolygon3d(new Vec3(0, 0, 0), Z_AXIS, polygon());
    expect(ip!.isclose([0, 0, 1])).toBe(true);
  });

  it("intersection point at boundary line", () => {
    const ip = intersectionRayPolygon3d(new Vec3(1, 0, 0), Z_AXIS, polygon(), {
      boundary: true,
    });
    expect(ip!.isclose([1, 0, 1])).toBe(true);
  });

  it("ignore intersection point at boundary line", () => {
    const ip = intersectionRayPolygon3d(new Vec3(1, 0, 0), Z_AXIS, polygon(), {
      boundary: false,
    });
    expect(ip).toBeNull();
  });

  it("intersection point outside", () => {
    const poly = Vec3.list([
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ]);
    const ip = intersectionRayPolygon3d(new Vec3(2, 0, 0), Z_AXIS, poly);
    expect(ip).toBeNull();
  });

  it("ignore coplanar ray", () => {
    const ip = intersectionRayPolygon3d(
      new Vec3(1, 0, 1),
      new Vec3(1, 0, 0),
      polygon(),
    );
    expect(ip).toBeNull();
  });
});
