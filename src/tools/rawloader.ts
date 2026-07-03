// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/rawloader.py — load an ASCII DXF file into a raw
// `SectionDict` where all tags keep their raw `(int, str)` form. See
// CONVENTIONS.md.
//
// PORT: upstream reads the file from disk (and sniffs its encoding via
// `dxf_file_info`). The browser has no filesystem, so per the port I/O
// convention these accept the already-decoded DXF text instead of a filename.

import { loadDxfStructure } from "../lldxf/loader.js";
import type { SectionDict } from "../lldxf/loader.js";
import { asciiTagsLoader } from "../lldxf/tagger.js";
import type { TextIO } from "../lldxf/tagger.js";
import { isDxfFile } from "../lldxf/validator.js";
import type { DXFTag } from "../lldxf/types.js";

/**
 * Load the content of an ASCII DXF `source` as a `SectionDict`; all tags are in
 * raw format with the group code as integer and the value as string:
 * `(int, str)`.
 */
export function rawStructureLoader(
  source: string | TextIO | Iterable<string>,
): SectionDict {
  const tagger = getTagLoader(source);
  return loadDxfStructure(tagger);
}

/**
 * Returns the raw ASCII tags of a DXF `source` as an array of `DXFTag`.
 * Comments (group code 999) are skipped.
 *
 * @throws Error if `source` is not an ASCII DXF stream.
 */
export function getTagLoader(
  source: string | TextIO | Iterable<string>,
): DXFTag[] {
  if (!isDxfFile(source)) {
    // PORT: upstream includes the filename; here the source is content, not a
    // path. Python raises `IOError` → native Error outside DXF context.
    throw new Error("source is not an ASCII DXF stream.");
  }
  return [...asciiTagsLoader(source, true)];
}
