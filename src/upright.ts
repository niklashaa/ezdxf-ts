// Port of upstream/src/ezdxf/upright.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// Purpose:
// Flips an inverted OCS defined by extrusion vector (0, 0, -1) into a WCS
// aligned OCS defined by extrusion vector (0, 0, 1).
//
// This simplifies 2D entity processing for ezdxf users and creates DXF output
// for 3rd party DXF libraries which ignore the existence of the OCS.
//
// Warning:
// The WCS representation of OCS entities with flipped extrusion vector is not
// 100% identical to the source entity, curve orientation and vertex order may
// change. A mirrored text represented by an extrusion vector (0, 0, -1) cannot
// be represented by an extrusion vector (0, 0, 1), therefore this CANNOT work
// for text entities or entities including text: TEXT, ATTRIB, ATTDEF, MTEXT,
// DIMENSION, LEADER, MLEADER.
//
// PORT: Python uses `functools.singledispatch` on the entity/edge/path types;
// here the dispatch is an explicit dxftype (top level) / `instanceof`
// (boundary paths and edges) switch.

import { Z_AXIS, Vec3, Vec2 } from "./math/index.js";
import {
  DXFGraphic,
  DXFPolygon,
  type Polyline,
} from "./entities/index.js";
import {
  PolylinePath,
  EdgePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
} from "./entities/boundaryPaths.js";
import * as const_ from "./lldxf/const.js";

/**
 * Flips an inverted OCS defined by extrusion vector (0, 0, -1) into a WCS
 * aligned OCS defined by extrusion vector (0, 0, 1). DXF entities with other
 * extrusion vectors and unsupported DXF entities will be silently ignored.
 */
export function upright(entity: DXFGraphic | null | undefined): void {
  if (
    !(
      entity instanceof DXFGraphic &&
      entity.isAlive &&
      entity.dxf.hasattr("extrusion")
    )
  ) {
    return;
  }
  const extrusion = new Vec3(entity.dxf.get("extrusion") as never).normalize();
  if (extrusion.isclose(FLIPPED_Z_AXIS)) {
    flipDxfGraphic(entity);
  }
}

/** Call function `upright` for all DXF entities in iterable `entities`. */
export function uprightAll(entities: Iterable<DXFGraphic>): void {
  for (const e of entities) {
    upright(e);
  }
}

const FLIPPED_Z_AXIS = Z_AXIS.negate();

// exported for tests (test_251 imports `_flip_deg_angle`)
export function _flipDegAngle(angle: number): number {
  return (angle >= 0.0 ? 180.0 : -180.0) - angle;
}

export function _flipRadAngle(angle: number): number {
  return (angle >= 0.0 ? Math.PI : -Math.PI) - angle;
}

function flipVertex(vertex: Vec3): Vec3 {
  return new Vec3(-vertex.x, vertex.y, -vertex.z);
}

function flip2dVertex(vertex: Vec2): Vec2 {
  return new Vec2(-vertex.x, vertex.y);
}

// A minimal DXF-namespace surface used by the flip helpers.
interface DxfNs {
  hasattr(name: string): boolean;
  get(key: string, def?: unknown): unknown;
  getDefault(key: string): unknown;
  set(key: string, value: unknown): void;
  discard(key: string): void;
}

function flipExistingVertex(dxf: DxfNs, name: string): void {
  if (dxf.hasattr(name)) {
    const vertex = flipVertex(new Vec3(dxf.get(name) as never));
    dxf.set(name, vertex);
  }
}

function flipThickness(dxf: DxfNs): void {
  if (dxf.hasattr("thickness")) {
    dxf.set("thickness", -(dxf.get("thickness") as number));
  }
}

function flipElevation(dxf: DxfNs): void {
  if (dxf.hasattr("elevation")) {
    // works with float (LWPOLYLINE) and Vec3 (POLYLINE)
    const el = dxf.get("elevation");
    dxf.set("elevation", typeof el === "number" ? -el : (el as Vec3).mul(-1));
  }
}

function flipDxfGraphic(entity: DXFGraphic): void {
  const dxftype = entity.dxftype();
  switch (dxftype) {
    case "CIRCLE":
      flipCircle(entity);
      break;
    case "ARC":
      flipArc(entity);
      break;
    case "SOLID":
    case "TRACE":
      // SOLID and TRACE - but not 3DFACE!
      flipSolid(entity);
      break;
    case "INSERT":
      flipInsert(entity);
      break;
    case "ELLIPSE":
      flipEllipse(entity);
      break;
    case "LWPOLYLINE":
      flipLwpolyline(entity);
      break;
    case "POLYLINE":
      flipPolyline2d(entity as unknown as Polyline);
      break;
    default:
      if (entity instanceof DXFPolygon) {
        // HATCH and MPOLYGON
        flipPolygon(entity);
      }
    // ignore unsupported types on purpose
  }
}

function flipCircle(circle: DXFGraphic): void {
  const dxf = circle.dxf as unknown as DxfNs;
  flipExistingVertex(dxf, "center");
  flipThickness(dxf);
  dxf.discard("extrusion");
}

function flipArc(arc: DXFGraphic): void {
  flipCircle(arc);
  const dxf = arc.dxf as unknown as DxfNs;
  const endAngle = dxf.getDefault("end_angle") as number;
  dxf.set("end_angle", _flipDegAngle(dxf.getDefault("start_angle") as number));
  dxf.set("start_angle", _flipDegAngle(endAngle));
}

function flipSolid(solid: DXFGraphic): void {
  const dxf = solid.dxf as unknown as DxfNs;
  for (const name of const_.VERTEXNAMES) {
    flipExistingVertex(dxf, name);
  }
  flipThickness(dxf);
  dxf.discard("extrusion");
}

