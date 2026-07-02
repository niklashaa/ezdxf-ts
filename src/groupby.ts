// Purpose: Grouping entities by DXF attributes or a key function.
// Copyright (c) 2017-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/groupby.py — `groupby(entities, dxfattrib?, key?)`. See
// CONVENTIONS.md.

import type { DXFEntity } from "./entities/dxfentity.js";
import { DXFValueError, DXFAttributeError } from "./lldxf/const.js";

// PORT: Python `KeyFunc = Callable[[DXFEntity], Hashable]` (eztypes). A `null`
// return excludes the entity from the result (Python `None`).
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
export function groupby(
  entities: Iterable<DXFEntity>,
  dxfattrib: string = "",
  key: KeyFunc | null = null,
): Map<unknown, DXFEntity[]> {
  if (dxfattrib !== "" && key != null) {
    throw new DXFValueError(
      "Specify a dxfattrib or a key function, but not both.",
    );
  }
  let keyFunc: KeyFunc | null = key;
  if (dxfattrib !== "") {
    keyFunc = (entity: DXFEntity) => entity.dxf.getDefault(dxfattrib);
  }
  if (keyFunc == null) {
    throw new DXFValueError(
      "no valid argument found, specify a dxfattrib or a key function, " +
        "but not both.",
    );
  }

  const result = new Map<unknown, DXFEntity[]>();
  for (const dxfEntity of entities) {
    if (!dxfEntity.isAlive) {
      continue;
    }
    let groupKey: unknown;
    try {
      groupKey = keyFunc(dxfEntity);
    } catch (e) {
      // ignore DXF entities which do not support all query attributes
      if (e instanceof DXFAttributeError) {
        continue;
      }
      throw e;
    }
    if (groupKey != null) {
      let group = result.get(groupKey);
      if (group === undefined) {
        group = [];
        result.set(groupKey, group);
      }
      group.push(dxfEntity);
    }
  }
  return result;
}
