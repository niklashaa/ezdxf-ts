// Ported from ezdxf/tests/test_06_math/test_654_rtree.py
//
// PORT: upstream's test_spherical_envelope imports `ezdxf.render.forms.cube`.
// The 8 centered cube vertices are inlined below (upstream `_cube0_vertices`).
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { BoundingBox } from "../../src/math/bbox.js";
import { sphericalEnvelope } from "../../src/math/construct3d.js";
import {
  RTree,
  boxSplit,
  collectLeafs,
  InnerNode,
} from "../../src/math/rtree.js";
import { expectApprox } from "../helpers.js";

// upstream ezdxf.render.forms._cube0_vertices (center=True)
const CUBE0_VERTICES: Vec3[] = [
  new Vec3(-0.5, -0.5, -0.5),
  new Vec3(+0.5, -0.5, -0.5),
  new Vec3(+0.5, +0.5, -0.5),
  new Vec3(-0.5, +0.5, -0.5),
  new Vec3(-0.5, -0.5, +0.5),
  new Vec3(+0.5, -0.5, +0.5),
  new Vec3(+0.5, +0.5, +0.5),
  new Vec3(-0.5, +0.5, +0.5),
];

it("test can not build empty tree", () => {
  expect(() => new RTree([])).toThrow();
});

describe("TestFirstLevel", () => {
  it("test from one point", () => {
    const tree = new RTree([new Vec3(1, 2, 3)]);
    expect(tree.length).toBe(1);
  });

  it("test contains point", () => {
    const point = new Vec3(1, 2, 3);
    const tree = new RTree([point]);
    expect(tree.contains(point)).toBe(true);
  });

  it("test iter tree", () => {
    const point = new Vec3(1, 2, 3);
    const tree = new RTree([point]);
    expect([...tree]).toEqual([point]);
  });

  it("test from two points", () => {
    const tree = new RTree([new Vec3(1, 2, 3), new Vec3(3, 2, 1)]);
    expect(tree.length).toBe(2);
  });

  it("test store duplicate points", () => {
    const p = new Vec3(1, 2, 3);
    const tree = new RTree([p, p]);
    expect(tree.length).toBe(2);
  });
});

describe("TestBiggerTree", () => {
  const points: Vec3[] = [];
  for (let x = 0; x < 100; x++) {
    points.push(new Vec3(x, 0, 0));
  }
  const tree = new RTree(points, 5);

  it("test setup is correct", () => {
    expect(tree.length).toBe(100);
  });

  it.each([new Vec3(0, 0, 0), new Vec3(1, 0, 0), new Vec3(99, 0, 0)])(
    "test known point is present %s",
    (point) => {
      expect(tree.contains(point)).toBe(true);
    },
  );

  it("test contains all random points", () => {
    const randomPoints: Vec3[] = [];
    for (let i = 0; i < 100; i++) {
      randomPoints.push(Vec3.random(50));
    }
    const t = new RTree(randomPoints, 5);
    for (const point of randomPoints) {
      expect(t.contains(point)).toBe(true);
    }
  });

  it.each([
    [new Vec3(0.1, 0, 0), new Vec3(0, 0, 0)],
    [new Vec3(1, 0.1, 0), new Vec3(1, 0, 0)],
    [new Vec3(99, 0, 0.1), new Vec3(99, 0, 0)],
  ])("test nearest neighbor %s", (n, point) => {
    const [result, distance] = tree.nearestNeighbor(n);
    expect(result.isclose(point)).toBe(true);
    expectApprox(distance, 0.1);
  });

  it("test find points in sphere", () => {
    const foundPoints = [...tree.pointsInSphere(new Vec3(50, 0, 0), 5)];
    expect(foundPoints.length).toBe(11);
    const expectedXCoords = new Set<number>();
    for (let x = 45; x < 56; x++) expectedXCoords.add(x);
    const xCoords = new Set(foundPoints.map((p) => Math.trunc(p.x)));
    expect(xCoords).toEqual(expectedXCoords);
  });

  it("test find points in bbox", () => {
    const bbox = new BoundingBox([
      [45, 0, 0],
      [55, 0, 0],
    ]);
    const foundPoints = [...tree.pointsInBbox(bbox)];
    expect(foundPoints.length).toBe(11);
    const expectedXCoords = new Set<number>();
    for (let x = 45; x < 56; x++) expectedXCoords.add(x);
    const xCoords = new Set(foundPoints.map((p) => Math.trunc(p.x)));
    expect(xCoords).toEqual(expectedXCoords);
  });

  it("test iter tree", () => {
    const foundPoints = [...tree];
    expect(foundPoints.length).toBe(100);
    expect(foundPoints.length).toBe(tree.length);
  });

  it("test avg spherical envelope radius", () => {
    expectApprox(tree.avgSphericalEnvelopeRadius(), 1.5);
  });

  it("test avg leaf size", () => {
    expectApprox(tree.avgLeafSize(), 3.0);
  });

  it("test avg nn distance", () => {
    expectApprox(tree.avgNnDistance(), 1.0);
  });
});

