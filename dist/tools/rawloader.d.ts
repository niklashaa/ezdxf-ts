import type { SectionDict } from "../lldxf/loader.js";
import type { TextIO } from "../lldxf/tagger.js";
import type { DXFTag } from "../lldxf/types.js";
/**
 * Load the content of an ASCII DXF `source` as a `SectionDict`; all tags are in
 * raw format with the group code as integer and the value as string:
 * `(int, str)`.
 */
export declare function rawStructureLoader(source: string | TextIO | Iterable<string>): SectionDict;
/**
 * Returns the raw ASCII tags of a DXF `source` as an array of `DXFTag`.
 * Comments (group code 999) are skipped.
 *
 * @throws Error if `source` is not an ASCII DXF stream.
 */
export declare function getTagLoader(source: string | TextIO | Iterable<string>): DXFTag[];
