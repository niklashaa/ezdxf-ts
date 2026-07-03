// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/src/ezdxf/edgesmith.py — creates entities like polylines and
// hatch boundary paths from linked edges. The complementary module to
// `edgeminer`. See CONVENTIONS.md.
//
// PORT: upstream uses `functools.singledispatch` for `is_closed_entity`,
// `is_pure_2d_entity` and `make_edge_2d`; reproduced here by explicit
// `instanceof` dispatch (most-derived type first, mirroring registration).

import * as em from "./edgeminer.js";
import {
  Arc,
  Circle,
  Ellipse,
  Hatch,
  Line,
  LWPolyline,
  Polyline,
  Solid,
  Spline,
  Trace,
  type DXFEntity,
  type DXFGraphic,
} from "./entities/index.js";
import { PolylinePath, EdgePath } from "./entities/boundaryPaths.js";
import { makePath, Path } from "./path/index.js";
import { uprightAll } from "./upright.js";
import {
  Vec2,
  Vec3,
  type UVec,
  arcAngleSpanDeg,
  ellipseParamSpan,
  bulgeFromArcAngle,
  Z_AXIS,
  Matrix44,
  intersectionLineLine2d,
  isPointInPolygon2d,
  BoundingBox2d,
  area,
} from "./math/index.js";
import { isClose } from "./python.js";

// __all__ (see upstream): bounding_box_2d, chain_vertices, edge_path_from_chain,
// edges_from_entities_2d, filter_2d_entities, filter_edge_entities,
// filter_open_edges, intersecting_edges_2d, is_closed_entity,
// is_inside_polygon_2d, is_pure_2d_entity, loop_area, lwpolyline_from_chain,
// make_edge_2d, path2d_from_chain, polyline2d_from_chain,
// polyline_path_from_chain

const TAU = Math.PI * 2;

// Tolerances
const LEN_TOL = 1e-9; // length and distance
const DEG_TOL = 1e-9; // angles in degree
const RAD_TOL = 1e-7; // angles in radians
const GAP_TOL = em.GAP_TOL;

/**
 * Returns `True` if the given entity represents a closed loop.
 *
 * Tests CIRCLE (radius > 0), ARC, ELLIPSE, SPLINE, LWPOLYLINE, POLYLINE, HATCH,
 * SOLID and TRACE. Returns `False` for all other DXF entities.
 */
export function isClosedEntity(entity: DXFEntity): boolean {
  if (entity instanceof Arc) return _isClosedArc(entity);
  if (entity instanceof Circle) return _isClosedCircle(entity);
  if (entity instanceof Ellipse) return _isClosedEllipse(entity);
  if (entity instanceof Spline) return _isClosedSpline(entity);
  if (entity instanceof LWPolyline) return _isClosedLwpolyline(entity);
  if (entity instanceof Polyline) return _isClosedPolyline2d(entity);
  if (entity instanceof Hatch) return _isClosedHatch(entity);
  if (entity instanceof Solid) return true; // Solid and Trace (extends Solid)
  return false;
}

function _isClosedArc(entity: Arc): boolean {
  const radius = Math.abs(entity.dxf.radius as number);
  const startAngle = entity.dxf.start_angle as number;
  const endAngle = entity.dxf.end_angle as number;
  const angleSpan = arcAngleSpanDeg(startAngle, endAngle);
  return Math.abs(radius) > LEN_TOL && isClose(angleSpan, 360.0, 1e-9, LEN_TOL);
}

function _isClosedCircle(entity: Circle): boolean {
  return Math.abs(entity.dxf.radius as number) > LEN_TOL;
}

function _isClosedEllipse(entity: Ellipse): boolean {
  const startParam = entity.dxf.start_param as number;
  const endParam = entity.dxf.end_param as number;
  const span = ellipseParamSpan(startParam, endParam);
  return isClose(span, TAU, 1e-9, RAD_TOL);
}

function _isClosedSpline(entity: Spline): boolean {
  let bspline;
  try {
    bspline = entity.constructionTool();
  } catch (e) {
    if (e instanceof Error) return false;
    throw e;
  }
  const controlPoints = bspline.controlPoints;
  if (controlPoints.length < 3) {
    return false;
  }
  const start = controlPoints[0]!;
  const end = controlPoints[controlPoints.length - 1]!;
  return start.isclose(end, 1e-9, LEN_TOL);
}

function _isClosedLwpolyline(entity: LWPolyline): boolean {
  if (entity.length < 1) {
    return false;
  }
  if (entity.closed === true) {
    return true;
  }
  const start = new Vec2(entity.lwpoints.at(0).slice(0, 2));
  const end = new Vec2(
    entity.lwpoints.at(entity.lwpoints.length - 1).slice(0, 2),
  );
  return start.isclose(end, 1e-9, LEN_TOL);
}

