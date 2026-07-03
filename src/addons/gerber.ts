// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
// This add-on was created to solve this problem:
// https://github.com/mozman/ezdxf/discussions/789
//
// Port of ezdxf/addons/gerber_D6673.py (renamed `gerber.ts` per file mapping).

import { DXF12, DXFVersionError } from "../lldxf/const.js";
import {
  TagWriter,
  type AbstractTagWriter,
  type TextWriter,
} from "../lldxf/tagwriter.js";
import type { Drawing } from "../document.js";
import type { Modelspace } from "../layouts/index.js";

/**
 * Exports the specified DXF R12 `doc`, which should contain content conforming
 * to the ASTM-D6673-10 standard, into a `stream` object in a special way so
 * that Gerber Technology applications can parse it by their low-quality DXF
 * parser.
 *
 * PORT: `export_file(doc, filename)` needs a filesystem (unavailable in the
 * browser); use {@link exportStream} with a {@link TextWriter} (e.g.
 * `StringWriter`) instead, then persist the collected text yourself. The
 * upstream `errors="dxfreplace"` ascii encoding is a file-write concern and
 * does not apply to the in-memory string collector.
 */
export function exportStream(doc: Drawing, stream: TextWriter): void {
  if (doc.dxfversion !== DXF12) {
    throw new DXFVersionError("only DXF R12 format is supported");
  }
  const tagwriter = new TagWriter(stream, DXF12, /* writeHandles */ false);
  exportSections(doc, tagwriter);
}

function exportSections(doc: Drawing, tagwriter: AbstractTagWriter): void {
  exportHeader(tagwriter);
  exportBlocks(doc, tagwriter);
  exportEntities(doc.modelspace(), tagwriter);
}

function exportHeader(tagwriter: AbstractTagWriter): void {
  // export empty header section
  tagwriter.writeStr("  0\nSECTION\n  2\nHEADER\n");
  tagwriter.writeTag2(0, "ENDSEC");
}

function exportBlocks(doc: Drawing, tagwriter: AbstractTagWriter): void {
  // This is the important part:
  //
  // Gerber Technology applications have a bad DXF parser which do not accept
  // DXF files that contain blocks without ASTM-D6673-10 content, such as the
  // standard $MODEL_SPACE and $PAPER_SPACE block definitions.
  //
  // This is annoying but the presence of these blocks is NOT mandatory for
  // the DXF R12 standard.
  //
  tagwriter.writeStr("  0\nSECTION\n  2\nBLOCKS\n");
  for (const block_record of doc.block_records) {
    // export only BLOCK definitions, ignore LAYOUT definition blocks
    if (block_record.isBlockLayout) {
      block_record.exportBlockDefinition(tagwriter);
    }
  }
  tagwriter.writeTag2(0, "ENDSEC");
}

function exportEntities(msp: Modelspace, tagwriter: AbstractTagWriter): void {
  tagwriter.writeStr("  0\nSECTION\n  2\nENTITIES\n");
  msp.entitySpace.exportDxf(tagwriter);
  tagwriter.writeTag2(0, "ENDSEC");
  tagwriter.writeTag2(0, "EOF");
}