function flipInsert(insert: DXFGraphic): void {
  // see exploration/upright_insert.py
  const dxf = insert.dxf as unknown as DxfNs;
  flipExistingVertex(dxf, "insert");
  dxf.set("rotation", -(dxf.getDefault("rotation") as number));
  dxf.set("xscale", -(dxf.getDefault("xscale") as number));
  dxf.set("zscale", -(dxf.getDefault("zscale") as number));
  // Attached attributes cannot be flipped!
  dxf.discard("extrusion");
}

function flipEllipse(ellipse: DXFGraphic): void {
  // ELLIPSE is a WCS entity!
  // just process start- and end params
  const dxf = ellipse.dxf as unknown as DxfNs;
  const endParam = -(dxf.getDefault("end_param") as number);
  dxf.set("end_param", -(dxf.getDefault("start_param") as number));
  dxf.set("start_param", endParam);
  dxf.discard("extrusion");
}

function flipLwpolyline(polyline: DXFGraphic): void {
  const lwp = polyline as unknown as {
    lwpoints: Iterable<readonly [number, number, number, number, number]>;
    setPoints(points: Iterable<readonly number[]>, format: string): void;
  };
  const flippedPoints: number[][] = [];
  for (const [x, y, startWidth, endWidth, bulgeIn] of lwp.lwpoints) {
    const bulge = -bulgeIn;
    const v = flip2dVertex(new Vec2(x, y));
    flippedPoints.push([v.x, v.y, startWidth, endWidth, bulge]);
  }
  lwp.setPoints(flippedPoints, "xyseb");
  finalizePolyline(polyline.dxf as unknown as DxfNs);
}

function finalizePolyline(dxf: DxfNs): void {
  flipThickness(dxf);
  flipElevation(dxf);
  dxf.discard("extrusion");
}

function flipPolyline2d(polyline: Polyline): void {
  if (!(polyline as unknown as { is2dPolyline: boolean }).is2dPolyline) {
    return; // ignore silently
  }
  for (const vertex of (polyline as unknown as { vertices: Iterable<DXFGraphic> })
    .vertices) {
    const dxf = vertex.dxf as unknown as DxfNs;
    flipExistingVertex(dxf, "location");
    if (dxf.hasattr("bulge")) {
      dxf.set("bulge", -(dxf.get("bulge") as number));
    }
  }
  finalizePolyline((polyline as unknown as DXFGraphic).dxf as unknown as DxfNs);
}

function flipPolygon(polygon: DXFPolygon): void {
  for (const p of polygon.paths as unknown as Iterable<unknown>) {
    flipBoundaryPath(p);
  }
  flipElevation(polygon.dxf as unknown as DxfNs);
  (polygon.dxf as unknown as DxfNs).discard("extrusion");
}

function flipBoundaryPath(path: unknown): void {
  if (path instanceof PolylinePath) {
    flipPolylinePath(path);
  } else if (path instanceof EdgePath) {
    flipEdgePath(path);
  } else {
    throw new TypeError(`unsupported path type: ${String(path)}`);
  }
}

function flipPolylinePath(polyline: PolylinePath): void {
  const flippedVertices: [number, number, number][] = [];
  for (const [x, y, bulgeIn] of polyline.vertices) {
    const bulge = -bulgeIn;
    const v = flip2dVertex(new Vec2(x, y));
    flippedVertices.push([v.x, v.y, bulge]);
  }
  polyline.vertices = flippedVertices;
}

function flipEdgePath(edges: EdgePath): void {
  // see exploration/upright_hatch.py
  for (const edge of edges) {
    flipEdge(edge);
  }
}

function flipEdge(edge: unknown): void {
  if (edge instanceof LineEdge) {
    flipLineEdge(edge);
  } else if (edge instanceof ArcEdge) {
    flipArcEdge(edge);
  } else if (edge instanceof EllipseEdge) {
    flipEllipseEdge(edge);
  } else if (edge instanceof SplineEdge) {
    flipSplineEdge(edge);
  } else {
    throw new TypeError(`unsupported edge type: ${String(edge)}`);
  }
}

function flipLineEdge(edge: LineEdge): void {
  edge.start = flip2dVertex(edge.start);
  edge.end = flip2dVertex(edge.end);
}

function flipArcEdge(edge: ArcEdge): void {
  edge.center = flip2dVertex(edge.center);
  // Start- and end angles are always stored in counter-clockwise orientation!
  const endAngle = edge.end_angle;
  edge.end_angle = _flipDegAngle(edge.start_angle);
  edge.start_angle = _flipDegAngle(endAngle);
  edge.ccw = !edge.ccw;
}

function flipEllipseEdge(edge: EllipseEdge): void {
  edge.center = flip2dVertex(edge.center);
  edge.major_axis = flip2dVertex(edge.major_axis);
  // Ellipse params as angles in degrees - not radians!
  // Do not exchange start- and end angles!
  // see exploration/upright_hatch.py
  edge.start_angle = _flipDegAngle(edge.start_angle);
  edge.end_angle = _flipDegAngle(edge.end_angle);
  edge.ccw = !edge.ccw;
}

function flipSplineEdge(edge: SplineEdge): void {
  if (edge.start_tangent !== undefined) {
    edge.start_tangent = flip2dVertex(edge.start_tangent);
  }
  if (edge.end_tangent !== undefined) {
    edge.end_tangent = flip2dVertex(edge.end_tangent);
  }
  edge.control_points = edge.control_points.map((v) => flip2dVertex(v));
  edge.fit_points = edge.fit_points.map((v) => flip2dVertex(v));
}
