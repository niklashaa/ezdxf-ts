// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/src/ezdxf/edgeminer.py — a module for detecting linked edges.
// The complementary module `edgesmith` can create entities from the output of
// this module. See CONVENTIONS.md.
//
// PORT NOTES
// - Python `Edge` is a `NamedTuple` with `__eq__`/`__hash__` keyed by `id`
//   (an edge equals its reversed copy). JS `Set`/`Map` use reference identity,
//   so all upstream `set(...)`/`frozenset(...)` operations over edges are
//   reproduced through the id-keyed `EdgeSet` helper below.
// - `time.perf_counter()` → `perfCounter()` (seconds); library runtime code may
//   use the wall clock (Workflow scripts, which ban Date.now, do not run this).

import {
  Vec2,
  Vec3,
  type UVec,
  distancePointLine3d,
  RTree,
  ZeroDivisionError,
} from "./math/index.js";

// __all__ (see upstream): Deposit, Edge, TimeoutError, find_all_loops,
// find_all_open_chains, find_all_sequential_chains, find_all_simple_chains,
// find_loop, find_loop_by_edge, find_sequential_chain, flatten, is_chain,
// is_loop, length, longest_chain, reverse_chain, shortest_chain,
// subtract_edges, unique_chains

export const GAP_TOL = 1e-9;
export const ABS_TOL = 1e-9;
export const TIMEOUT = 60.0; // in seconds

/** Monotonic clock in seconds, mirroring `time.perf_counter()`. */
function perfCounter(): number {
  return (
    (typeof performance !== "undefined" ? performance.now() : Date.now()) / 1000
  );
}

/**
 * Raised when a search process times out.
 *
 * PORT: shadows the (non-existent) JS global by the same name, matching upstream
 * which shadows the Python builtin `TimeoutError`.
 */
export class TimeoutError extends Error {
  solutions: Sequence<Sequence<Edge>>;

  constructor(msg: string, solutions: Sequence<Sequence<Edge>> = []) {
    super(msg);
    this.name = "TimeoutError";
    this.solutions = solutions;
  }
}

export class Watchdog {
  timeout: number;
  startTime: number;

  constructor(timeout = TIMEOUT) {
    this.timeout = timeout;
    this.startTime = perfCounter();
  }

  start(timeout: number): void {
    this.timeout = timeout;
    this.startTime = perfCounter();
  }

  get hasTimedOut(): boolean {
    return perfCounter() - this.startTime > this.timeout;
  }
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
export class Edge {
  private readonly _id: number;
  private readonly _start: Vec3;
  private readonly _end: Vec3;
  private readonly _isReverse: boolean;
  private readonly _length: number;
  private readonly _payload: unknown;

  constructor(
    id: number,
    start: Vec3,
    end: Vec3,
    isReverse = false,
    length = 1.0,
    payload: unknown = null,
  ) {
    this._id = id;
    this._start = start;
    this._end = end;
    this._isReverse = isReverse;
    this._length = length;
    this._payload = payload;
  }

  /** unique id */
  get id(): number {
    return this._id;
  }

  /** start vertex */
  get start(): Vec3 {
    return this._start;
  }

  /** end vertex */
  get end(): Vec3 {
    return this._end;
  }

  /** flag to indicate that the edge is reversed compared to its initial state */
  get isReverse(): boolean {
    return this._isReverse;
  }

  /** length of the edge, default is 1.0 */
  get length(): number {
    return this._length;
  }

  /** arbitrary data attached to the edge, default is `null` */
  get payload(): unknown {
    return this._payload;
  }

  /** Returns `True` if the ids of the edges are equal (reversed copies match). */
  isEqual(other: unknown): boolean {
    return other instanceof Edge && this._id === other._id;
  }

  toString(): string {
    const payload = this._payload;
    let content: string;
    if (payload === null || payload === undefined) {
      content = String(this._id);
    } else if (payload instanceof EdgeWrapper) {
      content = "[" + payload.edges.map((e) => e.toString()).join(",") + "]";
    } else {
      content = String(payload);
    }
    return `Edge(${content})`;
  }

  /**
   * Returns a reversed copy. The reversed edge has the same {@link id} as the
   * source edge, because they represent the same edge.
   */
  reversed(): Edge {
    return new Edge(
      this._id, // edge and its reversed edge must have the same id!
      this._end,
      this._start,
      !this._isReverse,
      this._length,
      this._payload,
    );
  }
}

export function makeIdGenerator(start = 0): () => number {
  let nextEdgeId = start;
  return function nextId(): number {
    nextEdgeId += 1;
    return nextEdgeId;
  };
}

export const idGenerator = makeIdGenerator();

/**
 * Creates a new {@link Edge} with a unique id.
 *
 * @param start start point
 * @param end end point
 * @param length default is the distance between start and end
 * @param payload arbitrary data attached to the edge
 */
export function makeEdge(
  start: UVec,
  end: UVec,
  length = -1.0,
  payload: unknown = null,
): Edge {
  const s = new Vec3(start);
  const e = new Vec3(end);
  if (length < 0.0) {
    length = s.distance(e);
  }
  return new Edge(idGenerator(), s, e, false, length, payload);
}

/**
 * Returns `True` if two vertices are close to each other, for consistent
 * results.
 */
export function isclose(a: Vec3, b: Vec3, gapTol = GAP_TOL): boolean {
  return a.distance(b) <= gapTol;
}

/**
 * Set of edges keyed by {@link Edge.id}, reproducing Python `set[Edge]`
 * semantics where an edge and its reversed copy are the same element.
 * (internal helper — not present in upstream, which uses builtin `set`)
 */
export class EdgeSet implements Iterable<Edge> {
  private readonly map = new Map<number, Edge>();

