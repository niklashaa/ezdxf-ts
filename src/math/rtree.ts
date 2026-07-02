// Copyright (c) 2022-2026, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/rtree.py — immutable spatial search tree based
// on the SsTree implementation of "Advanced Algorithms and Data Structures".
// Ported per CONVENTIONS.md — behavior matched exactly.
//
// - SsTree JavaScript source code:
//   (c) 2019, Marcello La Rocca, released under the GNU Affero General Public
//   License v3.0
//   https://github.com/mlarocca/AlgorithmsAndDataStructuresInAction/tree/master/JavaScript/src/ss_tree
// - Research paper of Antonin Guttman:
//   http://www-db.deis.unibo.it/courses/SI-LS/papers/Gut84.pdf
import { Vec2, Vec3 } from "./vector.js";
import { BoundingBox } from "./bbox.js";
import { sphericalEnvelope } from "./construct3d.js";

const INF = Infinity;

/** Point type stored in an R-tree; a tree should not mix `Vec2` and `Vec3`. */
type T = Vec2 | Vec3;

/**
 * Lexicographic comparison mirroring Python tuple/`Vec.__lt__` ordering used
 * when Python `min((distance, point) ...)` breaks ties on the point.
 */
function vecLt(a: T, b: T): boolean {
  const av = Array.from(a);
  const bv = Array.from(b);
  const n = Math.min(av.length, bv.length);
  for (let i = 0; i < n; i++) {
    if (av[i]! !== bv[i]!) {
      return av[i]! < bv[i]!;
    }
  }
  return false;
}

abstract class Node {
  bbox: BoundingBox;

  constructor(bbox: BoundingBox) {
    this.bbox = bbox;
  }

  abstract get length(): number;

  abstract [Symbol.iterator](): IterableIterator<T>;

  abstract contains(point: T): boolean;

  abstract _nearestNeighbor(
    target: T,
    nn?: T | null,
    nnDist?: number,
  ): [T, number];

  abstract pointsInSphere(center: T, radius: number): IterableIterator<T>;

  abstract pointsInBbox(bbox: BoundingBox): IterableIterator<T>;

  nearestNeighbor(target: T): [T, number] {
    return this._nearestNeighbor(target);
  }
}

class LeafNode extends Node {
  readonly points: readonly T[];

  constructor(points: readonly T[]) {
    super(new BoundingBox(points));
    this.points = points.slice();
  }

  get length(): number {
    return this.points.length;
  }

  *[Symbol.iterator](): IterableIterator<T> {
    yield* this.points;
  }

  contains(point: T): boolean {
    return this.points.some((p) => point.isclose(p));
  }

  _nearestNeighbor(
    target: T,
    nn: T | null = null,
    nnDist: number = INF,
  ): [T, number] {
    // min((target.distance(p), p) for p in self.points)
    let bestDist = INF;
    let bestPoint: T | null = null;
    for (const p of this.points) {
      const d = target.distance(p);
      if (
        bestPoint === null ||
        d < bestDist ||
        (d === bestDist && vecLt(p, bestPoint))
      ) {
        bestDist = d;
        bestPoint = p;
      }
    }
    const distance = bestDist;
    const point = bestPoint as T;
    if (distance < nnDist) {
      nn = point;
      nnDist = distance;
    }
    return [nn as T, nnDist];
  }

  *pointsInSphere(center: T, radius: number): IterableIterator<T> {
    for (const p of this.points) {
      if (center.distance(p) <= radius) {
        yield p;
      }
    }
  }

  *pointsInBbox(bbox: BoundingBox): IterableIterator<T> {
    for (const p of this.points) {
      if (bbox.inside(p)) {
        yield p;
      }
    }
  }
}

class InnerNode extends Node {
  readonly children: readonly Node[];

  constructor(children: readonly Node[]) {
    super(new BoundingBox());
    this.children = children.slice();
    for (const child of this.children) {
      // build union of all child bounding boxes
      this.bbox.extend([child.bbox.extmin, child.bbox.extmax]);
    }
  }

  get length(): number {
    let sum = 0;
    for (const c of this.children) {
      sum += c.length;
    }
    return sum;
  }

  *[Symbol.iterator](): IterableIterator<T> {
    for (const child of this.children) {
      yield* child;
    }
  }

  contains(point: T): boolean {
    for (const child of this.children) {
      if (child.bbox.inside(point) && child.contains(point)) {
        return true;
      }
    }
    return false;
  }

