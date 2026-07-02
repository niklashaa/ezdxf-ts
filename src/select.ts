// Port of upstream/src/ezdxf/select.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License

import type { DXFEntity } from "./entities/index.js";
import {
  Vec2,
  Vec3,
  type UVec,
  BoundingBox,
  BoundingBox2d,
  isPointInPolygon2d,
} from "./math/index.js";
import { CohenSutherlandLineClipping2d } from "./math/clipping.js";
import { RTree } from "./math/rtree.js";
import { EntityQuery } from "./query.js";
import * as bbox from "./bboxRoot.js";

/**
 * AbstractBaseClass for selection shapes.
 *
 * It is guaranteed that all methods get an entityBbox which has data!
 */
export abstract class SelectionShape {
  abstract isInsideBbox(entityBbox: BoundingBox2d): boolean;
  abstract isOutsideBbox(entityBbox: BoundingBox2d): boolean;
  abstract isOverlappingBbox(entityBbox: BoundingBox2d): boolean;
}

/**
 * This selection shape tests entities against a rectangular and axis-aligned 2D
 * window. All entities are projected on the xy-plane.
 *
 * @param p1 first corner of the window
 * @param p2 second corner of the window
 */
export class Window extends SelectionShape {
  private _bbox: BoundingBox2d;

  constructor(p1: UVec, p2: UVec) {
    super();
    this._bbox = new BoundingBox2d([p1, p2]);
  }

  isInsideBbox(entityBbox: BoundingBox2d): boolean {
    return this._bbox.contains(entityBbox);
  }

  isOutsideBbox(entityBbox: BoundingBox2d): boolean {
    return !this._bbox.hasOverlap(entityBbox);
  }

  isOverlappingBbox(entityBbox: BoundingBox2d): boolean {
    return this._bbox.hasOverlap(entityBbox);
  }
}

/**
 * This selection shape tests entities against a circle. All entities are
 * projected on the xy-plane.
 *
 * @param center center of the circle
 * @param radius radius of the circle
 */
export class Circle extends SelectionShape {
  private _center: Vec2;
  private _radius: number;
  private _bbox: BoundingBox2d;

  constructor(center: UVec, radius: number) {
    super();
    this._center = new Vec2(center);
    this._radius = radius;
    const rVec = new Vec2(this._radius, this._radius);
    this._bbox = new BoundingBox2d([
      this._center.sub(rVec),
      this._center.add(rVec),
    ]);
  }

  private _isVertexInside(v: Vec2): boolean {
    return this._center.distance(v) <= this._radius;
  }

  isInsideBbox(entityBbox: BoundingBox2d): boolean {
    return entityBbox.rectVertices().every((v) => this._isVertexInside(v));
  }

  isOutsideBbox(entityBbox: BoundingBox2d): boolean {
    return !this.isOverlappingBbox(entityBbox);
  }

  isOverlappingBbox(entityBbox: BoundingBox2d): boolean {
    if (!this._bbox.hasOverlap(entityBbox)) {
      return false;
    }
    if (entityBbox.rectVertices().some((v) => this._isVertexInside(v))) {
      return true;
    }
    return this._isVertexInside(entityBbox.center);
  }
}

/**
 * This selection shape tests entities against an arbitrary closed polygon. All
 * entities are projected on the xy-plane. Complex **concave** polygons may not
 * work as expected.
 */
export class Polygon extends SelectionShape {
  private _vertices: Vec2[];
  private _bbox: BoundingBox2d;

  constructor(vertices: Iterable<UVec>) {
    super();
    const v = Vec2.list(vertices);
    if (v.length < 3) {
      throw new Error("3 or more vertices required");
    }
    if (v[0]!.isclose(v[v.length - 1]!)) {
      v.pop(); // open polygon
    }
    if (v.length < 3) {
      throw new Error("3 or more vertices required");
    }
    this._vertices = v;
    this._bbox = new BoundingBox2d(this._vertices);
  }

  private _hasIntersection(extmin: Vec2, extmax: Vec2): boolean {
    const cs = new CohenSutherlandLineClipping2d(extmin, extmax);
    const vertices = this._vertices;
    for (let index = 0; index < vertices.length; index++) {
      const end = vertices[index]!;
      const start = vertices[index === 0 ? vertices.length - 1 : index - 1]!;
      if (cs.clipLine(start, end).length > 0) {
        return true;
      }
    }
    return false;
  }