  constructor(edges?: Iterable<Edge>) {
    if (edges) {
      for (const e of edges) this.map.set(e.id, e);
    }
  }

  get size(): number {
    return this.map.size;
  }

  add(edge: Edge): void {
    this.map.set(edge.id, edge);
  }

  has(edge: Edge): boolean {
    return this.map.has(edge.id);
  }

  discard(edge: Edge): void {
    this.map.delete(edge.id);
  }

  update(edges: Iterable<Edge>): void {
    for (const e of edges) this.map.set(e.id, e);
  }

  /** Removes and returns an arbitrary edge (first by insertion order). */
  pop(): Edge {
    const first = this.map.keys().next();
    if (first.done) {
      throw new Error("pop from an empty set");
    }
    const edge = this.map.get(first.value)!;
    this.map.delete(first.value);
    return edge;
  }

  difference(other: EdgeSet): EdgeSet {
    const result = new EdgeSet();
    for (const [id, edge] of this.map) {
      if (!other.map.has(id)) result.map.set(id, edge);
    }
    return result;
  }

  differenceUpdate(other: Iterable<Edge>): void {
    for (const e of other) this.map.delete(e.id);
  }

  intersection(other: EdgeSet): EdgeSet {
    const result = new EdgeSet();
    for (const [id, edge] of this.map) {
      if (other.map.has(id)) result.map.set(id, edge);
    }
    return result;
  }

  [Symbol.iterator](): IterableIterator<Edge> {
    return this.map.values();
  }
}

/**
 * A Counter of vertex degrees, mirroring `collections.Counter[int]`.
 * (internal helper) Missing keys read as 0.
 */
export class Counter {
  private readonly map = new Map<number, number>();

  get(key: number): number {
    return this.map.get(key) ?? 0;
  }

  set(key: number, value: number): void {
    this.map.set(key, value);
  }

  increment(key: number): void {
    this.map.set(key, this.get(key) + 1);
  }

  keys(): IterableIterator<number> {
    return this.map.keys();
  }

  entries(): IterableIterator<[number, number]> {
    return this.map.entries();
  }
}

/**
 * The edge deposit stores all available edges for further searches.
 *
 * The edges and the search index are immutable after instantiation.
 * The {@link gapTol} attribute is mutable.
 */
export class Deposit {
  /** maximum vertex distance to consider two edges as connected (mutable) */
  gapTol: number;
  private readonly _edges: Sequence<Edge>;
  private readonly _searchIndex: _SpatialSearchIndex;

  constructor(edges: Sequence<Edge>, gapTol = GAP_TOL) {
    this.gapTol = gapTol;
    this._edges = typeCheck(edges);
    this._searchIndex = new _SpatialSearchIndex(this._edges);
  }

  /** Sequence of edges stored in this deposit. */
  get edges(): Sequence<Edge> {
    return this._edges;
  }

  /**
   * Returns a {@link Counter} for the degree of all vertices.
   *
   * A new counter will be created for every method call! The {@link gapTol}
   * attribute is mutable and different gap tolerances may yield different
   * results.
   */
  degreeCounter(): Counter {
    // no caching: result depends on gapTol, which is mutable
    const counter = new Counter();
    for (const edge of this.edges) {
      counter.increment(
        this._searchIndex.verticesInSphere(edge.start, this.gapTol).length,
      );
      counter.increment(
        this._searchIndex.verticesInSphere(edge.end, this.gapTol).length,
      );
    }
    // remove duplicate counts: Counter({k: v // k for k, v in counter.items()})
    const result = new Counter();
    for (const [k, v] of counter.entries()) {
      result.set(k, Math.floor(v / k));
    }
    return result;
  }

  /** Returns the maximum degree of all vertices in this deposit. */
  get maxDegree(): number {
    return Math.max(...this.degreeCounter().keys());
  }

  /**
   * Returns the degree of the given vertex.
   *
   * - degree of 0: not in this deposit
   * - degree of 1: one edge is connected to this vertex
   * - degree of 2: two edges are connected to this vertex
   */
  degree(vertex: UVec): number {
    return this._searchIndex.verticesInSphere(new Vec3(vertex), this.gapTol)
      .length;
  }

  /** Returns the degree of the given vertices. */
  degrees(vertices: Iterable<UVec>): Sequence<number> {
    return Vec3.list(vertices).map(
      (vertex) => this._searchIndex.verticesInSphere(vertex, this.gapTol).length,
    );
  }

  /**
   * Returns all unique vertices from this deposit.
   *
   * Ignores vertices that are close to another vertex (within the range of
   * gapTol). It is not determined which of the close vertices is returned.
   */
  uniqueVertices(): Set<Vec3> {
    return filterCloseVertices(this._searchIndex.rtree, this.gapTol);
  }