  _nearestNeighbor(
    target: T,
    nn: T | null = null,
    nnDist: number = INF,
  ): [T, number] {
    const closestChild = findClosestChild(this.children, target);
    [nn, nnDist] = closestChild._nearestNeighbor(target, nn, nnDist);
    for (const child of this.children) {
      if (child === closestChild) {
        continue;
      }
      // is target inside the child bounding box + nn_dist in all directions
      if (growBox(child.bbox, nnDist).inside(target)) {
        const [point, distance] = child._nearestNeighbor(target, nn, nnDist);
        if (distance < nnDist) {
          nn = point;
          nnDist = distance;
        }
      }
    }
    return [nn as T, nnDist];
  }

  *pointsInSphere(center: T, radius: number): IterableIterator<T> {
    for (const child of this.children) {
      if (
        isSphereIntersectingBbox(
          new Vec3(center),
          radius,
          child.bbox.center,
          child.bbox.size,
        )
      ) {
        yield* child.pointsInSphere(center, radius);
      }
    }
  }

  *pointsInBbox(bbox: BoundingBox): IterableIterator<T> {
    for (const child of this.children) {
      if (bbox.hasOverlap(child.bbox)) {
        yield* child.pointsInBbox(bbox);
      }
    }
  }
}

/**
 * Immutable spatial search tree loosely based on R-trees.
 *
 * The search tree is buildup once at initialization and immutable afterwards,
 * because rebuilding the tree after inserting or deleting nodes is very costly
 * and makes the implementation very complex.
 *
 * This class uses internally only 3D bounding boxes, but also supports `Vec2`
 * as well as `Vec3` objects as input data, but point types should not be mixed
 * in a search tree.
 *
 * The point objects keep their type and identity and the returned points of
 * queries can be compared by identity to the input points.
 *
 * The implementation requires a maximum node size of at least 2 and does not
 * support empty trees!
 *
 * @throws Error - max. node size too small or no data given
 */
export class RTree {
  private _root: Node;

  constructor(points: Iterable<T>, maxNodeSize = 5) {
    if (maxNodeSize < 2) {
      throw new Error("max node size must be > 1");
    }
    const _points = [...points];
    if (_points.length === 0) {
      throw new Error("no points given");
    }
    this._root = makeNode(_points, maxNodeSize, boxSplit);
  }

  /** Internal root node — exposed for tests (`tree._root`). */
  get root(): Node {
    return this._root;
  }

  /** Returns the count of points in the search tree. */
  get length(): number {
    return this._root.length;
  }

  /** Yields all points in the search tree. */
  *[Symbol.iterator](): IterableIterator<T> {
    yield* this._root;
  }

  /**
   * Returns `true` if `point` exists, the comparison is done by the `isclose`
   * method and not by identity.
   */
  contains(point: T): boolean {
    return this._root.contains(point);
  }

  /**
   * Returns the closest point to the `target` point and the distance between
   * these points.
   */
  nearestNeighbor(target: T): [T, number] {
    return this._root.nearestNeighbor(target);
  }

  /**
   * Returns all points in the range of the given sphere including the points at
   * the boundary.
   */
  pointsInSphere(center: T, radius: number): IterableIterator<T> {
    return this._root.pointsInSphere(center, radius);
  }

  /**
   * Returns all points in the range of the given bounding box including the
   * points at the boundary.
   */
  pointsInBbox(bbox: BoundingBox): IterableIterator<T> {
    return this._root.pointsInBbox(bbox);
  }

  /**
   * Returns the average size of the leaf bounding boxes. The size of a leaf
   * bounding box is the maximum size in all dimensions. Excludes outliers of
   * sizes beyond mean + standard deviation * spread. Returns 0.0 if less than
   * two points in tree.
   */
  avgLeafSize(spread = 1.0): number {
    const sizes: number[] = [];
    for (const leaf of collectLeafs(this._root)) {
      sizes.push(Math.max(...leaf.bbox.size.xyz));
    }
    return averageExclusiveOutliers(sizes, spread);
  }

  /**
   * Returns the average radius of spherical envelopes of the leaf nodes.
   * Excludes outliers with radius beyond mean + standard deviation * spread.
   * Returns 0.0 if less than two points in tree.
   */
  avgSphericalEnvelopeRadius(spread = 1.0): number {
    const radii: number[] = [];
    for (const leaf of collectLeafs(this._root)) {
      radii.push(sphericalEnvelope(leaf.points)[1]);
    }
    return averageExclusiveOutliers(radii, spread);
  }

