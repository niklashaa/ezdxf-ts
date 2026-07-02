// Copyright (c) 2022-2024, Manfred Moitzi
// License: MIT License
// Port of ezdxf/src/ezdxf/math/triangulation.py
import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import { safeNormalVector } from "./construct3d.js";
import { OCS } from "./ucs.js";
import { earcut } from "./mapboxEarcut.js";
import type { Triangle } from "./mapboxEarcut.js";

// PORT: upstream does `if ezdxf.options.use_c_ext: from ezdxf.acc.mapbox_earcut
// import earcut`. The TS port keeps only the pure-Python path (default
// use_c_ext handling), so the top-level `import ezdxf` is dropped.

/**
 * Mapbox triangulation algorithm with hole support for 2D polygons.
 *
 * Implements a modified ear slicing algorithm, optimized by z-order curve
 * hashing and extended to handle holes, twisted polygons, degeneracies and
 * self-intersections in a way that doesn't guarantee correctness of
 * triangulation, but attempts to always produce acceptable results for
 * practical data.
 *
 * Source: https://github.com/mapbox/earcut
 *
 * @param exterior exterior polygon as iterable of `Vec2` objects
 * @param holes iterable of holes as iterable of `Vec2` objects, a hole with a
 *   single point represents a Steiner point.
 * @returns the result as 3-tuples of `Vec2` objects
 */
export function mapboxEarcut2d(
  exterior: Iterable<UVec>,
  holes?: Iterable<Iterable<UVec>> | null,
): Triangle<Vec2>[] {
  const points = Vec2.list(exterior);
  if (points.length === 0) {
    return [];
  }
  let holes_: Vec2[][] = [];
  if (holes) {
    holes_ = [...holes].map((hole) => Vec2.list(hole));
  }
  return earcut(points, holes_);
}

/**
 * Mapbox triangulation algorithm with hole support for flat 3D polygons.
 *
 * Implements a modified ear slicing algorithm, optimized by z-order curve
 * hashing and extended to handle holes, twisted polygons, degeneracies and
 * self-intersections in a way that doesn't guarantee correctness of
 * triangulation, but attempts to always produce acceptable results for
 * practical data.
 *
 * Source: https://github.com/mapbox/earcut
 *
 * @param exterior exterior polygon as iterable of `Vec3` objects
 * @param holes iterable of holes as iterable of `Vec3` objects, a hole with a
 *   single point represents a Steiner point.
 * @returns the result as 3-tuples of `Vec3` objects
 */
export function* mapboxEarcut3d(
  exterior: Iterable<UVec>,
  holes?: Iterable<Iterable<UVec>> | null,
): Generator<readonly Vec3[]> {
  const polygon = Vec3.list(exterior);
  if (polygon.length === 0) {
    return;
  }

  if (polygon[0]!.isclose(polygon[polygon.length - 1]!)) {
    polygon.pop();
  }
  const count = polygon.length;
  if (count < 3) {
    return;
  }
  if (count === 3) {
    yield [polygon[0]!, polygon[1]!, polygon[2]!];
    return;
  }

  const ocs = new OCS(safeNormalVector(polygon));
  const elevation = ocs.fromWcs(polygon[0]!).z;
  const exteriorOcs = [...ocs.pointsFromWcs(polygon)];
  let holesOcs: Vec3[][] = [];
  if (holes) {
    holesOcs = [...holes].map((hole) => [...ocs.pointsFromWcs(hole)]);
  }

  // Vec3 supports the Point protocol in mapboxEarcut.ts (required: x, y)
  for (const triangle of earcut(exteriorOcs, holesOcs)) {
    yield [
      ...ocs.pointsToWcs(triangle.map((v) => new Vec3(v.x, v.y, elevation))),
    ];
  }
}
