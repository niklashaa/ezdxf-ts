/**
 * Port of ezdxf's `math/_mapbox_earcut.py` — a faithful translation of the
 * mapbox/earcut ear-slicing polygon triangulation.
 *
 * Source: https://github.com/mapbox/earcut (ISC License, Copyright (c) 2016 Mapbox)
 * Python translation: Copyright (c) 2022, Manfred Moitzi (MIT License)
 *
 * The Algorithm
 * -------------
 * A modified ear slicing algorithm, optimized by z-order curve hashing and
 * extended to handle holes, twisted polygons, degeneracies and
 * self-intersections in a way that doesn't guarantee correctness of
 * triangulation, but attempts to always produce acceptable results for
 * practical data.
 *
 * Notes
 * -----
 * - Exterior path (outer path) vertices are stored in counter-clockwise order.
 * - Hole vertices are stored in clockwise order.
 * - Vertex order is maintained by the algorithm automatically.
 * - Boundary behavior for holes:
 *   - holes outside the exterior path are ignored
 *   - invalid result for holes partially extending beyond the exterior path
 *   - invalid result for overlapping holes
 *   - invalid result for holes in holes
 * - Very stable in all circumstances — DOES NOT CRASH!
 *
 * Steiner Point: a point that is not part of the input but added during the
 * solution. A Steiner point is defined as a hole with a single point.
 */

/** Anything providing an `x`- and a `y`-coordinate. */
export interface Point {
  x: number;
  y: number;
}

/** A triangle is a tuple of three source points (the same input objects). */
export type Triangle<T extends Point> = readonly [T, T, T];

class Node<T extends Point> {
  i: number;
  // store source point for output
  point: T;
  // vertex coordinates
  x: number;
  y: number;
  // previous and next vertex nodes in a polygon ring
  prev!: Node<T>;
  next!: Node<T>;
  // z-order curve value
  z = 0;
  // previous and next nodes in z-order
  prevZ: Node<T> | null = null;
  nextZ: Node<T> | null = null;
  // indicates whether this is a steiner point
  steiner = false;

  constructor(i: number, point: T) {
    this.i = i;
    this.point = point;
    this.x = point.x;
    this.y = point.y;
  }
}

// PORT: Python's Node.__eq__ compares coordinates (value equality), which the
// upstream comments flag as "true equals" at each call site.
function equals<T extends Point>(a: Node<T>, b: Node<T>): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * Implements a modified ear slicing algorithm, optimized by z-order curve
 * hashing and extended to handle holes, twisted polygons, degeneracies and
 * self-intersections in a way that doesn't guarantee correctness of
 * triangulation, but attempts to always produce acceptable results for
 * practical data.
 *
 * Source: https://github.com/mapbox/earcut
 *
 * @param exterior outer path as list of points providing an `x`- and a
 *   `y`-attribute
 * @param holes list of holes, each hole is a list of points; a hole with a
 *   single point is a Steiner point
 * @returns a list of triangles, each triangle is a tuple of three points; the
 *   output points are the same objects as the input points.
 */
export function earcut<T extends Point>(
  exterior: readonly T[],
  holes: readonly (readonly T[])[],
): Triangle<T>[] {
  // exterior points in counter-clockwise order
  let outerNode = linkedList(exterior, 0, true);
  const triangles: Triangle<T>[] = [];

  if (outerNode === null || outerNode.next === outerNode.prev) {
    return triangles;
  }

  if (holes.length > 0) {
    outerNode = eliminateHoles(holes, exterior.length, outerNode);
  }

  let minX = 0.0;
  let minY = 0.0;
  let invSize = 0.0;

  // if the shape is not too simple, we'll use z-order curve hash later
  // calculate polygon bbox
  if (exterior.length > 80) {
    let maxX = exterior[0]!.x;
    let maxY = exterior[0]!.y;
    minX = exterior[0]!.x;
    minY = exterior[0]!.y;
    for (const point of exterior) {
      const x = point.x;
      const y = point.y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }

    // minX, minY and invSize are later used to transform coords into
    // integers for z-order calculation
    invSize = Math.max(maxX - minX, maxY - minY);
    invSize = invSize !== 0 ? 32767 / invSize : 0;
  }

  earcutLinked(outerNode, triangles, minX, minY, invSize, 0);
  return triangles;
}

/**
 * Create a circular doubly linked list from polygon points in the specified
 * winding order.
 */
