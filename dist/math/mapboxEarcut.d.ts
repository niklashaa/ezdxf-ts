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
export declare function earcut<T extends Point>(exterior: readonly T[], holes: readonly (readonly T[])[]): Triangle<T>[];
