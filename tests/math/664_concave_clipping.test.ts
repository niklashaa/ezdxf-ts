// Ported from ezdxf/tests/test_06_math/test_664_concave_clipping_polygon.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { ConcaveClippingPolygon2d as CCP } from "../../src/math/clipping.js";

//   0123456
// 8 .......
// 7 .7---6.
// 6 .|...|.
// 5 .|.4-5.
// 4 .|.|...
// 3 .|.3-2.
// 2 .|...|.
// 1 .0---1.
// 0 .......
//   0123456
const SHAPE_C = Vec2.list([
  [1, 1],
  [5, 1],
  [5, 3],
  [3, 3],
  [3, 5],
  [5, 5],
  [5, 7],
  [1, 7],
]);

const POINTS_INSIDE = Vec2.list([
  [2, 2],
  [3, 2],
  [4, 2],
  [2, 3],
  [2, 4],
  [2, 5],
  [2, 6],
  [3, 6],
  [4, 6],
]);

const POINTS_OUTSIDE = Vec2.list([
  [0, 0], // 0
  [2, 0], // 1
  [4, 0], // 2
  [6, 0], // 3
  [0, 2], // 4
  [6, 2], // 5
  [0, 4], // 6
  [4, 4], // 7
  [6, 2], // 8
  [0, 6], // 9
  [6, 6], // a
  [0, 8], // b
  [2, 8], // c
  [4, 8], // d
  [6, 8], // e
]);

function polygonC(): CCP {
  return new CCP(SHAPE_C);
}

describe("is_inside", () => {
  it.each(POINTS_INSIDE)("point %o is inside polygon", (point) => {
    expect(polygonC().isInside(point)).toBe(true);
  });

  it.each(POINTS_OUTSIDE)("point %o is outside polygon", (point) => {
    expect(polygonC().isInside(point)).toBe(false);
  });
});

