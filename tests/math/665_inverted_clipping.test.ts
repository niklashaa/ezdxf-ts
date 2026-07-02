// Ported from ezdxf/tests/test_06_math/test_665_inverted_clipping_polygon.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { BoundingBox2d } from "../../src/math/bbox.js";
import { isPointInPolygon2d } from "../../src/math/construct.js";
import {
  InvertedClippingPolygon2d as ICP,
  findClosestVertices,
  makeInvertedClippingPolygon,
} from "../../src/math/clipping.js";

// The InvertedClippingPolygon2d is based on the ConcaveClippingPolygon2d,
// so not all clipping tests are replicated here. See test_664.

describe("find_closest_vertices", () => {
  it.each([
    [[0, 0], [1, 1], [0, 0]],
    [[8, 1], [9, 2], [1, 1]],
    [[8, 8], [9, 9], [2, 2]],
    [[1, 8], [2, 9], [3, 3]],
  ] as [number[], number[], number[]][])(
    "extmin=%o extmax=%o -> %o",
    (extmin, extmax, expected) => {
      const outer = new BoundingBox2d([[0, 0], [10, 10]]).rectVertices();
      const inner = new BoundingBox2d([extmin, extmax]).rectVertices();
      expect(findClosestVertices([...inner], [...outer])).toEqual(expected);
    },
  );
});

// 9  7........6
// 8  ......3-2.
// 7  ......|.|.
// 6  ......0-1.
// 5  ..........
// 0  4........5
//    0123456789
it("make_inverted_clipping_polygon", () => {
  const outerBoundary = new BoundingBox2d([[0, 0], [9, 9]]);
  const innerPolygon = Vec2.list([[6, 6], [8, 6], [8, 8], [6, 8]]);
  const result = makeInvertedClippingPolygon(innerPolygon, outerBoundary);
  expect(result.length).toBe(11);
  // closest vertices are: 2<->6 where the inner polygon will be connected to
  // the outer boundary
  const expected: number[][] = [
    [8, 8], // 2: start inner path at closest vertex pair
    [6, 8], // 3: walk in counter clockwise order
    [6, 6], // 0
    [8, 6], // 1
    [8, 8], // 2: close inner path
    [9, 9], // 6: connect to outer boundary
    [9, 0], // 5: walk in clockwise order
    [0, 0], // 4
    [0, 9], // 7
    [9, 9], // 6: close outer boundary
    [8, 8], // 2: connect to inner polygon
  ];
  expected.forEach((point, num) => {
    expect(result[num]!.isEqual(new Vec2(point[0]!, point[1]!))).toBe(true);
  });
});

// The connection between inner polygon and outer bounds, is created
// automatically at setup! This creates a closed concave clipping shape.
const INNER_POLYGON = Vec2.list([[3, 3], [6, 3], [6, 6], [3, 6]]);

function invertedPolygon(): ICP {
  return new ICP(INNER_POLYGON, new BoundingBox2d([[1, 1], [8, 8]]));
}

const POINTS_INSIDE = Vec2.list([[2, 2], [7, 2], [7, 7], [2, 7]]);
const POINTS_OUTSIDE = Vec2.list([
  [0, 0], // a
  [4, 0], // b
  [9, 0], // c
  [9, 4], // d
  [9, 9], // e
  [4, 9], // f
  [0, 9], // g
  [0, 4], // h
  [4, 4], // i
]);

describe("is_inside", () => {
  it.each(POINTS_INSIDE)("point %o is inside polygon", (point) => {
    expect(invertedPolygon().isInside(point)).toBe(true);
  });

  it.each(POINTS_OUTSIDE)("point %o is outside polygon", (point) => {
    expect(invertedPolygon().isInside(point)).toBe(false);
  });
});

