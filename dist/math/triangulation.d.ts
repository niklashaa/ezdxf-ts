import { Vec2, Vec3 } from "./vector.js";
import type { UVec } from "./vector.js";
import type { Triangle } from "./mapboxEarcut.js";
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
export declare function mapboxEarcut2d(exterior: Iterable<UVec>, holes?: Iterable<Iterable<UVec>> | null): Triangle<Vec2>[];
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
export declare function mapboxEarcut3d(exterior: Iterable<UVec>, holes?: Iterable<Iterable<UVec>> | null): Generator<readonly Vec3[]>;
