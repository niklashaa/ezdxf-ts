// Ported from ezdxf/tests/test_06_math/test_644_construction_circle.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import type { UVec } from "../../src/math/vector.js";
import { ConstructionRay, ConstructionLine } from "../../src/math/line.js";
import { ConstructionCircle } from "../../src/math/circle.js";
import { isClose } from "../../src/python.js";

const HALF_PI = Math.PI / 2.0;

describe("ConstructionCircle", () => {
  it("init circle", () => {
    const circle = new ConstructionCircle([0.0, 0.0], 5);
    let point = circle.pointAt(HALF_PI);
    expect(isClose(point.x, 0.0, 1e-9, 1e-4)).toBe(true);
    expect(isClose(point.y, 5.0, 1e-9, 1e-4)).toBe(true);
    point = circle.pointAt(HALF_PI / 2);
    expect(isClose(point.x, 3.5355, 1e-9, 1e-4)).toBe(true);
    expect(isClose(point.y, 3.5355, 1e-9, 1e-4)).toBe(true);
  });

  it("within", () => {
    const circle = new ConstructionCircle([0.0, 0.0], 5);
    const p1: [number, number] = [3.0, 2.0];
    const p2: [number, number] = [4.0, 5.0];
    expect(circle.inside(p1)).toBe(true);
    expect(circle.inside(p2)).toBe(false);
  });

  it("tangent", () => {
    const circle = new ConstructionCircle([0.0, 0.0], 5.0);
    let tangent = circle.tangent(HALF_PI / 2);
    expect(isClose(tangent.slope!, -1, 1e-9, 1e-4)).toBe(true);
    tangent = circle.tangent(-HALF_PI / 2);
    expect(isClose(tangent.slope!, 1, 1e-9, 1e-4)).toBe(true);
    tangent = circle.tangent(0);
    expect(tangent.isVertical).toBe(true);
    tangent = circle.tangent(HALF_PI);
    expect(tangent.isHorizontal).toBe(true);
  });

  it("intersect ray pass", () => {
    const circle = new ConstructionCircle([10.0, 10.0], 3);
    const ray1Hor = new ConstructionRay([10.0, 15.0], null, 0);
    const ray2Hor = new ConstructionRay([10.0, 5.0], null, 0);
    const ray1Vert = new ConstructionRay([5.0, 10.0], null, HALF_PI);
    const ray2Vert = new ConstructionRay([15.0, 10.0], null, -HALF_PI);
    const ray3 = new ConstructionRay([13.24, 14.95], null, 0.3992);
    expect(circle.intersectRay(ray1Hor).length).toBe(0);
    expect(circle.intersectRay(ray2Hor).length).toBe(0);
    expect(circle.intersectRay(ray1Vert).length).toBe(0);
    expect(circle.intersectRay(ray2Vert).length).toBe(0);
    expect(circle.intersectRay(ray3).length).toBe(0);
  });

  it("intersect ray touch", () => {
    const circle = new ConstructionCircle([10.0, 10.0], 3);
    const testTouch = (
      x: number,
      y: number,
      angle: number,
      absTol = 1e-6,
    ): boolean => {
      const ray = new ConstructionRay([x, y], null, angle);
      const points = circle.intersectRay(ray, absTol);
      if (points.length !== 1) {
        return false;
      }
      const point = points[0]!;
      if (!isClose(point.x, x, 1e-9, absTol)) {
        return false;
      }
      if (!isClose(point.y, y, 1e-9, absTol)) {
        return false;
      }
      return true;
    };

    expect(testTouch(10.0, 13.0, 0)).toBe(true);
    expect(testTouch(10.0, 7.0, 0)).toBe(true);
    expect(testTouch(7.0, 10.0, HALF_PI)).toBe(true);
    expect(testTouch(13.0, 10.0, -HALF_PI)).toBe(true);
    expect(testTouch(8.8341, 12.7642, 0.3991568, 1e-4)).toBe(true);
  });

  describe("circle intersect ray", () => {
    const makeCircle = (): ConstructionCircle =>
      new ConstructionCircle([10.0, 10.0], 3);

    it("vertical ray", () => {
      const circle = makeCircle();
      const rayVert = new ConstructionRay([8.5, 10.0], null, HALF_PI);
      const crossPoints = circle.intersectRay(rayVert);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.y > p2!.y) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([8.5, 7.4019], 1e-9, 1e-4)).toBe(true);
      expect(p2!.isclose([8.5, 12.5981], 1e-9, 1e-4)).toBe(true);
    });

    it("horizontal ray", () => {
      const circle = makeCircle();
      const rayHor = new ConstructionRay([10, 8.5], null, 0.0);
      const crossPoints = circle.intersectRay(rayHor);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.x > p2!.x) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([7.4019, 8.5], 1e-9, 1e-4)).toBe(true);
      expect(p2!.isclose([12.5981, 8.5], 1e-9, 1e-4)).toBe(true);
    });

    it("diagonal ray", () => {
      const circle = makeCircle();
      const raySlope = new ConstructionRay([5, 5], [16, 12]);
      const crossPoints = circle.intersectRay(raySlope);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.x > p2!.x) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([8.6484, 7.3217], 1e-9, 1e-4)).toBe(true);
      expect(p2!.isclose([12.9986, 10.09], 1e-9, 1e-4)).toBe(true);
    });

    it("diagonal ray through mid point", () => {
      const circle = makeCircle();
      const raySlope = new ConstructionRay([10, 10], null, HALF_PI / 2);
      const crossPoints = circle.intersectRay(raySlope);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.x > p2!.x) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([7.8787, 7.8787], 1e-9, 1e-4)).toBe(true);
      expect(p2!.isclose([12.1213, 12.1213], 1e-9, 1e-4)).toBe(true);
    });

    it("horizontal ray through mid point", () => {
      const circle = makeCircle();
      const rayHor = new ConstructionRay([10, 10], null, 0);
      const crossPoints = circle.intersectRay(rayHor);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.x > p2!.x) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([7, 10], 1e-9, 1e-5)).toBe(true);
      expect(p2!.isclose([13, 10], 1e-9, 1e-5)).toBe(true);
    });

    it("vertical ray through mid point", () => {
      const circle = makeCircle();
      const rayVert = new ConstructionRay([10, 10], null, HALF_PI);
      const crossPoints = circle.intersectRay(rayVert);
      expect(crossPoints.length).toBe(2);
      let [p1, p2] = crossPoints;
      if (p1!.y > p2!.y) {
        [p1, p2] = [p2, p1];
      }
      expect(p1!.isclose([10, 7], 1e-9, 1e-5)).toBe(true);
      expect(p2!.isclose([10, 13], 1e-9, 1e-5)).toBe(true);
    });
  });

  it("circles do not intersect", () => {
    const M1: [number, number] = [30, 30];
    const M2: [number, number] = [40, 40];
    const M3: [number, number] = [30.3, 30.3];
    const circle1 = new ConstructionCircle(M1, 5);
    const circle2 = new ConstructionCircle(M1, 3);
    const circle3 = new ConstructionCircle(M2, 3);
    const circle4 = new ConstructionCircle(M3, 3);

    expect(circle1.intersectCircle(circle2).length).toBe(0);
    expect(circle2.intersectCircle(circle3).length).toBe(0);
    expect(circle1.intersectCircle(circle4).length).toBe(0);
  });

  it.each([
    [[26.5, 20.0], [25.0, 20.0]],
    [[20.0, 26.5], [20.0, 25.0]],
    [[13.5, 20.0], [15.0, 20.0]],
    [[20.0, 13.5], [20.0, 15.0]],
    [[23.5, 20.0], [25.0, 20.0]],
    [[20.0, 23.5], [20.0, 25.0]],
    [[16.5, 20.0], [15.0, 20.0]],
    [[20.0, 16.5], [20.0, 15.0]],
  ])("two circles touching at one point %j", (center, point) => {
    const circle1 = new ConstructionCircle([20, 20], 5);
    const circle2 = new ConstructionCircle(center as UVec, 1.5);
    const points = circle1.intersectCircle(circle2);
    expect(points.length).toBe(1);
    expect(points[0]!.isclose(point as UVec, 1e-9, 1e-9)).toBe(true);
  });

  it("intersect circle intersect", () => {
    const circle1 = new ConstructionCircle([40, 20], 5);
    const checkIntersection = (
      m: UVec,
      p1In: UVec,
      p2In: UVec,
      absTol = 1e-4,
    ): boolean => {
      const p1 = new Vec2(p1In);
      const p2 = new Vec2(p2In);
      const circle2 = new ConstructionCircle(m, 1.5);
      const points = circle1.intersectCircle(circle2, absTol);
      expect(points.length).toBe(2);
      const [a, b] = points;
      const result1 =
        a!.isclose(p1, 1e-9, absTol) && b!.isclose(p2, 1e-9, absTol);
      const result2 =
        a!.isclose(p2, 1e-9, absTol) && b!.isclose(p1, 1e-9, absTol);
      return result1 || result2;
    };

    expect(
      checkIntersection([46.0, 20.0], [44.8958, 21.0153], [44.8958, 18.9847]),
    ).toBe(true);
    expect(
      checkIntersection([44.0, 20.0], [44.8438, 21.2402], [44.8438, 18.7598]),
    ).toBe(true);
    expect(
      checkIntersection([40.0, 26.0], [38.9847, 24.8958], [41.0153, 24.8958]),
    ).toBe(true);
    expect(
      checkIntersection([40.0, 24.0], [38.7598, 24.8438], [41.2402, 24.8438]),
    ).toBe(true);
    expect(
      checkIntersection([34.0, 20.0], [35.1042, 18.9847], [35.1042, 21.0153]),
    ).toBe(true);
    expect(
      checkIntersection([40.0, 14.0], [38.9847, 15.1042], [41.0153, 15.1042]),
    ).toBe(true);
    expect(
      checkIntersection([40.0, 14.0], [38.9847, 15.1042], [41.0153, 15.1042]),
    ).toBe(true);
    expect(
      checkIntersection(
        [36.8824, 17.4939],
        [35.4478, 17.9319],
        [37.0018, 15.9987],
      ),
    ).toBe(true);
    expect(
      checkIntersection(
        [35.3236, 16.2408],
        [35.5481, 17.7239],
        [36.8203, 16.1413],
      ),
    ).toBe(true);
  });

  it.each([
    [[1, 0], [-1, 0]], // right of inner circle
    [[-1, 0], [1, 0]], // left of inner circle
    [[0, 1], [0, -1]], // above of inner circle
    [[0, -1], [0, 1]], // below of inner circle
  ])(
    "inner circle touches outer circle issue 982 %j",
    (center, expected) => {
      const innerCircle = new ConstructionCircle([0, 0], 1);
      const outerCircle = new ConstructionCircle(center as UVec, 2);
      const pnt = innerCircle.intersectCircle(outerCircle)[0]!;
      expect(pnt.isclose(expected as UVec)).toBe(true);
    },
  );

  it("vertices", () => {
    const circle = new ConstructionCircle([0, 0], 1.0);
    const vertices = [
      ...circle.vertices([0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]),
    ];
    expect(vertices[0]!.isclose([1, 0])).toBe(true);
    expect(vertices[1]!.isclose([0, 1])).toBe(true);
    expect(vertices[2]!.isclose([-1, 0])).toBe(true);
    expect(vertices[3]!.isclose([0, -1])).toBe(true);
  });

  it("flattening", () => {
    const circle = new ConstructionCircle([0, 0], 1.0);
    const vertices = [...circle.flattening(0.01)];
    expect(vertices.length).toBe(24);
    expect(vertices[0]!.isclose(vertices[vertices.length - 1]!)).toBe(true);
  });

  it("create 3P", () => {
    const p1: [number, number] = [3.0, 3.0];
    const p2: [number, number] = [5.0, 7.0];
    const p3: [number, number] = [12.0, 5.0];
    const circle = ConstructionCircle.from3p(p1, p2, p3);
    expect(isClose(circle.center.x, 7.6875, 1e-9, 1e-4)).toBe(true);
    expect(isClose(circle.center.y, 3.15625, 1e-9, 1e-4)).toBe(true);
    expect(isClose(circle.radius, 4.6901, 1e-9, 1e-4)).toBe(true);
  });

  it.each([
    [[0.5, 2.0], [1.5, 2.0]],
    [[0.5, -2.0], [1.5, -2.0]],
    [[2.0, -2.0], [2.0, 2.0]],
    [[-2.0, -2.0], [-2.0, 2.0]],
  ])("intersect line in no point %j", (start, end) => {
    const circle = new ConstructionCircle([0, 0], 1.0);
    expect(
      circle.intersectLine(new ConstructionLine(start as UVec, end as UVec))
        .length,
    ).toBe(0);
  });

  it.each([
    [[0.5, 0.5], [1.5, 1.5]],
    [[-0.5, -0.5], [-1.5, -1.5]],
    [[0.0, 1.0], [0.5, 1.0]], // touches the circle at one point
  ])("intersect line in one point %j", (start, end) => {
    const circle = new ConstructionCircle([0, 0], 1.0);
    expect(
      circle.intersectLine(new ConstructionLine(start as UVec, end as UVec))
        .length,
    ).toBe(1);
  });

  it.each([
    [[0.0, -2.0], [0.0, 2.0]],
    [[0.5, -2.0], [0.5, 2.0]],
    [[-2.0, 0.0], [2.0, 0.0]],
    [[-2.0, 0.5], [2.0, 0.5]],
    [[-2.0, -2.0], [2.0, 2.0]],
  ])("intersect line in two points %j", (start, end) => {
    const circle = new ConstructionCircle([0, 0], 1.0);
    expect(
      circle.intersectLine(new ConstructionLine(start as UVec, end as UVec))
        .length,
    ).toBe(2);
  });
});
