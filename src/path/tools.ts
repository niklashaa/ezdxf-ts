// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
// Full port of ezdxf/path/tools.py
import {
  Vec2,
  Vec3,
  Z_AXIS,
  OCS,
  UCS,
  Matrix44,
  BoundingBox,
  ConstructionEllipse,
  cubicBezierFromEllipse,
  Bezier4P,
  Bezier3P,
  BSpline,
  reverseBezierCurves,
  bulgeToArc,
  linearVertexSpacing,
  inscribeCircleTangentLength,
  cubicBezierArcParameters,
  cubicBezierBbox,
  quadraticBezierBbox,
  mapboxEarcut2d,
  ZeroDivisionError,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import { isClose } from "../python.js";
import { Path } from "./path.js";
import { Command, type Curve3To, type Curve4To } from "./commands.js";
import * as converter from "./converter.js";
import * as nesting from "./nesting.js";
import { EntityQuery } from "../query.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";

/** Structural type for a layout that accepts entities (GenericLayoutType). */
interface RenderLayout {
  addEntity(entity: DXFGraphic): void;
}

export const MAX_DISTANCE = 0.01;
export const MIN_SEGMENTS = 4;
export const G1_TOL = 1e-4;
const IS_CLOSE_TOL = 1e-10;

/**
 * Returns a multi-path object from all given paths and their sub-paths. Ignores
 * paths without any commands (empty paths).
 */
export function toMultiPath(paths: Iterable<Path>): Path {
  const multiPath = new Path();
  for (const p of paths) {
    multiPath.extendMultiPath(p);
  }
  return multiPath;
}

/** Yields all given paths and their sub-paths as single path objects. */
export function* singlePaths(paths: Iterable<Path>): IterableIterator<Path> {
  for (const p of paths) {
    if (p.hasSubPaths) {
      yield* p.subPaths();
    } else {
      yield p;
    }
  }
}

/**
 * Transform multiple path objects at once by transformation matrix `m`. Returns
 * a list of the transformed path objects.
 */
export function transformPaths(paths: Iterable<Path>, m: Matrix44): Path[] {
  return [...paths].map((p) => p.transform(m));
}

/**
 * Transform multiple Path objects at once from WCS to OCS. Returns a list of
 * the transformed Path objects.
 */
export function transformPathsToOcs(paths: Iterable<Path>, ocs: OCS): Path[] {
  const t = ocs.matrix.copy();
  t.transpose();
  return transformPaths(paths, t);
}

/**
 * Add an elliptical arc as multiple cubic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`. By default, the start
 * of an empty path is set to the start point of the ellipse; setting `reset` to
 * false prevents this.
 */
export function addEllipse(
  path: Path,
  ellipse: ConstructionEllipse,
  segments = 1,
  reset = true,
): void {
  if (Math.abs(ellipse.paramSpan) < 1e-9) {
    return;
  }
  if (path.length === 0 && reset) {
    path.start = ellipse.startPoint;
  }
  addBezier4p(path, cubicBezierFromEllipse(ellipse, segments));
}

/**
 * Add multiple cubic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`; if neither the start-
 * nor the end point of the curves is close to the path end point, a line from
 * the path end point to the start point of the first curve is added.
 */
export function addBezier4p(path: Path, curves: Iterable<Bezier4P>): void {
  const relTol = 1e-15;
  const absTol = 0.0;
  let curveList = [...curves];
  if (!curveList.length) {
    return;
  }
  const end = curveList[curveList.length - 1]!.controlPoints[3];
  if (path.end.isclose(end)) {
    // connect to new curves end point
    curveList = reverseBezierCurves(curveList) as Bezier4P[];
  }

  for (const curve of curveList) {
    const [start, ctrl1, ctrl2, cend] = curve.controlPoints;
    if (!start.isclose(path.end)) {
      path.lineTo(start);
    }

    // add linear bezier segments as LINE_TO commands
    if (
      start.isclose(ctrl1, relTol, absTol) &&
      cend.isclose(ctrl2, relTol, absTol)
    ) {
      path.lineTo(cend);
    } else {
      path.curve4To(cend, ctrl1, ctrl2);
    }
  }
}

/**
 * Add multiple quadratic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`; if neither the start-
 * nor the end point of the curves is close to the path end point, a line from
 * the path end point to the start point of the first curve is added.
 */
export function addBezier3p(path: Path, curves: Iterable<Bezier3P>): void {
  const relTol = 1e-15;
  const absTol = 0.0;
  let curveList = [...curves];
  if (!curveList.length) {
    return;
  }
  const end = curveList[curveList.length - 1]!.controlPoints[2];
  if (path.end.isclose(end)) {
    // connect to new curves end point
    curveList = reverseBezierCurves(curveList) as Bezier3P[];
  }

  for (const curve of curveList) {
    const [start, ctrl, cend] = curve.controlPoints;
    if (!start.isclose(path.end, relTol, absTol)) {
      path.lineTo(start);
    }

    if (
      start.isclose(ctrl, relTol, absTol) ||
      cend.isclose(ctrl, relTol, absTol)
    ) {
      path.lineTo(cend);
    } else {
      path.curve3To(cend, ctrl);
    }
  }
}

/** np.linspace(start, stop, num) with endpoint=True. */
function linspace(start: number, stop: number, num: number): number[] {
  if (num === 1) {
    return [start];
  }
  const step = (stop - start) / (num - 1);
  const result: number[] = [];
  for (let i = 0; i < num; i++) {
    result.push(start + step * i);
  }
  result[result.length - 1] = stop;
  return result;
}

/** Internal API to add 2D polylines which may include bulges to an empty path. */
export function add2dPolyline(
  path: Path,
  points: Iterable<readonly number[]>,
  close: boolean,
  ocs: OCS,
  elevation: number,
  segments = 1,
): void {
  const TAU = 2 * Math.PI;

  function bulgeTo(p1: Vec3, p2: Vec3, bulge: number, segs: number): void {
    if (p1.isclose(p2, IS_CLOSE_TOL, 0)) {
      return;
    }
    // each cubic_bezier adds 3 segments, need 1 minimum
    const numBez = Math.ceil(segs / 3);
    const [center, startAngle0, endAngle0, radius] = bulgeToArc(p1, p2, bulge);
    // normalize angles into range 0 .. 2pi
    let startAngle = ((startAngle0 % TAU) + TAU) % TAU;
    let endAngle = ((endAngle0 % TAU) + TAU) % TAU;
    if (startAngle > endAngle) {
      endAngle += TAU;
    }
    const angles = linspace(startAngle, endAngle, numBez + 1);
    let curves: Bezier4P<Vec3>[] = [];
    for (let i = 0; i < numBez; i++) {
      const ellipse = ConstructionEllipse.fromArc(
        center,
        radius,
        Z_AXIS,
        (angles[i]! * 180) / Math.PI,
        (angles[i + 1]! * 180) / Math.PI,
      );
      curves.push(...cubicBezierFromEllipse(ellipse));
    }
    const curve0 = curves[0]!;
    const cp0 = curve0.controlPoints[0];
    if (cp0.isclose(p2, IS_CLOSE_TOL, 0)) {
      curves = reverseBezierCurves(curves) as Bezier4P<Vec3>[];
    }
    addBezier4p(path, curves);
  }

  if (path.length) {
    throw new Error("Requires an empty path.");
  }

  let prevPoint: Vec3 | null = null;
  let prevBulge = 0;
  for (const point_ of points) {
    const x = point_[0]!;
    const y = point_[1]!;
    let bulge = point_[2] ?? 0;
    // Bulge values near 0 but != 0 cause crashes! #329
    if (Math.abs(bulge) < 1e-6) {
      bulge = 0;
    }
    const point = new Vec3(x, y);
    if (prevPoint === null) {
      path.start = point;
      prevPoint = point;
      prevBulge = bulge;
      continue;
    }

    if (prevBulge) {
      bulgeTo(prevPoint, point, prevBulge, segments);
    } else {
      path.lineTo(point);
    }
    prevPoint = point;
    prevBulge = bulge;
  }

  if (close && !path.start.isclose(path.end, IS_CLOSE_TOL, 0)) {
    if (prevBulge) {
      bulgeTo(path.end, path.start, prevBulge, segments);
    } else {
      path.lineTo(path.start);
    }
  }

  if (ocs.transform || elevation) {
    path.toWcs(ocs, elevation);
  }
}

/**
 * Add a B-spline as multiple cubic Bézier-curves.
 *
 * Auto-detect the connection point to the given `path`. By default, the start
 * of an empty path is set to the start point of the spline; setting `reset` to
 * false prevents this.
 */
export function addSpline(
  path: Path,
  spline: BSpline,
  level = 4,
  reset = true,
): void {
  if (path.length === 0 && reset) {
    path.start = spline.point(0);
  }
  let curves: Iterable<Bezier4P<Vec3>>;
  if (spline.degree === 3 && !spline.isRational && spline.isClamped) {
    curves = [...spline.bezierDecomposition()].map((points) => new Bezier4P(points));
  } else {
    curves = spline.cubicBezierApproximation(level);
  }
  addBezier4p(path, curves);
}

/**
 * Returns the `BoundingBox` for the given paths.
 *
 * @param fast calculates the precise bounding box of Bézier curves if `false`,
 *   otherwise uses the control points of Bézier curves to determine their
 *   bounding box.
 */
export function bbox(paths: Iterable<Path>, fast = false): BoundingBox {
  const box = new BoundingBox();
  for (const p of paths) {
    if (fast) {
      box.extend(p.controlVertices());
    } else {
      const bb = preciseBbox(p);
      if (bb.hasData) {
        box.extend([bb.extmin, bb.extmax]);
      }
    }
  }
  return box;
}

/** Returns the precise `BoundingBox` for the given path. */
export function preciseBbox(path: Path): BoundingBox {
  if (path.length === 0) {
    // empty path
    return new BoundingBox();
  }
  let start = path.start;
  const points: Vec3[] = [start];
  for (const cmd of path.commands()) {
    const end = cmd.end as Vec3;
    if (cmd.type === Command.LINE_TO) {
      points.push(end);
    } else if (cmd.type === Command.CURVE4_TO) {
      const c = cmd as Curve4To;
      const bb = cubicBezierBbox(new Bezier4P([start, c.ctrl1, c.ctrl2, c.end]));
      points.push(bb.extmin);
      points.push(bb.extmax);
    } else if (cmd.type === Command.CURVE3_TO) {
      const c = cmd as Curve3To;
      const bb = quadraticBezierBbox(new Bezier3P([start, c.ctrl, c.end]));
      points.push(bb.extmin);
      points.push(bb.extmax);
    } else if (cmd.type === Command.MOVE_TO) {
      points.push(end);
    }
    start = end;
  }
  return new BoundingBox(points);
}

/**
 * Scale the given `paths` to fit into a box of the given `size`, so that all
 * path vertices are inside these borders.
 *
 * If `sourceBox` is `null` the default source bounding box is calculated from
 * the control points of the `paths`.
 *
 * Note: if the target size has a z-size of 0, the `paths` are projected into
 * the xy-plane, same is true for the x-size, projects into the yz-plane and the
 * y-size, projects into and xz-plane.
 */
export function fitPathsIntoBox(
  paths: Iterable<Path>,
  size: readonly [number, number, number],
  uniform = true,
  sourceBox: BoundingBox | null = null,
): Path[] {
  const pathList = [...paths];
  if (pathList.length === 0) {
    return pathList;
  }
  const currentBox = sourceBox === null ? bbox(pathList, true) : sourceBox;
  const currentSize = currentBox.size;
  if (
    !currentBox.hasData ||
    (currentSize.x === 0 && currentSize.y === 0 && currentSize.z === 0)
  ) {
    return pathList;
  }
  const targetSize = new Vec3(size);
  if (
    (targetSize.x === 0 && targetSize.y === 0 && targetSize.z === 0) ||
    Math.min(targetSize.x, targetSize.y, targetSize.z) < 0
  ) {
    throw new Error("invalid target size");
  }

  let sx: number, sy: number, sz: number;
  if (uniform) {
    [sx, sy, sz] = getUniformScaling(currentSize, targetSize);
  } else {
    [sx, sy, sz] = getNonUniformScaling(currentSize, targetSize);
  }
  const m = Matrix44.scale(sx, sy, sz);
  return transformPaths(pathList, m);
}

function getUniformScaling(
  currentSize: Vec3,
  targetSize: Vec3,
): [number, number, number] {
  const TOL = 1e-6;
  let scaleX = Infinity;
  if (currentSize.x > TOL && targetSize.x > TOL) {
    scaleX = targetSize.x / currentSize.x;
  }
  let scaleY = Infinity;
  if (currentSize.y > TOL && targetSize.y > TOL) {
    scaleY = targetSize.y / currentSize.y;
  }
  let scaleZ = Infinity;
  if (currentSize.z > TOL && targetSize.z > TOL) {
    scaleZ = targetSize.z / currentSize.z;
  }

  const uniformScale = Math.min(scaleX, scaleY, scaleZ);
  if (uniformScale === Infinity) {
    throw new Error("internal error");
  }
  scaleX = targetSize.x > TOL ? uniformScale : 0;
  scaleY = targetSize.y > TOL ? uniformScale : 0;
  scaleZ = targetSize.z > TOL ? uniformScale : 0;
  return [scaleX, scaleY, scaleZ];
}

function getNonUniformScaling(
  currentSize: Vec3,
  targetSize: Vec3,
): [number, number, number] {
  const TOL = 1e-6;
  let scaleX = 1.0;
  if (currentSize.x > TOL) {
    scaleX = targetSize.x / currentSize.x;
  }
  let scaleY = 1.0;
  if (currentSize.y > TOL) {
    scaleY = targetSize.y / currentSize.y;
  }
  let scaleZ = 1.0;
  if (currentSize.z > TOL) {
    scaleZ = targetSize.z / currentSize.z;
  }
  return [scaleX, scaleY, scaleZ];
}

// Path to entity converter and render utilities:

/** Render the given `paths` into `layout` as `LWPolyline` entities. */
export function renderLwpolylines(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const lwpolylines = [
    ...converter.toLwpolylines(paths, {
      distance: opts.distance ?? MAX_DISTANCE,
      segments: opts.segments ?? MIN_SEGMENTS,
      extrusion: opts.extrusion ?? Z_AXIS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const lwpolyline of lwpolylines) {
    layout.addEntity(lwpolyline as unknown as DXFGraphic);
  }
  return new EntityQuery(lwpolylines);
}

/** Render the given `paths` into `layout` as 2D `Polyline` entities. */
export function renderPolylines2d(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const polylines2d = [
    ...converter.toPolylines2d(paths, {
      distance: opts.distance ?? 0.01,
      segments: opts.segments ?? 4,
      extrusion: opts.extrusion ?? Z_AXIS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const polyline2d of polylines2d) {
    layout.addEntity(polyline2d as unknown as DXFGraphic);
  }
  return new EntityQuery(polylines2d);
}

/** Render the given `paths` into `layout` as `Hatch` entities. */
export function renderHatches(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    edgePath?: boolean;
    distance?: number;
    segments?: number;
    g1Tol?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const hatches = [
    ...converter.toHatches(paths, {
      edgePath: opts.edgePath ?? true,
      distance: opts.distance ?? MAX_DISTANCE,
      segments: opts.segments ?? MIN_SEGMENTS,
      g1Tol: opts.g1Tol ?? G1_TOL,
      extrusion: opts.extrusion ?? Z_AXIS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const hatch of hatches) {
    layout.addEntity(hatch as unknown as DXFGraphic);
  }
  return new EntityQuery(hatches);
}

/** Render the given `paths` into `layout` as `MPolygon` entities. */
export function renderMpolygons(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const polygons = [
    ...converter.toMpolygons(paths, {
      distance: opts.distance ?? MAX_DISTANCE,
      segments: opts.segments ?? MIN_SEGMENTS,
      extrusion: opts.extrusion ?? Z_AXIS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const polygon of polygons) {
    layout.addEntity(polygon as unknown as DXFGraphic);
  }
  return new EntityQuery(polygons);
}

/** Render the given `paths` into `layout` as 3D `Polyline` entities. */
export function renderPolylines3d(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const polylines3d = [
    ...converter.toPolylines3d(paths, {
      distance: opts.distance ?? MAX_DISTANCE,
      segments: opts.segments ?? MIN_SEGMENTS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const polyline3d of polylines3d) {
    layout.addEntity(polyline3d as unknown as DXFGraphic);
  }
  return new EntityQuery(polylines3d);
}

/** Render the given `paths` into `layout` as `Line` entities. */
export function renderLines(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
  } = {},
): EntityQuery {
  const lines = [
    ...converter.toLines(paths, {
      distance: opts.distance ?? MAX_DISTANCE,
      segments: opts.segments ?? MIN_SEGMENTS,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const line of lines) {
    layout.addEntity(line as unknown as DXFGraphic);
  }
  return new EntityQuery(lines);
}

/** Render the given `paths` into `layout` as `Spline` and 3D `Polyline` entities. */
export function renderSplinesAndPolylines(
  layout: RenderLayout,
  paths: Iterable<Path>,
  opts: { g1Tol?: number; dxfattribs?: Record<string, unknown> } = {},
): EntityQuery {
  const entities = [
    ...converter.toSplinesAndPolylines(paths, {
      g1Tol: opts.g1Tol ?? G1_TOL,
      dxfattribs: opts.dxfattribs,
    }),
  ];
  for (const entity of entities) {
    layout.addEntity(entity as unknown as DXFGraphic);
  }
  return new EntityQuery(entities);
}

/** Returns `true` if the control vertices of given paths are close. */
export function haveCloseControlVertices(
  a: Path,
  b: Path,
  relTol = 1e-9,
  absTol = 1e-12,
): boolean {
  const cpA = a.controlVertices();
  const cpB = b.controlVertices();
  const n = Math.min(cpA.length, cpB.length);
  for (let i = 0; i < n; i++) {
    if (!cpA[i]!.isclose(cpB[i]!, relTol, absTol)) {
      return false;
    }
  }
  return true;
}

/**
 * Replaces all lines by quadratic Bézier curves. Returns a new `Path` instance.
 */
export function linesToCurve3(path: Path): Path {
  return allLinesToCurve(path, 3);
}

/**
 * Replaces all lines by cubic Bézier curves. Returns a new `Path` instance.
 */
export function linesToCurve4(path: Path): Path {
  return allLinesToCurve(path, 4);
}

function allLinesToCurve(path: Path, count = 4): Path {
  if (count !== 4 && count !== 3) {
    throw new Error(`invalid count: ${count}`);
  }

  const cmds = path.commands();
  const size = cmds.length;
  if (size === 0) {
    // empty path
    return new Path();
  }
  let start = path.start;
  const lineTo = Command.LINE_TO;
  const newPath = new Path(path.start);
  for (const cmd of cmds) {
    const end = cmd.end as Vec3;
    if (cmd.type === lineTo) {
      if (start.isclose(end)) {
        if (size === 1) {
          // Path has only one LINE_TO command which should not be removed:
          // 1. may represent a point
          // 2. removing the last segment turns the path into an empty path -
          //    unexpected behavior?
          newPath.appendPathElement(cmd);
          return newPath;
        }
        // else remove line segment (start==end)
      } else {
        const vertices = linearVertexSpacing(start, end, count);
        if (count === 3) {
          newPath.curve3To(vertices[2]!, vertices[1]!);
        } else {
          // count === 4
          newPath.curve4To(vertices[3]!, vertices[1]!, vertices[2]!);
        }
      }
    } else {
      newPath.appendPathElement(cmd);
    }
    start = end;
  }
  return newPath;
}

function getLocalFilletUcs(
  p0: Vec3,
  p1: Vec3,
  p2: Vec3,
  radius: number,
): [Vec3, number, UCS] {
  const dir1 = p0.sub(p1).normalize();
  const dir2 = p2.sub(p1).normalize();
  if (dir1.isclose(dir2) || dir1.isclose(dir2.negate())) {
    throw new ZeroDivisionError();
  }

  // arc start- and end points:
  const angle = dir1.angleBetween(dir2);
  const tangentLength = inscribeCircleTangentLength(dir1, dir2, radius);
  // starting point of the fillet arc
  const arcStartPoint = p1.add(dir1.mul(tangentLength));

  // create local coordinate system:
  // origin = center of the fillet arc
  // x-axis = arc_center -> arc_start_point
  const localZAxis = dir2.cross(dir1);
  // radius_vec points from arc_start_point to the center of the fillet arc
  const radiusVec = localZAxis.cross(dir1.negate()).normalize(radius);
  const arcCenter = arcStartPoint.add(radiusVec);
  const ucs = new UCS(arcCenter, radiusVec.negate(), null, localZAxis);
  return [arcStartPoint, Math.PI - angle, ucs];
}

/**
 * Returns a `Path` with circular fillets of given `radius` between straight
 * line segments.
 */
export function fillet(points: readonly Vec3[], radius: number): Path {
  if (points.length < 3) {
    throw new Error("at least 3 not coincident points required");
  }
  if (radius <= 0) {
    throw new Error(`invalid radius: ${radius}`);
  }
  const lines: [Vec3, Vec3][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    lines.push([points[i]!, points[i + 1]!]);
  }
  const p = new Path(points[0]!);
  for (let i = 0; i < lines.length - 1; i++) {
    const [p0, p1] = lines[i]!;
    const [, p3] = lines[i + 1]!;
    let startPoint: Vec3, angle: number, ucs: UCS;
    try {
      [startPoint, angle, ucs] = getLocalFilletUcs(p0, p1, p3, radius);
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        p.lineTo(p1);
        continue;
      }
      throw e;
    }

    // add path elements:
    p.lineTo(startPoint);
    for (const params of cubicBezierArcParameters(0, angle)) {
      // scale arc parameters by radius:
      const bezPoints = [...ucs.pointsToWcs(params.map((v) => v.mul(radius)))];
      p.curve4To(bezPoints[3]!, bezPoints[1]!, bezPoints[2]!);
    }
  }
  p.lineTo(points[points.length - 1]!);
  return p;
}

function segmentCount(angle: number, count: number): number {
  count = Math.max(4, count);
  return Math.max(Math.trunc(angle / ((2 * Math.PI) / count)), 1);
}

/**
 * Returns a `Path` with polygonal fillets of given `radius` between straight
 * line segments. The `count` argument defines the vertex count of the fillet
 * for a full circle.
 */
export function polygonalFillet(
  points: readonly Vec3[],
  radius: number,
  count = 32,
): Path {
  if (points.length < 3) {
    throw new Error("at least 3 not coincident points required");
  }
  if (radius <= 0) {
    throw new Error(`invalid radius: ${radius}`);
  }
  const lines: [Vec3, Vec3][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    lines.push([points[i]!, points[i + 1]!]);
  }
  const p = new Path(points[0]!);
  for (let i = 0; i < lines.length - 1; i++) {
    const [p0, p1] = lines[i]!;
    const [, p3] = lines[i + 1]!;
    let angle: number, ucs: UCS;
    try {
      [, angle, ucs] = getLocalFilletUcs(p0, p1, p3, radius);
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        p.lineTo(p1);
        continue;
      }
      throw e;
    }
    const segments = segmentCount(angle, count);
    const delta = angle / segments;
    // add path elements:
    for (let j = 0; j < segments + 1; j++) {
      const radiusVec = Vec3.fromAngle(j * delta, radius);
      p.lineTo(ucs.toWcs(radiusVec));
    }
  }
  p.lineTo(points[points.length - 1]!);
  return p;
}

/**
 * Returns a `Path` with chamfers of given `length` between straight line
 * segments.
 */
export function chamfer(points: readonly Vec3[], length: number): Path {
  if (points.length < 3) {
    throw new Error("at least 3 not coincident points required");
  }
  const lines: [Vec3, Vec3][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    lines.push([points[i]!, points[i + 1]!]);
  }
  const p = new Path(points[0]!);
  for (let i = 0; i < lines.length - 1; i++) {
    const [p0, p1] = lines[i]!;
    const [p2, p3] = lines[i + 1]!;
    // p1 is p2 !
    let dir1: Vec3, dir2: Vec3, a: number;
    try {
      dir1 = p0.sub(p1).normalize();
      dir2 = p3.sub(p2).normalize();
      if (dir1.isclose(dir2) || dir1.isclose(dir2.negate())) {
        throw new ZeroDivisionError();
      }
      const angle = dir1.angleBetween(dir2) / 2.0;
      a = Math.abs(length / 2.0 / Math.sin(angle));
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        p.lineTo(p1);
        continue;
      }
      throw e;
    }
    p.lineTo(p1.add(dir1.mul(a)));
    p.lineTo(p2.add(dir2.mul(a)));
  }
  p.lineTo(points[points.length - 1]!);
  return p;
}

/**
 * Returns a `Path` with chamfers at the given distances `a` and `b` from the
 * segment points between straight line segments.
 */
export function chamfer2(points: readonly Vec3[], a: number, b: number): Path {
  if (points.length < 3) {
    throw new Error("at least 3 non-coincident points required");
  }
  const lines: [Vec3, Vec3][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    lines.push([points[i]!, points[i + 1]!]);
  }
  const p = new Path(points[0]!);
  for (let i = 0; i < lines.length - 1; i++) {
    const [p0, p1] = lines[i]!;
    const [p2, p3] = lines[i + 1]!;
    // p1 is p2 !
    let dir1: Vec3, dir2: Vec3;
    try {
      dir1 = p0.sub(p1).normalize();
      dir2 = p3.sub(p2).normalize();
      if (dir1.isclose(dir2) || dir1.isclose(dir2.negate())) {
        throw new ZeroDivisionError();
      }
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        p.lineTo(p1);
        continue;
      }
      throw e;
    }
    p.lineTo(p1.add(dir1.mul(a)));
    p.lineTo(p2.add(dir2.mul(b)));
  }
  p.lineTo(points[points.length - 1]!);
  return p;
}

/**
 * Tessellate nested 2D paths into triangle-faces. For 3D paths the projection
 * onto the xy-plane will be triangulated.
 */
export function* triangulate(
  paths: Iterable<Path>,
  maxSagitta = 0.01,
  minSegments = 16,
): IterableIterator<readonly Vec2[]> {
  for (const polygon of nesting.groupPaths([...singlePaths(paths)])) {
    const exterior = [...polygon[0]!.flattening(maxSagitta, minSegments)];
    const holes = polygon
      .slice(1)
      .map((pth) => [...pth.flattening(maxSagitta, minSegments)]);
    yield* mapboxEarcut2d(exterior, holes);
  }
}

/**
 * Returns `true` if `path` is a rectangular quadrilateral (square or
 * rectangle). If the argument `aligned` is `true` all sides of the
 * quadrilateral have to be parallel to the x- and y-axis.
 */
export function isRectangular(path: Path, aligned = true): boolean {
  const points = path.controlVertices();
  if (points.length < 4) {
    return false;
  }
  if (points[0]!.isclose(points[points.length - 1]!)) {
    points.pop();
  }
  if (points.length !== 4) {
    return false;
  }

  if (aligned) {
    const firstSide = points[1]!.sub(points[0]!);
    if (!(Math.abs(firstSide.x) < 1e-12 || Math.abs(firstSide.y) < 1e-12)) {
      return false;
    }
  }

  // horizontal sides
  let v1 = points[0]!.distance(points[1]!);
  let v2 = points[2]!.distance(points[3]!);
  if (!isClose(v1, v2)) {
    return false;
  }
  // vertical sides
  v1 = points[1]!.distance(points[2]!);
  v2 = points[3]!.distance(points[0]!);
  if (!isClose(v1, v2)) {
    return false;
  }
  // diagonals
  v1 = points[0]!.distance(points[2]!);
  v2 = points[1]!.distance(points[3]!);
  if (!isClose(v1, v2)) {
    return false;
  }

  return true;
}
