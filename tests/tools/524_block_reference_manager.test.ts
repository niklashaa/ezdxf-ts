// Port of upstream/tests/test_05_tools/test_524_block_reference_manager.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import {
  BlockReferenceCounter,
  findUnreferencedBlocks,
} from "../../src/blkrefs.js";

describe("BlockReferenceCounter", () => {
  it("non existing handles return 0", () => {
    const doc = newDoc();
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle("xyz")).toBe(0);
    expect(refCounter.byName("xyz")).toBe(0);
  });

  it("access interface", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const block = doc.blocks.new("First");
    msp.addBlockref("First", [0, 0]);
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle(block.blockRecordHandle as string)).toBe(1);
    expect(refCounter.byName("First")).toBe(1);
  });

  it("count simple references", () => {
    const count = 10;
    const doc = newDoc();
    doc.blocks.new("First");
    const msp = doc.modelspace();
    const psp = doc.layout();
    for (let i = 0; i < count; i++) {
      msp.addBlockref("First", [0, 0]);
      psp.addBlockref("First", [0, 0]);
    }
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName("First")).toBe(20);
  });

  it("count nested block references", () => {
    const count = 10;
    const doc = newDoc();
    const block1 = doc.blocks.new("First");
    const block2 = doc.blocks.new("Second");
    block1.addBlockref(block2.dxf.name as string, [0, 0]);

    const msp = doc.modelspace();
    for (let i = 0; i < count; i++) {
      msp.addBlockref("First", [0, 0]);
    }
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName("First")).toBe(10);
    expect(refCounter.byName("Second")).toBe(1);
  });

  it("count references used in xdata", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const block = doc.blocks.new("First");
    const handle = block.blockRecord.dxf.handle as string;
    const line = msp.addLine([0, 0], [1, 0]);

    // attach XDATA handle to block reference
    line.setXdata("ezdxf", [[1005, handle]]);
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle(handle)).toBe(1);
  });

  it("count references used in app data", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const block = doc.blocks.new("First");
    const handle = block.blockRecord.dxf.handle as string;
    const line = msp.addLine([0, 0], [1, 0]);

    line.setAppData("ezdxf", [
      [320, handle],
      [480, handle],
    ]);
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle(handle)).toBe(2);
  });

  it("count references used in xrecord", () => {
    const doc = newDoc();
    const block = doc.blocks.new("First");
    const handle = block.blockRecord.dxf.handle as string;
    const xrecord = doc.rootdict.addXrecord("Test");
    xrecord.reset([
      [320, handle],
      [330, handle],
      [480, handle],
    ]);

    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle(handle)).toBe(3);
  });

  it("count references in header section", () => {
    const doc = newDoc();
    doc.blocks.new("Arrow");
    for (const varName of ["$DIMBLK", "$DIMBLK1", "$DIMBLK2", "$DIMLDRBLK"]) {
      doc.header.set(varName, "Arrow");
    }
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName("Arrow")).toBe(4);
  });

  it("count references in dimstyle", () => {
    const doc = newDoc();
    doc.blocks.new("Arrow");
    const dimstyle = doc.dimstyles.new("Test");
    dimstyle.dxf.dimblk = "Arrow";
    dimstyle.dxf.dimblk1 = "Arrow";
    dimstyle.dxf.dimblk2 = "Arrow";
    dimstyle.dxf.dimldrblk = "Arrow";

    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName("Arrow")).toBe(4);
  });

  // PORT: `add_leader` with a `dimldrblk` override needs the DIMENSION
  // `OverrideMixin` (`set_acad_dstyle`) mixed into LEADER to write the override
  // into XDATA. The phase-5 LEADER port documents this as a deferred gap (see
  // src/entities/leader.ts PORT NOTES), so the dimldrblk handle never reaches
  // XDATA and cannot be counted. Un-skip once LEADER gains the OverrideMixin.
  it.skip("count references in leader (needs LEADER OverrideMixin, phase 5 gap)", () => {
    const doc = newDoc();
    doc.blocks.new("Arrow");
    const msp = doc.modelspace();
    msp.addLeader(
      [
        [0, 0],
        [1, 0],
      ],
      "EZDXF",
      {
        dimblk: "Arrow", // ignored by LEADER
        dimblk1: "Arrow", // ignored by LEADER
        dimblk2: "Arrow", // ignored by LEADER
        dimldrblk: "Arrow", // stored in XDATA
      },
    );

    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName("Arrow")).toBe(1);
  });

  it("count references for anonymous dimension block", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const dim = msp.addLinearDim([25, 10], [0, 0], [50, 0]);
    dim.render();
    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byName(dim.dimension.dxf.geometry as string)).toBe(1);
  });

  it("count references in mleader style", () => {
    const doc = newDoc();
    const arrow = doc.blocks.new("Arrow");
    const arrowHandle = arrow.blockRecord.dxf.handle as string;
    const block = doc.blocks.new("Block");
    const blockHandle = block.blockRecord.dxf.handle as string;
    const mleaderStyle = doc.mleader_styles.new("Test");
    mleaderStyle.dxf.arrow_head_handle = arrowHandle;
    mleaderStyle.dxf.block_record_handle = blockHandle;

    const refCounter = new BlockReferenceCounter(doc);
    expect(refCounter.byHandle(arrowHandle)).toBe(1);
    expect(refCounter.byHandle(blockHandle)).toBe(1);
  });
});

describe("findUnreferencedBlocks", () => {
  it("empty document has no unreferenced blocks", () => {
    const doc = newDoc();
    expect(findUnreferencedBlocks(doc).size).toBe(0);
  });

  it("add unreferenced block", () => {
    const doc = newDoc();
    doc.blocks.new("DUMMY");
    const names = findUnreferencedBlocks(doc);
    expect(names.size).toBe(1);
    expect(names.has("DUMMY")).toBe(true);
  });

  it("add referenced block", () => {
    const doc = newDoc();
    doc.blocks.new("DUMMY");
    const msp = doc.modelspace();
    msp.addBlockref("DUMMY", [0, 0]);
    const names = findUnreferencedBlocks(doc);
    expect(names.size).toBe(0);
  });
});