describe("TestLineClipping", () => {
  const c = polygonC();

  it("a and b outside no intersections v", () => {
    const result = c.clipLine(new Vec2(0, 0), new Vec2(0, 8));
    expect(result.length).toBe(0);
  });

  it("a and b outside no intersections h", () => {
    const result = c.clipLine(new Vec2(0, 0), new Vec2(6, 0));
    expect(result.length).toBe(0);
  });

  it("a and b inside no intersections h", () => {
    const result = c.clipLine(new Vec2(2, 2), new Vec2(4, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([2, 2])).toBe(true);
    expect(e.isclose([4, 2])).toBe(true);
  });

  it("a outside b inside 1 intersection v", () => {
    const result = c.clipLine(new Vec2(2, 0), new Vec2(2, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([2, 1])).toBe(true);
    expect(e.isclose([2, 2])).toBe(true);
  });

  it("a outside b inside 1 intersection h", () => {
    const result = c.clipLine(new Vec2(0, 2), new Vec2(2, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([1, 2])).toBe(true);
    expect(e.isclose([2, 2])).toBe(true);
  });

  it("a inside b outside 1 intersection v", () => {
    const result = c.clipLine(new Vec2(2, 2), new Vec2(2, 0));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([2, 2])).toBe(true);
    expect(e.isclose([2, 1])).toBe(true);
  });

  it("a inside b outside 1 intersection h", () => {
    const result = c.clipLine(new Vec2(2, 2), new Vec2(0, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([2, 2])).toBe(true);
    expect(e.isclose([1, 2])).toBe(true);
  });

  it("a outside b outside 2 intersections", () => {
    const result = c.clipLine(new Vec2(4, 0), new Vec2(4, 4));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([4, 1])).toBe(true);
    expect(e.isclose([4, 3])).toBe(true);
  });

  it("a outside b inside 3 intersections", () => {
    const result = c.clipLine(new Vec2(4, 0), new Vec2(4, 6));
    expect(result.length).toBe(2);
    const [s0, e0] = result[0]!;
    expect(s0.isclose([4, 1])).toBe(true);
    expect(e0.isclose([4, 3])).toBe(true);
    const [s1, e1] = result[1]!;
    expect(s1.isclose([4, 5])).toBe(true);
    expect(e1.isclose([4, 6])).toBe(true);
  });

  it("a inside b outside 3 intersections", () => {
    const result = c.clipLine(new Vec2(4, 2), new Vec2(4, 8));
    expect(result.length).toBe(2);
    const [s0, e0] = result[0]!;
    expect(s0.isclose([4, 2])).toBe(true);
    expect(e0.isclose([4, 3])).toBe(true);
    const [s1, e1] = result[1]!;
    expect(s1.isclose([4, 5])).toBe(true);
    expect(e1.isclose([4, 7])).toBe(true);
  });

  it("line intersection at vertex outside inside", () => {
    const result = c.clipLine(new Vec2(0, 0), new Vec2(2, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([1, 1])).toBe(true);
    expect(e.isclose([2, 2])).toBe(true);
  });

  it("line touches vertex outside outside", () => {
    const result = c.clipLine(new Vec2(0, 2), new Vec2(2, 0));
    expect(result.length).toBe(0);
  });

  it("line touches vertex inside inside", () => {
    const result = c.clipLine(new Vec2(2, 4), new Vec2(4, 2));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([2, 4])).toBe(true);
    expect(e.isclose([4, 2])).toBe(true);
  });

  it("line is colinear to outer edge", () => {
    const result = c.clipLine(new Vec2(0, 1), new Vec2(6, 1));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([1, 1])).toBe(true);
    expect(e.isclose([5, 1])).toBe(true);
  });

  it("line is colinear to inner edge", () => {
    const result = c.clipLine(new Vec2(0, 3), new Vec2(6, 3));
    expect(result.length).toBe(2);
    let [s, e] = result[0]!;
    expect(s.isclose([1, 3])).toBe(true);
    expect(e.isclose([3, 3])).toBe(true);
    [s, e] = result[1]!;
    expect(s.isclose([3, 3])).toBe(true);
    expect(e.isclose([5, 3])).toBe(true);
  });

  it("line is colinear to inner edge reverse", () => {
    const result = c.clipLine(new Vec2(6, 3), new Vec2(0, 3));
    expect(result.length).toBe(2);
    let [s, e] = result[0]!;
    expect(s.isclose([5, 3])).toBe(true);
    expect(e.isclose([3, 3])).toBe(true);
    [s, e] = result[1]!;
    expect(s.isclose([3, 3])).toBe(true);
    expect(e.isclose([1, 3])).toBe(true);
  });

  it("line is equal to edge", () => {
    const result = c.clipLine(new Vec2(1, 1), new Vec2(5, 1));
    expect(result.length).toBe(1);
    const [s, e] = result[0]!;
    expect(s.isclose([1, 1])).toBe(true);
    expect(e.isclose([5, 1])).toBe(true);
  });
});

//              11111
//    012345678901234
// 10 ...............
// 9  .7---6...3---2.
// 8  .|...|...|...|.
// 7  .|...|...|...|.
// 6  .|...|...|...|.
// 5  .|...5---4...|.
// 4  .|...........|.
// 3  .|...........|.
// 2  .|...........|.
// 1  .0-----------1.
// 0  ...............
const SHAPE_U = Vec2.list([
  [1, 1],
  [13, 1],
  [13, 9],
  [9, 9],
  [9, 5],
  [5, 5],
  [5, 9],
  [1, 9],
]);

function polygonU(): CCP {
  return new CCP(SHAPE_U);
}

describe("TestPolylineClipping", () => {
  const u = polygonU();

  it("polyline outside", () => {
    const result = u.clipPolyline(
      Vec2.list([[0, 0], [14, 0], [14, 10], [0, 10]]),
    );
    expect(result.length).toBe(0);
  });

  it("polyline inside no intersection", () => {
    const result = u.clipPolyline(
      Vec2.list([[2, 2], [12, 2], [12, 4], [2, 4]]),
    );
    expect(result.length).toBe(1);
    const polyline = result[0]!;
    expect(polyline.length).toBe(4);
    expect(polyline[0]!.isclose([2, 2])).toBe(true);
    expect(polyline[2]!.isclose([12, 4])).toBe(true);
  });

  it("polyline inside with intersection", () => {
    const result = u.clipPolyline(
      Vec2.list([[2, 2], [12, 2], [12, 6], [2, 6]]),
    );
    expect(result.length).toBe(2);
    const [p1, p2] = result;
    expect(p1![0]!.isclose([2, 2])).toBe(true);
    expect(p1![1]!.isclose([12, 2])).toBe(true);
    expect(p1![2]!.isclose([12, 6])).toBe(true);
    expect(p1![3]!.isclose([9, 6])).toBe(true);
    expect(p2![0]!.isclose([5, 6])).toBe(true);
    expect(p2![1]!.isclose([2, 6])).toBe(true);
  });

  it("polyline crossing border", () => {
    const result = u.clipPolyline(
      Vec2.list([[2, 0], [12, 0], [12, 6], [2, 6]]),
    );
    expect(result.length).toBe(2);
    const [p1, p2] = result;
    expect(p1![0]!.isclose([12, 1])).toBe(true);
    expect(p1![1]!.isclose([12, 6])).toBe(true);
    expect(p1![2]!.isclose([9, 6])).toBe(true);
    expect(p2![0]!.isclose([5, 6])).toBe(true);
    expect(p2![1]!.isclose([2, 6])).toBe(true);
  });

  it("polyline along the border 1", () => {
    const result = u.clipPolyline(
      Vec2.list([[1, 1], [13, 1], [13, 9], [1, 9]]),
    );
    expect(result.length).toBe(2);
    const [p1, p2] = result;
    expect(p1![0]!.isclose([1, 1])).toBe(true);
    expect(p1![1]!.isclose([13, 1])).toBe(true);
    expect(p1![2]!.isclose([13, 9])).toBe(true);
    expect(p1![3]!.isclose([9, 9])).toBe(true);
    expect(p2![0]!.isclose([5, 9])).toBe(true);
    expect(p2![1]!.isclose([1, 9])).toBe(true);
  });

  it("polyline along the border 2", () => {
    const result = u.clipPolyline(
      Vec2.list([[1, 1], [13, 1], [13, 5], [1, 5]]),
    );
    expect(result.length).toBe(1);
    const p1 = result[0]!;
    expect(p1[0]!.isclose([1, 1])).toBe(true);
    expect(p1[1]!.isclose([13, 1])).toBe(true);
    expect(p1[2]!.isclose([13, 5])).toBe(true);
    expect(p1[3]!.isclose([9, 5])).toBe(true);
    expect(p1[4]!.isclose([5, 5])).toBe(true);
    expect(p1[5]!.isclose([1, 5])).toBe(true);
  });
});

describe("TestPolygonClipping", () => {
  const u = polygonU();

  it.each([
    [[]],
    [[new Vec2()]],
    [[new Vec2(), new Vec2()]],
    [[new Vec2(), new Vec2(), new Vec2()]],
  ])("too few vertices #%#", (vertices) => {
    expect(u.clipPolygon(vertices).length).toBe(0);
  });

  it("polygon inside no intersection", () => {
    const result = u.clipPolygon(
      Vec2.list([[2, 2], [12, 2], [12, 4], [2, 4]]),
    );
    // returns the subject polygon [a, b, c, d]
    expect(result.length).toBe(1);
    const polygon = result[0]!;
    expect(polygon.length).toBe(4);
    expect(polygon[0]!.isclose([2, 2])).toBe(true);
    expect(polygon[2]!.isclose([12, 4])).toBe(true);
  });

  // PORT: upstream marks this @pytest.mark.xfail(reason="edge case not covered")
  it.fails("polygon outside no intersection", () => {
    const result = u.clipPolygon(
      Vec2.list([[0, 0], [14, 0], [14, 10], [0, 10]]),
    );
    // returns the clipping polygon [0, 1, 2, 3, 4, 5, 6, 7]
    expect(result.length).toBe(1);
    const polygon = result[0]!;
    expect(polygon.length).toBe(8);
    expect(polygon[0]!.isEqual(new Vec2(1, 1))).toBe(true);
    expect(polygon[7]!.isEqual(new Vec2(1, 9))).toBe(true);
  });

  it("polygon inside with intersection", () => {
    const result = u.clipPolygon(
      Vec2.list([[2, 2], [12, 2], [12, 7], [2, 7]]),
    );
    expect(result.length).toBe(1);
    const polygon = result[0]!;
    expect(polygon.length).toBe(9);
    // returns a closed polygon!
    expect(polygon[0]!.isclose(polygon[polygon.length - 1]!)).toBe(true);
  });

  it("polygon colinear edges", () => {
    const result = u.clipPolygon(
      Vec2.list([[1, 2], [12, 2], [12, 5], [1, 5]]),
    );
    // The Greiner-Hormann algorithm has issues with intersection points on
    // polygon edges.
    expect(result.length).toBe(1);
    const polygon = result[0]!;
    // intersection points (4) and (5) are missing!
    expect(polygon.length).toBe(4);
    // returns an open polygon!
    expect(polygon[0]!.isclose(polygon[polygon.length - 1]!)).toBe(false);
  });
});
