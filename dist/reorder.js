// Port of upstream/src/ezdxf/reorder.py
// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
const MAX_HANDLE = 0xffffffffffffffffn;
function toMap(mapping) {
    if (!mapping) {
        return new Map();
    }
    if (mapping instanceof Map) {
        return new Map(mapping);
    }
    if (typeof mapping[Symbol.iterator] === "function") {
        return new Map(mapping);
    }
    return new Map(Object.entries(mapping));
}
/**
 * Yields entities in ascending handle order.
 *
 * The sort-handle doesn't have to be the entity handle, every entity handle in
 * `mapping` will be replaced by the given sort-handle, `mapping` is an iterable
 * of 2-tuples (entity_handle, sort_handle) or a map (entity_handle,
 * sort_handle). Entities with equal sort-handles show up in source entities
 * order.
 */
export function* ascending(entities, mapping) {
    const map = toMap(mapping);
    yield* sorted(build(entities, map, 1n));
}
/**
 * Yields entities in descending handle order.
 *
 * Entities with equal sort-handles show up in reversed source entities order.
 */
export function* descending(entities, mapping) {
    const map = toMap(mapping);
    yield* sorted(build(entities, map, -1n));
}
function* sorted(heap) {
    // ascending tuple order over (key0, key1); key1 is always unique.
    heap.sort((a, b) => {
        if (a.key0 !== b.key0) {
            return a.key0 < b.key0 ? -1 : 1;
        }
        if (a.key1 !== b.key1) {
            return a.key1 < b.key1 ? -1 : 1;
        }
        return 0;
    });
    for (const item of heap) {
        yield item.entity;
    }
}
function build(entities, mapping, order) {
    const sortHandle = (entity) => {
        const handle = entity.dxf.get("handle");
        const raw = mapping.get(handle) ?? handle;
        const value = BigInt(`0x${raw}`);
        // Special handling of sort-handle "0": this behavior is defined by AutoCAD
        // but not documented in the DXF reference.
        return value !== 0n ? value : MAX_HANDLE;
    };
    const heap = [];
    let index = 0;
    for (const entity of entities) {
        // DXFGraphic is not sortable, using the index as second value avoids a key
        // function and preserves explicit the source order for equal sort-handles.
        heap.push({
            key0: sortHandle(entity) * order,
            key1: BigInt(index) * order,
            entity,
        });
        index += 1;
    }
    return heap;
}