describe("TestLineClipping", () => {
  it("basic clipping", () => {
    // Does the inside/outside detection work for inverted polygons?
    const result = invertedPolygon().clipLine(new Vec2(0, 4), new Vec2(9, 4));
    expect(result.length).toBe(2);
    const [l1, l2] = result;
    expect(l1![0]!.isclose([1, 4])).toBe(true);
    expect(l1![1]!.isclose([3, 4])).toBe(true);
    expect(l2![0]!.isclose([6, 4])).toBe(true);
    expect(l2![1]!.isclose([8, 4])).toBe(true);
  });

  it("is point inside inverted polygon", () => {
    // PORT: access private _clippingPolygon through a cast, mirroring the
    // upstream test reaching into `inverted_polygon._clipping_polygon`.
    const polygon = (invertedPolygon() as unknown as { _clippingPolygon: Vec2[] })
      ._clippingPolygon;
    expect(isPointInPolygon2d(new Vec2(1.5, 2), polygon)).toBe(1);
    expect(isPointInPolygon2d(new Vec2(7.5, 2), polygon)).toBe(1);
  });

  it.each([
    [[0, 2], [9, 2], [1, 2], [8, 2]], // outside, outside
    [[1, 2], [8, 2], [1, 2], [8, 2]], // border, border
    [[1.5, 2], [7.5, 2], [1.5, 2], [7.5, 2]], // inside, inside
  ] as [number[], number[], number[], number[]][])(
    "connection line create intersection point (%o -> %o)",
    (s, e, xs, xe) => {
      // A line should be clipped at the diagonal connection line between 4<->0.
      // There are two clipping lines 4->0 and 4<-0. The zero-length segment
      // between the real segments should not be returned.
      const result = invertedPolygon().clipLine(
        new Vec2(s[0]!, s[1]!),
        new Vec2(e[0]!, e[1]!),
      );
      expect(result.length).toBe(2);
      const [l1, l2] = result;
      expect(l1![0]!.isclose(xs)).toBe(true);
      expect(l1![1]!.isclose([2, 2])).toBe(true);
      // zero-length segment (2, 2) -> (2, 2) is ignored or outside!
      expect(l2![0]!.isclose([2, 2])).toBe(true);
      expect(l2![1]!.isclose(xe)).toBe(true);
    },
  );

  it("line touches vertex at coincident edge", () => {
    const result = invertedPolygon().clipLine(new Vec2(2, 4), new Vec2(4, 2));
    expect(result.length).toBe(2);
    let [s, e] = result[0]!;
    expect(s.isclose([2, 4])).toBe(true);
    expect(e.isclose([3, 3])).toBe(true);
    [s, e] = result[1]!;
    expect(s.isclose([3, 3])).toBe(true);
    expect(e.isclose([4, 2])).toBe(true);
  });

  it("line touches vertex inside inside", () => {
    const result = invertedPolygon().clipLine(new Vec2(7, 4), new Vec2(5, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([7, 4])).toBe(true);
    expect(e.isclose([5, 2])).toBe(true);
  });

  it("colinear line", () => {
    const result = invertedPolygon().clipLine(new Vec2(0, 3), new Vec2(9, 3));
    expect(result.length).toBe(3);
    const [l1, l2, l3] = result;
    expect(l1![0]!.isclose([1, 3])).toBe(true);
    expect(l1![1]!.isclose([3, 3])).toBe(true);
    // zero-length segment (3, 3) -> (3, 3) is ignored or outside!
    expect(l2![0]!.isclose([3, 3])).toBe(true);
    expect(l2![1]!.isclose([6, 3])).toBe(true);
    expect(l3![0]!.isclose([6, 3])).toBe(true);
    expect(l3![1]!.isclose([8, 3])).toBe(true);
  });
});

describe("TestPolygonClipping", () => {
  it("polygon outside", () => {
    const result = invertedPolygon().clipPolygon(
      Vec2.list([[4, 4], [5, 4], [5, 5], [4, 5]]),
    );
    expect(result.length).toBe(0);
  });

  it("polygon clipping", () => {
    const result = invertedPolygon().clipPolygon(
      Vec2.list([[3, 0], [6, 0], [6, 2], [3, 2]]),
    );
    expect(result.length).toBe(1);
    const clippedPolygon = result[0]!;
    // The clipped polygon doesn't have to be closed, future implementation may
    // change and the results of the Greiner-Horman algorithm for "edge-cases"
    // are not consistent!
    expect([4, 5]).toContain(clippedPolygon.length);
    if (clippedPolygon.length === 5) {
      expect(clippedPolygon[0]!.isclose(clippedPolygon[clippedPolygon.length - 1]!)).toBe(true);
    }
    const bbox = new BoundingBox2d(clippedPolygon);
    expect(bbox.extmin.isclose([3, 1])).toBe(true); // lower-left clipped vertex
    expect(bbox.extmax.isclose([6, 2])).toBe(true); // vertex c
  });
});
