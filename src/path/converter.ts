// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/converter.py
import {
  ABS_TOL,
  Vec2,
  Vec3,
  NULLVEC,
  Z_AXIS,
  OCS,
  Bezier3P,
  Bezier4P,
  ConstructionEllipse,
  BSpline,
  haveBezierCurvesG1Continuity,
  fitPointsToCadCv,
  bezierToBspline,
  Matrix44,
} from "../math/index.js";
import type { UVec, AnyBezier } from "../math/index.js";
import {
  DXFStructureError,
  BoundaryPathState,
  BYLAYER,
  POLYLINE_3D_POLYLINE,
} from "../lldxf/const.js";
import { LWPolyline } from "../entities/lwpolyline.js";
import { Polyline } from "../entities/polyline.js";
import { Spline } from "../entities/spline.js";
import { Ellipse } from "../entities/ellipse.js";
import { Line } from "../entities/line.js";
import { Arc } from "../entities/arc.js";
import { Circle } from "../entities/circle.js";
import { Solid, Trace, Face3d } from "../entities/solid.js";
import { Image, Wipeout } from "../entities/image.js";
import { Hatch } from "../entities/hatch.js";
import { MPolygon } from "../entities/mpolygon.js";
import { Viewport } from "../entities/viewport.js";
import type { DXFPolygon } from "../entities/polygon.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import {
  BoundaryPaths,
  EdgePath,
  PolylinePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
  _setBoundaryPathToPath,
  type AbstractBoundaryPath,
} from "../entities/boundaryPaths.js";
import { Path } from "./path.js";
import { Command } from "./commands.js";
import * as tools from "./tools.js";
import { groupPaths } from "./nesting.js";

// PORT: same constants as path.ts; kept module-private here so the path/index
// barrel does not see duplicate exports.
const MAX_DISTANCE = 0.01;
const MIN_SEGMENTS = 4;
const G1_TOL = 1e-4;

/** Options accepted by {@link makePath} and its dispatch handlers. */
export interface MakePathOptions {
  /** minimal count of cubic Bézier-curves for elliptical arcs */
  segments?: number;
  /** subdivide level for SPLINE approximation */
  level?: number;
}

// PORT: upstream uses functools.singledispatch keyed on the entity *class*
// (subclasses inherit the registration). TypeScript has no single-dispatch, so
// make_path resolves an explicit dispatch table keyed on `entity.dxftype()`.
// Aliased dxftypes mirror the upstream `@make_path.register` chains:
//   SPLINE/HELIX, SOLID/TRACE/3DFACE, IMAGE/WIPEOUT, HATCH/MPOLYGON.
type MakePathHandler = (entity: DXFGraphic, opts: MakePathOptions) => Path;

const DISPATCH: Record<string, MakePathHandler> = {
  LWPOLYLINE: (e, o) => fromLwpolyline(e as LWPolyline, o),
  POLYLINE: (e, o) => fromPolyline(e as Polyline, o),
  SPLINE: (e, o) => fromSpline(e as Spline, o),
  HELIX: (e, o) => fromSpline(e as Spline, o),
  ELLIPSE: (e, o) => fromEllipse(e as Ellipse, o),
  LINE: (e) => fromLine(e as Line),
  ARC: (e, o) => fromArc(e as Arc, o),
  CIRCLE: (e, o) => fromCircle(e as Circle, o),
  SOLID: (e) => fromQuadrilateral(e as Solid),
  TRACE: (e) => fromQuadrilateral(e as Trace),
  "3DFACE": (e) => fromQuadrilateral(e as Face3d),
  IMAGE: (e) => fromImage(e as Image),
  WIPEOUT: (e) => fromImage(e as Wipeout),
  HATCH: (e, o) => fromHatchEntity(e as Hatch, o),
  MPOLYGON: (e, o) => fromHatchEntity(e as MPolygon, o),
  VIEWPORT: (e, o) => fromViewport(e as Viewport, o),
};

/**
 * Factory function to create a single Path object from a DXF entity.
 *
 * @throws Error (TypeError) for unsupported DXF types
 */
export function makePath(entity: DXFGraphic, opts: MakePathOptions = {}): Path {
  const handler = DISPATCH[entity.dxftype()];
  if (handler === undefined) {
    throw new TypeError(`unsupported DXF type: ${entity.dxftype()}`);
  }
  return handler(entity, opts);
}

