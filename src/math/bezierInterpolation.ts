// Copyright (c) 2010-2023 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/bezier_interpolation.py — low-level cubic
// Bézier interpolation tools for B-splines. Ported behavior-exactly per
// CONVENTIONS.md.
//
// These are low-level interpolation tools for B-splines, which can not be
// integrated into other curve related modules!
import { Vec3, type UVec } from "./vector.js";
import { Bezier4P } from "./bezier4p.js";
import { tridiagonalMatrixSolver } from "./linalg.js";

/**
 * Returns an interpolation curve for given data `points` as multiple cubic
 * Bézier-curves. Returns n-1 cubic Bézier-curves for n given data points,
 * curve i goes from point[i] to point[i+1].
 */
export function* cubicBezierInterpolation(
  points: Iterable<UVec>,
): Generator<Bezier4P<Vec3>> {
  // Source: https://towardsdatascience.com/b%C3%A9zier-interpolation-8033e9a262c2
  const pnts = Vec3.list(points);
  if (pnts.length < 3) {
    return;
  }

  const num = pnts.length - 1;

  // setup tri-diagonal matrix (a, b, c)
  const b = new Array<number>(num).fill(4.0);
  const a = new Array<number>(num).fill(1.0);
  const c = new Array<number>(num).fill(1.0);
  b[0] = 2.0;
  b[num - 1] = 7.0;
  a[num - 1] = 2.0;

  // setup right-hand side quantities
  const pointsVector: Vec3[] = [pnts[0]!.add(pnts[1]!.mul(2.0))];
  for (let i = 1; i < num - 1; i++) {
    pointsVector.push(pnts[i]!.mul(2.0).add(pnts[i + 1]!).mul(2.0));
  }
  pointsVector.push(pnts[num - 1]!.mul(8.0).add(pnts[num]!));

  // solve tri-diagonal linear equation system
  const solution = tridiagonalMatrixSolver(
    [a, b, c],
    pointsVector.map((p) => [p.x, p.y, p.z]),
  );
  const controlPoints1 = Vec3.list(solution.rows());
  // zip(pnts[1:], control_points_1[1:]) stops at the shorter list
  // (control_points_1 has `num` entries), yielding num-1 elements.
  const controlPoints2: Vec3[] = [];
  for (let i = 1; i < num; i++) {
    controlPoints2.push(pnts[i]!.mul(2.0).sub(controlPoints1[i]!));
  }
  controlPoints2.push(controlPoints1[num - 1]!.add(pnts[num]!).div(2.0));

  for (let i = 0; i < num; i++) {
    yield new Bezier4P<Vec3>([
      pnts[i]!,
      controlPoints1[i]!,
      controlPoints2[i]!,
      pnts[i + 1]!,
    ]);
  }
}

/**
 * Returns interpolated and optionally normalized tangents from a cubic Bézier
 * interpolation of `fitPoints`.
 */
export function tangentsCubicBezierInterpolation(
  fitPoints: readonly Vec3[],
  normalize = true,
): Vec3[] {
  if (fitPoints.length < 3) {
    throw new Error("At least 3 points required");
  }

  const curves = [...cubicBezierInterpolation(fitPoints)];
  let tangents = curves.map(
    (curve) => curve.controlPoints[1].sub(curve.controlPoints[0]),
  );

  const lastPoints = curves[curves.length - 1]!.controlPoints;
  tangents.push(lastPoints[3].sub(lastPoints[2]));
  if (normalize) {
    tangents = tangents.map((t) => t.normalize());
  }
  return tangents;
}