  /**
   * Returns all edges linked to `vertex` in range of `radius`.
   *
   * @param vertex 3D search location
   * @param radius search range, default radius is {@link gapTol}
   */
  edgesLinkedTo(vertex: UVec, radius = -1): Sequence<Edge> {
    if (radius < 0) {
      radius = this.gapTol;
    }
    const vertices = this._searchIndex.verticesInSphere(new Vec3(vertex), radius);
    return vertices.map((v) => v.edge);
  }

  /**
   * Return the nearest edge to the given vertex.
   *
   * The distance is measured to the connection line from start to end of the
   * edge. This is not correct for edges that represent arcs or splines.
   */
  findNearestEdge(vertex: UVec): Edge | null {
    const v = new Vec3(vertex);
    const distance = (edge: Edge): number => {
      try {
        return distancePointLine3d(v, edge.start, edge.end);
      } catch (e) {
        if (e instanceof ZeroDivisionError) {
          return edge.start.distance(v);
        }
        throw e;
      }
    };

    const si = this._searchIndex;
    const nearestVertex = si.nearestVertex(v);
    const edges = this.edgesLinkedTo(nearestVertex);
    if (edges.length) {
      return minBy(edges, distance);
    }
    return null;
  }

  /**
   * Returns the network of all edges that are directly and indirectly linked to
   * `edge`. A network has two or more edges, a solitary edge is not a network.
   */
  findNetwork(edge: Edge): EdgeSet {
    const network = new EdgeSet([edge]);
    const todo: Edge[] = [edge];

    const process = (vertex: Vec3): void => {
      const linkedEdges = new EdgeSet(this.edgesLinkedTo(vertex)).difference(
        network,
      );
      if (linkedEdges.size) {
        network.update(linkedEdges);
        todo.push(...linkedEdges);
      }
    };

    while (todo.length) {
      const current = todo.pop()!;
      process(current.start);
      process(current.end);
    }
    if (network.size > 1) {
      // a network requires two or more edges
      return network;
    }
    return new EdgeSet();
  }

  /**
   * Returns all separated networks in this deposit in ascending order of edge
   * count.
   */
  findAllNetworks(): Sequence<EdgeSet> {
    const edges = new EdgeSet(this.edges);
    const networks: EdgeSet[] = [];
    while (edges.size) {
      const edge = edges.pop();
      const network = this.findNetwork(edge);
      if (network.size) {
        networks.push(network);
        edges.differenceUpdate(network);
      } else {
        // solitary edge
        edges.discard(edge);
      }
    }
    networks.sort((a, b) => a.size - b.size);
    return networks;
  }

