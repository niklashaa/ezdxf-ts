import { Vec2, Vec3, BSpline, OCS, ConstructionArc } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { DrawingLike } from "../entities/factory.js";
import type { DXFGraphic } from "../entities/index.js";
/** A trace station (like a vertex) of a {@link LinearTrace}. */
export declare class LinearStation {
    readonly vertex: Vec2;
    readonly startWidth: number;
    readonly endWidth: number;
    constructor(vertex: Vec2, startWidth: number, endWidth: number);
}
/** A trace station of a {@link CurvedTrace} (two offset vertices). */
export declare class CurveStation {
    readonly vertex0: Vec2;
    readonly vertex1: Vec2;
    constructor(vertex0: Vec2, vertex1: Vec2);
}
export type Face = readonly [Vec2, Vec2, Vec2, Vec2];
export type Polygon = readonly Vec2[];
export type Quadrilateral = DXFGraphic;
export declare abstract class AbstractTrace {
    abstract faces(): Iterable<Face>;
    polygon(): Polygon;
    /**
     * Yields faces as SOLID, TRACE or 3DFACE entities with DXF attributes given in
     * `dxfattribs`.
     *
     * If a document is given, the doc attribute of the new entities will be set
     * and the new entities will be automatically added to the entity database of
     * that document.
     */
    virtualEntities(dxftype?: string, dxfattribs?: Record<string, unknown> | null, doc?: DrawingLike | null): Iterable<Quadrilateral>;
}
/**
 * Linear 2D banded lines like polylines with start- and end width.
 *
 * Accepts 3D input, but z-axis is ignored.
 */
export declare class LinearTrace extends AbstractTrace {
    private _stations;
    absTol: number;
    /** PORT: `__len__`. */
    get length(): number;
    /** PORT: `__getitem__`. */
    at(item: number): LinearStation;
    /** PORT: `__iter__`. */
    [Symbol.iterator](): IterableIterator<LinearStation>;
    /** `true` if at least one station exist. */
    get isStarted(): boolean;
    /**
     * Add a trace station (like a vertex) at location `point`, `startWidth` is the
     * width of the next segment starting at this station, `endWidth` is the end
     * width of the next segment.
     *
     * Adding the last location again replaces the actual last location, e.g.
     * adding lines (a, b), (b, c) creates only 3 stations (a, b, c) — very
     * important to connect to/from splines.
     */
    addStation(point: UVec, startWidth: number, endWidth?: number): void;
    /**
     * Yields all faces as 4-tuples of {@link Vec2} objects.
     *
     * First and last miter is 90 degrees if the path is not closed, otherwise the
     * intersection of first and last segment is taken into account; a closed path
     * has to have explicit the same last and first vertex.
     */
    faces(): IterableIterator<Face>;
}
/**
 * 2D banded curves like arcs or splines with start- and end width.
 *
 * Represents always only one curved entity and all miter of curve segments are
 * perpendicular to curve tangents.
 *
 * Accepts 3D input, but z-axis is ignored.
 */
export declare class CurvedTrace extends AbstractTrace {
    private _stations;
    /** PORT: `__len__`. */
    get length(): number;
    /** PORT: `__getitem__`. */
    at(item: number): CurveStation;
    /** PORT: `__iter__`. */
    [Symbol.iterator](): IterableIterator<CurveStation>;
    /** Create curved trace from a B-spline. */
    static fromSpline(spline: BSpline, startWidth: number, endWidth: number, segments: number): CurvedTrace;
    /**
     * Create curved trace from an arc.
     *
     * @param segments count of segments for full circle (360 degree) approximation,
     *   partial arcs have proportional less segments, but at least 3
     */
    static fromArc(arc: ConstructionArc, startWidth: number, endWidth: number, segments?: number): CurvedTrace;
    private _append;
    /** Yields all faces as 4-tuples of {@link Vec2} objects. */
    faces(): IterableIterator<Face>;
}
/**
 * Determine if a vertex should be included in rendering based on its flags.
 *
 * According to the DXF specification:
 * - Flag 0: Straight-segment vertex (include)
 * - Flag 1: Extra curve-fit vertex (exclude - auto-generated)
 * - Flag 2: Curve-fit tangent vertex (include - carries tangent info)
 * - Flag 8: Spline-vertex (fit-point) for 2D spline (include)
 * - Flag 16: Spline-frame control point (exclude - internal calculation only)
 */
export declare function shouldIncludeVertexForRendering(vertexFlags: number): boolean;
/**
 * Sequence of 2D banded lines like polylines with start- and end width or curves
 * with start- and end width.
 *
 * Accepts 3D input, but z-axis is ignored. The {@link TraceBuilder} is a 2D only
 * object and uses only the OCS coordinates.
 */
export declare class TraceBuilder {
    private _traces;
    absTol: number;
    /** PORT: `__len__`. */
    get length(): number;
    /** PORT: `__getitem__`. */
    at(item: number): AbstractTrace;
    /** PORT: `__iter__`. */
    [Symbol.iterator](): IterableIterator<AbstractTrace>;
    /** Append a new trace. */
    append(trace: AbstractTrace): void;
    /** Yields all faces as 4-tuples of {@link Vec2} objects in OCS. */
    faces(): IterableIterator<Face>;
    /** Yields all faces as 4-tuples of {@link Vec3} objects in WCS. */
    facesWcs(ocs: OCS, elevation: number): IterableIterator<Vec3[]>;
    /** Yields for each sub-trace a single polygon as sequence of {@link Vec2} in OCS. */
    polygons(): IterableIterator<Polygon>;
    /** Yields for each sub-trace a single polygon as sequence of {@link Vec3} in WCS. */
    polygonsWcs(ocs: OCS, elevation: number): IterableIterator<Vec3[]>;
    /**
     * Yields faces as SOLID, TRACE or 3DFACE entities with DXF attributes given in
     * `dxfattribs`.
     *
     * The {@link TraceBuilder} is a 2D only object and uses only the OCS coordinates.
     */
    virtualEntities(dxftype?: string, dxfattribs?: Record<string, unknown> | null, doc?: DrawingLike | null): Iterable<Quadrilateral>;
    /** Close multi traces by merging first and last trace, if linear traces. */
    close(): void;
    /**
     * Create a complete trace from a LWPOLYLINE or a 2D POLYLINE entity; the trace
     * consists of multiple sub-traces if bulge values are present. Uses only the
     * OCS coordinates.
     *
     * @param segments count of segments for bulge approximation (for a full circle),
     *   partial arcs have proportional less segments, but at least 3
     */
    static fromPolyline(polyline: DXFGraphic, segments?: number): TraceBuilder;
}