it("test Vec2 compatibility", () => {
  const points: Vec2[] = [];
  for (let x = 0; x < 100; x++) {
    points.push(new Vec2(x, 0));
  }
  const tree = new RTree(points, 5);
  const bbox = new BoundingBox([
    [45, 0, 0],
    [55, 0, 0],
  ]);
  const foundPoints = [...tree.pointsInBbox(bbox)];
  expect(foundPoints.length).toBe(11);
  const expectedXCoords = new Set<number>();
  for (let x = 45; x < 56; x++) expectedXCoords.add(x);
  const xCoords = new Set(foundPoints.map((p) => Math.trunc(p.x)));
  expect(xCoords).toEqual(expectedXCoords);
  expect(foundPoints.some((p) => p instanceof Vec2)).toBe(true);
});

it.each([boxSplit])("test split strategies", (strategy) => {
  const points: Vec3[] = [];
  for (let i = 0; i < 100; i++) {
    points.push(Vec3.random(100));
  }
  const nodes = strategy(points, 5);
  expect(nodes.length).toBe(5);
  for (const node of nodes) {
    expect(node.length).toBe(20);
    expect(node instanceof InnerNode).toBe(true);
    expect((node as InnerNode).children.length).toBe(5);
  }
});

it("test collect leafs", () => {
  const points: Vec3[] = [];
  for (let i = 0; i < 100; i++) {
    points.push(Vec3.random(100));
  }
  const tree = new RTree(points);
  let sum = 0;
  for (const leaf of collectLeafs(tree.root)) {
    sum += leaf.length;
  }
  expect(sum).toBe(100);
});

it("test average leaf size of random points", () => {
  const points: Vec3[] = [];
  for (let i = 0; i < 100; i++) {
    points.push(Vec3.random(100));
  }
  const tree = new RTree(points);
  expect(tree.avgLeafSize()).toBeGreaterThan(10.0);
});

it("test avg spherical envelope radius of random points", () => {
  const points: Vec3[] = [];
  for (let i = 0; i < 100; i++) {
    points.push(Vec3.random(100));
  }
  const tree = new RTree(points);
  expect(tree.avgSphericalEnvelopeRadius()).toBeGreaterThan(10.0);
});

it("test avg nn distance of random points", () => {
  const points: Vec3[] = [];
  for (let i = 0; i < 100; i++) {
    points.push(Vec3.random(100));
  }
  const tree = new RTree(points);
  expect(tree.avgNnDistance()).toBeGreaterThan(10.0);
});

it("test avg methods return 0 for too small trees", () => {
  const tree = new RTree([new Vec3()]);
  expect(tree.avgLeafSize()).toBe(0.0);
  expect(tree.avgSphericalEnvelopeRadius()).toBe(0.0);
  expect(tree.avgNnDistance()).toBe(0.0);
});

it("test spherical envelope", () => {
  const [center, radius] = sphericalEnvelope(CUBE0_VERTICES);
  expect(center.isclose([0, 0, 0])).toBe(true);
  expectApprox(radius, 0.8660254037844386);
});
