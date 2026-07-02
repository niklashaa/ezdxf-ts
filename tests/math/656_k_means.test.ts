// Ported from ezdxf/tests/test_06_math/test_656_k_means.py
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import {
  kMeans,
  averageClusterRadius,
  averageIntraClusterDistance,
} from "../../src/math/clustering.js";

const POINTS: Vec3[] = [];
for (let i = 0; i < 100; i++) {
  POINTS.push(Vec3.random(100));
}

it.each([4, 5, 6])("test cluster random points k=%i", (k) => {
  const clusters = kMeans(POINTS, k, 5);
  expect(clusters.length).toBe(k);
  expect(clusters.reduce((sum, c) => sum + c.length, 0)).toBe(100);
});

it("test measure average cluster radius", () => {
  const clusters = kMeans(POINTS, 5, 5);
  expect(averageClusterRadius(clusters)).toBeGreaterThan(10.0);
});

it("test measure average intra cluster distance", () => {
  const clusters = kMeans(POINTS, 5, 5);
  expect(averageIntraClusterDistance(clusters)).toBeGreaterThan(10.0);
});
