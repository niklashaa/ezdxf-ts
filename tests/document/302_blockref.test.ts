// Port of upstream/tests/test_03_dxf_layouts/test_302_block_references.py
// Copyright (C) 2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { DXFKeyError } from "../../src/lldxf/const.js";

// PORT: pytest `msp` fixture is scope="module"; a single shared modelspace is
// created for the file (tests use unique block names / relative counts).
const msp = newDoc().modelspace();

describe("block references", () => {
  it("create blockref", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    expect(blockref.dxf.name).toBe("TESTBLOCK");
    expect(blockref.dxf.insert.isEqual([0, 0])).toBe(true);
  });

  it("attrib get flags", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    const attrib = blockref.addAttrib("TAG1", "Text1", [0, 1]);
    expect(attrib.isConst).toBe(false);
    expect(attrib.isInvisible).toBe(false);
    expect(attrib.isVerify).toBe(false);
    expect(attrib.isPreset).toBe(false);
  });

  it("attrib set flags", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    const attrib = blockref.addAttrib("TAG1", "Text1", [0, 1]);

    expect(attrib.isConst).toBe(false);
    attrib.isConst = true;
    expect(attrib.isConst).toBe(true);

    expect(attrib.isInvisible).toBe(false);
    attrib.isInvisible = true;
    expect(attrib.isInvisible).toBe(true);

    expect(attrib.isVerify).toBe(false);
    attrib.isVerify = true;
    expect(attrib.isVerify).toBe(true);

    expect(attrib.isPreset).toBe(false);
    attrib.isPreset = true;
    expect(attrib.isPreset).toBe(true);
  });

  it("add new attribs", () => {
    const entityCount = msp.length;
    const db = msp.entitydb;
    const dbCount = db.length;
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.addAttrib("TEST", "text", [0, 0]);
    expect(msp.length).toBe(entityCount + 1);
    // expected INSERT, ATTRIB and SEQEND in db
    expect(msp.entitydb.length).toBe(dbCount + 3);

    expect(blockref.attribs_follow).toBe(true);
    const attrib = blockref.getAttrib("TEST");
    expect(attrib!.dxf.text).toBe("text");
  });

  it("add to attribs", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.addAttrib("TEST1", "text1", [0, 0]);
    blockref.addAttrib("TEST2", "text2", [0, 0]);
    expect(blockref.attribs.map((a) => a.dxf.tag)).toEqual(["TEST1", "TEST2"]);
  });

  it("place", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.place([1, 2], [0.5, 0.4, 0.3], 37.0);
    expect(blockref.dxf.insert.isEqual([1, 2])).toBe(true);
    expect(blockref.dxf.xscale).toBe(0.5);
    expect(blockref.dxf.yscale).toBe(0.4);
    expect(blockref.dxf.zscale).toBe(0.3);
    expect(blockref.dxf.rotation).toBe(37);
  });

  it("grid", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.grid([2, 3], [5, 10]);
    expect(blockref.dxf.row_count).toBe(2);
    expect(blockref.dxf.column_count).toBe(3);
    expect(blockref.dxf.row_spacing).toBe(5);
    expect(blockref.dxf.column_spacing).toBe(10);
  });

  it("attribs_follow abuse", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    expect(blockref.attribs.length).toBe(0);
    expect(blockref.hasAttrib("TEST")).toBe(false);

    blockref.addAttrib("TEST", "Text");
    expect(blockref.attribs.length).toBe(1);
    expect(blockref.attribs_follow).toBe(true);
  });

  it("delete not existing attrib", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    expect(() => blockref.deleteAttrib("TEST")).toThrow(DXFKeyError);
  });

  it("delete not existing attrib without exception", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    // ignore=true, should ignore not existing ATTRIBS
    blockref.deleteAttrib("TEST", true);
    expect(true).toBe(true);
  });

  it("delete last attrib", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.addAttrib("TEST", "Text");
    expect(blockref.hasAttrib("TEST")).toBe(true);

    blockref.deleteAttrib("TEST");
    expect(blockref.attribs.length).toBe(0);
    expect(blockref.dxf.attribs_follow).toBe(0);
  });

  it("delete one of many attribs", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.addAttrib("TEST0", "Text");
    blockref.addAttrib("TEST1", "Text");
    blockref.addAttrib("TEST2", "Text");
    expect(blockref.attribs.length).toBe(3);
    expect(blockref.attribs_follow).toBe(true);

    blockref.deleteAttrib("TEST1");
    expect(blockref.attribs.length).toBe(2);
    expect(blockref.attribs_follow).toBe(true);

    expect(blockref.hasAttrib("TEST0")).toBe(true);
    expect(blockref.hasAttrib("TEST1")).toBe(false);
    expect(blockref.hasAttrib("TEST2")).toBe(true);
  });

  it("delete first of many attribs", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    blockref.addAttrib("TEST0", "Text");
    blockref.addAttrib("TEST1", "Text");
    expect(blockref.attribs.length).toBe(2);
    expect(blockref.attribs_follow).toBe(true);

    blockref.deleteAttrib("TEST0");
    expect(blockref.attribs.length).toBe(1);
    expect(blockref.attribs_follow).toBe(true);

    expect(blockref.hasAttrib("TEST0")).toBe(false);
    expect(blockref.hasAttrib("TEST1")).toBe(true);
  });

  it("delete all attribs", () => {
    const blockref = msp.addBlockref("TESTBLOCK", [0, 0]);
    // deleting none existing attribs, is ok
    blockref.deleteAllAttribs();
    expect(blockref.attribs.length).toBe(0);
    expect(blockref.dxf.attribs_follow).toBe(0);

    blockref.addAttrib("TEST0", "Text");
    blockref.addAttrib("TEST1", "Text");
    blockref.addAttrib("TEST2", "Text");
    expect(blockref.attribs.length).toBe(3);
    expect(blockref.attribs_follow).toBe(true);

    blockref.deleteAllAttribs();
    expect(blockref.attribs.length).toBe(0);
    expect(blockref.dxf.attribs_follow).toBe(0);
  });
});