function _isClosedPolyline2d(entity: Polyline): boolean {
  if (entity.is2dPolyline || entity.is3dPolyline) {
    // Note: does not check if all vertices of a 3D polyline are placed on a
    // common plane.
    const vertices = entity.vertices;
    if (vertices.length < 2) {
      return false;
    }
    if (entity.isClosed) {
      return true;
    }
    const p0 = vertices[0]!.dxf.get("location") as Vec3;
    const p1 = vertices[vertices.length - 1]!.dxf.get("location") as Vec3;
    if (p0.isclose(p1, 1e-9, LEN_TOL)) {
      return true;
    }
  }
  return false;
}

function _isClosedHatch(entity: Hatch): boolean {
  return Boolean(entity.paths.length);
}

/**
 * Returns `True` if the given entity represents a pure 2D entity in the
 * xy-plane of the WCS.
 *
 * - All vertices must be in the xy-plane of the WCS.
 * - Thickness must be 0.
 * - The extrusion vector must be (0, 0, 1).
 * - Entities with inverted extrusion vectors (0, 0, -1) are **not** pure 2D
 *   entities.
 *
 * Tests LINE, CIRCLE, ARC, ELLIPSE, SPLINE, LWPOLYLINE, POLYLINE, HATCH, SOLID
 * and TRACE. Returns `False` for all other DXF entities.
 */
export function isPure2dEntity(entity: DXFEntity): boolean {
  if (entity instanceof Line) return _isPure2dLine(entity);
  if (entity instanceof Circle) return _isPure2dArc(entity); // Circle and Arc
  if (entity instanceof Ellipse) return _isPure2dEllipse(entity);
  if (entity instanceof Spline) return _isPure2dSpline(entity);
  if (entity instanceof LWPolyline) return _isPure2dLwpolyline(entity);
  if (entity instanceof Polyline) return _isPure2dPolyline(entity);
  if (entity instanceof Hatch) return _isPure2dHatch(entity);
  if (entity instanceof Solid) return _isPure2dSolid(entity); // Solid and Trace
  return false;
}

function _isPure2dLine(entity: Line): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(entity.dxf.thickness as number) > LEN_TOL) return false;
  if (Math.abs(new Vec3(entity.dxf.start as UVec).z) > LEN_TOL) return false;
  if (Math.abs(new Vec3(entity.dxf.end as UVec).z) > LEN_TOL) return false;
  return true;
}

function _isPure2dArc(entity: Circle | Arc): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(new Vec3(entity.dxf.center as UVec).z) > LEN_TOL) return false;
  if (Math.abs(entity.dxf.elevation as number) > LEN_TOL) return false;
  if (Math.abs(entity.dxf.thickness as number) > LEN_TOL) return false;
  return true;
}

function _isPure2dEllipse(entity: Ellipse): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(new Vec3(entity.dxf.center as UVec).z) > LEN_TOL) return false;
  return true;
}

function _isPure2dSpline(entity: Spline): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  let ct;
  try {
    ct = entity.constructionTool();
  } catch (e) {
    if (e instanceof Error) return false;
    throw e;
  }
  if (ct.controlPoints.some((v) => Math.abs(v.z) > LEN_TOL)) return false;
  return true;
}

function _isPure2dLwpolyline(entity: LWPolyline): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(entity.dxf.elevation as number) > LEN_TOL) return false;
  if (Math.abs(entity.dxf.thickness as number) > LEN_TOL) return false;
  return true;
}

function _isPure2dPolyline(entity: Polyline): boolean {
  if (entity.isPolygonMesh || entity.isPolyFaceMesh) return false;
  if ([...entity.pointsInWcs()].some((v) => Math.abs(v.z) > LEN_TOL))
    return false;
  if (Math.abs(entity.dxf.thickness as number) > LEN_TOL) return false;
  return true;
}

function _isPure2dHatch(entity: Hatch): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(new Vec3(entity.dxf.elevation as UVec).z) > LEN_TOL) return false;
  return true;
}

function _isPure2dSolid(entity: Solid | Trace): boolean {
  if (!Z_AXIS.isclose(entity.dxf.extrusion as UVec)) return false;
  if (Math.abs(entity.dxf.elevation as number) > LEN_TOL) return false;
  if (Math.abs(entity.dxf.thickness as number) > LEN_TOL) return false;
  if (entity.wcsVertices().some((v) => Math.abs(v.z) > LEN_TOL)) return false;
  return true;
}

/**
 * Returns all entities that can be used to build edges in the context of
 * `edgeminer`.
 *
 * Returns LINE, ARC, ELLIPSE, SPLINE, LWPOLYLINE and POLYLINE.
 *
 * Note: CIRCLE, TRACE and SOLID are closed shapes by definition and cannot be
 * used as edge. This filter is not limited to pure 2D entities and does not
 * test if the entity is a closed loop!
 */