function linkedList<T extends Point>(
  points: readonly T[],
  start: number,
  ccw: boolean,
): Node<T> | null {
  let last: Node<T> | null = null;
  if (ccw === signedArea(points) < 0) {
    for (const point of points) {
      last = insertNode(start, point, last);
      start += 1;
    }
  } else {
    let end = start + points.length;
    for (let idx = points.length - 1; idx >= 0; idx--) {
      last = insertNode(end, points[idx]!, last);
      end -= 1;
    }
  }

  // open polygon: where the 1st vertex is not coincident with the last vertex
  if (last !== null && equals(last, last.next)) {
    // true equals
    removeNode(last);
    last = last.next;
  }
  return last;
}

function signedArea<T extends Point>(points: readonly T[]): number {
  let s = 0.0;
  if (points.length === 0) {
    return s;
  }
  let prev = points[points.length - 1]!;
  for (const point of points) {
    s += (point.x - prev.x) * (point.y + prev.y);
    prev = point;
  }
  // s < 0 is counter-clockwise
  // s > 0 is clockwise
  return s;
}

/** Returns signed area of a triangle. */
function area<T extends Point>(p: Node<T>, q: Node<T>, r: Node<T>): number {
  return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y);
}

/**
 * Check if a diagonal between two polygon nodes is valid (lies in polygon
 * interior).
 */
function isValidDiagonal<T extends Point>(a: Node<T>, b: Node<T>): boolean {
  return (
    a.next.i !== b.i &&
    a.prev.i !== b.i &&
    !intersectsPolygon(a, b) && // doesn't intersect other edges
    ((locallyInside(a, b) &&
      locallyInside(b, a) &&
      middleInside(a, b) &&
      // does not create opposite-facing sectors
      (area(a.prev, a, b.prev) !== 0 || area(a, b.prev, b) !== 0)) ||
      // special zero-length case
      (equals(a, b) && // true equals
        area(a.prev, a, a.next) > 0 &&
        area(b.prev, b, b.next) > 0))
  );
}

/** Check if a polygon diagonal intersects any polygon segments. */
function intersectsPolygon<T extends Point>(a: Node<T>, b: Node<T>): boolean {
  let p = a;
  for (;;) {
    if (
      p.i !== a.i &&
      p.next.i !== a.i &&
      p.i !== b.i &&
      p.next.i !== b.i &&
      intersects(p, p.next, a, b)
    ) {
      return true;
    }
    p = p.next;
    if (p === a) {
      break;
    }
  }
  return false;
}

function sign(num: number): number {
  if (num < 0.0) {
    return -1;
  }
  if (num > 0.0) {
    return 1;
  }
  return 0;
}

function onSegment<T extends Point>(p: Node<T>, q: Node<T>, r: Node<T>): boolean {
  return (
    Math.max(p.x, r.x) >= q.x &&
    q.x >= Math.min(p.x, r.x) &&
    Math.max(p.y, r.y) >= q.y &&
    q.y >= Math.min(p.y, r.y)
  );
}

/** Check if two segments intersect. */
function intersects<T extends Point>(
  p1: Node<T>,
  q1: Node<T>,
  p2: Node<T>,
  q2: Node<T>,
): boolean {
  const o1 = sign(area(p1, q1, p2));
  const o2 = sign(area(p1, q1, q2));
  const o3 = sign(area(p2, q2, p1));
  const o4 = sign(area(p2, q2, q1));

  if (o1 !== o2 && o3 !== o4) {
    return true; // general case
  }

  if (o1 === 0 && onSegment(p1, p2, q1)) {
    return true; // p1, q1 and p2 are collinear and p2 lies on p1q1
  }
  if (o2 === 0 && onSegment(p1, q2, q1)) {
    return true; // p1, q1 and q2 are collinear and q2 lies on p1q1
  }
  if (o3 === 0 && onSegment(p2, p1, q2)) {
    return true; // p2, q2 and p1 are collinear and p1 lies on p2q2
  }
  if (o4 === 0 && onSegment(p2, q1, q2)) {
    return true; // p2, q2 and q1 are collinear and q1 lies on p2q2
  }
  return false;
}

/**
 * Create a node and optionally link it with previous one (in a circular doubly
 * linked list).
 */