function fromLwpolyline(lwpolyline: LWPolyline, opts: MakePathOptions): Path {
  const path = new Path();
  tools.add2dPolyline(
    path,
    lwpolyline.getPoints("xyb"),
    lwpolyline.closed,
    lwpolyline.ocs(),
    lwpolyline.dxf.elevation as number,
    opts.segments ?? 1,
  );
  return path;
}

function fromPolyline(polyline: Polyline, opts: MakePathOptions): Path {
  if (polyline.isPolygonMesh || polyline.isPolyFaceMesh) {
    throw new TypeError("Unsupported DXF type PolyMesh or PolyFaceMesh");
  }

  const path = new Path();
  if (polyline.vertices.length === 0) {
    return path;
  }

  if (polyline.is3dPolyline) {
    return fromVertices(polyline.points(), polyline.isClosed);
  }

  const points = polyline.vertices.map((vertex) => vertex.format("xyb") as number[]);
  const ocs = polyline.ocs();
  let elevation: number;
  if (polyline.dxf.hasattr("elevation")) {
    elevation = new Vec3(polyline.dxf.elevation as UVec).z;
  } else {
    // the elevation attribute is mandatory, but if it's missing take the
    // elevation value of the first vertex.
    elevation = new Vec3(polyline.vertices[0]!.dxf.location as UVec).z;
  }
  tools.add2dPolyline(
    path,
    points,
    polyline.isClosed,
    ocs,
    elevation,
    opts.segments ?? 1,
  );
  return path;
}

function fromSpline(spline: Spline, opts: MakePathOptions): Path {
  const level = opts.level ?? 4;
  const path = new Path();
  tools.addSpline(path, spline.constructionTool(), level, true);
  return path;
}

function fromEllipse(ellipse: Ellipse, opts: MakePathOptions): Path {
  const segments = opts.segments ?? 1;
  const path = new Path();
  tools.addEllipse(path, ellipse.constructionTool(), segments, true);
  return path;
}

function fromLine(line: Line): Path {
  const path = new Path(line.dxf.start as UVec);
  path.lineTo(line.dxf.end as UVec);
  return path;
}

function fromArc(arc: Arc, opts: MakePathOptions): Path {
  const segments = opts.segments ?? 1;
  const path = new Path();
  const radius = Math.abs(arc.dxf.radius as number);
  if (radius > 1e-12) {
    const ellipse = ConstructionEllipse.fromArc(
      arc.dxf.center as UVec,
      radius,
      arc.dxf.extrusion as UVec,
      arc.dxf.start_angle as number,
      arc.dxf.end_angle as number,
    );
    tools.addEllipse(path, ellipse, segments, true);
  }
  return path;
}

function fromCircle(circle: Circle, opts: MakePathOptions): Path {
  const segments = opts.segments ?? 1;
  const path = new Path();
  const radius = Math.abs(circle.dxf.radius as number);
  if (radius > 1e-12) {
    const ellipse = ConstructionEllipse.fromArc(
      circle.dxf.center as UVec,
      radius,
      circle.dxf.extrusion as UVec,
    );
    tools.addEllipse(path, ellipse, segments, true);
  }
  return path;
}

function fromQuadrilateral(solid: Solid | Trace | Face3d): Path {
  const vertices = solid.wcsVertices();
  return fromVertices(vertices, true);
}

function fromImage(image: Image | Wipeout): Path {
  return fromVertices(image.boundaryPathWcs(), true);
}

function fromViewport(vp: Viewport, opts: MakePathOptions): Path {
  if (vp.hasExtendedClippingPath) {
    const handle = vp.dxf.clipping_boundary_handle as string;
    if (handle !== "0" && vp.doc) {
      // exist
      const db = vp.doc.entitydb as unknown as {
        get(handle: string): DXFGraphic | undefined;
      };
      if (db) {
        // exist
        // Many DXF entities can define a clipping path:
        const clippingEntity = db.get(handle);
        if (clippingEntity) {
          // exist
          return makePath(clippingEntity as unknown as DXFGraphic, opts);
        }
      }
    }
  }
  // Return bounding box:
  return fromVertices(vp.clippingRectCorners(), true);
}