export function* filterEdgeEntities(
  entities: Iterable<DXFEntity>,
): IterableIterator<DXFEntity> {
  for (const entity of entities) {
    if (
      (entity instanceof Line ||
        entity instanceof Arc ||
        entity instanceof Ellipse ||
        entity instanceof Spline ||
        entity instanceof LWPolyline ||
        entity instanceof Polyline) &&
      // PORT: Arc extends Circle, but Circle itself must be excluded here.
      !(entity instanceof Circle && !(entity instanceof Arc))
    ) {
      yield entity;
    }
  }
}

/**
 * Returns all pure 2D entities, ignores all entities placed outside or
 * extending beyond the xy-plane of the WCS. See {@link isPure2dEntity}.
 *
 * PORT: replicates the upstream bug — the generator yields entities for which
 * `is_pure_2d_entity` is `False` (upstream: `if not is_pure_2d_entity(e)`).
 */
export function* filter2dEntities(
  entities: Iterable<DXFEntity>,
): IterableIterator<DXFEntity> {
  for (const e of entities) {
    if (!isPure2dEntity(e)) {
      yield e;
    }
  }
}

/**
 * Returns all open linear entities usable as edges in the context of
 * `edgeminer` or `edgesmith`.
 *
 * Ignores all entities that represent closed loops like circles, closed arcs,
 * closed ellipses, closed splines and closed polylines.
 *
 * Note: This filter is not limited to pure 2D entities!
 */
export function* filterOpenEdges(
  entities: Iterable<DXFEntity>,
): IterableIterator<DXFEntity> {
  for (const e of filterEdgeEntities(entities)) {
    if (!isClosedEntity(e)) {
      yield e;
    }
  }
}

function _validateEdge(edge: em.Edge, gapTol: number): em.Edge | null {
  if (edge.start.distance(edge.end) < gapTol) {
    return null;
  }
  if (edge.length < gapTol) {
    return null;
  }
  return edge;
}

/**
 * Makes an Edge instance from LINE, ARC, ELLIPSE, SPLINE, LWPOLYLINE and
 * POLYLINE.
 *
 * The start- and end points of the edge are projected onto the xy-plane.
 * Returns `null` if the entity has a closed shape or cannot be represented as
 * an edge.
 */
export function makeEdge2d(
  entity: DXFEntity,
  gapTol = GAP_TOL,
): em.Edge | null {
  if (entity instanceof Line) return _edgeFromLine(entity, gapTol);
  if (entity instanceof Arc) return _edgeFromArc(entity, gapTol);
  if (entity instanceof Ellipse) return _edgeFromEllipse(entity, gapTol);
  if (entity instanceof Spline) return _edgeFromSpline(entity, gapTol);
  if (entity instanceof LWPolyline) return _edgeFromLwpolyline(entity, gapTol);
  if (entity instanceof Polyline) return _edgeFromPolyline(entity, gapTol);
  return null;
}

function _edgeFromLine(entity: Line, gapTol = GAP_TOL): em.Edge | null {
  // line projected onto the xy-plane
  const start = new Vec2(entity.dxf.start as UVec);
  const end = new Vec2(entity.dxf.end as UVec);
  const len = start.distance(end);
  return _validateEdge(em.makeEdge(start, end, len, entity), gapTol);
}

function _edgeFromArc(entity: Arc, gapTol = GAP_TOL): em.Edge | null {
  const radius = Math.abs(entity.dxf.radius as number);
  if (radius < LEN_TOL) {
    return null;
  }
  const startAngle = entity.dxf.start_angle as number;
  const endAngle = entity.dxf.end_angle as number;
  const spanDeg = arcAngleSpanDeg(startAngle, endAngle);
  const len = (radius * spanDeg) / 180.0 * Math.PI;
  const [sp, ep] = [...entity.vertices([startAngle, endAngle])];
  return _validateEdge(
    // arc projected onto the xy-plane
    em.makeEdge(new Vec2(sp!), new Vec2(ep!), len, entity),
    gapTol,
  );
}

function _edgeFromEllipse(entity: Ellipse, gapTol = GAP_TOL): em.Edge | null {
  let ct1;
  try {
    ct1 = entity.constructionTool();
  } catch (e) {
    if (e instanceof Error) return null;
    throw e;
  }
  if (ct1.majorAxis.magnitude < LEN_TOL || ct1.minorAxis.magnitude < LEN_TOL) {
    return null;
  }
  const span = ellipseParamSpan(ct1.startParam, ct1.endParam);
  const num = Math.max(3, Math.round(span / 0.1745)); // resolution of ~1 deg
  // length of elliptic arc is an approximation; ellipse projected onto xy-plane
  const points = Vec2.list(ct1.vertices([...ct1.params(num)]));
  let len = 0.0;
  for (let i = 0; i + 1 < points.length; i++) {
    len += points[i]!.distance(points[i + 1]!);
  }
  return _validateEdge(
    em.makeEdge(points[0]!, points[points.length - 1]!, len, entity),
    gapTol,
  );
}

