import { DXFTag } from "./types.js";
/**
 * PORT: upstream tags support tuple indexing (`tag[0]`, `tag[1]`). These filters
 * are used both with `DXFTag` objects and with raw `(code, value)` tuples (see
 * the upstream tests), so access goes through these helpers.
 */
type TagLike = DXFTag | readonly [number, unknown];
/**
 * Reorder coordinates of legacy DXF Entities, for now only LINE.
 *
 * Input Raw tag filter.
 */
export declare function tagReorderLayer(tagger: Iterable<DXFTag>): IterableIterator<DXFTag>;
export declare const INVALID_Y_CODES: ReadonlySet<number>;
export declare const INVALID_Z_CODES: ReadonlySet<number>;
export declare const INVALID_CODES: ReadonlySet<number>;
export declare const X_CODES: ReadonlySet<number>;
/**
 * Filter invalid and misplaced point group codes.
 *
 * - removes x-axis without following y-axis
 * - removes y- and z-axis without leading x-axis
 */
export declare function filterInvalidPointCodes(tagger: Iterable<TagLike>): IterableIterator<TagLike>;
export declare function fixCoordinateOrder(tags: readonly DXFTag[], codes?: readonly number[]): readonly DXFTag[];
export declare const COORDINATE_FIXING_TOOLBOX: Record<string, (tags: readonly DXFTag[]) => readonly DXFTag[]>;
export declare function filterInvalidXdataGroupCodes(tags: Iterable<DXFTag>): IterableIterator<DXFTag>;
export declare function filterInvalidHandles(tags: Iterable<DXFTag>): IterableIterator<DXFTag>;
export {};