  /**
   * Returns the average of the nearest neighbor distances inside (!) leaf
   * nodes. Excludes outliers with a distance beyond the overall mean + standard
   * deviation * spread. Returns 0.0 if less than two points in tree.
   *
   * Warning: This is a brute force check with O(n!) for each leaf node, where n
   * is the point count of the leaf node.
   */
  avgNnDistance(spread = 1.0): number {
    const distances: number[] = [];
    for (const leaf of collectLeafs(this._root)) {
      distances.push(...nearestNeighborDistances(leaf.points));
    }
    return averageExclusiveOutliers(distances, spread);
  }
}

type SplitStrategy = (points: T[], maxSize: number) => Node[];

export function makeNode(
  points: T[],
  maxSize: number,
  splitStrategy: SplitStrategy,
): Node {
  if (points.length > maxSize) {
    return new InnerNode(splitStrategy(points, maxSize));
  } else {
    return new LeafNode(points);
  }
}

export function boxSplit(points: T[], maxSize: number): Node[] {
  const n = points.length;
  const size = new BoundingBox(points).size.xyz;
  const dim = size.indexOf(Math.max(...size));
  points.sort((a, b) => a.at(dim) - b.at(dim));
  const k = Math.ceil(n / maxSize);
  const nodes: Node[] = [];
  for (let i = 0; i < n; i += k) {
    nodes.push(makeNode(points.slice(i, i + k), maxSize, boxSplit));
  }
  return nodes;
}

export function isSphereIntersectingBbox(
  centroid: Vec3,
  radius: number,
  center: Vec3,
  size: Vec3,
): boolean {
  const distance = centroid.sub(center);
  const intersectionDistance = size.mul(0.5).add(new Vec3(radius, radius, radius));
  // non-intersection is more often likely:
  if (Math.abs(distance.x) > intersectionDistance.x) return false;
  if (Math.abs(distance.y) > intersectionDistance.y) return false;
  if (Math.abs(distance.z) > intersectionDistance.z) return false;
  return true;
}

export function findClosestChild(children: readonly Node[], point: T): Node {
  if (children.length === 0) {
    throw new Error("assertion failed: no children");
  }
  let best = children[0]!;
  let bestDist = point.distance(best.bbox.center);
  for (let i = 1; i < children.length; i++) {
    const d = point.distance(children[i]!.bbox.center);
    if (d < bestDist) {
      bestDist = d;
      best = children[i]!;
    }
  }
  return best;
}

export function growBox(box: BoundingBox, dist: number): BoundingBox {
  const bbox = box.copy() as BoundingBox;
  bbox.grow(dist);
  return bbox;
}

export function averageExclusiveOutliers(
  values: number[],
  spread: number,
): number {
  if (values.length < 2) {
    return 0.0;
  }
  const stdev = sampleStdev(values);
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const maxValue = mean + stdev * spread;
  const filtered = values.filter((value) => value <= maxValue);
  if (filtered.length) {
    return filtered.reduce((a, b) => a + b, 0) / filtered.length;
  }
  return 0.0;
}

/** Sample standard deviation (n-1 divisor), mirroring `statistics.stdev`. */
function sampleStdev(values: number[]): number {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  let sumSq = 0;
  for (const v of values) {
    const d = v - mean;
    sumSq += d * d;
  }
  return Math.sqrt(sumSq / (n - 1));
}

/** Yields all leaf nodes below the given node. */
export function* collectLeafs(node: Node): IterableIterator<LeafNode> {
  if (node instanceof LeafNode) {
    yield node;
  } else if (node instanceof InnerNode) {
    for (const child of node.children) {
      yield* collectLeafs(child);
    }
  }
}

/**
 * Brute force calculation of nearest neighbor distances with a complexity of
 * O(n!).
 */
export function nearestNeighborDistances(points: readonly T[]): number[] {
  const result: number[] = [];
  for (let index = 0; index < points.length - 1; index++) {
    const point = points[index]!;
    let best = INF;
    for (let j = index + 1; j < points.length; j++) {
      const d = point.distance(points[j]!);
      if (d < best) {
        best = d;
      }
    }
    result.push(best);
  }
  return result;
}

// Re-export node classes for tests that reference `rtree.InnerNode` etc.
export { Node, LeafNode, InnerNode };