function insertNode<T extends Point>(
  i: number,
  point: T,
  last: Node<T> | null,
): Node<T> {
  const p = new Node(i, point);

  if (last === null) {
    p.prev = p;
    p.next = p;
  } else {
    p.next = last.next;
    p.prev = last;
    last.next.prev = p;
    last.next = p;
  }
  return p;
}

function removeNode<T extends Point>(p: Node<T>): void {
  p.next.prev = p.prev;
  p.prev.next = p.next;

  if (p.prevZ) {
    p.prevZ.nextZ = p.nextZ;
  }
  if (p.nextZ) {
    p.nextZ.prevZ = p.prevZ;
  }
}

/**
 * Link every hole into the outer loop, producing a single-ring polygon without
 * holes.
 */
function eliminateHoles<T extends Point>(
  holes: readonly (readonly T[])[],
  start: number,
  outerNode: Node<T>,
): Node<T> {
  const queue: Node<T>[] = [];
  for (const hole of holes) {
    if (hole.length < 1) {
      // skip empty holes
      continue;
    }
    // hole vertices in clockwise order
    const list = linkedList(hole, start, false);
    if (list === null) {
      continue;
    }
    if (list === list.next) {
      list.steiner = true;
    }
    start += hole.length;
    queue.push(getLeftmost(list));
  }
  queue.sort((a, b) => a.x - b.x || a.y - b.y);

  // process holes from left to right
  for (const hole of queue) {
    outerNode = eliminateHole(hole, outerNode);
  }
  return outerNode;
}

/**
 * Find a bridge between vertices that connects hole with an outer ring and link
 * it.
 */
function eliminateHole<T extends Point>(
  hole: Node<T>,
  outerNode: Node<T>,
): Node<T> {
  const bridge = findHoleBridge(hole, outerNode);
  if (bridge === null) {
    return outerNode;
  }

  const bridgeReverse = splitPolygon(bridge, hole);

  // filter collinear points around the cuts
  filterPoints(bridgeReverse, bridgeReverse.next);
  return filterPoints(bridge, bridge.next)!;
}

/** Eliminate collinear or duplicate points. */
function filterPoints<T extends Point>(
  start: Node<T> | null,
  end: Node<T> | null = null,
): Node<T> | null {
  if (start === null) {
    return start;
  }
  if (end === null) {
    end = start;
  }

  let p = start;

  for (;;) {
    let again = false;
    if (
      !p.steiner &&
      (equals(p, p.next) || area(p.prev, p, p.next) === 0) // true equals
    ) {
      removeNode(p);
      p = end = p.prev;
      if (p === p.next) {
        break;
      }
      again = true;
    } else {
      p = p.next;
    }
    if (!(again || p !== end)) {
      break;
    }
  }
  return end;
}

/** Main ear slicing loop which triangulates a polygon (given as a linked list). */
function earcutLinked<T extends Point>(
  ear: Node<T> | null,
  triangles: Triangle<T>[],
  minX: number,
  minY: number,
  invSize: number,
  pass: number,
): void {
  if (ear === null) {
    return;
  }

  // interlink polygon nodes in z-order
  if (!pass && invSize) {
    indexCurve(ear, minX, minY, invSize);
  }

  let stop: Node<T> = ear;

  // iterate through ears, slicing them one by one
  while (ear!.prev !== ear!.next) {
    const prev: Node<T> = ear!.prev;
    const next: Node<T> = ear!.next;

    const isEarNode = invSize
      ? isEarHashed(ear!, minX, minY, invSize)
      : isEar(ear!);
    if (isEarNode) {
      // cut off the triangle
      triangles.push([prev.point, ear!.point, next.point]);
      removeNode(ear!);

      // skipping the next vertex leads to less sliver triangles
      ear = next.next;
      stop = next.next;
      continue;
    }

    ear = next;

    // if we looped through the whole remaining polygon and can't find any more ears
    if (ear === stop) {
      // try filtering points and slicing again
      if (!pass) {
        earcutLinked(filterPoints(ear), triangles, minX, minY, invSize, 1);
      } else if (pass === 1) {
        // if this didn't work, try curing all small self-intersections locally
        ear = cureLocalIntersections(filterPoints(ear)!, triangles);
        earcutLinked(ear, triangles, minX, minY, invSize, 2);
      } else if (pass === 2) {
        // as a last resort, try splitting the remaining polygon into two
        splitEarcut(ear!, triangles, minX, minY, invSize);
      }
      break;
    }
  }
}