function fromHatchEntity(hatch: Hatch | MPolygon, _opts: MakePathOptions): Path {
  const ocs = hatch.ocs();
  const elevation = (hatch.dxf.elevation as Vec3).z;
  let offset = NULLVEC;
  if (hatch instanceof MPolygon) {
    offset = new Vec3(hatch.dxf.get("offset_vector", NULLVEC) as UVec);
  }
  let paths: Path[];
  try {
    paths = [...hatch.paths].map((boundary) =>
      fromHatchBoundaryPath(boundary, ocs, elevation, offset),
    );
  } catch (err) {
    if (err instanceof DXFStructureError) {
      // TODO: fix problems beforehand in audit process? see issue #1081
      return new Path();
    }
    throw err;
  }
  // looses the boundary path state:
  return tools.toMultiPath(paths);
}

/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in WCS
 * coordinates.
 */
export function* fromHatch(
  hatch: DXFPolygon,
  offset: Vec3 = NULLVEC,
): IterableIterator<Path> {
  const ocs = hatch.ocs();
  const elevation = (hatch.dxf.elevation as Vec3).z;
  for (const boundary of hatch.paths) {
    const p = fromHatchBoundaryPath(boundary, ocs, elevation, offset);
    if (p.hasSubPaths) {
      yield* p.subPaths();
    } else {
      yield p;
    }
  }
}

/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in OCS
 * coordinates. Elevation and offset is applied to all vertices.
 */
export function* fromHatchOcs(
  hatch: DXFPolygon,
  offset: Vec3 = NULLVEC,
): IterableIterator<Path> {
  const elevation = (hatch.dxf.elevation as Vec3).z;
  for (const boundary of hatch.paths) {
    const p = fromHatchBoundaryPath(boundary, null, elevation, offset);
    if (p.hasSubPaths) {
      yield* p.subPaths();
    } else {
      yield p;
    }
  }
}

/** Returns a Path object from a Hatch polyline- or edge path. */
export function fromHatchBoundaryPath(
  boundary: AbstractBoundaryPath,
  ocs: OCS | null = null,
  elevation = 0,
  offset: Vec3 = NULLVEC, // ocs offset!
): Path {
  let p: Path;
  if (boundary instanceof EdgePath) {
    p = fromHatchEdgePath(boundary, ocs, elevation);
  } else if (boundary instanceof PolylinePath) {
    p = fromHatchPolylinePath(boundary, ocs, elevation);
  } else {
    throw new TypeError(String(boundary));
  }

  if (offset.toBool() && ocs !== null) {
    // only for MPOLYGON; assume offset is in OCS
    const wcsOffset = ocs.toWcs(offset.replace(undefined, undefined, elevation));
    p = p.transform(Matrix44.translate(wcsOffset.x, wcsOffset.y, wcsOffset.z));
  }

  // attach path type information
  p.userData = BoundaryPathState.fromFlags(boundary.path_type_flags);
  return p;
}

// PORT: inject the path converter into `boundaryPaths.ts` so its
// `flattenToPolylinePath` can use it without a static (cyclic) import. See the
// note in boundaryPaths.ts.
_setBoundaryPathToPath(fromHatchBoundaryPath);

/** Returns a Path object from a Hatch polyline path. */
export function fromHatchPolylinePath(
  polyline: PolylinePath,
  ocs: OCS | null = null,
  elevation = 0,
): Path {
  const path = new Path();
  tools.add2dPolyline(
    path,
    polyline.vertices, // list[(x, y, bulge)]
    polyline.is_closed,
    ocs ?? new OCS(),
    elevation,
  );
  return path;
}

