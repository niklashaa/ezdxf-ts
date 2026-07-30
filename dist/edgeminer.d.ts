import { Vec3, type UVec, RTree } from "./math/index.js";
export declare const GAP_TOL = 1e-9;
export declare const ABS_TOL = 1e-9;
export declare const TIMEOUT = 60;
/**
 * Raised when a search process times out.
 *
 * PORT: shadows the (non-existent) JS global by the same name, matching upstream
 * which shadows the Python builtin `TimeoutError`.
 */
export declare class TimeoutError extends Error {
    solutions: Sequence<Sequence<Edge>>;
    constructor(msg: string, solutions?: Sequence<Sequence<Edge>>);
}
export declare class Watchdog {
    timeout: number;
    startTime: number;
    constructor(timeout?: number);
    start(timeout: number): void;
    get hasTimedOut(): boolean;
}
/** Alias mirroring upstream `Sequence[...]`; a read-only ordered collection. */
type Sequence<T> = readonly T[];
/**
 * Represents an immutable edge.
 *
 * An edge can represent any linear curve (line, elliptical arc, spline, ...),
 * but it does not know this shape; only the start and end vertices are stored,
 * not the shape itself. Use only {@link makeEdge} to create new edges to get
 * unique ids!
 *
 * PORT: upstream is a `NamedTuple`; here a class with getter-only fields so
 * assignment (`edge.id = 0`) throws like Python's immutable tuple. Equality is
 * by `id` (see {@link isEqual}) — an edge is equal to its reversed copy.
 */
export declare class Edge {
    private readonly _id;
    private readonly _start;
    private readonly _end;
    private readonly _isReverse;
    private readonly _length;
    private readonly _payload;
    constructor(id: number, start: Vec3, end: Vec3, isReverse?: boolean, length?: number, payload?: unknown);
    /** unique id */
    get id(): number;
    /** start vertex */
    get start(): Vec3;
    /** end vertex */
    get end(): Vec3;
    /** flag to indicate that the edge is reversed compared to its initial state */
    get isReverse(): boolean;
    /** length of the edge, default is 1.0 */
    get length(): number;
    /** arbitrary data attached to the edge, default is `null` */
    get payload(): unknown;
    /** Returns `True` if the ids of the edges are equal (reversed copies match). */
    isEqual(other: unknown): boolean;
    toString(): string;
    /**
     * Returns a reversed copy. The reversed edge has the same {@link id} as the
     * source edge, because they represent the same edge.
     */
    reversed(): Edge;
}
export declare function makeIdGenerator(start?: number): () => number;
export declare const idGenerator: () => number;
/**
 * Creates a new {@link Edge} with a unique id.
 *
 * @param start start point
 * @param end end point
 * @param length default is the distance between start and end
 * @param payload arbitrary data attached to the edge
 */
export declare function makeEdge(start: UVec, end: UVec, length?: number, payload?: unknown): Edge;
/**
 * Returns `True` if two vertices are close to each other, for consistent
 * results.
 */
export declare function isclose(a: Vec3, b: Vec3, gapTol?: number): boolean;
/**
 * Set of edges keyed by {@link Edge.id}, reproducing Python `set[Edge]`
 * semantics where an edge and its reversed copy are the same element.
 * (internal helper — not present in upstream, which uses builtin `set`)
 */
export declare class EdgeSet implements Iterable<Edge> {
    private readonly map;
    constructor(edges?: Iterable<Edge>);
    get size(): number;
    add(edge: Edge): void;
    has(edge: Edge): boolean;
    discard(edge: Edge): void;
    update(edges: Iterable<Edge>): void;
    /** Removes and returns an arbitrary edge (first by insertion order). */
    pop(): Edge;
    difference(other: EdgeSet): EdgeSet;
    differenceUpdate(other: Iterable<Edge>): void;
    intersection(other: EdgeSet): EdgeSet;
    [Symbol.iterator](): IterableIterator<Edge>;
}
/**
 * A Counter of vertex degrees, mirroring `collections.Counter[int]`.
 * (internal helper) Missing keys read as 0.
 */