/** Check whether a polygon node forms a valid ear with adjacent nodes. */
function isEar<T extends Point>(ear: Node<T>): boolean {
  const a = ear.prev;
  const b = ear;
  const c = ear.next;

  if (area(a, b, c) >= 0) {
    return false; // reflex, can't be an ear
  }

  // now make sure we don't have other points inside the potential ear
  const ax = a.x;
  const bx = b.x;
  const cx = c.x;
  const ay = a.y;
  const by = b.y;
  const cy = c.y;

  // triangle bbox; min & max are calculated like this for speed
  const x0 = Math.min(ax, bx, cx);
  const x1 = Math.max(ax, bx, cx);
  const y0 = Math.min(ay, by, cy);
  const y1 = Math.max(ay, by, cy);
  let p = c.next;

  while (p !== a) {
    if (
      x0 <= p.x &&
      p.x <= x1 &&
      y0 <= p.y &&
      p.y <= y1 &&
      pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) &&
      area(p.prev, p, p.next) >= 0
    ) {
      return false;
    }
    p = p.next;
  }

  return true;
}

function isEarHashed<T extends Point>(
  ear: Node<T>,
  minX: number,
  minY: number,
  invSize: number,
): boolean {
  const a = ear.prev;
  const b = ear;
  const c = ear.next;

  if (area(a, b, c) >= 0) {
    return false; // reflex, can't be an ear
  }

  const ax = a.x;
  const bx = b.x;
  const cx = c.x;
  const ay = a.y;
  const by = b.y;
  const cy = c.y;

  // triangle bbox; min & max are calculated like this for speed
  const x0 = Math.min(ax, bx, cx);
  const x1 = Math.max(ax, bx, cx);
  const y0 = Math.min(ay, by, cy);
  const y1 = Math.max(ay, by, cy);

  // z-order range for the current triangle bbox;
  const minZ = zOrder(x0, y0, minX, minY, invSize);
  const maxZ = zOrder(x1, y1, minX, minY, invSize);

  let p = ear.prevZ;
  let n = ear.nextZ;

  // look for points inside the triangle in both directions
  while (p && p.z >= minZ && n && n.z <= maxZ) {
    if (
      x0 <= p.x &&
      p.x <= x1 &&
      y0 <= p.y &&
      p.y <= y1 &&
      p !== a &&
      p !== c &&
      pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) &&
      area(p.prev, p, p.next) >= 0
    ) {
      return false;
    }
    p = p.prevZ;

    if (
      x0 <= n.x &&
      n.x <= x1 &&
      y0 <= n.y &&
      n.y <= y1 &&
      n !== a &&
      n !== c &&
      pointInTriangle(ax, ay, bx, by, cx, cy, n.x, n.y) &&
      area(n.prev, n, n.next) >= 0
    ) {
      return false;
    }
    n = n.nextZ;
  }

  // look for remaining points in decreasing z-order
  while (p && p.z >= minZ) {
    if (
      x0 <= p.x &&
      p.x <= x1 &&
      y0 <= p.y &&
      p.y <= y1 &&
      p !== a &&
      p !== c &&
      pointInTriangle(ax, ay, bx, by, cx, cy, p.x, p.y) &&
      area(p.prev, p, p.next) >= 0
    ) {
      return false;
    }
    p = p.prevZ;
  }

  // look for remaining points in increasing z-order
  while (n && n.z <= maxZ) {
    if (
      x0 <= n.x &&
      n.x <= x1 &&
      y0 <= n.y &&
      n.y <= y1 &&
      n !== a &&
      n !== c &&
      pointInTriangle(ax, ay, bx, by, cx, cy, n.x, n.y) &&
      area(n.prev, n, n.next) >= 0
    ) {
      return false;
    }
    n = n.nextZ;
  }
  return true;
}

/** Find the leftmost node of a polygon ring. */
function getLeftmost<T extends Point>(start: Node<T>): Node<T> {
  let p = start;
  let leftmost = start;
  for (;;) {
    if (p.x < leftmost.x || (p.x === leftmost.x && p.y < leftmost.y)) {
      leftmost = p;
    }
    p = p.next;
    if (p === start) {
      break;
    }
  }
  return leftmost;
}

