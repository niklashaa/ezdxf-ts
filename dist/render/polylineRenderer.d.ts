import type { LWPolyline, Polyline } from "../entities/index.js";
import type { Line, Arc } from "../entities/index.js";
import type { Face3d } from "../entities/solid.js";
/**
 * Yields 'virtual' entities of LWPOLYLINE as LINE or ARC objects.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export declare function virtualLwpolylineEntities(lwpolyline: LWPolyline): IterableIterator<Line | Arc>;
/**
 * Yields 'virtual' entities of POLYLINE as LINE, ARC or 3DFACE objects.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export declare function virtualPolylineEntities(polyline: Polyline): Iterable<Line | Arc | Face3d>;
/**
 * Yields 'virtual' entities of 2D POLYLINE as LINE or ARC objects.
 */
export declare function virtualPolyline2dEntities(polyline: Polyline): IterableIterator<Line | Arc>;
/**
 * Yields 'virtual' entities of 3D POLYLINE as LINE objects.
 */
export declare function virtualPolyline3dEntities(polyline: Polyline): IterableIterator<Line>;
/**
 * Yields 'virtual' entities of POLYMESH as 3DFACE objects.
 */
export declare function virtualPolymeshEntities(polyline: Polyline): IterableIterator<Face3d>;
/**
 * Yields 'virtual' entities of POLYFACE as 3DFACE objects.
 */
export declare function virtualPolyfaceEntities(polyline: Polyline): IterableIterator<Face3d>;
