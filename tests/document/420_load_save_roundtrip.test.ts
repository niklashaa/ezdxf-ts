// Port of upstream/tests/test_04_dxf_high_level_structs/test_420_load_dxf_file.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
//
// PORT: the upstream fixture writes to disk (`saveas`) and re-reads with
// `readfile`. The browser has no filesystem, so this is adapted to a string
// round-trip: new -> add entities -> writeText -> read.

import { describe, it, expect } from "vitest";
import { new as newDoc, read } from "../../src/filemanagement.js";

describe.each(["R12", "R2000"])("load/save round-trip %s", (version) => {
  function makeDxf(): string {
    const doc = newDoc();
    const msp = doc.modelspace();
    msp.addLine([0, 0], [1, 0]);
    const psp = doc.layout();
    psp.addCircle([0, 0], 1);
    doc.dxfversion = version;
    return doc.writeText();
  }

  it("load_dxf", () => {
    const doc = read(makeDxf());

    const msp = doc.modelspace();
    expect(msp.length).toBe(1);
    expect(msp.at(0).dxftype()).toBe("LINE");

    const psp = doc.layout();
    expect(psp.length).toBe(1);
    expect(psp.at(0).dxftype()).toBe("CIRCLE");
  });
});
