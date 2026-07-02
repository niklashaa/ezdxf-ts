// Port of upstream/tests/test_01_dxf_entities/test_121_ltype_table_entry.py
// Copyright (C) 2011-2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { Linetype, compileLinePattern } from "../../src/entities/ltype.js";

function newLinetype(): Linetype {
  const ltype = Linetype.new({
    handle: "FFFF",
    dxfattribs: {
      name: "TEST",
      description: "TESTDESC",
    },
  }) as Linetype;
  ltype.setupPattern([0.2, 0.1, -0.1]);
  return ltype;
}

describe("Linetype table entry", () => {
  let linetype: Linetype;
  beforeEach(() => {
    linetype = newLinetype();
  });

  it("test name", () => {
    expect(linetype.dxf.name).toBe("TEST");
  });

  it("test description", () => {
    expect(linetype.dxf.description).toBe("TESTDESC");
  });

  it("test pattern items count", () => {
    expect(linetype).toBeInstanceOf(Linetype);
    expect(linetype.patternTags.length).toBe(7);
    expect(linetype.patternTags.isComplexType()).toBe(false);
  });

  it("test pattern tags details", () => {
    // pattern tags are accessible but these are implementation details !!!
    expect(linetype.patternTags.tags[0]!.isEqual([72, 65])).toBe(true);
    expect(linetype.patternTags.tags[2]!.value).toBe(0.2);
  });
});

it("test complex linetype name", () => {
  const complexLtype = Linetype.new({
    handle: "FFFF",
    dxfattribs: {
      name: "GASLEITUNG",
      description:
        "Gasleitung ----GAS----GAS----GAS----GAS----GAS----GAS--",
    },
  }) as Linetype;
  complexLtype.setupPattern(
    'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25',
    3.0,
  );
  expect(complexLtype.dxf.name).toBe("GASLEITUNG");
  expect(complexLtype.dxf.description).toBe(
    "Gasleitung ----GAS----GAS----GAS----GAS----GAS----GAS--",
  );
  expect(complexLtype.patternTags.length).toBe(16);
  // Default handle without DXF document
  expect(complexLtype.patternTags.getStyleHandle()).toBe("0");
});

it("test compile pattern", () => {
  expect(compileLinePattern(0, [0.0])).toEqual([]);
  expect(compileLinePattern(2.0, [1.25, -0.25, 0.25, -0.25])).toEqual([
    1.25, 0.25, 0.25, 0.25,
  ]);
  expect(compileLinePattern(3.5, [2.5, -0.25, 0.5, -0.25])).toEqual([
    2.5, 0.25, 0.5, 0.25,
  ]);
  expect(compileLinePattern(1.4, [1.0, -0.2, 0.0, -0.2])).toEqual([
    1.0, 0.2, 0.0, 0.2,
  ]);
  expect(compileLinePattern(0.2, [0.0, -0.2])).toEqual([0.0, 0.2]);
  expect(compileLinePattern(2.6, [2.0, -0.2, 0.0, -0.2, 0.0, -0.2])).toEqual([
    2.0, 0.2, 0.0, 0.2, 0.0, 0.2,
  ]);
});

it("test get simplified line pattern", () => {
  const dashDot = Linetype.new({
    dxfattribs: {
      name: "DASHDOT",
      description: "Dash dot __ . __ . __ . __ . __ . __ . __ . __",
    },
  }) as Linetype;
  dashDot.setupPattern([1.4, 0.5, 0.5, -0.1, -0.1, 0.0, 0.0, -0.1, -0.1]);
  // merges consecutive dashes, gaps and points and returns a
  // line-gap-line-gap... pattern, line == 0 is a point
  const pattern = dashDot.simplifiedLinePattern();
  expect(pattern).toEqual([1.0, 0.2, 0, 0.2]);
});
