import { Tags } from "./tags.js";
import { DXFTag } from "./types.js";
import * as factory from "../entities/factory.js";
import type { DXFEntity } from "../entities/dxfentity.js";
export type SectionDict = Map<string, Tags[]>;
/**
 * Divide input tag stream from `tagger` into DXF structure entities. Each DXF
 * structure entity starts with a DXF structure (0, ...) tag, and ends before
 * the next DXF structure tag.
 *
 * @param tagger generates DXFTag entities from input data
 * @param ignoreMissingEof raises DXFStructureError if `false` and the EOF tag is
 *   not present; set to `true` only in tests
 * @returns map of sections, each section is a list of DXF structure entities as
 *   {@link Tags} objects
 */
export declare function loadDxfStructure(tagger: Iterable<DXFTag>, ignoreMissingEof?: boolean): SectionDict;
export declare function loadDxfEntities(entities: Iterable<Tags>, doc?: factory.DrawingLike | null): IterableIterator<DXFEntity>;
export declare function loadAndBindDxfContent(sections: SectionDict, doc: factory.DrawingLike): void;
