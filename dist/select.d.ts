import type { DXFEntity } from "./entities/index.js";
import { Vec2, type UVec, BoundingBox2d } from "./math/index.js";
import { EntityQuery } from "./query.js";
import * as bbox from "./bboxRoot.js";
/**
 * AbstractBaseClass for selection shapes.
 *
 * It is guaranteed that all methods get an entityBbox which has data!
 */
export declare abstract class SelectionShape {
    abstract isInsideBbox(entityBbox: BoundingBox2d): boolean;
    abstract isOutsideBbox(entityBbox: BoundingBox2d): boolean;
    abstract isOverlappingBbox(entityBbox: BoundingBox2d): boolean;
}
/**
 * This selection shape tests entities against a rectangular and axis-aligned 2D
 * window. All entities are projected on the xy-plane.
 *
 * @param p1 first corner of the window
 * @param p2 second corner of the window
 */
export declare class Window extends SelectionShape {
    private _bbox;
    constructor(p1: UVec, p2: UVec);
    isInsideBbox(entityBbox: BoundingBox2d): boolean;
    isOutsideBbox(entityBbox: BoundingBox2d): boolean;
    isOverlappingBbox(entityBbox: BoundingBox2d): boolean;
}
/**
 * This selection shape tests entities against a circle. All entities are
 * projected on the xy-plane.
 *
 * @param center center of the circle
 * @param radius radius of the circle
 */
export declare class Circle extends SelectionShape {
    private _center;
    private _radius;
    private _bbox;
    constructor(center: UVec, radius: number);
    private _isVertexInside;
    isInsideBbox(entityBbox: BoundingBox2d): boolean;
    isOutsideBbox(entityBbox: BoundingBox2d): boolean;
    isOverlappingBbox(entityBbox: BoundingBox2d): boolean;
}
/**
 * This selection shape tests entities against an arbitrary closed polygon. All
 * entities are projected on the xy-plane. Complex **concave** polygons may not
 * work as expected.
 */
export declare class Polygon extends SelectionShape {
    private _vertices;
    private _bbox;
    constructor(vertices: Iterable<UVec>);
    private _hasIntersection;
    isInsideBbox(entityBbox: BoundingBox2d): boolean;
    isOutsideBbox(entityBbox: BoundingBox2d): boolean;
    isOverlappingBbox(entityBbox: BoundingBox2d): boolean;
}
/**
 * Selects entities whose bounding box lies within the selection shape.
 */
export declare function bboxInside(shape: SelectionShape, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * Selects entities whose bounding box is completely outside the selection shape.
 */
export declare function bboxOutside(shape: SelectionShape, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * Selects entities whose bounding box overlaps the selection shape.
 */
export declare function bboxOverlap(shape: SelectionShape, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * Calculates the bounding box for each entity and returns all entities for
 * which the test function returns `true`.
 */
export declare function selectByBbox(entities: Iterable<DXFEntity>, testFunc: (b: BoundingBox2d) => boolean, cache?: bbox.Cache | null): EntityQuery;
/**
 * Selects entities whose bounding box intersects an open polyline.
 *
 * All entities are projected on the xy-plane. A single point can not be selected
 * by a fence polyline by definition.
 */
export declare function bboxCrossesFence(vertices: Iterable<UVec>, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * Selects entities where the selection point lies within the bounding box. All
 * entities are projected on the xy-plane.
 */
export declare function pointInBbox(location: UVec, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * Selects elements that are directly or indirectly connected to each other by
 * overlapping bounding boxes. The selection begins at the specified starting
 * element.
 *
 * Warning: the current implementation has a complexity of O(n²).
 */
export declare function bboxChained(start: DXFEntity, entities: Iterable<DXFEntity>, opts?: {
    cache?: bbox.Cache | null;
}): EntityQuery;
/**
 * **Spatial Search Index for DXF Entities**
 *
 * This class implements a spatial search index for DXF entities based on their
 * bounding boxes except for POINT and LINE. It operates strictly within the
 * two-dimensional (2D) space of the xy-plane. The index is built once and cannot
 * be extended afterward.
 *
 * The index can be used to pre-select DXF entities from a certain area to reduce
 * the search space for other selection tools of this module.
 */
export declare class PlanarSearchIndex {
    cache: bbox.Cache;
    private _entities;
    private _searchTree;
    private _uidCounter;
    constructor(entities: Iterable<DXFEntity>, cache?: bbox.Cache | null, maxNodeSize?: number);
    /**
     * Returns the detection points for a given DXF entity.
     *
     * The detection points must be 2D points projected onto the xy-plane (ignore
     * z-axis). This implementation returns the corner vertices of the entity
     * bounding box.
     *
     * Override this method to return more sophisticated detection points.
     */
    detectionPoints(entity: DXFEntity): Vec2[];
    /**
     * Returns all DXF entities that have at least one detection point located
     * around `center` with a max. distance of `radius`.
     */
    detectionPointInCircle(center: UVec, radius: number): DXFEntity[];
    /**
     * Returns all DXF entities that have at least one detection point located
     * inside or at the border of the rectangle defined by the two given corner
     * points.
     */
    detectionPointInRect(p1: UVec, p2: UVec): DXFEntity[];
}
