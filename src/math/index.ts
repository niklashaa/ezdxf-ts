// Mirrors the `ezdxf.math` package namespace (upstream __init__.py).
// Package-internal modules import from each other DIRECTLY (never through
// this barrel) to avoid ESM circular-init issues; consumers outside
// src/math import from here.
import { pyRound } from "../python.js";
import type { Vec2, Vec3, UVec } from "./vector.js";

export * from "./vector.js";
export * from "./matrix44.js";
export * from "./construct.js";
export * from "./construct2d.js";
export * from "./construct3d.js";
export * from "./linalg.js";
export * from "./legacy.js";
export * from "./perlin.js";
export * from "./mapboxEarcut.js";
export * from "./bsplineCore.js";
export * from "./bezier.js";
export * from "./bezier3p.js";
export * from "./bezier4p.js";
export * from "./bezierInterpolation.js";
export * from "./parametrize.js";
export * from "./bspline.js";
export * from "./bbox.js";
export * from "./bulge.js";
export * from "./shape.js";
export * from "./line.js";
export * from "./circle.js";
export * from "./box.js";
export * from "./offset2d.js";
export * from "./ucs.js";
export * from "./arc.js";
export * from "./ellipse.js";
export * from "./polyline.js";
export * from "./transformtools.js";
export * from "./eulerspiral.js";
export * from "./curvetools.js";
export * from "./clipping.js";
export * from "./rtree.js";
export * from "./clustering.js";
export * from "./cspline.js";
export * from "./triangulation.js";

// Explicit re-exports resolving star-export ambiguities (same values):
export { TOLERANCE } from "./construct.js";
export type { EllipseLike } from "./bezier4p.js";

// --- defined directly in upstream ezdxf/math/__init__.py ---

export const ABS_TOL = 1e-12;
export const REL_TOL = 1e-9;

/** True if all corresponding vectors in `a` and `b` are close. */
export function closeVectors(
  a: Iterable<Vec2 | Vec3>,
  b: Iterable<UVec>,
  relTol = REL_TOL,
  absTol = ABS_TOL,
): boolean {
  // PORT: Python zip() stops at the shorter iterable; mirror that.
  const ia = a[Symbol.iterator]();
  const ib = b[Symbol.iterator]();
  for (;;) {
    const ra = ia.next();
    const rb = ib.next();
    if (ra.done || rb.done) return true;
    // Vec2.isClose accepts Vec2-compatibles, Vec3.isClose accepts UVec.
    if (!(ra.value as Vec3).isclose(rb.value as never, relTol, absTol)) {
      return false;
    }
  }
}

/**
 * Extended rounding function; `rounding` defines the limit (0 = remove
 * fraction, 0.5 = round to next x.5/x.0, 5 = round to multiple of 5, ...).
 */
export function xround(value: number, rounding = 0.0): number {
  if (rounding === 0) return pyRound(value);
  const factor = 1.0 / rounding;
  return pyRound(value * factor) / factor;
}
