//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/dynblkhelper.py — helper tools to work with dynamic blocks.
//
// The current state supports only reading information from dynamic blocks, it
// does not support the creation of new dynamic blocks nor the modification of
// them.

import type { Insert } from "./entities/insert.js";
import { DXFValueError } from "./lldxf/const.js";
import type { Drawing } from "./document.js";
import type { BlockLayout } from "./layouts/blocklayout.js";
import type { BlockRecord } from "./entities/blockrecord.js";

const AcDbDynamicBlockGUID = "AcDbDynamicBlockGUID";
const AcDbBlockRepBTag = "AcDbBlockRepBTag";

/**
 * Returns the dynamic block definition if the given block reference references a
 * dynamic block, direct or indirect via an anonymous block. Returns ``null``
 * otherwise.
 */
export function getDynamicBlockDefinition(
  insert: Insert,
  doc: Drawing | null = null,
): BlockLayout | null {
  if (doc === null) {
    doc = insert.doc as unknown as Drawing | null;
    if (doc === null) {
      return null;
    }
  }

  const block = doc.blocks.get(insert.dxf.name as string);
  if (block === null) {
    return null;
  }

  const blockRecord = block.blockRecord;
  if (isDynamicBlockDefinition(blockRecord)) {
    return block; // direct dynamic block reference
  }

  // is indirect dynamic block reference?
  const handle = getDynamicBlockRecordHandle(blockRecord);
  if (!handle) {
    return null; // lost reference to dynamic block definition
  }
  const dynBlockRecord = doc.entitydb.get(handle) as BlockRecord | undefined;
  if (dynBlockRecord) {
    return doc.blocks.get(dynBlockRecord.dxf.name as string);
  }
  return null;
}

/** Returns ``true`` if the given block record is a dynamic block definition. */
export function isDynamicBlockDefinition(blockRecord: BlockRecord): boolean {
  return blockRecord.hasXdata(AcDbDynamicBlockGUID);
}

/**
 * Returns the handle of the dynamic block record for an indirect dynamic block
 * reference. Returns an empty string if the block record does not reference a
 * dynamic block or the handle was not found.
 */
export function getDynamicBlockRecordHandle(blockRecord: BlockRecord): string {
  let xdata;
  try {
    // check for indirect dynamic block reference
    xdata = blockRecord.getXdata(AcDbBlockRepBTag);
  } catch (err) {
    if (err instanceof DXFValueError) {
      return ""; // not a dynamic block reference
    }
    throw err;
  }
  // get handle of dynamic block definition
  return xdata.getFirstValue(1005, "") as string;
}