  /**
   * Yields all edges that have at least one end point without connection to
   * other edges.
   */
  *findLeafs(): IterableIterator<Edge> {
    for (const edge of this.edges) {
      if (this.edgesLinkedTo(edge.start).length === 1) {
        yield edge;
      } else if (this.edgesLinkedTo(edge.end).length === 1) {
        yield edge;
      }
    }
  }
}

/** Returns `min(items, key=fn)`, mirroring Python's `min` (first on ties). */
function minBy<T>(items: Iterable<T>, fn: (item: T) => number): T {
  let best: T | undefined;
  let bestKey = Infinity;
  let hasBest = false;
  for (const item of items) {
    const key = fn(item);
    if (!hasBest || key < bestKey) {
      best = item;
      bestKey = key;
      hasBest = true;
    }
  }
  return best as T;
}

/**
 * Returns `True` if the edges have a forward connection.
 *
 * Forward connection: distance from `a.end` to `b.start` <= gapTol
 */
export function isForwardConnected(a: Edge, b: Edge, gapTol = GAP_TOL): boolean {
  return isclose(a.end, b.start, gapTol);
}

/** Returns `True` if all edges in the sequence have a forward connection. */
export function isChain(edges: Sequence<Edge>, gapTol = GAP_TOL): boolean {
  for (let i = 0; i + 1 < edges.length; i++) {
    if (!isForwardConnected(edges[i]!, edges[i + 1]!, gapTol)) {
      return false;
    }
  }
  return true;
}

/** Return `True` if the sequence of edges is a closed loop. */
export function isLoop(edges: Sequence<Edge>, gapTol = GAP_TOL): boolean {
  if (!isChain(edges, gapTol)) {
    return false;
  }
  return isclose(edges[edges.length - 1]!.end, edges[0]!.start, gapTol);
}

/** Internal fast loop check. */
export function isLoopFast(edges: Sequence<Edge>, gapTol = GAP_TOL): boolean {
  return isclose(edges[edges.length - 1]!.end, edges[0]!.start, gapTol);
}

/** Returns the length of a sequence of edges. */
export function length(edges: Sequence<Edge>): number {
  return edges.reduce((sum, e) => sum + e.length, 0);
}

/**
 * Returns the shortest chain of connected edges.
 *
 * Note: This function does not verify if the input sequences are connected
 * edges!
 */
export function shortestChain(
  chains: Iterable<Sequence<Edge>>,
): Sequence<Edge> {
  const sortedChains = sortedByLength(chains);
  if (sortedChains.length) {
    return sortedChains[0]!;
  }
  return [];
}

/**
 * Returns the longest chain of connected edges.
 *
 * Note: This function does not verify if the input sequences are connected
 * edges!
 */
export function longestChain(chains: Iterable<Sequence<Edge>>): Sequence<Edge> {
  const sortedChains = sortedByLength(chains);
  if (sortedChains.length) {
    return sortedChains[sortedChains.length - 1]!;
  }
  return [];
}

/** Stable sort by chain length, mirroring Python `sorted(chains, key=length)`. */
function sortedByLength(chains: Iterable<Sequence<Edge>>): Sequence<Edge>[] {
  return [...chains].sort((a, b) => length(a) - length(b));
}

/**
 * Returns the reversed chain.
 *
 * The sequence order of the edges will be reversed as well as the start- and
 * end points of the edges.
 */
export function reverseChain(chain: Sequence<Edge>): Edge[] {
  const edges = [...chain];
  edges.reverse();
  return edges.map((edge) => edge.reversed());
}

/**
 * Returns a simple chain beginning at the first edge.
 *
 * The search stops at the first edge without a forward connection from the
 * previous edge. Edges will be reversed if required to create connection.
 *
 * @throws TypeError invalid data in sequence `edges`
 */
export function findSequentialChain(
  edges: Sequence<Edge>,
  gapTol = GAP_TOL,
): Sequence<Edge> {
  edges = typeCheck(edges);
  if (edges.length < 2) {
    return edges;
  }
  const chain: Edge[] = [edges[0]!];
  for (let i = 1; i < edges.length; i++) {
    const edge = edges[i]!;
    const last = chain[chain.length - 1]!;
    if (isForwardConnected(last, edge, gapTol)) {
      chain.push(edge);
      continue;
    }
    const reversedEdge = edge.reversed();
    if (isForwardConnected(last, reversedEdge, gapTol)) {
      chain.push(reversedEdge);
      continue;
    }
    break;
  }
  return chain;
}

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
export function* findAllSequentialChains(
  edges: Sequence<Edge>,
  gapTol = GAP_TOL,
): IterableIterator<Sequence<Edge>> {
  while (edges.length) {
    const chain = findSequentialChain(edges, gapTol);
    edges = edges.slice(chain.length);
    yield chain;
  }
}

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
export function findLoop(
  deposit: Deposit,
  timeout: number = TIMEOUT,
): Sequence<Edge> {
  const chains = findAllSimpleChains(deposit);
  if (!chains.length) {
    return [];
  }

  const gapTol = deposit.gapTol;
  const packedEdges: Edge[] = [];
  for (const chain of chains) {
    if (chain.length > 1) {
      if (isLoopFast(chain, gapTol)) {
        return chain;
      }
      packedEdges.push(_wrapSimpleChain(chain));
    } else {
      packedEdges.push(chain[0]!);
    }
  }
  deposit = new Deposit(packedEdges, gapTol);
  if (deposit.edges.length < 2) {
    return [];
  }
  return [...flatten(_findLoopInDeposit(deposit, timeout))];
}

function _findLoopInDeposit(
  deposit: Deposit,
  timeout = TIMEOUT,
): Sequence<Edge> {
  if (deposit.edges.length < 2) {
    return [];
  }
  const finder = new LoopFinder(deposit, timeout);
  const loop = finder.findAnyLoop();
  if (loop.length) {
    return loop;
  }
  return [];
}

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
export function findAllLoops(
  deposit: Deposit,
  timeout: number = TIMEOUT,
): Sequence<Sequence<Edge>> {
  const chains = findAllSimpleChains(deposit);
  if (!chains.length) {
    return [];
  }

  const gapTol = deposit.gapTol;
  const solutions: Sequence<Edge>[] = [];
  const packedEdges: Edge[] = [];
  for (const chain of chains) {
    if (chain.length > 1) {
      if (isLoopFast(chain, gapTol)) {
        // these loops have no ambiguities (junctions)
        solutions.push(chain);
      } else {
        packedEdges.push(_wrapSimpleChain(chain));
      }
    } else {
      packedEdges.push(chain[0]!);
    }
  }

  if (!packedEdges.length) {
    return solutions;
  }

  deposit = new Deposit(packedEdges, gapTol);
  if (deposit.edges.length < 2) {
    return [];
  }
  let result: Sequence<Sequence<Edge>>;
  try {
    result = _findAllLoopsInDeposit(deposit, timeout);
  } catch (err) {
    if (err instanceof TimeoutError) {
      if (err.solutions.length) {
        solutions.push(...err.solutions);
        err.solutions = solutions;
      }
    }
    throw err;
  }
  solutions.push(...result);
  return _unwrapSimpleChains(solutions);
}

function _findAllLoopsInDeposit(
  deposit: Deposit,
  timeout = TIMEOUT,
): Sequence<Sequence<Edge>> {
  const solutions: Sequence<Edge>[] = [];
  const finder = new LoopFinder(deposit, timeout);
  for (const edge of deposit.edges) {
    finder.search(edge);
  }
  solutions.push(...finder);
  return solutions;
}

/**
 * Filter duplicate chains and yields only unique chains.
 *
 * Yields the first chain for chains which have the same set of edges. The order
 * of the edges is not important.
 */
export function* uniqueChains(
  chains: Sequence<Sequence<Edge>>,
): IterableIterator<Sequence<Edge>> {
  const seen = new Set<string>();
  for (const chain of chains) {
    const key = frozensetKey(chain.map((edge) => edge.id));
    if (!seen.has(key)) {
      yield chain;
      seen.add(key);
    }
  }
}

/** Order-independent key for a set of edge ids (mirrors `frozenset`). */
function frozensetKey(ids: number[]): string {
  return [...ids].sort((a, b) => a - b).join(",");
}

export function typeCheck(edges: Sequence<Edge>): Sequence<Edge> {
  for (const edge of edges) {
    if (!(edge instanceof Edge)) {
      throw new TypeError(`expected type <Edge>, got ${typeof edge}`);
    }
  }
  return edges;
}

/**
 * Spatial vertex: a Vec3 carrying its owning {@link Edge}.
 *
 * PORT: upstream `_Vertex(Vec3)` uses `__slots__` and sets `.edge` after
 * construction; here it is a subclass with an `edge` field.
 */
class _Vertex extends Vec3 {
  edge!: Edge;
}

function makeEdgeVertex(location: Vec3, edge: Edge): _Vertex {
  const vertex = new _Vertex(location);
  vertex.edge = edge;
  return vertex;
}

/** Spatial search index of all edge vertices. (internal class) */
class _SpatialSearchIndex {
  private readonly _searchTree: RTree;