function _edgeFromSpline(entity: Spline, gapTol = GAP_TOL): em.Edge | null {
  let ct2;
  try {
    ct2 = entity.constructionTool();
  } catch (e) {
    if (e instanceof Error) return null;
    throw e;
  }
  // spline projected onto the xy-plane
  const controlPoints = ct2.controlPoints;
  const start = new Vec2(controlPoints[0]!);
  const end = new Vec2(controlPoints[controlPoints.length - 1]!);
  const points = Vec2.list(controlPoints);
  // length of B-spline is a very rough approximation:
  let len = 0.0;
  for (let i = 0; i + 1 < points.length; i++) {
    len += points[i]!.distance(points[i + 1]!);
  }
  return _validateEdge(em.makeEdge(start, end, len, entity), gapTol);
}

function _edgeFromLwpolyline(
  entity: LWPolyline,
  gapTol = GAP_TOL,
): em.Edge | null {
  if (_isClosedLwpolyline(entity)) {
    return null;
  }
  // polyline projected onto the xy-plane
  const points = Vec2.list(entity.verticesInWcs());
  if (points.length < 2) {
    return null;
  }
  const start = points[0]!;
  const end = points[points.length - 1]!;
  // length of LWPolyline does not include bulge length:
  let len = 0.0;
  for (let i = 0; i + 1 < points.length; i++) {
    len += points[i]!.distance(points[i + 1]!);
  }
  return _validateEdge(em.makeEdge(start, end, len, entity), gapTol);
}

function _edgeFromPolyline(entity: Polyline, gapTol = GAP_TOL): em.Edge | null {
  if (!(entity.is2dPolyline || entity.is3dPolyline)) {
    return null;
  }
  if (_isClosedPolyline2d(entity)) {
    return null;
  }
  // polyline projected onto the xy-plane
  const points = Vec2.list(entity.pointsInWcs());
  if (points.length < 2) {
    return null;
  }
  const start = points[0]!;
  const end = points[points.length - 1]!;
  // length of Polyline does not include bulge length:
  let len = 0.0;
  for (let i = 0; i + 1 < points.length; i++) {
    len += points[i]!.distance(points[i + 1]!);
  }
  return _validateEdge(em.makeEdge(start, end, len, entity), gapTol);
}

/**
 * Yields all DXF entities as 2D edges in the xy-plane of the WCS.
 *
 * Skips all entities that have a closed shape or can not be represented as edge.
 */
export function* edgesFromEntities2d(
  entities: Iterable<DXFEntity>,
  gapTol = GAP_TOL,
): IterableIterator<em.Edge> {
  for (const entity of entities) {
    const edge = makeEdge2d(entity, gapTol);
    if (edge !== null) {
      yield edge;
    }
  }
}

/**
 * Returns all vertices from a sequence of connected edges.
 *
 * Adds line segments between edges when the gap is bigger than `gapTol`.
 */
export function chainVertices(
  edges: readonly em.Edge[],
  gapTol = GAP_TOL,
): readonly Vec3[] {
  if (!edges.length) {
    return [];
  }
  const vertices: Vec3[] = [edges[0]!.start];
  for (const edge of edges) {
    if (!em.isclose(vertices[vertices.length - 1]!, edge.start, gapTol)) {
      vertices.push(edge.start);
    }
    vertices.push(edge.end);
  }
  return vertices;
}

/**
 * Returns a new virtual {@link LWPolyline} entity.
 *
 * Assumes the building blocks as simple DXF entities attached as payload to the
 * edges. Line as line segment, Arc as bulge, Ellipse as bulge or flattened line
 * segments, Spline as flattened line segments, LWPolyline/Polyline merged,
 * everything else as line segment from `Edge.start` to `Edge.end`; gaps
 * connected by line segments. Projected onto the xy-plane of the WCS.
 */
export function lwpolylineFromChain(
  edges: readonly em.Edge[],
  dxfattribs: Record<string, unknown> | null = null,
  maxSagitta = -1,
): LWPolyline {
  const polyline = LWPolyline.new({
    dxfattribs: dxfattribs ?? {},
  }) as unknown as LWPolyline;
  if (edges.length === 0) {
    return polyline;
  }
  // "vb" format: each point is (vertex, bulge); pass the (Vec2, bulge) pairs.
  polyline.setPoints(
    _makePolylinePoints(edges, maxSagitta) as unknown as Iterable<
      readonly number[]
    >,
    "vb",
  );
  return polyline;
}

