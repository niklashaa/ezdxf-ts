import type { DXFEntity } from "./entities/dxfentity.js";
export type KeyFunc = (entity: DXFEntity) => unknown;
/**
 * Groups a sequence of DXF entities by a DXF attribute like `'layer'`, returns a
 * `Map` with `dxfattrib` values as key and a list of entities matching this
 * `dxfattrib`. A `key` function can be used to combine some DXF attributes (e.g.
 * layer and color) and should return a hashable data type, `key` function
 * example:
 *
 * ```
 * function groupKey(entity: DXFEntity) {
 *   return [entity.dxf.get("layer"), entity.dxf.get("color")];
 * }
 * ```
 *
 * For not suitable DXF entities return `null` to exclude this entity, in this
 * case it's not required, because `groupby` catches `DXFAttributeError`
 * exceptions to exclude entities which do not provide the query attributes.
 *
 * PORT: Python returned a `dict[Hashable, list[DXFEntity]]`; here a `Map`. Keys
 * that are primitives (string/number/boolean — the common `dxfattrib` case)
 * compare by value; keys that are arrays/objects (a tuple-returning `key`
 * function) compare by *reference*, unlike Python's value-based tuple hashing.
 *
 * @throws {DXFValueError} both `dxfattrib` and `key` given, or neither.
 */
export declare function groupby(entities: Iterable<DXFEntity>, dxfattrib?: string, key?: KeyFunc | null): Map<unknown, DXFEntity[]>;