/** Returns a Path object from a Hatch edge path. */
export function fromHatchEdgePath(
  edges: EdgePath,
  ocs: OCS | null = null,
  elevation = 0,
): Path {
  const extrusion = ocs ? ocs.uz : Z_AXIS;

  const wcsInner = (vec3: Vec3): Vec3 => {
    if (ocs && ocs.transform) {
      return ocs.toWcs(vec3);
    }
    return vec3;
  };
  const wcs = (vertex: UVec): Vec3 => {
    const v = new Vec3(vertex);
    return wcsInner(new Vec3(v.x, v.y, elevation));
  };
  const wcsTangent = (vertex: UVec): Vec3 => {
    const v = new Vec3(vertex);
    return wcsInner(new Vec3(v.x, v.y, 0));
  };

  const lineSegment = (edge: LineEdge): Path => {
    const start = wcs(edge.start);
    const end = wcs(edge.end);
    const segment = new Path(start);
    segment.lineTo(end);
    return segment;
  };

  const arcSegment = (edge: ArcEdge): Path => {
    const { x, y } = edge.center;
    // from_arc() requires OCS data; clockwise arcs are converted to ccw at the
    // loading stage (see ArcEdge.load_tags()).
    const ellipse = ConstructionEllipse.fromArc(
      new Vec3(x, y, elevation),
      edge.radius,
      extrusion,
      edge.start_angle,
      edge.end_angle,
    );
    const segment = new Path();
    tools.addEllipse(segment, ellipse, 1, true);
    return segment;
  };

  const ellipseSegment = (edge: EllipseEdge): Path => {
    const ocsEllipse = edge.constructionTool();
    // ConstructionEllipse has WCS representation; clockwise ellipses are
    // converted to ccw at the loading stage (see EllipseEdge.load_tags()).
    const ellipse = new ConstructionEllipse(
      wcs(ocsEllipse.center.replace(undefined, undefined, elevation)),
      wcsTangent(ocsEllipse.majorAxis),
      extrusion,
      ocsEllipse.ratio,
      ocsEllipse.startParam,
      ocsEllipse.endParam,
    );
    const segment = new Path();
    tools.addEllipse(segment, ellipse, 1, true);
    return segment;
  };

  const fromFitPoints = (edge: SplineEdge, fitPoints: Vec3[]): BSpline => {
    let tangents: [Vec3, Vec3] | undefined;
    if (edge.start_tangent && edge.end_tangent) {
      tangents = [wcsTangent(edge.start_tangent), wcsTangent(edge.end_tangent)];
    }
    // only a degree of 3 is supported
    return fitPointsToCadCv(fitPoints, tangents);
  };

  const fromControlPoints = (edge: SplineEdge, controlPoints: Vec3[]): BSpline => {
    return new BSpline(
      controlPoints,
      edge.degree + 1,
      edge.knot_values,
      edge.weights.length ? edge.weights : undefined,
    );
  };

  const splineSegment = (edge: SplineEdge): Path | undefined => {
    const controlPoints = edge.control_points.map((p) => wcs(p));
    let bspline: BSpline;
    if (controlPoints.length === 0) {
      const fitPoints = edge.fit_points.map((p) => wcs(p));
      if (fitPoints.length) {
        bspline = fromFitPoints(edge, fitPoints);
      } else {
        // No control points and no fit points: DXF structure error
        return undefined;
      }
    } else {
      bspline = fromControlPoints(edge, controlPoints);
    }
    const segment = new Path();
    tools.addSpline(segment, bspline, 4, true);
    return segment;
  };

  const path = new Path();
  let loop: Path | null = null;
  for (const edge of edges) {
    let nextSegment: Path | undefined;
    if (edge instanceof LineEdge) {
      nextSegment = lineSegment(edge);
    } else if (edge instanceof ArcEdge) {
      if (Math.abs(edge.radius) > ABS_TOL) {
        nextSegment = arcSegment(edge);
      }
    } else if (edge instanceof EllipseEdge) {
      if (!new Vec2(edge.major_axis).isNull) {
        nextSegment = ellipseSegment(edge);
      }
    } else if (edge instanceof SplineEdge) {
      nextSegment = splineSegment(edge);
    } else {
      throw new TypeError(String(edge));
    }

    if (nextSegment === undefined) {
      continue;
    }

    if (loop === null) {
      loop = nextSegment;
      continue;
    }

    if (loop.end.isclose(nextSegment.start)) {
      // end of current loop connects to the start of the next segment
      loop.appendPath(nextSegment);
    } else if (loop.end.isclose(nextSegment.end)) {
      // end of current loop connects to the end of the next segment
      loop.appendPath(nextSegment.reversed());
    } else if (loop.start.isclose(nextSegment.end)) {
      // start of the current loop connects to the end of the next segment
      nextSegment.appendPath(loop);
      loop = nextSegment;
    } else if (loop.start.isclose(nextSegment.start)) {
      // start of the current loop connects to the start of the next segment
      loop = loop.reversed();
      loop.appendPath(nextSegment);
    } else {
      // gap between current loop and next segment
      if (loop.isClosed) {
        // start a new loop
        path.extendMultiPath(loop);
        loop = nextSegment; // start a new loop
      } else {
        // behavior changed in version v0.18 based on issue #706:
        // close the gap by a straight line and append the segment
        loop.appendPath(nextSegment);
      }
    }
  }

  if (loop !== null) {
    loop.close();
    path.extendMultiPath(loop);
  }
  return path; // multi path
}

