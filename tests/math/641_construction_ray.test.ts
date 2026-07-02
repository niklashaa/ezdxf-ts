// Ported from ezdxf/tests/test_06_math/test_641_construction_ray.py
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { ConstructionRay, ParallelRaysError } from "../../src/math/line.js";
import { isClose } from "../../src/python.js";

const HALF_PI = Math.PI / 2.0;

describe("ConstructionRay", () => {
  it("init with angle", () => {
    const point: [number, number] = [10, 10];
    let ray = new ConstructionRay(point, null, 0);
    const rayNormal = ray.orthogonal(point);
    expect(rayNormal.isVertical).toBe(true);
    ray = new ConstructionRay(point, null, -HALF_PI);
    expect(ray.isHorizontal).toBe(false);
    expect(ray.isVertical).toBe(true);
  });

  it("Ray2D get x y", () => {
    const ray1 = new ConstructionRay([10, 1], [20, 10]);
    const y = ray1.yof(15);
    expect(isClose(y, 5.5)).toBe(true);
    expect(isClose(ray1.xof(y), 15.0)).toBe(true);
  });

  it("ray2d intersect", () => {
    const ray1 = new ConstructionRay([10, 1], [20, 10]);
    const ray2 = new ConstructionRay([17, -7], [-10, 3]);

    const point = ray1.intersect(ray2);
    expect(point.isclose(new Vec3(5.7434, -2.8309), 1e-9, 1e-4)).toBe(true);
    expect(ray1.isParallel(ray2)).toBe(false);
  });

  it("ray2d parallel", () => {
    const ray1 = new ConstructionRay([17, -8], [-10, 2]);
    const ray2 = new ConstructionRay([-10, 3], [17, -7]);
    const ray3 = new ConstructionRay([-10, 4], [17, -6]);
    expect(ray2.isParallel(ray3)).toBe(true);
    expect(ray1.isParallel(ray3)).toBe(true);
    expect(() => ray2.intersect(ray3)).toThrow(ParallelRaysError);
  });

  it("ray2d intersect with vertical", () => {
    const ray1 = new ConstructionRay([10, 1], [10, -7]);
    const ray2 = new ConstructionRay([-10, 3], [17, -7]);
    const point = ray1.intersect(ray2);
    expect(point.x).toBe(10);
    expect(point.isclose(new Vec3(10.0, -4.4074), 1e-9, 1e-4)).toBe(true);
    expect(() => ray1.yof(1)).toThrow();
  });

  it("ray2d intersect with horizontal", () => {
    const ray1 = new ConstructionRay([-10, 10], [10, 10]);
    const ray2 = new ConstructionRay([-10, 20], [10, 0]);
    const point = ray1.intersect(ray2);
    expect(point.y).toBe(10);
    expect(point.isclose(new Vec3(0.0, 10.0), 1e-9, 1e-4)).toBe(true);
  });

  it("ray2d intersect with vertical and horizontal", () => {
    const ray1 = new ConstructionRay([-10, 10], [10, 10]);
    const ray2 = new ConstructionRay([5, 0], [5, 20]);
    const point = ray1.intersect(ray2);
    expect(point.y).toBe(10);
    expect(point.x).toBe(5);
    expect(point.isclose(new Vec3(5.0, 10.0), 1e-9, 1e-4)).toBe(true);
  });

  it("ray2d parallel vertical", () => {
    const ray1 = new ConstructionRay([10, 1], [10, -7]);
    const ray2 = new ConstructionRay([11, 0], null, HALF_PI);
    const ray3 = new ConstructionRay([12, -10], [12, 7]);
    const ray4 = new ConstructionRay([0, 0], [1, 1]);
    const ray5 = new ConstructionRay([0, 0], null, 0);
    expect(() => ray1.intersect(ray3)).toThrow(ParallelRaysError);
    expect(ray1.isParallel(ray3)).toBe(true);
    expect(ray1.isParallel(ray2)).toBe(true);
    expect(ray2.isParallel(ray2)).toBe(true);
    expect(ray1.isParallel(ray4)).toBe(false);
    expect(ray2.isParallel(ray4)).toBe(false);
    expect(ray3.isParallel(ray4)).toBe(false);
    expect(ray1.isParallel(ray5)).toBe(false);
    expect(ray2.isParallel(ray5)).toBe(false);
    expect(ray3.isParallel(ray5)).toBe(false);
    // vertical rays can't calc a y-value
    expect(() => ray1.yof(-1.0)).toThrow();
  });

  it("ray2d normal vertical", () => {
    const ray = new ConstructionRay([10, 1], [10, -7]); // vertical line
    const ortho = ray.orthogonal([3, 3]);
    const point = ray.intersect(ortho);
    expect(point.isclose(new Vec3(10, 3))).toBe(true);
  });

  it("ray2d normal", () => {
    const ray = new ConstructionRay([-10, 3], [17, -7]);
    const ortho = ray.orthogonal([3, 3]);
    const point = ray.intersect(ortho);
    expect(point.isclose(new Vec3(1.4318, -1.234), 1e-9, 1e-4)).toBe(true);
  });

  it("ray2d normal horizontal", () => {
    const ray = new ConstructionRay([10, 10], [20, 10]); // horizontal line
    const ortho = ray.orthogonal([3, 3]);
    const point = ray.intersect(ortho);
    expect(point.isclose(new Vec3(3, 10))).toBe(true);
  });

  it("ray2d angle", () => {
    let ray = new ConstructionRay([10, 10], null, HALF_PI);
    expect(ray.isVertical).toBe(true);
    ray = new ConstructionRay([10, 10], null, 0);
    expect(ray.isHorizontal).toBe(true);
    ray = new ConstructionRay([10, 10], null, Math.PI / 4);
    expect(isClose(ray.slope!, 1.0)).toBe(true);
  });

  it("bisectrix", () => {
    const ray1 = new ConstructionRay([10, 10], null, Math.PI / 3);
    const ray2 = new ConstructionRay([3, -5], null, Math.PI / 2);
    const ray3 = new ConstructionRay([1, 1], null, Math.PI / 3);
    const a = ray1.bisectrix(ray2);
    expect(isClose(a.angle, 1.309, 1e-9, 1e-4)).toBe(true);
    expect(isClose(a.yof(7), 12.80385, 1e-9, 1e-4)).toBe(true);
    expect(() => ray1.bisectrix(ray3)).toThrow(ParallelRaysError);
  });

  it("two close horizontal rays", () => {
    const p1: [number, number] = [39340.75302672016, 32489.73349764998];
    const p2: [number, number] = [39037.75302672119, 32489.73349764978];
    const p3: [number, number] = [38490.75302672015, 32489.73349764997];

    const ray1 = new ConstructionRay(p1, p2);
    const ray2 = new ConstructionRay(p2, p3);
    expect(ray1.isHorizontal).toBe(true);
    expect(ray2.isHorizontal).toBe(true);
    expect(ray1.isParallel(ray2)).toBe(true);
    expect(isClose(ray1.slope!, ray2.slope!)).toBe(false);
  });
});