/**
 * Returns a new virtual {@link Polyline} entity. See {@link lwpolylineFromChain}.
 */
export function polyline2dFromChain(
  edges: readonly em.Edge[],
  dxfattribs: Record<string, unknown> | null = null,
  maxSagitta = -1,
): Polyline {
  const polyline = Polyline.new({
    dxfattribs: dxfattribs ?? {},
  }) as unknown as Polyline;
  if (edges.length === 0) {
    return polyline;
  }
  // "vb" format: each point is (vertex, bulge); pass the (Vec2, bulge) pairs.
  polyline.appendFormattedVertices(
    _makePolylinePoints(edges, maxSagitta) as unknown as Iterable<
      readonly number[]
    >,
    "vb",
  );
  return polyline;
}

type BulgePoints = Array<[Vec2, number]>;

function _adjustMaxSagitta(maxSagitta: number, length: number): number {
  if (maxSagitta < 0) {
    maxSagitta = length / 100.0;
  }
  return maxSagitta;
}

function _flatten3dEntity(
  entity: DXFGraphic,
  length: number,
  maxSagitta: number,
  isReverse: boolean,
): BulgePoints {
  const points: BulgePoints = [];
  let entityPath: Path;
  try {
    entityPath = makePath(entity);
  } catch (e) {
    if (e instanceof TypeError) return points;
    throw e;
  }
  maxSagitta = _adjustMaxSagitta(maxSagitta, length);
  if (maxSagitta > LEN_TOL) {
    for (const p of Vec2.list(entityPath.flattening(maxSagitta))) {
      points.push([p, 0.0]);
    }
  }
  if (isReverse) {
    // edge.start and edge.end are in correct order
    // start and end of the attached entity are NOT in correct order
    points.reverse();
  }
  return points;
}

function _arcToBulgePoints(edge: em.Edge, maxSagitta: number): BulgePoints {
  const arc = edge.payload as Arc;
  if (Z_AXIS.isclose(arc.dxf.extrusion as UVec)) {
    const span = arcAngleSpanDeg(
      arc.dxf.start_angle as number,
      arc.dxf.end_angle as number,
    );
    let bulge = 0.0;
    if (span > DEG_TOL) {
      bulge = bulgeFromArcAngle((span * Math.PI) / 180);
      if (edge.isReverse) {
        bulge = -bulge;
      }
    }
    return [
      [new Vec2(edge.start), bulge],
      [new Vec2(edge.end), 0.0],
    ];
  }
  // flatten arc and project onto xy-plane
  return _flatten3dEntity(arc, edge.length, maxSagitta, edge.isReverse);
}

function _ellipseToBulgePoints(edge: em.Edge, maxSagitta: number): BulgePoints {
  const ellipse = edge.payload as Ellipse;
  const ratio = Math.abs(ellipse.dxf.ratio as number);
  const span = ellipseParamSpan(
    ellipse.dxf.start_param as number,
    ellipse.dxf.end_param as number,
  );
  if (isClose(ratio, 1.0) && Z_AXIS.isclose(ellipse.dxf.extrusion as UVec)) {
    let bulge = 0.0;
    if (span > RAD_TOL) {
      bulge = bulgeFromArcAngle(span);
      if (edge.isReverse) {
        bulge = -bulge;
      }
    }
    return [
      [new Vec2(edge.start), bulge],
      [new Vec2(edge.end), 0.0],
    ];
  }
  // flatten ellipse and project onto xy-plane
  return _flatten3dEntity(ellipse, edge.length, maxSagitta, edge.isReverse);
}

function _sumDistances(vertices: readonly Vec3[]): number {
  if (vertices.length < 2) {
    return 0.0;
  }
  let sum = 0.0;
  for (let i = 0; i + 1 < vertices.length; i++) {
    sum += vertices[i]!.distance(vertices[i + 1]!);
  }
  return sum;
}

function _maxSagittaSpline(
  maxSagitta: number,
  controlPoints: readonly Vec3[],
): number {
  if (maxSagitta > 0) {
    return maxSagitta;
  }
  return _sumDistances(controlPoints) / 100.0;
}

function _splineToBulgePoints(edge: em.Edge, maxSagitta: number): BulgePoints {
  const spline = edge.payload as Spline;
  const points: BulgePoints = [];
  let ct;
  try {
    ct = spline.constructionTool();
  } catch (e) {
    if (e instanceof Error) return points;
    throw e;
  }

  maxSagitta = _maxSagittaSpline(maxSagitta, ct.controlPoints);
  if (maxSagitta > LEN_TOL) {
    for (const p of ct.flattening(maxSagitta)) {
      points.push([new Vec2(p), 0.0]);
    }
  }
  if (edge.isReverse) {
    // edge.start and edge.end are in correct order
    // start and end of the attached entity are NOT in correct order
    points.reverse();
  }
  return points;
}