  constructor(edges: Sequence<Edge>) {
    const vertices: _Vertex[] = [];
    for (const edge of edges) {
      vertices.push(makeEdgeVertex(edge.start, edge));
      vertices.push(makeEdgeVertex(edge.end, edge));
    }
    this._searchTree = new RTree(vertices);
  }

  get rtree(): RTree {
    return this._searchTree;
  }

  /** Returns all vertices located around `center` within `radius`. */
  verticesInSphere(center: Vec3, radius: number): Sequence<_Vertex> {
    return [...this._searchTree.pointsInSphere(center, radius)] as _Vertex[];
  }

  /** Returns the nearest vertex to the given location. */
  nearestVertex(location: Vec3): _Vertex {
    const [vertex] = this._searchTree.nearestNeighbor(location);
    return vertex as _Vertex;
  }
}

/**
 * Find closed loops in a {@link Deposit} by a recursive backtracking algorithm.
 *
 * Finds only simple loops, where all vertices have only two adjacent edges.
 * (internal class)
 */
export class LoopFinder {
  private readonly _deposit: Deposit;
  private readonly _timeout: number;
  private readonly _solutions = new Map<string, Sequence<Edge>>();

  constructor(deposit: Deposit, timeout = TIMEOUT) {
    if (deposit.edges.length < 2) {
      throw new Error("two or more edges required");
    }
    this._deposit = deposit;
    this._timeout = timeout;
  }

  get gapTol(): number {
    return this._deposit.gapTol;
  }

  [Symbol.iterator](): IterableIterator<Sequence<Edge>> {
    return this._solutions.values();
  }

  get size(): number {
    return this._solutions.size;
  }

  /**
   * Returns the first loop found beginning with the given start edge or an
   * arbitrary edge if `start` is null.
   */
  findAnyLoop(start: Edge | null = null): Sequence<Edge> {
    if (start === null) {
      start = this._deposit.edges[0]!;
    }
    this.search(start, true);
    const first = this._solutions.values().next();
    if (first.done) {
      return [];
    }
    return first.value;
  }

  /**
   * Searches for all loops that begin at the given start edge and contain only
   * vertices of degree 2. These are not all possible loops in the edge deposit!
   *
   * @throws TimeoutError search process has timed out, intermediate results are
   *   attached to `TimeoutError.solutions`
   */
  search(start: Edge, stopAtFirstLoop = false): void {
    const deposit = this._deposit;
    const gapTol = this.gapTol;
    const startPoint = start.start;
    const watchdog = new Watchdog(this._timeout);
    const todo: Edge[][] = [[start]]; // "unlimited" recursion stack
    while (todo.length) {
      if (watchdog.hasTimedOut) {
        throw new TimeoutError("search process has timed out", [
          ...this._solutions.values(),
        ]);
      }
      const chain = todo.pop()!;
      const lastEdge = chain[chain.length - 1]!;
      const endPoint = lastEdge.end;
      const candidates = deposit.edgesLinkedTo(endPoint, gapTol);
      // edges must be unique in a loop
      const survivors = new EdgeSet(candidates).difference(new EdgeSet(chain));
      for (const edge of survivors) {
        let nextEdge: Edge;
        if (isclose(endPoint, edge.start, gapTol)) {
          nextEdge = edge;
        } else {
          nextEdge = edge.reversed();
        }
        const lastPoint = nextEdge.end;
        if (isclose(lastPoint, startPoint, gapTol)) {
          this.addSolution([...chain, nextEdge]);
          if (stopAtFirstLoop) {
            return;
          }
          // Add only chains to the stack that have vertices of max degree 2.
          // If the new end point is in the chain, a vertex of degree 3 would be
          // created. (loop check is done)
        } else if (!chain.some((e) => isclose(lastPoint, e.end, gapTol))) {
          todo.push([...chain, nextEdge]);
        }
      }
    }
  }

