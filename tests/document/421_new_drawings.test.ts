// Port of upstream/tests/test_04_dxf_high_level_structs/test_421_new_drawings.py
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License

import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { DXFVersionError } from "../../src/lldxf/const.js";

describe("ezdxf.new — construct all supported versions", () => {
  it.each([
    ["R12", "AC1009"],
    ["R2000", "AC1015"],
    ["R2004", "AC1018"],
    ["R2007", "AC1021"],
    ["R2010", "AC1024"],
    ["R2013", "AC1027"],
    ["R2018", "AC1032"],
  ])("new(%s) has dxfversion %s", (release, dxfversion) => {
    const doc = newDoc(release);
    expect(doc.dxfversion).toBe(dxfversion);
  });

  it("rejects invalid DXF versions", () => {
    expect(() => newDoc("R13")).toThrow(DXFVersionError);
    expect(() => newDoc("R14")).toThrow(DXFVersionError);
    expect(() => newDoc("XYZ")).toThrow(DXFVersionError);
    expect(() => newDoc("AC1012")).toThrow(DXFVersionError);
    expect(() => newDoc("AC1013")).toThrow(DXFVersionError);
    expect(() => newDoc("AC1014")).toThrow(DXFVersionError);
  });
});