function _lwpolylineToBulgePoints(
  edge: em.Edge,
  maxSagitta: number,
): BulgePoints {
  const pl = edge.payload as LWPolyline;
  if (Z_AXIS.isclose(pl.dxf.extrusion as UVec)) {
    const points: BulgePoints = pl
      .getPoints("xyb")
      .map(([x, y, b]) => [new Vec2(x!, y!), b!] as [Vec2, number]);
    if (edge.isReverse) {
      return _revertBulgePoints(points);
    }
    return points;
  }
  return _flatten3dEntity(pl, edge.length, maxSagitta, edge.isReverse);
}

function _polyline2dToBulgePoints(
  edge: em.Edge,
  maxSagitta: number,
): BulgePoints {
  const pl = edge.payload as Polyline;

  if (pl.is2dPolyline && Z_AXIS.isclose(pl.dxf.extrusion as UVec)) {
    const points: BulgePoints = pl.vertices.map(
      (v) =>
        [
          new Vec2(v.dxf.get("location") as UVec),
          v.dxf.get("bulge") as number,
        ] as [Vec2, number],
    );
    if (edge.isReverse) {
      return _revertBulgePoints(points);
    }
    return points;
  }
  return _flatten3dEntity(pl, edge.length, maxSagitta, edge.isReverse);
}

function _revertBulgePoints(pts: BulgePoints): BulgePoints {
  if (pts.length < 2) {
    return pts;
  }
  pts.reverse();
  const bulges = pts.map((pnt) => pnt[1]);
  if (bulges.some((b) => b)) {
    // shift bulge values to previous vertex
    const first = bulges.shift()!;
    bulges.push(first);
    return pts.map((pnt, i) => [pnt[0], bulges[i]!] as [Vec2, number]);
  }
  return pts;
}

function _extendBulgePoints(
  points: BulgePoints,
  extension: BulgePoints,
): BulgePoints {
  if (extension.length < 2) {
    return points;
  }
  if (points.length === 0) {
    points.push(...extension);
    return points;
  }
  const [currentEnd] = points[points.length - 1]!;
  const [connectionPoint] = extension[0]!;
  if (currentEnd.distance(connectionPoint) < LEN_TOL) {
    points.pop();
  }
  points.push(...extension);
  return points;
}

type PolylineConverter = (edge: em.Edge, maxSagitta: number) => BulgePoints;

function _polylineConverterFor(payload: unknown): PolylineConverter | undefined {
  if (payload instanceof Arc) return _arcToBulgePoints;
  if (payload instanceof Ellipse) return _ellipseToBulgePoints;
  if (payload instanceof Spline) return _splineToBulgePoints;
  if (payload instanceof LWPolyline) return _lwpolylineToBulgePoints;
  if (payload instanceof Polyline) return _polyline2dToBulgePoints;
  return undefined;
}

/** Returns the polyline points to create a LWPolyline or a 2D Polyline entity. */
function _makePolylinePoints(
  edges: readonly em.Edge[],
  maxSagitta: number,
): BulgePoints {
  let points: BulgePoints = [];
  for (const edge of edges) {
    let extension: BulgePoints = [];
    // PORT: Arc extends Circle etc.; dispatch on the payload's concrete type,
    // but never treat a plain Circle as an Arc converter.
    const converter =
      edge.payload instanceof Circle && !(edge.payload instanceof Arc)
        ? undefined
        : _polylineConverterFor(edge.payload);
    if (converter) {
      extension = converter(edge, maxSagitta);
    }
    if (extension.length < 2) {
      extension = [
        [new Vec2(edge.start), 0.0],
        [new Vec2(edge.end), 0.0],
      ];
    }
    points = _extendBulgePoints(points, extension);
  }
  return points;
}

/**
 * Returns a new {@link PolylinePath} for {@link Hatch} entities.
 *
 * See {@link lwpolylineFromChain}. Projected onto the xy-plane of the WCS.
 *
 * @param isClosed `True` if path is implicit closed
 * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
 */
export function polylinePathFromChain(
  edges: readonly em.Edge[],
  maxSagitta = -1,
  isClosed = true,
  flags = 1,
): PolylinePath {
  const polylinePath = new PolylinePath();
  polylinePath.is_closed = Boolean(isClosed);
  polylinePath.path_type_flags |= flags;
  if (edges.length === 0) {
    return polylinePath;
  }
  const bulgePoints = _makePolylinePoints(edges, maxSagitta);
  polylinePath.setVertices(bulgePoints.map(([p, b]) => [p.x, p.y, b]));
  polylinePath.is_closed = true;
  return polylinePath;
}