/** Returns a Path object from the given `vertices`. */
export function fromVertices(vertices: Iterable<UVec>, close = false): Path {
  const verts = Vec3.list(vertices);
  if (verts.length < 2) {
    return new Path();
  }
  const path = new Path(verts[0]!);
  for (const vertex of verts.slice(1)) {
    if (!path.end.isclose(vertex)) {
      path.lineTo(vertex);
    }
  }
  if (close) {
    path.close();
  }
  return path;
}

function getOcs(extrusion: Vec3, referencePoint: Vec3): [OCS, number] {
  const ocs = new OCS(extrusion);
  const elevation = ocs.fromWcs(referencePoint).z;
  return [ocs, elevation];
}

/** Convert the given `paths` into LWPolyline entities. */
export function* toLwpolylines(
  paths: Iterable<Path> | Path,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<LWPolyline> {
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  let pathList = paths instanceof Path ? [paths] : [...paths];
  if (pathList.length === 0) {
    return;
  }
  const extrusion = new Vec3(opts.extrusion ?? Z_AXIS);
  const referencePoint = new Vec3(pathList[0]!.start);
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };
  if (!Z_AXIS.isclose(extrusion)) {
    const [ocs, elevation] = getOcs(extrusion, referencePoint);
    pathList = tools.transformPathsToOcs(pathList, ocs);
    dxfattribs["elevation"] = elevation;
    dxfattribs["extrusion"] = extrusion;
  } else if (referencePoint.z !== 0) {
    dxfattribs["elevation"] = referencePoint.z;
  }

  for (const path of tools.singlePaths(pathList)) {
    if (path.length > 0) {
      const p = LWPolyline.new({ dxfattribs }) as LWPolyline;
      p.appendPoints(
        [...path.flattening(distance, segments)].map((v) => [v.x, v.y]),
        "xy",
      );
      yield p;
    }
  }
}

/** Convert the given `paths` into 2D Polyline entities. */
export function* toPolylines2d(
  paths: Iterable<Path> | Path,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<Polyline> {
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  let pathList = paths instanceof Path ? [paths] : [...paths];
  if (pathList.length === 0) {
    return;
  }
  const extrusion = new Vec3(opts.extrusion ?? Z_AXIS);
  const referencePoint = new Vec3(pathList[0]!.start);
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };
  if (!Z_AXIS.isclose(extrusion)) {
    const [ocs, elevation] = getOcs(extrusion, referencePoint);
    pathList = tools.transformPathsToOcs(pathList, ocs);
    dxfattribs["elevation"] = new Vec3(0, 0, elevation);
    dxfattribs["extrusion"] = extrusion;
  } else if (referencePoint.z !== 0) {
    dxfattribs["elevation"] = new Vec3(0, 0, referencePoint.z);
  }

  for (const path of tools.singlePaths(pathList)) {
    if (path.length > 0) {
      const p = Polyline.new({ dxfattribs }) as Polyline;
      p.appendVertices(path.flattening(distance, segments));
      p.newSeqend();
      yield p;
    }
  }
}

