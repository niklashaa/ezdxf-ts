import { Vec2, Vec3 } from "./vector.js";
import { BoundingBox } from "./bbox.js";
/** Point type stored in an R-tree; a tree should not mix `Vec2` and `Vec3`. */
type T = Vec2 | Vec3;
declare abstract class Node {
    bbox: BoundingBox;
    constructor(bbox: BoundingBox);
    abstract get length(): number;
    abstract [Symbol.iterator](): IterableIterator<T>;
    abstract contains(point: T): boolean;
    abstract _nearestNeighbor(target: T, nn?: T | null, nnDist?: number): [T, number];
    abstract pointsInSphere(center: T, radius: number): IterableIterator<T>;
    abstract pointsInBbox(bbox: BoundingBox): IterableIterator<T>;
    nearestNeighbor(target: T): [T, number];
}
declare class LeafNode extends Node {
    readonly points: readonly T[];
    constructor(points: readonly T[]);
    get length(): number;
    [Symbol.iterator](): IterableIterator<T>;
    contains(point: T): boolean;
    _nearestNeighbor(target: T, nn?: T | null, nnDist?: number): [T, number];
    pointsInSphere(center: T, radius: number): IterableIterator<T>;
    pointsInBbox(bbox: BoundingBox): IterableIterator<T>;
}
declare class InnerNode extends Node {
    readonly children: readonly Node[];
    constructor(children: readonly Node[]);
    get length(): number;
    [Symbol.iterator](): IterableIterator<T>;
    contains(point: T): boolean;
    _nearestNeighbor(target: T, nn?: T | null, nnDist?: number): [T, number];
    pointsInSphere(center: T, radius: number): IterableIterator<T>;
    pointsInBbox(bbox: BoundingBox): IterableIterator<T>;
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
export declare class RTree {
    private _root;
    constructor(points: Iterable<T>, maxNodeSize?: number);
    /** Internal root node — exposed for tests (`tree._root`). */
    get root(): Node;
    /** Returns the count of points in the search tree. */
    get length(): number;
    /** Yields all points in the search tree. */
    [Symbol.iterator](): IterableIterator<T>;
    /**
     * Returns `true` if `point` exists, the comparison is done by the `isclose`
     * method and not by identity.
     */
    contains(point: T): boolean;
    /**
     * Returns the closest point to the `target` point and the distance between
     * these points.
     */
    nearestNeighbor(target: T): [T, number];
    /**
     * Returns all points in the range of the given sphere including the points at
     * the boundary.
     */
    pointsInSphere(center: T, radius: number): IterableIterator<T>;
    /**
     * Returns all points in the range of the given bounding box including the
     * points at the boundary.
     */
    pointsInBbox(bbox: BoundingBox): IterableIterator<T>;
    /**
     * Returns the average size of the leaf bounding boxes. The size of a leaf
     * bounding box is the maximum size in all dimensions. Excludes outliers of
     * sizes beyond mean + standard deviation * spread. Returns 0.0 if less than
     * two points in tree.
     */
    avgLeafSize(spread?: number): number;
    /**
     * Returns the average radius of spherical envelopes of the leaf nodes.
     * Excludes outliers with radius beyond mean + standard deviation * spread.
     * Returns 0.0 if less than two points in tree.
     */
    avgSphericalEnvelopeRadius(spread?: number): number;
    /**
     * Returns the average of the nearest neighbor distances inside (!) leaf
     * nodes. Excludes outliers with a distance beyond the overall mean + standard
     * deviation * spread. Returns 0.0 if less than two points in tree.
     *
     * Warning: This is a brute force check with O(n!) for each leaf node, where n
     * is the point count of the leaf node.
     */
    avgNnDistance(spread?: number): number;
}
type SplitStrategy = (points: T[], maxSize: number) => Node[];
export declare function makeNode(points: T[], maxSize: number, splitStrategy: SplitStrategy): Node;
export declare function boxSplit(points: T[], maxSize: number): Node[];
export declare function isSphereIntersectingBbox(centroid: Vec3, radius: number, center: Vec3, size: Vec3): boolean;
export declare function findClosestChild(children: readonly Node[], point: T): Node;
export declare function growBox(box: BoundingBox, dist: number): BoundingBox;
export declare function averageExclusiveOutliers(values: number[], spread: number): number;
/** Yields all leaf nodes below the given node. */
export declare function collectLeafs(node: Node): IterableIterator<LeafNode>;
/**
 * Brute force calculation of nearest neighbor distances with a complexity of
 * O(n!).
 */
export declare function nearestNeighborDistances(points: readonly T[]): number[];
export { Node, LeafNode, InnerNode };