  isInsideBbox(entityBbox: BoundingBox2d): boolean {
    if (!this._bbox.hasOverlap(entityBbox)) {
      return false;
    }
    if (
      entityBbox
        .rectVertices()
        .some((v) => isPointInPolygon2d(v, this._vertices) < 0) // outside
    ) {
      return false;
    }

    // Additional test for concave polygons. This may not cover all concave
    // polygons. Is any point of the polygon (strict) inside the entity bbox?
    const [minX, minY] = [entityBbox.extmin.x, entityBbox.extmin.y];
    const [maxX, maxY] = [entityBbox.extmax.x, entityBbox.extmax.y];
    // strict inside test: points on the boundary line do not count as inside
    return !this._vertices.some(
      (v) => minX < v.x && v.x < maxX && minY < v.y && v.y < maxY,
    );
  }

  isOutsideBbox(entityBbox: BoundingBox2d): boolean {
    return !this.isOverlappingBbox(entityBbox);
  }

  isOverlappingBbox(entityBbox: BoundingBox2d): boolean {
    if (!this._bbox.hasOverlap(entityBbox)) {
      return false;
    }
    if (
      entityBbox
        .rectVertices()
        .some((v) => isPointInPolygon2d(v, this._vertices) >= 0) // inside or on boundary
    ) {
      return true;
    }
    // special case: all bbox corners are outside the polygon but bbox edges may
    // intersect the polygon
    return this._hasIntersection(entityBbox.extmin, entityBbox.extmax);
  }
}

/**
 * Selects entities whose bounding box lies within the selection shape.
 */
export function bboxInside(
  shape: SelectionShape,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  return selectByBbox(entities, (b) => shape.isInsideBbox(b), opts.cache ?? null);
}

/**
 * Selects entities whose bounding box is completely outside the selection shape.
 */
export function bboxOutside(
  shape: SelectionShape,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  return selectByBbox(entities, (b) => shape.isOutsideBbox(b), opts.cache ?? null);
}

/**
 * Selects entities whose bounding box overlaps the selection shape.
 */
export function bboxOverlap(
  shape: SelectionShape,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  return selectByBbox(
    entities,
    (b) => shape.isOverlappingBbox(b),
    opts.cache ?? null,
  );
}

/**
 * Calculates the bounding box for each entity and returns all entities for
 * which the test function returns `true`.
 */
export function selectByBbox(
  entities: Iterable<DXFEntity>,
  testFunc: (b: BoundingBox2d) => boolean,
  cache: bbox.Cache | null = null,
): EntityQuery {
  const selection: DXFEntity[] = [];

  for (const entity of entities) {
    const extents = bbox.extents([entity], { fast: true, cache });
    if (!extents.hasData) {
      continue;
    }
    if (testFunc(new BoundingBox2d(extents))) {
      selection.push(entity);
    }
  }
  return new EntityQuery(selection);
}

/**
 * Selects entities whose bounding box intersects an open polyline.
 *
 * All entities are projected on the xy-plane. A single point can not be selected
 * by a fence polyline by definition.
 */
export function bboxCrossesFence(
  vertices: Iterable<UVec>,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  const _vertices = Vec2.list(vertices);
  if (_vertices.length < 2) {
    throw new Error("2 or more vertices required");
  }
  const _bbox = new BoundingBox2d(_vertices);

  const isCrossing = (entityBbox: BoundingBox2d): boolean => {
    if (!_bbox.hasOverlap(entityBbox)) {
      return false;
    }
    if (_vertices.some((v) => entityBbox.inside(v))) {
      return true;
    }
    // All fence vertices are outside the entity bbox, but fence edges may
    // intersect the entity bbox.
    const extmin = entityBbox.extmin;
    const extmax = entityBbox.extmax;
    if (extmin.isclose(extmax)) {
      // is point
      return false; // by definition
    }
    const cs = new CohenSutherlandLineClipping2d(extmin, extmax);
    for (let i = 0; i < _vertices.length - 1; i++) {
      if (cs.clipLine(_vertices[i]!, _vertices[i + 1]!).length > 0) {
        return true;
      }
    }
    return false;
  };

  return selectByBbox(entities, isCrossing, opts.cache ?? null);
}

/**
 * Selects entities where the selection point lies within the bounding box. All
 * entities are projected on the xy-plane.
 */
export function pointInBbox(
  location: UVec,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  const point = new Vec2(location);
  const isCrossing = (entityBbox: BoundingBox2d): boolean => {
    return entityBbox.inside(point);
  };
  return selectByBbox(entities, isCrossing, opts.cache ?? null);
}

/**
 * Selects elements that are directly or indirectly connected to each other by
 * overlapping bounding boxes. The selection begins at the specified starting
 * element.
 *
 * Warning: the current implementation has a complexity of O(n²).
 */
