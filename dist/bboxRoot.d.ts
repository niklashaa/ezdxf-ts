import type { DXFEntity } from "./entities/index.js";
import { BoundingBox } from "./math/bbox.js";
/**
 * Caching object for `BoundingBox` objects.
 *
 * @param uuid use UUIDs for virtual entities
 */
export declare class Cache {
    private _boxes;
    private _useUuid;
    hits: number;
    misses: number;
    constructor(uuid?: boolean);
    get hasData(): boolean;
    toString(): string;
    get(entity: DXFEntity): BoundingBox | null;
    store(entity: DXFEntity, box: BoundingBox): void;
    /**
     * Invalidate cache entries for the given DXF `entities`.
     *
     * If entities are changed by the user, it is possible to invalidate
     * individual entities. Use with care - discarding the whole cache is the
     * safer workflow.
     *
     * Ignores entities which are not stored in cache.
     */
    invalidate(entities: Iterable<DXFEntity>): void;
    private _getKey;
}
/**
 * Yields all bounding boxes for the given `entities` **or** all bounding boxes
 * for their sub entities. If an entity (INSERT) has sub entities, only the
 * bounding boxes of these sub entities will be yielded, **not** the bounding box
 * of the entity (INSERT) itself.
 *
 * If argument `fast` is `true` the calculation of Bézier curves is based on
 * their control points, this may return a slightly larger bounding box.
 */
export declare function multiRecursive(entities: Iterable<DXFEntity>, opts?: {
    fast?: boolean;
    cache?: Cache | null;
}): IterableIterator<BoundingBox>;
/**
 * Returns a single bounding box for all given `entities`.
 *
 * If argument `fast` is `true` the calculation of Bézier curves is based on
 * their control points, this may return a slightly larger bounding box.
 */
export declare function extents(entities: Iterable<DXFEntity>, opts?: {
    fast?: boolean;
    cache?: Cache | null;
}): BoundingBox;
/**
 * Yields a bounding box for each of the given `entities`.
 *
 * If argument `fast` is `true` the calculation of Bézier curves is based on
 * their control points, this may return a slightly larger bounding box.
 */
export declare function multiFlat(entities: Iterable<DXFEntity>, opts?: {
    fast?: boolean;
    cache?: Cache | null;
}): IterableIterator<BoundingBox>;
