// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
// Partial port of ezdxf/path/tools.py
//
// PORT / SCOPE: this is the *P2 subset* of tools.py — only the path-building
// helpers that `converter.ts` (make_path & friends) and the path test suite
// require:
//   to_multi_path, single_paths, transform_paths, transform_paths_to_ocs,
//   add_bezier4p, add_bezier3p, add_ellipse, add_2d_polyline, add_spline.
// The remaining tools.py surface — bbox/precise_bbox, fit_paths_into_box,
// render_* (layout writers), have_close_control_vertices, lines_to_curve*,
// fillet/polygonal_fillet/chamfer/chamfer2, triangulate, is_rectangular — is
// deferred to bundle P3 (tools+nesting) and intentionally NOT ported here.
import {
  Vec3,
  Z_AXIS,
  OCS,
  Matrix44,
  ConstructionEllipse,
  cubicBezierFromEllipse,
  Bezier4P,
  Bezier3P,
  BSpline,
  reverseBezierCurves,
  bulgeToArc,
} from "../math/index.js";
import { Path } from "./path.js";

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