export declare class Counter {
    private readonly map;
    get(key: number): number;
    set(key: number, value: number): void;
    increment(key: number): void;
    keys(): IterableIterator<number>;
    entries(): IterableIterator<[number, number]>;
}
/**
 * The edge deposit stores all available edges for further searches.
 *
 * The edges and the search index are immutable after instantiation.
 * The {@link gapTol} attribute is mutable.
 */
export declare class Deposit {
    /** maximum vertex distance to consider two edges as connected (mutable) */
    gapTol: number;
    private readonly _edges;
    private readonly _searchIndex;
    constructor(edges: Sequence<Edge>, gapTol?: number);
    /** Sequence of edges stored in this deposit. */
    get edges(): Sequence<Edge>;
    /**
     * Returns a {@link Counter} for the degree of all vertices.
     *
     * A new counter will be created for every method call! The {@link gapTol}
     * attribute is mutable and different gap tolerances may yield different
     * results.
     */
    degreeCounter(): Counter;
    /** Returns the maximum degree of all vertices in this deposit. */
    get maxDegree(): number;
    /**
     * Returns the degree of the given vertex.
     *
     * - degree of 0: not in this deposit
     * - degree of 1: one edge is connected to this vertex
     * - degree of 2: two edges are connected to this vertex
     */
    degree(vertex: UVec): number;
    /** Returns the degree of the given vertices. */
    degrees(vertices: Iterable<UVec>): Sequence<number>;
    /**
     * Returns all unique vertices from this deposit.
     *
     * Ignores vertices that are close to another vertex (within the range of
     * gapTol). It is not determined which of the close vertices is returned.
     */
    uniqueVertices(): Set<Vec3>;
    /**
     * Returns all edges linked to `vertex` in range of `radius`.
     *
     * @param vertex 3D search location
     * @param radius search range, default radius is {@link gapTol}
     */
    edgesLinkedTo(vertex: UVec, radius?: number): Sequence<Edge>;
    /**
     * Return the nearest edge to the given vertex.
     *
     * The distance is measured to the connection line from start to end of the
     * edge. This is not correct for edges that represent arcs or splines.
     */
    findNearestEdge(vertex: UVec): Edge | null;
    /**
     * Returns the network of all edges that are directly and indirectly linked to
     * `edge`. A network has two or more edges, a solitary edge is not a network.
     */
    findNetwork(edge: Edge): EdgeSet;
    /**
     * Returns all separated networks in this deposit in ascending order of edge
     * count.
     */
    findAllNetworks(): Sequence<EdgeSet>;
    /**
     * Yields all edges that have at least one end point without connection to
     * other edges.
     */
    findLeafs(): IterableIterator<Edge>;
}
/**
 * Returns `True` if the edges have a forward connection.
 *
 * Forward connection: distance from `a.end` to `b.start` <= gapTol
 */
export declare function isForwardConnected(a: Edge, b: Edge, gapTol?: number): boolean;
/** Returns `True` if all edges in the sequence have a forward connection. */
export declare function isChain(edges: Sequence<Edge>, gapTol?: number): boolean;
/** Return `True` if the sequence of edges is a closed loop. */
export declare function isLoop(edges: Sequence<Edge>, gapTol?: number): boolean;
/** Internal fast loop check. */
export declare function isLoopFast(edges: Sequence<Edge>, gapTol?: number): boolean;
/** Returns the length of a sequence of edges. */
export declare function length(edges: Sequence<Edge>): number;
/**
 * Returns the shortest chain of connected edges.
 *
 * Note: This function does not verify if the input sequences are connected
 * edges!
 */
export declare function shortestChain(chains: Iterable<Sequence<Edge>>): Sequence<Edge>;
/**
 * Returns the longest chain of connected edges.
 *
 * Note: This function does not verify if the input sequences are connected
 * edges!
 */
export declare function longestChain(chains: Iterable<Sequence<Edge>>): Sequence<Edge>;
/**
 * Returns the reversed chain.
 *
 * The sequence order of the edges will be reversed as well as the start- and
 * end points of the edges.
 */
