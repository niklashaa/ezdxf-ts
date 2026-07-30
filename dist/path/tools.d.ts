import { Vec2, Vec3, OCS, Matrix44, BoundingBox, ConstructionEllipse, Bezier4P, Bezier3P, BSpline } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { Path } from "./path.js";
import { EntityQuery } from "../query.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
/** Structural type for a layout that accepts entities (GenericLayoutType). */
interface RenderLayout {
    addEntity(entity: DXFGraphic): void;
}
export declare const MAX_DISTANCE = 0.01;
export declare const MIN_SEGMENTS = 4;
export declare const G1_TOL = 0.0001;
/**
 * Returns a multi-path object from all given paths and their sub-paths. Ignores
 * paths without any commands (empty paths).
 */
export declare function toMultiPath(paths: Iterable<Path>): Path;
/** Yields all given paths and their sub-paths as single path objects. */
export declare function singlePaths(paths: Iterable<Path>): IterableIterator<Path>;
/**
 * Transform multiple path objects at once by transformation matrix `m`. Returns
 * a list of the transformed path objects.
 */
export declare function transformPaths(paths: Iterable<Path>, m: Matrix44): Path[];
/**
 * Transform multiple Path objects at once from WCS to OCS. Returns a list of
 * the transformed Path objects.
 */
export declare function transformPathsToOcs(paths: Iterable<Path>, ocs: OCS): Path[];
/**
 * Add an elliptical arc as multiple cubic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`. By default, the start
 * of an empty path is set to the start point of the ellipse; setting `reset` to
 * false prevents this.
 */
export declare function addEllipse(path: Path, ellipse: ConstructionEllipse, segments?: number, reset?: boolean): void;
/**
 * Add multiple cubic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`; if neither the start-
 * nor the end point of the curves is close to the path end point, a line from
 * the path end point to the start point of the first curve is added.
 */
export declare function addBezier4p(path: Path, curves: Iterable<Bezier4P>): void;
/**
 * Add multiple quadratic Bézier-curves to the given `path`.
 *
 * Auto-detect the connection point to the given `path`; if neither the start-
 * nor the end point of the curves is close to the path end point, a line from
 * the path end point to the start point of the first curve is added.
 */
export declare function addBezier3p(path: Path, curves: Iterable<Bezier3P>): void;
/** Internal API to add 2D polylines which may include bulges to an empty path. */
export declare function add2dPolyline(path: Path, points: Iterable<readonly number[]>, close: boolean, ocs: OCS, elevation: number, segments?: number): void;
/**
 * Add a B-spline as multiple cubic Bézier-curves.
 *
 * Auto-detect the connection point to the given `path`. By default, the start
 * of an empty path is set to the start point of the spline; setting `reset` to
 * false prevents this.
 */
export declare function addSpline(path: Path, spline: BSpline, level?: number, reset?: boolean): void;
/**
 * Returns the `BoundingBox` for the given paths.
 *
 * @param fast calculates the precise bounding box of Bézier curves if `false`,
 *   otherwise uses the control points of Bézier curves to determine their
 *   bounding box.
 */
export declare function bbox(paths: Iterable<Path>, fast?: boolean): BoundingBox;
/** Returns the precise `BoundingBox` for the given path. */
export declare function preciseBbox(path: Path): BoundingBox;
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
export declare function fitPathsIntoBox(paths: Iterable<Path>, size: readonly [number, number, number], uniform?: boolean, sourceBox?: BoundingBox | null): Path[];
/** Render the given `paths` into `layout` as `LWPolyline` entities. */
export declare function renderLwpolylines(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as 2D `Polyline` entities. */
export declare function renderPolylines2d(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as `Hatch` entities. */
export declare function renderHatches(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    edgePath?: boolean;
    distance?: number;
    segments?: number;
    g1Tol?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as `MPolygon` entities. */
export declare function renderMpolygons(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as 3D `Polyline` entities. */
export declare function renderPolylines3d(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as `Line` entities. */
export declare function renderLines(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Render the given `paths` into `layout` as `Spline` and 3D `Polyline` entities. */
export declare function renderSplinesAndPolylines(layout: RenderLayout, paths: Iterable<Path>, opts?: {
    g1Tol?: number;
    dxfattribs?: Record<string, unknown>;
}): EntityQuery;
/** Returns `true` if the control vertices of given paths are close. */
export declare function haveCloseControlVertices(a: Path, b: Path, relTol?: number, absTol?: number): boolean;
/**
 * Replaces all lines by quadratic Bézier curves. Returns a new `Path` instance.
 */
export declare function linesToCurve3(path: Path): Path;
/**
 * Replaces all lines by cubic Bézier curves. Returns a new `Path` instance.
 */
export declare function linesToCurve4(path: Path): Path;
/**
 * Returns a `Path` with circular fillets of given `radius` between straight
 * line segments.
 */
export declare function fillet(points: readonly Vec3[], radius: number): Path;
/**
 * Returns a `Path` with polygonal fillets of given `radius` between straight
 * line segments. The `count` argument defines the vertex count of the fillet
 * for a full circle.
 */
export declare function polygonalFillet(points: readonly Vec3[], radius: number, count?: number): Path;
/**
 * Returns a `Path` with chamfers of given `length` between straight line
 * segments.
 */
export declare function chamfer(points: readonly Vec3[], length: number): Path;
/**
 * Returns a `Path` with chamfers at the given distances `a` and `b` from the
 * segment points between straight line segments.
 */
export declare function chamfer2(points: readonly Vec3[], a: number, b: number): Path;
/**
 * Tessellate nested 2D paths into triangle-faces. For 3D paths the projection
 * onto the xy-plane will be triangulated.
 */
export declare function triangulate(paths: Iterable<Path>, maxSagitta?: number, minSegments?: number): IterableIterator<readonly Vec2[]>;
/**
 * Returns `true` if `path` is a rectangular quadrilateral (square or
 * rectangle). If the argument `aligned` is `true` all sides of the
 * quadrilateral have to be parallel to the x- and y-axis.
 */
export declare function isRectangular(path: Path, aligned?: boolean): boolean;
export {};