  addSolution(loop: Sequence<Edge>): void {
    const solutions = this._solutions;
    const key = loopKey(loop).join(",");
    if (solutions.has(key) || solutions.has(loopKey(loop, true).join(","))) {
      return;
    }
    solutions.set(key, loop);
  }
}

/**
 * Returns a normalized key: rotated to begin with the smallest edge id.
 */
export function loopKey(edges: Sequence<Edge>, reverse = false): number[] {
  let ids: number[];
  if (reverse) {
    ids = [...edges].reverse().map((edge) => edge.id);
  } else {
    ids = edges.map((edge) => edge.id);
  }
  const minId = Math.min(...ids);
  const index = ids.indexOf(minId);
  if (index) {
    ids = ids.slice(index).concat(ids.slice(0, index));
  }
  return ids;
}

/**
 * Returns all simple chains from `deposit`.
 *
 * Each chain starts and ends at a leaf (degree of 1) or a junction (degree
 * greater 2). All vertices between the start- and end vertex have a degree of 2.
 * The result doesn't include reversed solutions.
 */
export function findAllSimpleChains(
  deposit: Deposit,
): Sequence<Sequence<Edge>> {
  if (deposit.edges.length < 1) {
    return [];
  }
  const solutions: Sequence<Edge>[] = [];
  const edges = new EdgeSet(deposit.edges);
  while (edges.size) {
    const chain = findSimpleChain(deposit, edges.pop());
    solutions.push(chain);
    edges.differenceUpdate(chain);
  }
  return solutions;
}

/**
 * Returns a simple chain containing `start` edge.
 *
 * A simple chain starts and ends at a leaf or a junction. All connected edges
 * have vertices of degree 2, except the first and last vertex.
 */
export function findSimpleChain(deposit: Deposit, start: Edge): Sequence<Edge> {
  const forwardChain = _simpleForwardChain(deposit, start);
  if (isLoopFast(forwardChain, deposit.gapTol)) {
    return forwardChain;
  }
  const backwardsChain = _simpleForwardChain(deposit, start.reversed());
  if (backwardsChain.length === 1) {
    return forwardChain;
  }
  backwardsChain.reverse();
  backwardsChain.pop(); // reversed start
  return backwardsChain.map((edge) => edge.reversed()).concat(forwardChain);
}

/**
 * Returns a simple chain beginning with `edge`.
 *
 * All connected edges have vertices of degree 2, except for the last edge. The
 * last edge has an end-vertex of degree 1 (leaf) or greater 2 (junction).
 */
function _simpleForwardChain(deposit: Deposit, edge: Edge): Edge[] {
  const gapTol = deposit.gapTol;
  const chain = [edge];
  for (;;) {
    const last = chain[chain.length - 1]!;
    const linked = deposit.edgesLinkedTo(last.end, gapTol);
    if (linked.length !== 2) {
      // no junctions allowed!
      return chain;
    }
    if (linked[0]!.isEqual(last)) {
      edge = linked[1]!;
    } else {
      edge = linked[0]!;
    }
    if (isclose(last.end, edge.start, gapTol)) {
      chain.push(edge);
    } else {
      chain.push(edge.reversed());
    }
    if (isLoopFast(chain, gapTol)) {
      return chain;
    }
  }
}

/** Returns `True` if `edge` is a wrapper for linked edges. */
export function isWrappedChain(edge: Edge): boolean {
  return edge.payload instanceof EdgeWrapper;
}

/**
 * Wraps a sequence of linked edges (simple chain) into a single edge.
 *
 * Two or more linked edges required. Closed loops cannot be wrapped into a
 * single edge.
 *
 * @throws Error less than two edges; not a chain; chain is a closed loop
 */
export function wrapSimpleChain(
  chain: Sequence<Edge>,
  gapTol = GAP_TOL,
): Edge {
  if (chain.length < 2) {
    throw new Error("two or more linked edges required");
  }
  if (isChain(chain, gapTol)) {
    if (isLoopFast(chain, gapTol)) {
      throw new Error("closed loop cannot be wrapped into a single edge");
    }
    return _wrapSimpleChain(chain);
  }
  throw new Error("edges are not connected");
}

/** Unwraps a simple chain which is wrapped into a single edge. */
export function unwrapSimpleChain(edge: Edge): Sequence<Edge> {
  if (edge.payload instanceof EdgeWrapper) {
    return _unwrapSimpleChain(edge);
  }
  return [edge];
}

/** Internal class to wrap a sequence of linked edges. */
export class EdgeWrapper {
  readonly edges: Sequence<Edge>;

