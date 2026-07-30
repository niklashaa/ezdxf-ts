import type { DXFGraphic } from "./entities/index.js";
type Mapping = Map<string, string> | Record<string, string> | Iterable<readonly [string, string]> | null | undefined;
/**
 * Yields entities in ascending handle order.
 *
 * The sort-handle doesn't have to be the entity handle, every entity handle in
 * `mapping` will be replaced by the given sort-handle, `mapping` is an iterable
 * of 2-tuples (entity_handle, sort_handle) or a map (entity_handle,
 * sort_handle). Entities with equal sort-handles show up in source entities
 * order.
 */
export declare function ascending(entities: Iterable<DXFGraphic>, mapping?: Mapping): IterableIterator<DXFGraphic>;
/**
 * Yields entities in descending handle order.
 *
 * Entities with equal sort-handles show up in reversed source entities order.
 */
export declare function descending(entities: Iterable<DXFGraphic>, mapping?: Mapping): IterableIterator<DXFGraphic>;
export {};