export function bboxChained(
  start: DXFEntity,
  entities: Iterable<DXFEntity>,
  opts: { cache?: bbox.Cache | null } = {},
): EntityQuery {
  let cache = opts.cache ?? null;
  const getBbox2d = (entity: DXFEntity): BoundingBox2d => {
    return new BoundingBox2d(bbox.extents([entity], { fast: true, cache }));
  };

  if (cache === null) {
    cache = new bbox.Cache();
  }
  // preserve insertion order and identity like Python's dict[DXFEntity, bbox]:
  const selected = new Map<DXFEntity, BoundingBox2d>();
  selected.set(start, getBbox2d(start));

  const entitiesList = [...entities];
  let restart = true;
  while (restart) {
    restart = false;
    for (const entity of entitiesList) {
      if (selected.has(entity)) {
        continue;
      }
      const entityBbox = getBbox2d(entity);
      for (const selectedBbox of selected.values()) {
        if (entityBbox.hasOverlap(selectedBbox)) {
          selected.set(entity, entityBbox);
          restart = true;
          break;
        }
      }
    }
  }

  return new EntityQuery(selected.keys());
}

/** R-tree detection vertex carrying the owning entity's uid. */
class RTreeVtx extends Vec2 {
  uid = 0;
}

function detectionVertex(location: Vec2, uid: number): RTreeVtx {
  const vertex = new RTreeVtx(location);
  vertex.uid = uid;
  return vertex;
}

/**
 * **Spatial Search Index for DXF Entities**
 *
 * This class implements a spatial search index for DXF entities based on their
 * bounding boxes except for POINT and LINE. It operates strictly within the
 * two-dimensional (2D) space of the xy-plane. The index is built once and cannot
 * be extended afterward.
 *
 * The index can be used to pre-select DXF entities from a certain area to reduce
 * the search space for other selection tools of this module.
 */
export class PlanarSearchIndex {
  cache: bbox.Cache;
  private _entities = new Map<number, DXFEntity>();
  private _searchTree: RTree;
  private _uidCounter = 0;

  constructor(
    entities: Iterable<DXFEntity>,
    cache: bbox.Cache | null = null,
    maxNodeSize = 5, // Change only if you know what you do!
  ) {
    this.cache = cache ?? new bbox.Cache();
    const detectionVertices: RTreeVtx[] = [];
    for (const entity of entities) {
      const detectionPoints = this.detectionPoints(entity);
      if (detectionPoints.length === 0) {
        continue;
      }

      const uid = this._uidCounter++;
      this._entities.set(uid, entity);
      for (const pnt of detectionPoints) {
        detectionVertices.push(detectionVertex(pnt, uid));
      }
    }
    this._searchTree = new RTree(
      detectionVertices,
      Math.max(5, Math.trunc(maxNodeSize)),
    );
  }

  /**
   * Returns the detection points for a given DXF entity.
   *
   * The detection points must be 2D points projected onto the xy-plane (ignore
   * z-axis). This implementation returns the corner vertices of the entity
   * bounding box.
   *
   * Override this method to return more sophisticated detection points.
   */
  detectionPoints(entity: DXFEntity): Vec2[] {
    const dxftype = entity.dxftype();
    if (dxftype === "POINT") {
      return [new Vec2(entity.dxf.getDefault("location") as UVec)];
    }
    if (dxftype === "LINE") {
      return [
        new Vec2(entity.dxf.getDefault("start") as UVec),
        new Vec2(entity.dxf.getDefault("end") as UVec),
      ];
    }

    const box2d = new BoundingBox2d(
      bbox.extents([entity], { fast: true, cache: this.cache }),
    );
    if (box2d.hasData) {
      return [...box2d.rectVertices()];
    }
    return [];
  }

  /**
   * Returns all DXF entities that have at least one detection point located
   * around `center` with a max. distance of `radius`.
   */
  detectionPointInCircle(center: UVec, radius: number): DXFEntity[] {
    const detectionVertices = this._searchTree.pointsInSphere(
      new Vec2(center),
      radius,
    );
    const uids = new Set<number>();
    for (const v of detectionVertices) {
      uids.add((v as RTreeVtx).uid);
    }
    return [...uids].map((uid) => this._entities.get(uid)!);
  }

  /**
   * Returns all DXF entities that have at least one detection point located
   * inside or at the border of the rectangle defined by the two given corner
   * points.
   */
  detectionPointInRect(p1: UVec, p2: UVec): DXFEntity[] {
    const detectionVertices = this._searchTree.pointsInBbox(
      new BoundingBox([new Vec2(p1), new Vec2(p2)]),
    );
    const uids = new Set<number>();
    for (const v of detectionVertices) {
      uids.add((v as RTreeVtx).uid);
    }
    return [...uids].map((uid) => this._entities.get(uid)!);
  }
}