/** Convert the given `paths` into Hatch entities. */
export function* toHatches(
  paths: Iterable<Path> | Path,
  opts: {
    edgePath?: boolean;
    distance?: number;
    segments?: number;
    g1Tol?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<Hatch> {
  const edgePath = opts.edgePath ?? true;
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  const g1Tol = opts.g1Tol ?? G1_TOL;

  const boundaryFactory: BoundaryFactory = edgePath
    ? (boundaries, path, flags) =>
        buildEdgePath(boundaries, path, flags, distance, segments, g1Tol)
    : (boundaries, path, flags) =>
        buildPolyPath(boundaries, path, flags, distance, segments);

  yield* polygonConverter(
    (dxfattribs) => Hatch.new({ dxfattribs }) as Hatch,
    paths,
    boundaryFactory,
    opts.extrusion ?? Z_AXIS,
    opts.dxfattribs,
  );
}

/** Convert the given `paths` into MPolygon entities. */
export function* toMpolygons(
  paths: Iterable<Path> | Path,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<MPolygon> {
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  const boundaryFactory: BoundaryFactory = (boundaries, path, flags) =>
    buildPolyPath(boundaries, path, flags, distance, segments);
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };
  if (!("fill_color" in dxfattribs)) {
    dxfattribs["fill_color"] = BYLAYER;
  }

  yield* polygonConverter(
    (attribs) => MPolygon.new({ dxfattribs: attribs }) as MPolygon,
    paths,
    boundaryFactory,
    opts.extrusion ?? Z_AXIS,
    dxfattribs,
  );
}

type BoundaryFactory = (
  boundaries: BoundaryPaths,
  path: Path,
  flags: number,
) => void;

function buildEdgePath(
  boundaries: BoundaryPaths,
  path: Path,
  flags: number,
  distance: number,
  segments: number,
  g1Tol: number,
): void {
  if (path.hasCurves) {
    // Edge path with LINE and SPLINE edges
    const edgePath = boundaries.addEdgePath(flags);
    for (const edge of toBsplinesAndVertices(path, g1Tol)) {
      if (edge instanceof BSpline) {
        edgePath.addSpline({
          controlPoints: edge.controlPoints,
          degree: edge.degree,
          knotValues: edge.knots(),
        });
      } else {
        // add LINE edges
        let prev = edge[0]!;
        for (const p of edge.slice(1)) {
          edgePath.addLine(prev, p);
          prev = p;
        }
      }
    }
  } else {
    // Polyline boundary path
    boundaries.addPolylinePath(
      [...path.flattening(distance, segments)].map((v) => [v.x, v.y]),
      true,
      flags,
    );
  }
}

function buildPolyPath(
  boundaries: BoundaryPaths,
  path: Path,
  flags: number,
  distance: number,
  segments: number,
): void {
  boundaries.addPolylinePath(
    // [x, y] removes the z-axis, which would be interpreted as a bulge value!
    [...path.flattening(distance, segments)].map((v) => [v.x, v.y]),
    true,
    flags,
  );
}

function polygonConverter<T extends Hatch | MPolygon>(
  newPolygon: (dxfattribs: Record<string, unknown>) => T,
  paths: Iterable<Path> | Path,
  addBoundary: BoundaryFactory,
  extrusionInput: UVec = Z_AXIS,
  dxfattribsInput?: Record<string, unknown>,
): IterableIterator<T> {
  let pathList = paths instanceof Path ? [paths] : [...paths];
  return (function* () {
    if (pathList.length === 0) {
      return;
    }

    const extrusion = new Vec3(extrusionInput);
    const referencePoint = pathList[0]!.start;
    const dxfattribs: Record<string, unknown> = { ...(dxfattribsInput ?? {}) };
    if (!Z_AXIS.isclose(extrusion)) {
      const [ocs, elevation] = getOcs(extrusion, referencePoint);
      pathList = tools.transformPathsToOcs(pathList, ocs);
      dxfattribs["elevation"] = new Vec3(0, 0, elevation);
      dxfattribs["extrusion"] = extrusion;
    } else if (referencePoint.z !== 0) {
      dxfattribs["elevation"] = new Vec3(0, 0, referencePoint.z);
    }
    if (!("solid_fill" in dxfattribs)) dxfattribs["solid_fill"] = 1;
    if (!("pattern_name" in dxfattribs)) dxfattribs["pattern_name"] = "SOLID";
    if (!("color" in dxfattribs)) dxfattribs["color"] = BYLAYER;

    for (const group of groupPaths(tools.singlePaths(pathList))) {
      if (group.length === 0) {
        continue;
      }
      const polygon = newPolygon(dxfattribs);
      const boundaries = polygon.paths;
      const external = group[0]!;
      external.close();
      addBoundary(boundaries, external, 1);
      for (const hole of group.slice(1)) {
        hole.close();
        addBoundary(boundaries, hole, 0);
      }
      yield polygon;
    }
  })();
}

/** Convert the given `paths` into 3D Polyline entities. */
export function* toPolylines3d(
  paths: Iterable<Path> | Path,
  opts: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<Polyline> {
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  const pathList = paths instanceof Path ? [paths] : paths;
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };
  dxfattribs["flags"] = POLYLINE_3D_POLYLINE;
  for (const path of tools.singlePaths(pathList)) {
    if (path.length > 0) {
      const p = Polyline.new({ dxfattribs }) as Polyline;
      p.appendVertices(path.flattening(distance, segments));
      p.newSeqend();
      yield p;
    }
  }
}

/** Convert the given `paths` into Line entities. */
export function* toLines(
  paths: Iterable<Path> | Path,
  opts: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
  } = {},
): IterableIterator<Line> {
  const distance = opts.distance ?? MAX_DISTANCE;
  const segments = opts.segments ?? MIN_SEGMENTS;
  const pathList = paths instanceof Path ? [paths] : paths;
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };
  let prevVertex: Vec3 | null = null;
  for (const path of tools.singlePaths(pathList)) {
    if (path.length === 0) {
      continue;
    }
    for (const vertex of path.flattening(distance, segments)) {
      if (prevVertex === null) {
        prevVertex = vertex;
        continue;
      }
      dxfattribs["start"] = prevVertex;
      dxfattribs["end"] = vertex;
      yield Line.new({ dxfattribs }) as Line;
      prevVertex = vertex;
    }
    prevVertex = null;
  }
}

