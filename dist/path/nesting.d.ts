import type { BoundingBox } from "../math/index.js";
export interface SupportsBoundingBox {
    bbox(): BoundingBox;
}
export type NestedPolygon<T> = T | NestedPolygon<T>[];
/**
 * Returns a recursive polygon structure from iterable `paths`, uses 2D bounding
 * boxes as fast detection objects.
 */
export declare function makePolygonStructure<T extends SupportsBoundingBox>(paths: Iterable<T>): NestedPolygon<T>[];
/**
 * Flatten the nested polygon structure into two lists: the first contains the
 * paths which should be counter-clockwise oriented, the second the paths which
 * should be clockwise oriented. Paths are not converted to this orientation.
 */
export declare function windingDeconstruction<T>(polygons: NestedPolygon<T>[]): [T[], T[]];
/** Yield a flat representation of the given nested polygons. */
export declare function flattenPolygons<T>(polygons: NestedPolygon<T>[]): IterableIterator<T>;
/** Group separated paths and their inner holes as flat lists. */
export declare function groupPaths<T extends SupportsBoundingBox>(paths: Iterable<T>): T[][];
