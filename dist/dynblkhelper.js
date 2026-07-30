//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/dynblkhelper.py — helper tools to work with dynamic blocks.
//
// The current state supports only reading information from dynamic blocks, it
// does not support the creation of new dynamic blocks nor the modification of
// them.
import { DXFValueError } from "./lldxf/const.js";
const AcDbDynamicBlockGUID = "AcDbDynamicBlockGUID";
const AcDbBlockRepBTag = "AcDbBlockRepBTag";
/**
 * Returns the dynamic block definition if the given block reference references a
 * dynamic block, direct or indirect via an anonymous block. Returns ``null``
 * otherwise.
 */
export function getDynamicBlockDefinition(insert, doc = null) {
    if (doc === null) {
        doc = insert.doc;
        if (doc === null) {
            return null;
        }
    }
    const block = doc.blocks.get(insert.dxf.name);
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
    const dynBlockRecord = doc.entitydb.get(handle);
    if (dynBlockRecord) {
        return doc.blocks.get(dynBlockRecord.dxf.name);
    }
    return null;
}
/** Returns ``true`` if the given block record is a dynamic block definition. */
export function isDynamicBlockDefinition(blockRecord) {
    return blockRecord.hasXdata(AcDbDynamicBlockGUID);
}
/**
 * Returns the handle of the dynamic block record for an indirect dynamic block
 * reference. Returns an empty string if the block record does not reference a
 * dynamic block or the handle was not found.
 */
export function getDynamicBlockRecordHandle(blockRecord) {
    let xdata;
    try {
        // check for indirect dynamic block reference
        xdata = blockRecord.getXdata(AcDbBlockRepBTag);
    }
    catch (err) {
        if (err instanceof DXFValueError) {
            return ""; // not a dynamic block reference
        }
        throw err;
    }
    // get handle of dynamic block definition
    return xdata.getFirstValue(1005, "");
}
