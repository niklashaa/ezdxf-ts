import type { Insert } from "./entities/insert.js";
import type { Drawing } from "./document.js";
import type { BlockLayout } from "./layouts/blocklayout.js";
import type { BlockRecord } from "./entities/blockrecord.js";
/**
 * Returns the dynamic block definition if the given block reference references a
 * dynamic block, direct or indirect via an anonymous block. Returns ``null``
 * otherwise.
 */
export declare function getDynamicBlockDefinition(insert: Insert, doc?: Drawing | null): BlockLayout | null;
/** Returns ``true`` if the given block record is a dynamic block definition. */
export declare function isDynamicBlockDefinition(blockRecord: BlockRecord): boolean;
/**
 * Returns the handle of the dynamic block record for an indirect dynamic block
 * reference. Returns an empty string if the block record does not reference a
 * dynamic block or the handle was not found.
 */
export declare function getDynamicBlockRecordHandle(blockRecord: BlockRecord): string;