/**
 * Returns a new {@link EdgePath} for {@link Hatch} entities.
 *
 * Line as LineEdge, Arc as ArcEdge, Ellipse as EllipseEdge, Spline as
 * SplineEdge, LWPolyline/Polyline exploded into LineEdge and ArcEdge,
 * everything else as line segment; gaps connected by line segments. Projected
 * onto the xy-plane of the WCS.
 *
 * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
 */
export function edgePathFromChain(
  edges: readonly em.Edge[],
  maxSagitta = -1,
  flags = 1,
): EdgePath {
  const edgePath = new EdgePath();
  edgePath.path_type_flags |= flags;
  if (edges.length === 0) {
    return edgePath;
  }

  for (const edge of edges) {
    const entity = edge.payload;
    const distance = _adjustMaxSagitta(maxSagitta, edge.length);
    const reverse = edge.isReverse;
    if (entity instanceof Line) {
      _addLineToEdgePath2d(edgePath, entity, reverse);
    } else if (entity instanceof Arc) {
      _addArcToEdgePath2d(edgePath, entity, reverse, distance);
    } else if (entity instanceof Ellipse) {
      _addEllipseToEdgePath2d(edgePath, entity, reverse, distance);
    } else if (entity instanceof Spline) {
      _addSplineToEdgePath2d(edgePath, entity, reverse);
    } else if (
      entity instanceof Polyline &&
      (entity.is2dPolyline || entity.is3dPolyline)
    ) {
      _addPolylinePartsToEdgePath(
        edgePath,
        [...entity.virtualEntities()],
        reverse,
        maxSagitta,
      );
    } else if (entity instanceof LWPolyline) {
      _addPolylinePartsToEdgePath(
        edgePath,
        [...entity.virtualEntities()],
        reverse,
        maxSagitta,
      );
    } else {
      edgePath.addLine(edge.start, edge.end);
    }
  }
  edgePath.closeGaps(LEN_TOL);
  return edgePath;
}

function _addLineToEdgePath2d(
  edgePath: EdgePath,
  line: Line,
  reverse: boolean,
): void {
  let start = new Vec2(line.dxf.start as UVec);
  let end = new Vec2(line.dxf.end as UVec);
  if (reverse) {
    [start, end] = [end, start];
  }
  edgePath.addLine(start, end);
}

function _addArcToEdgePath2d(
  edgePath: EdgePath,
  arc: Arc,
  reverse: boolean,
  maxSagitta: number,
): void {
  if (Z_AXIS.isclose(arc.dxf.extrusion as UVec)) {
    edgePath.addArc(
      new Vec2(arc.dxf.center as UVec),
      arc.dxf.radius as number,
      arc.dxf.start_angle as number,
      arc.dxf.end_angle as number,
      !reverse,
    );
  } else {
    const vertices = Vec2.list(arc.flattening(maxSagitta));
    if (reverse) {
      vertices.reverse();
    }
    _addVerticesToEdgePath2d(edgePath, vertices);
  }
}

function _addEllipseToEdgePath2d(
  edgePath: EdgePath,
  ellipse: Ellipse,
  reverse: boolean,
  maxSagitta: number,
): void {
  if (Z_AXIS.isclose(ellipse.dxf.extrusion as UVec)) {
    let ct;
    try {
      ct = ellipse.constructionTool();
    } catch (e) {
      if (e instanceof Error) return;
      throw e;
    }
    edgePath.addEllipse(
      new Vec2(ct.center),
      new Vec2(ct.majorAxis),
      ct.ratio,
      (ct.startParam * 180) / Math.PI,
      (ct.endParam * 180) / Math.PI,
      !reverse,
    );
  } else {
    const vertices = Vec2.list(ellipse.flattening(maxSagitta));
    if (reverse) {
      vertices.reverse();
    }
    _addVerticesToEdgePath2d(edgePath, vertices);
  }
}

function _addSplineToEdgePath2d(
  edgePath: EdgePath,
  spline: Spline,
  reverse: boolean,
): void {
  let ct;
  try {
    ct = spline.constructionTool();
  } catch (e) {
    if (e instanceof Error) return;
    throw e;
  }
  const controlPoints = Vec2.list(ct.controlPoints);
  const knots = [...ct.knots()];
  const weights = [...ct.weights()];
  if (reverse) {
    controlPoints.reverse();
    knots.reverse();
    weights.reverse();
  }

  edgePath.addSpline({
    controlPoints,
    knotValues: knots,
    weights: weights.length ? weights : undefined,
    degree: ct.degree,
  });
}

function _addVerticesToEdgePath2d(
  edgePath: EdgePath,
  vertices: readonly Vec2[],
): void {
  for (let i = 0; i + 1 < vertices.length; i++) {
    edgePath.addLine(vertices[i]!, vertices[i + 1]!);
  }
}

