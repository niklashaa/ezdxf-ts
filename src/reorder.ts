// Port of upstream/src/ezdxf/reorder.py
// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License

import type { DXFGraphic } from "./entities/index.js";

// PORT: Python builds a heap of tuples `(sort_handle*order, index*order, entity)`
// and pops in ascending tuple order. Because the secondary key `index*order` is
// always unique, this is equivalent to a plain ascending sort of those tuples.
// Handles are hex strings up to 128-bit, so `int(handle, 16)` → `BigInt`.

type Mapping =
  | Map<string, string>
  | Record<string, string>
  | Iterable<readonly [string, string]>
  | null
  | undefined;

const MAX_HANDLE = 0xffffffffffffffffn;

function toMap(mapping: Mapping): Map<string, string> {
  if (!mapping) {
    return new Map();
  }
  if (mapping instanceof Map) {
    return new Map(mapping);
  }
  if (typeof (mapping as Iterable<readonly [string, string]>)[Symbol.iterator] === "function") {
    return new Map(mapping as Iterable<readonly [string, string]>);
  }
  return new Map(Object.entries(mapping as Record<string, string>));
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
export function* ascending(
  entities: Iterable<DXFGraphic>,
  mapping?: Mapping,
): IterableIterator<DXFGraphic> {
  const map = toMap(mapping);
  yield* sorted(build(entities, map, 1n));
}

/**
 * Yields entities in descending handle order.
 *
 * Entities with equal sort-handles show up in reversed source entities order.
 */
export function* descending(
  entities: Iterable<DXFGraphic>,
  mapping?: Mapping,
): IterableIterator<DXFGraphic> {
  const map = toMap(mapping);
  yield* sorted(build(entities, map, -1n));
}

interface HeapItem {
  key0: bigint;
  key1: bigint;
  entity: DXFGraphic;
}

function* sorted(heap: HeapItem[]): IterableIterator<DXFGraphic> {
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

function build(
  entities: Iterable<DXFGraphic>,
  mapping: Map<string, string>,
  order: bigint,
): HeapItem[] {
  const sortHandle = (entity: DXFGraphic): bigint => {
    const handle = entity.dxf.get("handle") as string;
    const raw = mapping.get(handle) ?? handle;
    const value = BigInt(`0x${raw}`);
    // Special handling of sort-handle "0": this behavior is defined by AutoCAD
    // but not documented in the DXF reference.
    return value !== 0n ? value : MAX_HANDLE;
  };

  const heap: HeapItem[] = [];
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
