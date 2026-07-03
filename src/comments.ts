// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/comments.py — extract comment tags (group code 999), and
// optionally other group codes, from DXF text. See CONVENTIONS.md.

import { asciiTagsLoader } from "./lldxf/tagger.js";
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
export function* fromStream(
  stream: string | TextIO | Iterable<string>,
  codes?: Set<number>,
): IterableIterator<DXFTag> {
  const wanted = codes ?? new Set<number>();
  wanted.add(999);
  for (const tag of asciiTagsLoader(stream, false)) {
    if (wanted.has(tag.code)) {
      yield tag;
    }
  }
}

// PORT: `from_file(filename)` reads from disk — the browser has no filesystem.
// Read the file yourself and pass the text to `fromStream`.