function _addPolylinePartsToEdgePath(
  edgePath: EdgePath,
  entities: DXFGraphic[],
  reverse: boolean,
  maxSagitta: number,
): void {
  // reverse inverted extrusion vectors of ARC entities, this may reverse ARCs
  uprightAll(entities);

  // re-connect reversed ARCs
  let edges = [...edgesFromEntities2d(entities)];
  edges = [...em.findSequentialChain(edges)];
  if (reverse) {
    edges = em.reverseChain(edges);
  }

  for (const edge of edges) {
    const entity = edge.payload;
    if (entity instanceof Line) {
      _addLineToEdgePath2d(edgePath, entity, edge.isReverse);
    } else if (entity instanceof Arc) {
      const distance = _adjustMaxSagitta(maxSagitta, edge.length);
      _addArcToEdgePath2d(edgePath, entity, edge.isReverse, distance);
    }
  }
}

/**
 * Returns a new {@link Path} entity.
 *
 * Line as line segment, Arc/Ellipse/Spline as cubic Bézier curves,
 * LWPolyline/Polyline as line segments and cubic Bézier curves, everything else
 * as line segment; gaps connected by line segments. 2D path projected onto the
 * xy-plane of the WCS.
 */
export function path2dFromChain(edges: readonly em.Edge[]): Path {
  const mainPath = new Path();
  if (edges.length === 0) {
    return mainPath;
  }

  // project vertices onto the xy-plane by multiplying the z-axis by 0
  const m = Matrix44.scale(1.0, 1.0, 0.0);
  for (const edge of edges) {
    let subPath: Path;
    try {
      subPath = makePath(edge.payload as DXFGraphic);
    } catch (e) {
      if (e instanceof Error) continue; // (ValueError, TypeError)
      throw e;
    }
    subPath = subPath.transform(m);
    if (edge.isReverse) {
      subPath = subPath.reversed();
    }
    mainPath.appendPath(subPath);
  }
  return mainPath;
}

export interface IntersectingEdge {
  edge: em.Edge;
  distance: number;
}

/** Returns the {@link BoundingBox2d} of all start- and end vertices. */
export function boundingBox2d(edges: readonly em.Edge[]): BoundingBox2d {
  const bbox = new BoundingBox2d(edges.map((e) => e.start));
  bbox.extend(edges.map((e) => e.end));
  return bbox;
}

/**
 * Returns all edges that intersect a line from point `p1` to point `p2`.
 *
 * If `p2` is `null` an arbitrary point outside the bounding box of all start-
 * and end vertices beyond extmax.x will be chosen. The edges are handled as
 * straight lines from start- to end vertex, projected onto the xy-plane of the
 * WCS. The result is sorted by the distance from intersection point to `p1`.
 */
export function intersectingEdges2d(
  edges: readonly em.Edge[],
  p1: UVec,
  p2: UVec | null = null,
): IntersectingEdge[] {
  const intersections: IntersectingEdge[] = [];
  if (edges.length === 0) {
    return intersections;
  }

  const innerPoint = new Vec2(p1);
  let outerPoint: Vec2;
  if (p2 === null) {
    const bbox = boundingBox2d(edges);
    outerPoint = new Vec2(bbox.extmax.x + 1.0, innerPoint.y);
  } else {
    outerPoint = new Vec2(p2);
  }

  const testLine: readonly Vec2[] = [innerPoint, outerPoint];
  for (const edge of edges) {
    const start = new Vec2(edge.start);
    const end = new Vec2(edge.end);
    const ip = intersectionLineLine2d(testLine, [start, end], false);
    if (ip !== null) {
      intersections.push({ edge, distance: innerPoint.distance(ip) });
    }
  }
  intersections.sort((a, b) => a.distance - b.distance);
  return intersections;
}

/**
 * Returns `True` when `point` is inside the polygon.
 *
 * The edges must be a closed loop. The polygon is built from edges as straight
 * lines from start- to end vertex, independently of what the edges really
 * represent. A point at a boundary line is inside the polygon.
 *
 * @throws Error edges are not a closed loop
 */
export function isInsidePolygon2d(
  edges: readonly em.Edge[],
  point: UVec,
  gapTol = GAP_TOL,
): boolean {
  if (!em.isLoop(edges, gapTol)) {
    throw new Error("edges are not a closed loop");
  }
  const polygon = Vec2.list(edges.map((e) => e.start));
  // The function uses an open polygon for testing, no need to close the polygon.
  return isPointInPolygon2d(new Vec2(point), polygon) >= 0.0;
}

/**
 * Returns the area of a closed loop.
 *
 * @throws Error edges are not a closed loop
 */
export function loopArea(edges: readonly em.Edge[], gapTol = GAP_TOL): number {
  if (!em.isLoop(edges, gapTol)) {
    throw new Error("edges are not a closed loop");
  }
  return area(edges.map((e) => e.start));
}