export declare function reverseChain(chain: Sequence<Edge>): Edge[];
/**
 * Returns a simple chain beginning at the first edge.
 *
 * The search stops at the first edge without a forward connection from the
 * previous edge. Edges will be reversed if required to create connection.
 *
 * @throws TypeError invalid data in sequence `edges`
 */
export declare function findSequentialChain(edges: Sequence<Edge>, gapTol?: number): Sequence<Edge>;
/**
 * Yields all simple chains from sequence `edges`.
 *
 * The search progresses strictly in order of the input sequence. The search
 * starts a new chain at every edge without a forward connection from the
 * previous edge. Edges will be reversed if required to create connection.
 * Each chain has one or more edges.
 *
 * @throws TypeError invalid data in sequence `edges`
 */
export declare function findAllSequentialChains(edges: Sequence<Edge>, gapTol?: number): IterableIterator<Sequence<Edge>>;
/**
 * Returns the first closed loop in `deposit`.
 *
 * Returns only simple loops, where all vertices have a degree of 2 (only two
 * adjacent edges).
 *
 * Note: This is a recursive backtracking algorithm with time complexity of
 * O(n!).
 *
 * @throws TimeoutError search process has timed out
 */
export declare function findLoop(deposit: Deposit, timeout?: number): Sequence<Edge>;
/**
 * Returns all closed loops from `deposit`.
 *
 * Returns only simple loops, where all vertices have a degree of 2 (only two
 * adjacent edges). The result does not include reversed solutions.
 *
 * Note: This is a recursive backtracking algorithm with time complexity of
 * O(n!).
 *
 * @throws TimeoutError search process has timed out
 */
export declare function findAllLoops(deposit: Deposit, timeout?: number): Sequence<Sequence<Edge>>;
/**
 * Filter duplicate chains and yields only unique chains.
 *
 * Yields the first chain for chains which have the same set of edges. The order
 * of the edges is not important.
 */
export declare function uniqueChains(chains: Sequence<Sequence<Edge>>): IterableIterator<Sequence<Edge>>;
export declare function typeCheck(edges: Sequence<Edge>): Sequence<Edge>;
/**
 * Find closed loops in a {@link Deposit} by a recursive backtracking algorithm.
 *
 * Finds only simple loops, where all vertices have only two adjacent edges.
 * (internal class)
 */
export declare class LoopFinder {
    private readonly _deposit;
    private readonly _timeout;
    private readonly _solutions;
    constructor(deposit: Deposit, timeout?: number);
    get gapTol(): number;
    [Symbol.iterator](): IterableIterator<Sequence<Edge>>;
    get size(): number;
    /**
     * Returns the first loop found beginning with the given start edge or an
     * arbitrary edge if `start` is null.
     */
    findAnyLoop(start?: Edge | null): Sequence<Edge>;
    /**
     * Searches for all loops that begin at the given start edge and contain only
     * vertices of degree 2. These are not all possible loops in the edge deposit!
     *
     * @throws TimeoutError search process has timed out, intermediate results are
     *   attached to `TimeoutError.solutions`
     */
    search(start: Edge, stopAtFirstLoop?: boolean): void;
    addSolution(loop: Sequence<Edge>): void;
}
/**
 * Returns a normalized key: rotated to begin with the smallest edge id.
 */
export declare function loopKey(edges: Sequence<Edge>, reverse?: boolean): number[];
/**
 * Returns all simple chains from `deposit`.
 *
 * Each chain starts and ends at a leaf (degree of 1) or a junction (degree
 * greater 2). All vertices between the start- and end vertex have a degree of 2.
 * The result doesn't include reversed solutions.
 */
export declare function findAllSimpleChains(deposit: Deposit): Sequence<Sequence<Edge>>;
/**
 * Returns a simple chain containing `start` edge.
 *
 * A simple chain starts and ends at a leaf or a junction. All connected edges
 * have vertices of degree 2, except the first and last vertex.
 */
export declare function findSimpleChain(deposit: Deposit, start: Edge): Sequence<Edge>;
/** Returns `True` if `edge` is a wrapper for linked edges. */
export declare function isWrappedChain(edge: Edge): boolean;
/**
 * Wraps a sequence of linked edges (simple chain) into a single edge.
 *
 * Two or more linked edges required. Closed loops cannot be wrapped into a
 * single edge.
 *
 * @throws Error less than two edges; not a chain; chain is a closed loop
 */
