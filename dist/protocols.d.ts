import type { DXFEntity, DXFGraphic } from "./entities/index.js";
import { EntityQuery } from "./query.js";
/**
 * Replicates `isinstance(entity, SupportsVirtualEntities)`.
 *
 * The virtual entities protocol is used to disassemble complex entities into
 * DXF primitives like LINE, ARC, ... as REQUIREMENT to render these entities.
 */
export declare function supportsVirtualEntities(entity: DXFEntity): boolean;
export declare function virtualEntities(entity: DXFEntity): IterableIterator<DXFGraphic>;
export declare function queryVirtualEntities(entity: DXFEntity): EntityQuery;
/**
 * Returns the handles to the BLOCK_RECORD entities for all BLOCK definitions
 * used by an entity. Replicates `referenced_blocks(entity)`: if the entity
 * implements the `ReferencedBlocks` protocol, delegate; otherwise an empty
 * sequence.
 */
export declare function referencedBlocks(entity: DXFEntity): Iterable<string>;
/** Replicates `isinstance(entity, SupportsTemporaryTransformation)`. */
export declare function supportsTemporaryTransformation(entity: DXFEntity): boolean;