  constructor(edges: Sequence<Edge>) {
    this.edges = [...edges];
  }
}

function _wrapSimpleChain(edges: Sequence<Edge>): Edge {
  return makeEdge(
    edges[0]!.start,
    edges[edges.length - 1]!.end,
    length(edges),
    new EdgeWrapper(edges),
  );
}

function _unwrapSimpleChain(edge: Edge): Sequence<Edge> {
  const wrapper = edge.payload;
  if (!(wrapper instanceof EdgeWrapper)) {
    throw new Error("expected EdgeWrapper payload");
  }
  if (edge.isReverse) {
    return [...wrapper.edges].reverse().map((e) => e.reversed());
  }
  return wrapper.edges;
}

function _unwrapSimpleChains(
  chains: Iterable<Iterable<Edge>>,
): Sequence<Sequence<Edge>> {
  return [...chains].map((chain) => [...flatten(chain)]);
}

/**
 * Yields all edges from any nested structure of edges as a flat stream of
 * edges.
 */
export function* flatten(
  edges: Edge | Iterable<Edge>,
): IterableIterator<Edge> {
  if (!(edges instanceof Edge)) {
    for (const edge of edges) {
      yield* flatten(edge);
    }
  } else {
    const edge = edges;
    if (isWrappedChain(edge)) {
      yield* flatten(_unwrapSimpleChain(edge));
    } else {
      yield edge;
    }
  }
}

/** Returns a normalized key. */
export function chainKey(edges: Sequence<Edge>, reverse = false): number[] {
  if (reverse) {
    return [...edges].reverse().map((edge) => edge.id);
  }
  return edges.map((edge) => edge.id);
}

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
export function findAllOpenChains(
  deposit: Deposit,
  timeout: number = TIMEOUT,
): Sequence<Sequence<Edge>> {
  const finder = new OpenChainFinder(deposit, timeout);
  for (const edge of deposit.findLeafs()) {
    finder.search(edge);
  }
  const solutions = finder.solutions;
  solutions.sort((a, b) => a.length - b.length);
  return solutions;
}

export class OpenChainFinder {
  deposit: Deposit;
  solutionKeys = new Set<string>();
  solutions: Sequence<Edge>[] = [];
  watchdog: Watchdog;

  constructor(deposit: Deposit, timeout = TIMEOUT) {
    this.deposit = deposit;
    this.watchdog = new Watchdog(timeout);
  }

  search(edge: Edge): void {
    const forwardChains = this.forwardSearch(edge);
    this.reverseSearch(forwardChains);
  }

  forwardSearch(edge: Edge): Edge[][] {
    const deposit = this.deposit;
    const gapTol = deposit.gapTol;
    const watchdog = this.watchdog;

    const forwardChains: Edge[][] = [];
    const todo: Edge[][] = [[edge]];
    while (todo.length) {
      if (watchdog.hasTimedOut) {
        throw new TimeoutError("search has timed out");
      }
      const chain = todo.pop()!;
      const startPoint = chain[chain.length - 1]!.end;
      const candidates = deposit.edgesLinkedTo(startPoint);
      const backwardsEdges = new EdgeSet(candidates).difference(
        new EdgeSet(chain),
      );
      if (backwardsEdges.size) {
        for (let e of backwardsEdges) {
          if (!isclose(startPoint, e.start, gapTol)) {
            e = e.reversed();
          }
          // Add only chains to the stack that have vertices of max degree 2.
          // If the new end point is in the chain, a vertex of degree 3 would be
          // created. (loop check is done)
          const lastPoint = e.end;
          if (!chain.some((c) => isclose(lastPoint, c.end, gapTol))) {
            todo.push([...chain, e]);
          }
        }
      } else {
        forwardChains.push(chain);
      }
    }
    return forwardChains;
  }

  reverseSearch(forwardChains: Edge[][]): void {
    const deposit = this.deposit;
    const gapTol = deposit.gapTol;
    const watchdog = this.watchdog;
    const todo = forwardChains;
    while (todo.length) {
      if (watchdog.hasTimedOut) {
        throw new TimeoutError("search has timed out", this.solutions);
      }
      const chain = todo.pop()!;
      const startPoint = chain[0]!.start;
      const candidates = deposit.edgesLinkedTo(startPoint);
      const backwardsEdges = new EdgeSet(candidates).difference(
        new EdgeSet(chain),
      );
      if (backwardsEdges.size) {
        for (let e of backwardsEdges) {
          if (!isclose(startPoint, e.end, gapTol)) {
            e = e.reversed();
          }
          // Add only chains to the stack that have vertices of max degree 2.
          // If the new end point is in the chain, a vertex of degree 3 would be
          // created.
          const newStartPoint = e.start;
          if (!chain.some((c) => isclose(newStartPoint, c.end, gapTol))) {
            todo.push([e, ...chain]);
          }
        }
      } else {
        this.addSolution(chain);
      }
    }
  }

