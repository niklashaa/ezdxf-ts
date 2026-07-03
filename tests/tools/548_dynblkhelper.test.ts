//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// HAND-WRITTEN TEST: upstream ezdxf has no test module for dynblkhelper.py, so
// this suite is authored here to exercise the ported behavior of
// src/dynblkhelper.ts (reading dynamic block information). It is not a port of
// an upstream test file.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as factory from "../../src/entities/factory.js";
import type { Insert } from "../../src/entities/insert.js";
import {
  getDynamicBlockDefinition,
  isDynamicBlockDefinition,
  getDynamicBlockRecordHandle,
} from "../../src/dynblkhelper.js";

const GUID = "AcDbDynamicBlockGUID";
const REP_BTAG = "AcDbBlockRepBTag";

describe("isDynamicBlockDefinition", () => {
  it("is false for a plain block", () => {
    const doc = newDoc();
    const block = doc.blocks.new("Plain");
    expect(isDynamicBlockDefinition(block.blockRecord)).toBe(false);
  });

  it("is true when the block record carries the dynamic-block GUID xdata", () => {
    const doc = newDoc();
    doc.appids.add(GUID);
    const block = doc.blocks.new("Dyn");
    block.blockRecord.setXdata(GUID, [[1000, "{some-guid}"]]);
    expect(isDynamicBlockDefinition(block.blockRecord)).toBe(true);
  });
});

describe("getDynamicBlockRecordHandle", () => {
  it("returns an empty string when the block record is not a dynamic reference", () => {
    const doc = newDoc();
    const block = doc.blocks.new("Plain");
    expect(getDynamicBlockRecordHandle(block.blockRecord)).toBe("");
  });

  it("returns the 1005 handle from the AcDbBlockRepBTag xdata", () => {
    const doc = newDoc();
    doc.appids.add(REP_BTAG);
    const block = doc.blocks.new("Anon");
    block.blockRecord.setXdata(REP_BTAG, [
      [1000, "ignored"],
      [1005, "ABC"],
    ]);
    expect(getDynamicBlockRecordHandle(block.blockRecord)).toBe("ABC");
  });
});

describe("getDynamicBlockDefinition", () => {
  it("returns null when the insert has no document", () => {
    const insert = factory.new("INSERT", { name: "X" }) as unknown as Insert;
    expect(getDynamicBlockDefinition(insert)).toBeNull();
  });

  it("returns null for a reference to a non-dynamic block", () => {
    const doc = newDoc();
    doc.blocks.new("Plain");
    const msp = doc.modelspace();
    const insert = msp.addBlockref("Plain", [0, 0]);
    expect(getDynamicBlockDefinition(insert)).toBeNull();
  });

  it("returns the block for a direct dynamic block reference", () => {
    const doc = newDoc();
    doc.appids.add(GUID);
    const block = doc.blocks.new("Dyn");
    block.blockRecord.setXdata(GUID, [[1000, "{guid}"]]);
    const msp = doc.modelspace();
    const insert = msp.addBlockref("Dyn", [0, 0]);
    expect(getDynamicBlockDefinition(insert)).toBe(block);
  });

  it("resolves an indirect (anonymous) dynamic block reference", () => {
    const doc = newDoc();
    doc.appids.add(GUID);
    doc.appids.add(REP_BTAG);
    // The real dynamic block definition:
    const dynBlock = doc.blocks.new("DynDef");
    dynBlock.blockRecord.setXdata(GUID, [[1000, "{guid}"]]);
    const dynHandle = dynBlock.blockRecord.dxf.handle as string;

    // An anonymous block that points back to the dynamic block record:
    const anon = doc.blocks.new("*U1");
    anon.blockRecord.setXdata(REP_BTAG, [[1005, dynHandle]]);

    const msp = doc.modelspace();
    const insert = msp.addBlockref("*U1", [0, 0]);
    expect(getDynamicBlockDefinition(insert)).toBe(dynBlock);
  });

  it("returns null when the indirect reference is lost", () => {
    const doc = newDoc();
    doc.appids.add(REP_BTAG);
    const anon = doc.blocks.new("*U2");
    // handle points to a non-existent entity:
    anon.blockRecord.setXdata(REP_BTAG, [[1005, "DEADBEEF"]]);
    const msp = doc.modelspace();
    const insert = msp.addBlockref("*U2", [0, 0]);
    expect(getDynamicBlockDefinition(insert)).toBeNull();
  });
});
