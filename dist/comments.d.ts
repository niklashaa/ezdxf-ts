import type { TextIO } from "./lldxf/tagger.js";
import type { DXFTag } from "./lldxf/types.js";
/**
 * Yields comment tags from text `stream` as `DXFTag` objects.
 *
 * PORT: upstream takes a `TextIO`; per the port I/O convention this also accepts
 * a whole DXF string or an `Iterable<string>` of lines (see `asciiTagsLoader`).
 *
 * @param stream input text stream / DXF string
 * @param codes set of group codes to yield additional DXF tags e.g. `{5, 0}` to
 *   also yield handle and structure tags. NOTE (upstream quirk): 999 is added to
 *   the passed-in set, mutating it.
 */
export declare function fromStream(stream: string | TextIO | Iterable<string>, codes?: Set<number>): IterableIterator<DXFTag>;
