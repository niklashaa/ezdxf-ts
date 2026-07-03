// Port of upstream/src/ezdxf/protocols.py
// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License
//
// PORT NOTES / DEVIATIONS
// -----------------------
// Python uses `typing_extensions.Protocol` with `@runtime_checkable`, i.e.
// `isinstance(entity, SupportsVirtualEntities)` tests whether the entity class
// defines the magic method (`__virtual_entities__`, `__referenced_blocks__`,
// `temporary_transformation`). TypeScript has no structural `isinstance`, so
// each protocol is replicated by a duck-typed predicate:
//
// * `SupportsVirtualEntities`: the TS port collapses `__virtual_entities__`
//   into the public `virtualEntities()` method, so the protocol is replicated
//   by the same dxftype allow-list `disassemble.ts` uses (empirically verified
//   against upstream `isinstance`) plus `DXFTagStorage`.
// * `ReferencedBlocks`: entities were ported inconsistently — most expose
//   `referencedBlocks()`, `Dimension` exposes `__referenced_blocks__()`; the
//   predicate accepts either.
// * `SupportsTemporaryTransformation`: duck-typed on `temporaryTransformation`.

import type { DXFEntity, DXFGraphic } from "./entities/index.js";
import { DXFTagStorage } from "./entities/index.js";
import { EntityQuery } from "./query.js";

// Entities whose class implements `__virtual_entities__` upstream, i.e. those
// for which `isinstance(entity, SupportsVirtualEntities)` is True. Kept in sync
// with the same-named set in `disassemble.ts`.
const SUPPORTS_VIRTUAL_ENTITIES = new Set<string>([
  "ACAD_PROXY_ENTITY",
  "ACAD_TABLE",
  "ARC_DIMENSION",
  "DIMENSION",
  "INSERT",
  "LARGE_RADIAL_DIMENSION",
  "LEADER",
  "MLEADER",
  "MLINE",
  "MULTILEADER",
]);

/**
 * Replicates `isinstance(entity, SupportsVirtualEntities)`.
 *
 * The virtual entities protocol is used to disassemble complex entities into
 * DXF primitives like LINE, ARC, ... as REQUIREMENT to render these entities.
 */
export function supportsVirtualEntities(entity: DXFEntity): boolean {
  return (
    SUPPORTS_VIRTUAL_ENTITIES.has(entity.dxftype()) ||
    entity instanceof DXFTagStorage
  );
}

export function virtualEntities(entity: DXFEntity): IterableIterator<DXFGraphic> {
  if (supportsVirtualEntities(entity)) {
    return (
      entity as unknown as { virtualEntities(): IterableIterator<DXFGraphic> }
    ).virtualEntities();
  } else {
    throw new TypeError(
      `${entity.constructor.name} does not support the __virtual_entities__ protocol`,
    );
  }
}

export function queryVirtualEntities(entity: DXFEntity): EntityQuery {
  return new EntityQuery(virtualEntities(entity));
}

const EMPTY: readonly string[] = [];

/**
 * Returns the handles to the BLOCK_RECORD entities for all BLOCK definitions
 * used by an entity. Replicates `referenced_blocks(entity)`: if the entity
 * implements the `ReferencedBlocks` protocol, delegate; otherwise an empty
 * sequence.
 */
export function referencedBlocks(entity: DXFEntity): Iterable<string> {
  const e = entity as unknown as {
    referencedBlocks?: () => Iterable<string>;
    __referenced_blocks__?: () => Iterable<string>;
  };
  if (typeof e.referencedBlocks === "function") {
    return e.referencedBlocks();
  }
  if (typeof e.__referenced_blocks__ === "function") {
    return e.__referenced_blocks__();
  }
  return EMPTY;
}

/** Replicates `isinstance(entity, SupportsTemporaryTransformation)`. */
export function supportsTemporaryTransformation(entity: DXFEntity): boolean {
  return (
    typeof (entity as unknown as { temporaryTransformation?: unknown })
      .temporaryTransformation === "function"
  );
}