  addSolution(solution: Sequence<Edge>): void {
    const keys = this.solutionKeys;
    let key = chainKey(solution).join(",");
    if (keys.has(key)) {
      return;
    }
    keys.add(key);
    key = chainKey(solution, true).join(",");
    if (keys.has(key)) {
      return;
    }
    keys.add(key);
    this.solutions.push(solution);
  }
}

/**
 * Returns a function that checks if a given sequence of edges has at least
 * `count` vertices.
 */
export function countChecker(count: number): (edges: Sequence<Edge>) => boolean {
  return function hasMinEdgeCount(edges: Sequence<Edge>): boolean {
    return edges.length >= count;
  };
}

/** Returns a function that checks if two input edges are congruent. */
export function lineChecker(
  absTol = ABS_TOL,
): (a: Edge, b: Edge) => boolean {
  return function isCongruentLine(a: Edge, b: Edge): boolean {
    return (
      (a.start.isclose(b.start, 1e-9, absTol) &&
        a.end.isclose(b.end, 1e-9, absTol)) ||
      (a.start.isclose(b.end, 1e-9, absTol) &&
        a.end.isclose(b.start, 1e-9, absTol))
    );
  };
}

/**
 * Returns all edges from deposit that are not coincident to any other edge in
 * the deposit. Coincident edges are detected by the given `eqFn` function.
 */
export function filterCoincidentEdges(
  deposit: Deposit,
  eqFn: (a: Edge, b: Edge) => boolean = lineChecker(),
): Sequence<Edge> {
  const edges = new EdgeSet(deposit.edges);
  const uniqueEdges: Edge[] = [];
  while (edges.size) {
    const edge = edges.pop();
    uniqueEdges.push(edge);
    const candidates = new EdgeSet(deposit.edgesLinkedTo(edge.start));
    candidates.update(deposit.edgesLinkedTo(edge.end));
    candidates.discard(edge);
    for (const candidate of candidates) {
      if (eqFn(edge, candidate)) {
        edges.discard(candidate);
      }
    }
  }
  return uniqueEdges;
}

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
export function filterCloseVertices(
  rt: RTree,
  gapTol: number,
): Set<Vec3> {
  const key = (v: Vec3): string => `${v.x},${v.y},${v.z}`;

  // todo = set(rt): dedup by exact coordinate, preserving one instance.
  const todoMap = new Map<string, Vec3>();
  for (const v of rt as Iterable<Vec3>) {
    if (!todoMap.has(key(v))) todoMap.set(key(v), v);
  }
  // merged = set([todo.pop()])
  const todoIter = todoMap.keys();
  const firstKey = todoIter.next();
  const mergedKeys = new Set<string>();
  const merged = new Set<Vec3>();
  if (!firstKey.done) {
    const first = todoMap.get(firstKey.value)!;
    todoMap.delete(firstKey.value);
    merged.add(first);
    mergedKeys.add(firstKey.value);
  }

  for (const vertex of todoMap.values()) {
    for (const candidate of rt.pointsInSphere(vertex, gapTol) as Iterable<Vec3>) {
      if (mergedKeys.has(key(candidate))) {
        continue;
      }
      let close = false;
      for (const v of merged) {
        if (isclose(candidate, v, gapTol)) {
          close = true;
          break;
        }
      }
      if (!close) {
        merged.add(candidate);
        mergedKeys.add(key(candidate));
      }
    }
  }
  return merged;
}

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
export function sortEdgesToBase(
  edges: Iterable<Edge>,
  base: Edge,
  gapTol = GAP_TOL,
): Edge[] {
  const TAU = Math.PI * 2;
  const connectionPoint = new Vec2(base.end);
  const baseAngle = new Vec2(base.start).sub(connectionPoint).angle;

  const angle = (edge: Edge): number => {
    const s = new Vec2(edge.start);
    const e = new Vec2(edge.end);
    let edgeAngle: number;
    if (connectionPoint.distance(s) <= gapTol) {
      edgeAngle = e.sub(s).angle;
    } else if (connectionPoint.distance(e) <= gapTol) {
      edgeAngle = s.sub(e).angle;
    } else {
      throw new Error(`edge ${edge.toString()} not connected to center`);
    }
    return pyModFloat(edgeAngle - baseAngle, TAU);
  };

  return [...edges].sort((a, b) => angle(a) - angle(b));
}

/** Python float modulo (result has the sign of the divisor). */
function pyModFloat(a: number, b: number): number {
  const r = a % b;
  return r !== 0 && r < 0 !== b < 0 ? r + b : r;
}

/**
 * Returns the first loop found including the given `start` edge.
 *
 * Returns an empty sequence if no loop was found.
 *
 * @param clockwise search orientation, counter-clockwise when `false`
 */
export function findLoopByEdge(
  deposit: Deposit,
  start: Edge,
  clockwise = true,
): Sequence<Edge> {
  if (deposit.edges.length < 2) {
    return [];
  }
  const gapTol = deposit.gapTol;
  const chain = [start];
  const chainSet = new EdgeSet(chain);
  const startPoint = start.start;

  for (;;) {
    const lastEdge = chain[chain.length - 1]!;
    const endPoint = lastEdge.end;
    const candidates = deposit.edgesLinkedTo(endPoint, gapTol);
    // edges must be unique in a loop
    const survivors = new EdgeSet(candidates).difference(chainSet);
    const count = survivors.size;
    if (count === 0) {
      return []; // dead end
    }
    let nextEdge: Edge;
    if (count > 1) {
      const sortedEdges = sortEdgesToBase(survivors, lastEdge, gapTol);
      if (clockwise) {
        nextEdge = sortedEdges[sortedEdges.length - 1]!; // first clockwise edge
      } else {
        nextEdge = sortedEdges[0]!; // first counter-clockwise edge
      }
    } else {
      nextEdge = survivors.pop();
    }
    if (!isclose(nextEdge.start, endPoint, gapTol)) {
      nextEdge = nextEdge.reversed();
    }
    chain.push(nextEdge);
    if (isclose(nextEdge.end, startPoint, gapTol)) {
      return chain; // found a closed loop
    }
    chainSet.add(nextEdge);
  }
}

/**
 * Returns all edges from the iterable `base` that do not exist in the iterable
 * `edges` e.g. remove solutions from the search space.
 */
export function subtractEdges(
  base: Iterable<Edge>,
  edges: Iterable<Edge>,
): Edge[] {
  const edgeIds = new Set<number>();
  for (const edge of edges) edgeIds.add(edge.id);
  return [...base].filter((edge) => !edgeIds.has(edge.id));
}
