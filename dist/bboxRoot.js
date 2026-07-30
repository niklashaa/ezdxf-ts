// Port of upstream/src/ezdxf/bbox.py
// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// PORT: named `bboxRoot` (upstream module is `ezdxf.bbox`) to avoid clashing
// with `math/bbox.ts` (the `BoundingBox` classes). Mapping:
//   ezdxf.bbox           -> src/bboxRoot.ts
//   ezdxf.bbox.Cache     -> Cache
//   ezdxf.bbox.extents   -> extents
//   ezdxf.bbox.multi_flat      -> multiFlat
//   ezdxf.bbox.multi_recursive -> multiRecursive
import { BoundingBox } from "./math/bbox.js";
import * as disassemble from "./disassemble.js";
/**
 * Caching object for `BoundingBox` objects.
 *
 * @param uuid use UUIDs for virtual entities
 */
export class Cache {
    _boxes = new Map();
    _useUuid;
    hits = 0;
    misses = 0;
    constructor(uuid = false) {
        this._useUuid = Boolean(uuid);
    }
    get hasData() {
        return this._boxes.size > 0;
    }
    toString() {
        return `Cache(n=${this._boxes.size}, hits=${this.hits}, misses=${this.misses})`;
    }
    get(entity) {
        console.assert(entity !== null && entity !== undefined);
        const key = this._getKey(entity);
        if (key === null) {
            this.misses += 1;
            return null;
        }
        const box = this._boxes.get(key);
        if (box === undefined) {
            this.misses += 1;
            return null;
        }
        this.hits += 1;
        return box;
    }
    store(entity, box) {
        console.assert(entity !== null && entity !== undefined);
        const key = this._getKey(entity);
        if (key === null) {
            return;
        }
        this._boxes.set(key, box);
    }
    /**
     * Invalidate cache entries for the given DXF `entities`.
     *
     * If entities are changed by the user, it is possible to invalidate
     * individual entities. Use with care - discarding the whole cache is the
     * safer workflow.
     *
     * Ignores entities which are not stored in cache.
     */
    invalidate(entities) {
        for (const entity of entities) {
            const key = this._getKey(entity);
            if (key !== null) {
                this._boxes.delete(key);
            }
        }
    }
    _getKey(entity) {
        if (entity.dxftype() === "HATCH") {
            // Special treatment for multiple primitives for the same HATCH entity -
            // all have the same handle: Do not store boundary path, they are not
            // distinguishable, which boundary path should be returned for the handle?
            return null;
        }
        const key = entity.dxf.get("handle");
        if (key === null || key === "0") {
            return this._useUuid ? String(entity.uuid) : null;
        }
        return key;
    }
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
export function* multiRecursive(entities, opts = {}) {
    const { fast = false, cache = null } = opts;
    const flatEntities = disassemble.recursiveDecompose(entities);
    const primitives = disassemble.toPrimitives(flatEntities);
    for (const primitive of primitives) {
        if (primitive.isEmpty) {
            continue;
        }
        const entity = primitive.entity;
        let box;
        if (cache !== null) {
            let cached = cache.get(entity);
            if (cached === null) {
                cached = primitive.bbox(fast);
                if (cached.hasData) {
                    cache.store(entity, cached);
                }
            }
            box = cached;
        }
        else {
            box = primitive.bbox(fast);
        }
        if (box.hasData) {
            yield box;
        }
    }
}
/**
 * Returns a single bounding box for all given `entities`.
 *
 * If argument `fast` is `true` the calculation of Bézier curves is based on
 * their control points, this may return a slightly larger bounding box.
 */
export function extents(entities, opts = {}) {
    const { fast = false, cache = null } = opts;
    const extends_ = new BoundingBox();
    for (const box of multiFlat(entities, { fast, cache })) {
        extends_.extend(box);
    }
    return extends_;
}
/**
 * Yields a bounding box for each of the given `entities`.
 *
 * If argument `fast` is `true` the calculation of Bézier curves is based on
 * their control points, this may return a slightly larger bounding box.
 */
export function* multiFlat(entities, opts = {}) {
    const { fast = false, cache = null } = opts;
    const extendsOf = (entities_) => {
        const _extends = new BoundingBox();
        for (const _box of multiRecursive(entities_, { fast, cache })) {
            _extends.extend(_box);
        }
        return _extends;
    };
    for (const entity of entities) {
        let box = null;
        if (cache) {
            box = cache.get(entity);
        }
        if (box === null) {
            box = extendsOf([entity]);
            if (cache) {
                cache.store(entity, box);
            }
        }
        if (box.hasData) {
            yield box;
        }
    }
}