export type PathParts = BSpline | Vec3[];

/**
 * Convert a Path object into multiple cubic B-splines and polylines as lists of
 * vertices. Breaks adjacent Béziers without G1 continuity into separated
 * B-splines.
 */
export function* toBsplinesAndVertices(
  path: Path,
  g1Tol: number = G1_TOL,
): IterableIterator<PathParts> {
  const curves: Array<AnyBezier | [Vec3, Vec3]> = [];
  for (const p of tools.singlePaths([path])) {
    let prev = p.start;
    for (const cmd of p) {
      let curve: AnyBezier | [Vec3, Vec3];
      if (cmd.type === Command.CURVE3_TO) {
        curve = new Bezier3P([prev, (cmd as { ctrl: Vec3 }).ctrl, cmd.end as Vec3]);
      } else if (cmd.type === Command.CURVE4_TO) {
        const c = cmd as { ctrl1: Vec3; ctrl2: Vec3 };
        curve = new Bezier4P([prev, c.ctrl1, c.ctrl2, cmd.end as Vec3]);
      } else if (cmd.type === Command.LINE_TO) {
        curve = [prev, cmd.end as Vec3];
      } else {
        throw new Error("invalid command");
      }
      curves.push(curve);
      prev = cmd.end as Vec3;
    }
  }

  function* toBspline(bezier: AnyBezier[]): IterableIterator<BSpline> {
    let b1 = bezier[0]!;
    let g1ContinuityCurves: AnyBezier[] = [b1];
    for (const b2 of bezier.slice(1)) {
      if (haveBezierCurvesG1Continuity(b1, b2, g1Tol)) {
        g1ContinuityCurves.push(b2);
      } else {
        yield bezierToBspline(g1ContinuityCurves);
        g1ContinuityCurves = [b2];
      }
      b1 = b2;
    }
    if (g1ContinuityCurves.length) {
      yield bezierToBspline(g1ContinuityCurves);
    }
  }

  function toVertices(polyline: Array<[Vec3, Vec3]>): Vec3[] {
    const points = [polyline[0]![0]];
    for (const line of polyline) {
      points.push(line[1]);
    }
    return points;
  }

  let bezier: AnyBezier[] = [];
  let polyline: Array<[Vec3, Vec3]> = [];
  for (const curve of curves) {
    if (Array.isArray(curve)) {
      if (bezier.length) {
        yield* toBspline(bezier);
        bezier = [];
      }
      polyline.push(curve);
    } else {
      if (polyline.length) {
        yield toVertices(polyline);
        polyline = [];
      }
      bezier.push(curve);
    }
  }

  if (bezier.length) {
    yield* toBspline(bezier);
  }
  if (polyline.length) {
    yield toVertices(polyline);
  }
}

/** Convert the given `paths` into Spline and 3D Polyline entities. */
export function* toSplinesAndPolylines(
  paths: Iterable<Path> | Path,
  opts: { g1Tol?: number; dxfattribs?: Record<string, unknown> } = {},
): IterableIterator<Spline | Polyline> {
  const g1Tol = opts.g1Tol ?? G1_TOL;
  const pathList = paths instanceof Path ? [paths] : paths;
  const dxfattribs: Record<string, unknown> = { ...(opts.dxfattribs ?? {}) };

  for (const path of tools.singlePaths(pathList)) {
    for (const data of toBsplinesAndVertices(path, g1Tol)) {
      if (data instanceof BSpline) {
        const spline = Spline.new({ dxfattribs }) as Spline;
        spline.applyConstructionTool(data);
        yield spline;
      } else {
        const polyline = Polyline.new({ dxfattribs }) as Polyline;
        polyline.appendVertices(data);
        polyline.newSeqend();
        yield polyline;
      }
    }
  }
}