export declare function wrapSimpleChain(chain: Sequence<Edge>, gapTol?: number): Edge;
/** Unwraps a simple chain which is wrapped into a single edge. */
export declare function unwrapSimpleChain(edge: Edge): Sequence<Edge>;
/** Internal class to wrap a sequence of linked edges. */
export declare class EdgeWrapper {
    readonly edges: Sequence<Edge>;
    constructor(edges: Sequence<Edge>);
}
/**
 * Yields all edges from any nested structure of edges as a flat stream of
 * edges.
 */
export declare function flatten(edges: Edge | Iterable<Edge>): IterableIterator<Edge>;
/** Returns a normalized key. */
export declare function chainKey(edges: Sequence<Edge>, reverse?: boolean): number[];
/**
 * Returns all open chains from `deposit`.
 *
 * Returns only simple chains ending on both sides with a leaf. A leaf is a
 * vertex of degree 1 without further connections. All vertices have a degree of
 * 2 except for the leafs at the start and end. The result does not include
 * reversed solutions or closed loops.
 *
 * Note: This is a recursive backtracking algorithm with time complexity of
 * O(n!).
 *
 * @throws TimeoutError search process has timed out
 */
export declare function findAllOpenChains(deposit: Deposit, timeout?: number): Sequence<Sequence<Edge>>;
export declare class OpenChainFinder {
    deposit: Deposit;
    solutionKeys: Set<string>;
    solutions: Sequence<Edge>[];
    watchdog: Watchdog;
    constructor(deposit: Deposit, timeout?: number);
    search(edge: Edge): void;
    forwardSearch(edge: Edge): Edge[][];
    reverseSearch(forwardChains: Edge[][]): void;
    addSolution(solution: Sequence<Edge>): void;
}
/**
 * Returns a function that checks if a given sequence of edges has at least
 * `count` vertices.
 */
export declare function countChecker(count: number): (edges: Sequence<Edge>) => boolean;
/** Returns a function that checks if two input edges are congruent. */
export declare function lineChecker(absTol?: number): (a: Edge, b: Edge) => boolean;
/**
 * Returns all edges from deposit that are not coincident to any other edge in
 * the deposit. Coincident edges are detected by the given `eqFn` function.
 */
export declare function filterCoincidentEdges(deposit: Deposit, eqFn?: (a: Edge, b: Edge) => boolean): Sequence<Edge>;
/**
 * Returns all vertices from an {@link RTree} and filters vertices that are
 * closer than radius `gapTol` to another vertex.
 *
 * Vertices that are close to another vertex are filtered out, so none of the
 * returned vertices has another vertex within the range of `gapTol`. It is not
 * determined which of the close vertices is returned.
 *
 * PORT: Python `set[Vec3]` dedups by exact coordinate equality; reproduced here
 * via an exact-coordinate keyed set. RTree cannot be empty.
 */
export declare function filterCloseVertices(rt: RTree, gapTol: number): Set<Vec3>;
/**
 * Returns a list of `edges` sorted in counter-clockwise order in relation to
 * the `base` edge.
 *
 * The `base` edge represents zero radians. All edges have to be connected to
 * end-vertex of the `base` edge. This is a pure 2D algorithm and ignores all
 * z-axis values.
 *
 * @throws Error edge is not connected to center
 */
export declare function sortEdgesToBase(edges: Iterable<Edge>, base: Edge, gapTol?: number): Edge[];
/**
 * Returns the first loop found including the given `start` edge.
 *
 * Returns an empty sequence if no loop was found.
 *
 * @param clockwise search orientation, counter-clockwise when `false`
 */
export declare function findLoopByEdge(deposit: Deposit, start: Edge, clockwise?: boolean): Sequence<Edge>;
/**
 * Returns all edges from the iterable `base` that do not exist in the iterable
 * `edges` e.g. remove solutions from the search space.
 */
export declare function subtractEdges(base: Iterable<Edge>, edges: Iterable<Edge>): Edge[];
export {};
