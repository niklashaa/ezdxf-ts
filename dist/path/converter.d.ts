import { Vec3, OCS, BSpline } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { LWPolyline } from "../entities/lwpolyline.js";
import { Polyline } from "../entities/polyline.js";
import { Spline } from "../entities/spline.js";
import { Line } from "../entities/line.js";
import { Hatch } from "../entities/hatch.js";
import { MPolygon } from "../entities/mpolygon.js";
import type { DXFPolygon } from "../entities/polygon.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import { EdgePath, PolylinePath, type AbstractBoundaryPath } from "../entities/boundaryPaths.js";
import { Path } from "./path.js";
/** Options accepted by {@link makePath} and its dispatch handlers. */
export interface MakePathOptions {
    /** minimal count of cubic Bézier-curves for elliptical arcs */
    segments?: number;
    /** subdivide level for SPLINE approximation */
    level?: number;
}
/**
 * Factory function to create a single Path object from a DXF entity.
 *
 * @throws Error (TypeError) for unsupported DXF types
 */
export declare function makePath(entity: DXFGraphic, opts?: MakePathOptions): Path;
/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in WCS
 * coordinates.
 */
export declare function fromHatch(hatch: DXFPolygon, offset?: Vec3): IterableIterator<Path>;
/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in OCS
 * coordinates. Elevation and offset is applied to all vertices.
 */
export declare function fromHatchOcs(hatch: DXFPolygon, offset?: Vec3): IterableIterator<Path>;
/** Returns a Path object from a Hatch polyline- or edge path. */
export declare function fromHatchBoundaryPath(boundary: AbstractBoundaryPath, ocs?: OCS | null, elevation?: number, offset?: Vec3): Path;
/** Returns a Path object from a Hatch polyline path. */
export declare function fromHatchPolylinePath(polyline: PolylinePath, ocs?: OCS | null, elevation?: number): Path;
/** Returns a Path object from a Hatch edge path. */
export declare function fromHatchEdgePath(edges: EdgePath, ocs?: OCS | null, elevation?: number): Path;
/** Returns a Path object from the given `vertices`. */
export declare function fromVertices(vertices: Iterable<UVec>, close?: boolean): Path;
/** Convert the given `paths` into LWPolyline entities. */
export declare function toLwpolylines(paths: Iterable<Path> | Path, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<LWPolyline>;
/** Convert the given `paths` into 2D Polyline entities. */
export declare function toPolylines2d(paths: Iterable<Path> | Path, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<Polyline>;
/** Convert the given `paths` into Hatch entities. */
export declare function toHatches(paths: Iterable<Path> | Path, opts?: {
    edgePath?: boolean;
    distance?: number;
    segments?: number;
    g1Tol?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<Hatch>;
/** Convert the given `paths` into MPolygon entities. */
export declare function toMpolygons(paths: Iterable<Path> | Path, opts?: {
    distance?: number;
    segments?: number;
    extrusion?: UVec;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<MPolygon>;
/** Convert the given `paths` into 3D Polyline entities. */
export declare function toPolylines3d(paths: Iterable<Path> | Path, opts?: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<Polyline>;
/** Convert the given `paths` into Line entities. */
export declare function toLines(paths: Iterable<Path> | Path, opts?: {
    distance?: number;
    segments?: number;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<Line>;
export type PathParts = BSpline | Vec3[];
/**
 * Convert a Path object into multiple cubic B-splines and polylines as lists of
 * vertices. Breaks adjacent Béziers without G1 continuity into separated
 * B-splines.
 */
export declare function toBsplinesAndVertices(path: Path, g1Tol?: number): IterableIterator<PathParts>;
/** Convert the given `paths` into Spline and 3D Polyline entities. */
export declare function toSplinesAndPolylines(paths: Iterable<Path> | Path, opts?: {
    g1Tol?: number;
    dxfattribs?: Record<string, unknown>;
}): IterableIterator<Spline | Polyline>;