/** Check if a point lies within a convex triangle. */
function pointInTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  px: number,
  py: number,
): boolean {
  return (
    (cx - px) * (ay - py) >= (ax - px) * (cy - py) &&
    (ax - px) * (by - py) >= (bx - px) * (ay - py) &&
    (bx - px) * (cy - py) >= (cx - px) * (by - py)
  );
}

/**
 * Whether sector in vertex m contains sector in vertex p in the same
 * coordinates.
 */
function sectorContainsSector<T extends Point>(
  m: Node<T>,
  p: Node<T>,
): boolean {
  return area(m.prev, m, p.prev) < 0 && area(p.next, m, m.next) < 0;
}

/** Interlink polygon nodes in z-order. */
function indexCurve<T extends Point>(
  start: Node<T>,
  minX: number,
  minY: number,
  invSize: number,
): void {
  let p = start;
  for (;;) {
    if (p.z === 0) {
      p.z = zOrder(p.x, p.y, minX, minY, invSize);
    }
    p.prevZ = p.prev;
    p.nextZ = p.next;
    p = p.next;
    if (p === start) {
      break;
    }
  }

  p.prevZ!.nextZ = null;
  p.prevZ = null;

  sortLinked(p);
}

/**
 * Z-order of a point given coords and inverse of the longer side of data bbox.
 */
function zOrder(
  x0: number,
  y0: number,
  minX: number,
  minY: number,
  invSize: number,
): number {
  // coords are transformed into non-negative 15-bit integer range
  let x = Math.trunc((x0 - minX) * invSize);
  let y = Math.trunc((y0 - minY) * invSize);

  x = (x | (x << 8)) & 0x00ff00ff;
  x = (x | (x << 4)) & 0x0f0f0f0f;
  x = (x | (x << 2)) & 0x33333333;
  x = (x | (x << 1)) & 0x55555555;

  y = (y | (y << 8)) & 0x00ff00ff;
  y = (y | (y << 4)) & 0x0f0f0f0f;
  y = (y | (y << 2)) & 0x33333333;
  y = (y | (y << 1)) & 0x55555555;

  return x | (y << 1);
}

/**
 * Simon Tatham's linked list merge sort algorithm.
 * http://www.chiark.greenend.org.uk/~sgtatham/algorithms/listsort.html
 */
function sortLinked<T extends Point>(head: Node<T> | null): Node<T> | null {
  let inSize = 1;
  let tail: Node<T> | null;
  for (;;) {
    let p = head;
    head = null;
    tail = null;
    let numMerges = 0;
    while (p) {
      numMerges += 1;
      let q: Node<T> | null = p;
      let pSize = 0;
      for (let i = 0; i < inSize; i++) {
        pSize += 1;
        q = q!.nextZ;
        if (!q) {
          break;
        }
      }
      let qSize = inSize;
      while (pSize > 0 || (qSize > 0 && q)) {
        let e: Node<T>;
        if (pSize !== 0 && (qSize === 0 || !q || p!.z <= q.z)) {
          e = p!;
          p = p!.nextZ;
          pSize -= 1;
        } else {
          e = q!;
          q = q!.nextZ;
          qSize -= 1;
        }

        if (tail) {
          tail.nextZ = e;
        } else {
          head = e;
        }
        e.prevZ = tail;
        tail = e;
      }
      p = q;
    }
    tail!.nextZ = null;
    inSize *= 2;
    if (numMerges <= 1) {
      break;
    }
  }
  return head;
}

/**
 * Link two polygon vertices with a bridge.
 *
 * If the vertices belong to the same ring, it splits polygon into two. If one
 * belongs to the outer ring and another to a hole, it merges it into a single
 * ring.
 */
function splitPolygon<T extends Point>(a: Node<T>, b: Node<T>): Node<T> {
  const a2 = new Node(a.i, a.point);
  const b2 = new Node(b.i, b.point);
  const an = a.next;
  const bp = b.prev;

  a.next = b;
  b.prev = a;

  a2.next = an;
  an.prev = a2;

  b2.next = a2;
  a2.prev = b2;

  bp.next = b2;
  b2.prev = bp;

  return b2;
}

/** Go through all polygon nodes and cure small local self-intersections. */
function cureLocalIntersections<T extends Point>(
  start: Node<T>,
  triangles: Triangle<T>[],
): Node<T> | null {
  let p = start;
  for (;;) {
    const a = p.prev;
    const b = p.next.next;

    if (
      !equals(a, b) && // true equals
      intersects(a, p, p.next, b) &&
      locallyInside(a, b) &&
      locallyInside(b, a)
    ) {
      triangles.push([a.point, p.point, b.point]);
      // remove two nodes involved
      removeNode(p);
      removeNode(p.next);
      p = start = b;
    }

    p = p.next;
    if (p === start) {
      break;
    }
  }
  return filterPoints(p);
}

