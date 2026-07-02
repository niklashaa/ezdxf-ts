// Hand-written tests, no upstream equivalent.
// Exercises ezdxf/src/ezdxf/math/triangulation.py port
// (src/math/triangulation.ts). The underlying mapbox earcut algorithm is
// covered by test 657; these tests verify the 2D/3D front-ends.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { mapboxEarcut2d, mapboxEarcut3d } from "../../src/math/triangulation.js";
import { expectVecApprox } from "../helpers.js";

function triangleArea2d(tris: readonly (readonly Vec2[])[]): number {
  let area = 0;
  for (const t of tris) {
    const [p0, p1, p2] = t as readonly [Vec2, Vec2, Vec2];
    area += Math.abs((p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y)) / 2;
  }
  return area;
}

function triangleArea3d(tris: readonly (readonly Vec3[])[]): number {
  let area = 0;
  for (const t of tris) {
    const [p0, p1, p2] = t as readonly [Vec3, Vec3, Vec3];
    area += p1.sub(p0).cross(p2.sub(p0)).magnitude / 2;
  }
  return area;
}

describe("mapboxEarcut2d", () => {
  it("triangulates a convex polygon into n-2 triangles covering its area", () => {
    const tris = mapboxEarcut2d([
      [0, 0],
      [5, 0],
      [5, 5],
      [0, 5],
    ]);
    expect(tris.length).toBe(2);
    expect(triangleArea2d(tris)).toBeCloseTo(25, 9);
  });

  it("returns an empty list for an empty exterior", () => {
    expect(mapboxEarcut2d([]).length).toBe(0);
  });

  it("cuts a hole out of the triangulated area", () => {
    const tris = mapboxEarcut2d(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      [
        [
          [3, 3],
          [7, 3],
          [7, 7],
          [3, 7],
        ],
      ],
    );
    // exterior area 100 minus hole area 16
    expect(triangleArea2d(tris)).toBeCloseTo(84, 9);
  });
});

describe("mapboxEarcut3d", () => {
  it("yields a single triangle unchanged for a 3-point polygon", () => {
    const tris = [
      ...mapboxEarcut3d([
        [0, 0, 1],
        [4, 0, 1],
        [4, 3, 1],
      ]),
    ];
    expect(tris.length).toBe(1);
    expectVecApprox(tris[0]![0]!, [0, 0, 1]);
    expectVecApprox(tris[0]![1]!, [4, 0, 1]);
    expectVecApprox(tris[0]![2]!, [4, 3, 1]);
  });

  it("triangulates a flat polygon in an elevated plane, preserving elevation", () => {
    const tris = [
      ...mapboxEarcut3d([
        [0, 0, 2],
        [4, 0, 2],
        [4, 4, 2],
        [0, 4, 2],
        [0, 0, 2], // duplicated closing vertex is dropped
      ]),
    ];
    expect(tris.length).toBe(2);
    expect(triangleArea3d(tris)).toBeCloseTo(16, 9);
    for (const t of tris) {
      for (const p of t) {
        expect(p.z).toBeCloseTo(2, 9);
      }
    }
  });

  it("returns nothing for fewer than three distinct vertices", () => {
    expect([...mapboxEarcut3d([])].length).toBe(0);
    expect(
      [
        ...mapboxEarcut3d([
          [0, 0, 0],
          [1, 1, 1],
        ]),
      ].length,
    ).toBe(0);
  });
});
