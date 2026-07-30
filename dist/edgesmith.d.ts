import * as em from "./edgeminer.js";
import { LWPolyline, Polyline, type DXFEntity } from "./entities/index.js";
import { PolylinePath, EdgePath } from "./entities/boundaryPaths.js";
import { Path } from "./path/index.js";
import { Vec3, type UVec, BoundingBox2d } from "./math/index.js";
/**
 * Returns `True` if the given entity represents a closed loop.
 *
 * Tests CIRCLE (radius > 0), ARC, ELLIPSE, SPLINE, LWPOLYLINE, POLYLINE, HATCH,
 * SOLID and TRACE. Returns `False` for all other DXF entities.
 */
export declare function isClosedEntity(entity: DXFEntity): boolean;
/**
 * Returns `True` if the given entity represents a pure 2D entity in the
 * xy-plane of the WCS.
 *
 * - All vertices must be in the xy-plane of the WCS.
 * - Thickness must be 0.
 * - The extrusion vector must be (0, 0, 1).
 * - Entities with inverted extrusion vectors (0, 0, -1) are **not** pure 2D
 *   entities.
 *
 * Tests LINE, CIRCLE, ARC, ELLIPSE, SPLINE, LWPOLYLINE, POLYLINE, HATCH, SOLID
 * and TRACE. Returns `False` for all other DXF entities.
 */
export declare function isPure2dEntity(entity: DXFEntity): boolean;
/**
 * Returns all entities that can be used to build edges in the context of
 * `edgeminer`.
 *
 * Returns LINE, ARC, ELLIPSE, SPLINE, LWPOLYLINE and POLYLINE.
 *
 * Note: CIRCLE, TRACE and SOLID are closed shapes by definition and cannot be
 * used as edge. This filter is not limited to pure 2D entities and does not
 * test if the entity is a closed loop!
 */
export declare function filterEdgeEntities(entities: Iterable<DXFEntity>): IterableIterator<DXFEntity>;
/**
 * Returns all pure 2D entities, ignores all entities placed outside or
 * extending beyond the xy-plane of the WCS. See {@link isPure2dEntity}.
 *
 * PORT: replicates the upstream bug — the generator yields entities for which
 * `is_pure_2d_entity` is `False` (upstream: `if not is_pure_2d_entity(e)`).
 */
export declare function filter2dEntities(entities: Iterable<DXFEntity>): IterableIterator<DXFEntity>;
/**
 * Returns all open linear entities usable as edges in the context of
 * `edgeminer` or `edgesmith`.
 *
 * Ignores all entities that represent closed loops like circles, closed arcs,
 * closed ellipses, closed splines and closed polylines.
 *
 * Note: This filter is not limited to pure 2D entities!
 */
export declare function filterOpenEdges(entities: Iterable<DXFEntity>): IterableIterator<DXFEntity>;
/**
 * Makes an Edge instance from LINE, ARC, ELLIPSE, SPLINE, LWPOLYLINE and
 * POLYLINE.
 *
 * The start- and end points of the edge are projected onto the xy-plane.
 * Returns `null` if the entity has a closed shape or cannot be represented as
 * an edge.
 */
export declare function makeEdge2d(entity: DXFEntity, gapTol?: number): em.Edge | null;
/**
 * Yields all DXF entities as 2D edges in the xy-plane of the WCS.
 *
 * Skips all entities that have a closed shape or can not be represented as edge.
 */
export declare function edgesFromEntities2d(entities: Iterable<DXFEntity>, gapTol?: number): IterableIterator<em.Edge>;
/**
 * Returns all vertices from a sequence of connected edges.
 *
 * Adds line segments between edges when the gap is bigger than `gapTol`.
 */
export declare function chainVertices(edges: readonly em.Edge[], gapTol?: number): readonly Vec3[];
/**
 * Returns a new virtual {@link LWPolyline} entity.
 *
 * Assumes the building blocks as simple DXF entities attached as payload to the
 * edges. Line as line segment, Arc as bulge, Ellipse as bulge or flattened line
 * segments, Spline as flattened line segments, LWPolyline/Polyline merged,
 * everything else as line segment from `Edge.start` to `Edge.end`; gaps
 * connected by line segments. Projected onto the xy-plane of the WCS.
 */
export declare function lwpolylineFromChain(edges: readonly em.Edge[], dxfattribs?: Record<string, unknown> | null, maxSagitta?: number): LWPolyline;
/**
 * Returns a new virtual {@link Polyline} entity. See {@link lwpolylineFromChain}.
 */
export declare function polyline2dFromChain(edges: readonly em.Edge[], dxfattribs?: Record<string, unknown> | null, maxSagitta?: number): Polyline;
/**
 * Returns a new {@link PolylinePath} for {@link Hatch} entities.
 *
 * See {@link lwpolylineFromChain}. Projected onto the xy-plane of the WCS.
 *
 * @param isClosed `True` if path is implicit closed
 * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
 */
export declare function polylinePathFromChain(edges: readonly em.Edge[], maxSagitta?: number, isClosed?: boolean, flags?: number): PolylinePath;
/**
 * Returns a new {@link EdgePath} for {@link Hatch} entities.
 *
 * Line as LineEdge, Arc as ArcEdge, Ellipse as EllipseEdge, Spline as
 * SplineEdge, LWPolyline/Polyline exploded into LineEdge and ArcEdge,
 * everything else as line segment; gaps connected by line segments. Projected
 * onto the xy-plane of the WCS.
 *
 * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
 */
export declare function edgePathFromChain(edges: readonly em.Edge[], maxSagitta?: number, flags?: number): EdgePath;
/**
 * Returns a new {@link Path} entity.
 *
 * Line as line segment, Arc/Ellipse/Spline as cubic Bézier curves,
 * LWPolyline/Polyline as line segments and cubic Bézier curves, everything else
 * as line segment; gaps connected by line segments. 2D path projected onto the
 * xy-plane of the WCS.
 */
export declare function path2dFromChain(edges: readonly em.Edge[]): Path;
export interface IntersectingEdge {
    edge: em.Edge;
    distance: number;
}
/** Returns the {@link BoundingBox2d} of all start- and end vertices. */
export declare function boundingBox2d(edges: readonly em.Edge[]): BoundingBox2d;
/**
 * Returns all edges that intersect a line from point `p1` to point `p2`.
 *
 * If `p2` is `null` an arbitrary point outside the bounding box of all start-
 * and end vertices beyond extmax.x will be chosen. The edges are handled as
 * straight lines from start- to end vertex, projected onto the xy-plane of the
 * WCS. The result is sorted by the distance from intersection point to `p1`.
 */
export declare function intersectingEdges2d(edges: readonly em.Edge[], p1: UVec, p2?: UVec | null): IntersectingEdge[];
/**
 * Returns `True` when `point` is inside the polygon.
 *
 * The edges must be a closed loop. The polygon is built from edges as straight
 * lines from start- to end vertex, independently of what the edges really
 * represent. A point at a boundary line is inside the polygon.
 *
 * @throws Error edges are not a closed loop
 */
export declare function isInsidePolygon2d(edges: readonly em.Edge[], point: UVec, gapTol?: number): boolean;
/**
 * Returns the area of a closed loop.
 *
 * @throws Error edges are not a closed loop
 */
export declare function loopArea(edges: readonly em.Edge[], gapTol?: number): number;