/** Try splitting polygon into two and triangulate them independently. */
function splitEarcut<T extends Point>(
  start: Node<T>,
  triangles: Triangle<T>[],
  minX: number,
  minY: number,
  invSize: number,
): void {
  // look for a valid diagonal that divides the polygon into two
  let a = start;
  for (;;) {
    let b = a.next.next;
    while (b !== a.prev) {
      if (a.i !== b.i && isValidDiagonal(a, b)) {
        // split the polygon in two by the diagonal
        let c = splitPolygon(a, b);

        // filter collinear points around the cuts
        a = filterPoints(a, a.next)!;
        c = filterPoints(c, c.next)!;

        // run earcut on each half
        earcutLinked(a, triangles, minX, minY, invSize, 0);
        earcutLinked(c, triangles, minX, minY, invSize, 0);
        return;
      }
      b = b.next;
    }
    a = a.next;
    if (a === start) {
      break;
    }
  }
}

/** David Eberly's algorithm for finding a bridge between hole and outer polygon. */
function findHoleBridge<T extends Point>(
  hole: Node<T>,
  outerNode: Node<T>,
): Node<T> | null {
  let p = outerNode;
  const hx = hole.x;
  const hy = hole.y;
  let qx = -Infinity;
  let m: Node<T> | null = null;
  // find a segment intersected by a ray from the hole's leftmost point to the
  // left; segment's endpoint with lesser x will be potential connection point
  for (;;) {
    if (p.y >= hy && hy >= p.next.y && p.next.y !== p.y) {
      const x = p.x + ((hy - p.y) * (p.next.x - p.x)) / (p.next.y - p.y);
      if (hx >= x && x > qx) {
        qx = x;
        m = p.x < p.next.x ? p : p.next;
        if (x === hx) {
          // hole touches outer segment; pick leftmost endpoint
          return m;
        }
      }
    }
    p = p.next;
    if (p === outerNode) {
      break;
    }
  }

  if (m === null) {
    return null;
  }

  // look for points inside the triangle of hole point, segment intersection and
  // endpoint; if there are no points found, we have a valid connection;
  // otherwise choose the point of the minimum angle with the ray as connection
  // point
  const stop = m;
  const mx = m.x;
  const my = m.y;
  let tanMin = Infinity;
  p = m;

  for (;;) {
    if (
      hx >= p.x &&
      p.x >= mx &&
      hx !== p.x &&
      pointInTriangle(
        hy < my ? hx : qx,
        hy,
        mx,
        my,
        hy < my ? qx : hx,
        hy,
        p.x,
        p.y,
      )
    ) {
      const tan = Math.abs(hy - p.y) / (hx - p.x); // tangential

      if (
        locallyInside(p, hole) &&
        (tan < tanMin ||
          (tan === tanMin &&
            (p.x > m.x || (p.x === m.x && sectorContainsSector(m, p)))))
      ) {
        m = p;
        tanMin = tan;
      }
    }

    p = p.next;
    if (p === stop) {
      break;
    }
  }
  return m;
}

/** Check if a polygon diagonal is locally inside the polygon. */
function locallyInside<T extends Point>(a: Node<T>, b: Node<T>): boolean {
  return area(a.prev, a, a.next) < 0
    ? area(a, b, a.next) >= 0 && area(a, a.prev, b) >= 0
    : area(a, b, a.prev) < 0 || area(a, a.next, b) < 0;
}

/** Check if the middle point of a polygon diagonal is inside the polygon. */
function middleInside<T extends Point>(a: Node<T>, b: Node<T>): boolean {
  let p = a;
  let inside = false;
  const px = (a.x + b.x) / 2;
  const py = (a.y + b.y) / 2;
  for (;;) {
    if (
      p.y > py !== p.next.y > py &&
      p.next.y !== p.y &&
      px < ((p.next.x - p.x) * (py - p.y)) / (p.next.y - p.y) + p.x
    ) {
      inside = !inside;
    }
    p = p.next;
    if (p === a) {
      break;
    }
  }
  return inside;
}
