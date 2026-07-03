// Copyright (C) 2018-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/filemanagement.py — the `new` / `read` factory functions. See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md.
//
// PORT NOTES — file I/O surface
// ----------------------------------------------------------------------------
// The browser has no filesystem, so the disk-based loaders (`readfile`,
// `readzip`, `dxf_file_info`) are replaced by the string-based `read(text)` /
// `readBinary(bytes)`. `readfile` is kept as a PORT stub pointing at `read`.
// `setup=true` (default styles/linetypes) needs `ezdxf.tools.standards`
// (phase 5) and throws.

import { DXF2013 } from "./lldxf/const.js";
import { Drawing, decodeBase64 } from "./document.js";
import { binaryTagsLoader } from "./lldxf/tagger.js";
import { setupDrawing } from "./tools/standards.js";

/**
 * Create a new `Drawing` from scratch. `dxfversion` can be the official DXF
 * version name ("AC1009") or the AutoCAD release name ("R12").
 *
 * @param dxfversion DXF version specifier, default "AC1027" (R2013)
 * @param opts.setup default styles/linetypes — `false` for none (default);
 *   `true`/`"all"` sets up everything, or pass a topic list (see `setupDrawing`)
 * @param opts.units document and modelspace units, default 6 (meters)
 */
export function newDoc(
  dxfversion: string = DXF2013,
  opts: { setup?: boolean | string | readonly string[]; units?: number } = {},
): Drawing {
  const setup = opts.setup ?? false;
  const units = opts.units ?? 6;
  const doc = Drawing.new(dxfversion);
  doc.units = units;
  doc.header.set(
    "$MEASUREMENT",
    [1, 2, 3, 8, 9, 10].includes(units) ? 0 : 1,
  );
  if (setup) {
    setupDrawing(doc, setup);
  }
  return doc;
}
export { newDoc as new };

/**
 * Read a DXF document from a DXF text string. (PORT: replaces `read(stream)`.)
 *
 * @throws {DXFStructureError} for invalid or corrupted DXF structures
 */
export function read(text: string): Drawing {
  return Drawing.read(text);
}

/**
 * Read a DXF document from binary DXF data (a `Uint8Array`).
 *
 * @throws {DXFStructureError} for invalid or corrupted DXF structures
 */
export function readBinary(data: Uint8Array): Drawing {
  return Drawing.load(binaryTagsLoader(data));
}

/**
 * PORT: `readfile(filename)` — the browser has no filesystem. Read the file
 * contents yourself and pass the text to `read` or the bytes to `readBinary`.
 */
export function readfile(): never {
  throw new Error(
    "PORT: no filesystem in the browser; use read(text) / readBinary(bytes)",
  );
}

export { decodeBase64 };
