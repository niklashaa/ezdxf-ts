// Port of upstream/tests/test_04_dxf_high_level_structs/test_401_headersection.py
// Copyright (c) 2011-2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import {
  DXF12,
  DXF2000,
  DXF2018,
  DXF2013,
  DXF2007,
  DXF2010,
  DXFStructureError,
  DXFValueError,
  DXFKeyError,
} from "../../src/lldxf/const.js";
import { Tags } from "../../src/lldxf/tags.js";
import { HeaderSection } from "../../src/sections/header.js";
import { headerValidator } from "../../src/lldxf/validator.js";
import { versionSpecificGroupCode } from "../../src/sections/headervars.js";

const INVALID_HEADER_STRUCTURE = `   9
$ACADVER
  1
AC1009
  100
$INSBASE
 10
0.0
 20
0.0
 30
0.0
`;

const INVALID_HEADER_VAR_NAME = `   9
$ACADVER
  1
AC1009
  9
INSBASE
 10
0.0
 20
0.0
 30
0.0
`;

// DEFERRED sweep (phase 4 W6): activated once Drawing landed.
it("new drawing", async () => {
  const { new: newDoc } = await import("../../src/filemanagement.js");
  const dwg = newDoc("AC1009");
  expect(dwg.dxfversion).toBe("AC1009");
});

it("valid header", () => {
  const tags = [...Tags.fromText(TESTHEADER)].slice(2, -1);
  const result = [...headerValidator(tags)];
  expect(result.length).toBe(8);
});

it("invalid header structure", () => {
  const tags = Tags.fromText(INVALID_HEADER_STRUCTURE);
  expect(() => [...headerValidator(tags)]).toThrow(DXFStructureError);
});

it("invalid header var name", () => {
  const tags = Tags.fromText(INVALID_HEADER_VAR_NAME);
  expect(() => [...headerValidator(tags)]).toThrow(DXFValueError);
});

describe("loaded header", () => {
  let header: HeaderSection;
  beforeEach(() => {
    const tags = Tags.fromText(TESTHEADER);
    tags.pop(); // remove 'ENDSEC'
    header = HeaderSection.load(tags);
  });

  it("get acadver", () => {
    expect(header.getItem("$ACADVER")).toBe("AC1009");
  });

  it("get insbase", () => {
    expect(header.getItem("$INSBASE")).toEqual([0.0, 0.0, 0.0]);
  });

  it("getitem keyerror", () => {
    expect(() => header.getItem("$TEST")).toThrow(DXFKeyError);
  });

  it("get", () => {
    expect(header.get("$TEST", "TEST")).toBe("TEST");
  });

  it("set existing var", () => {
    header.set("$ACADVER", "AC666");
    expect(header.getItem("$ACADVER")).toBe("AC666");
  });

  it("set existing point", () => {
    header.set("$INSBASE", [1, 2, 3]);
    expect(header.getItem("$INSBASE")).toEqual([1, 2, 3]);
  });

  it("set unknown var", () => {
    expect(() => header.set("$TEST", "test")).toThrow(DXFKeyError);
  });

  it("create var", () => {
    header.set("$LIMMAX", [10, 20]);
    expect(header.getItem("$LIMMAX")).toEqual([10, 20]);
  });

  it("create var wrong args 2d", () => {
    header.set("$LIMMAX", [10, 20, 30]);
    expect(header.getItem("$LIMMAX")).toEqual([10, 20]);
  });

  it("create var wrong args 3d", () => {
    expect(() => header.set("$PUCSORG", [10, 20])).toThrow(DXFValueError);
  });

  it("contains", () => {
    expect(header.contains("$ACADVER")).toBe(true);
  });

  it("not contains", () => {
    expect(header.contains("$MOZMAN")).toBe(false);
  });

  it("remove headervar", () => {
    header.delete("$ACADVER");
    expect(header.contains("$ACADVER")).toBe(false);
  });

  it("str point", () => {
    const insbaseStr = header.hdrvars.get("$INSBASE")!.toString();
    expect(insbaseStr).toBe(INSBASE);
  });
});

it("new dxf12", () => {
  const header = HeaderSection.new(DXF12);
  expect(header.getItem("$ACADVER")).toBe(DXF12);
});

describe("custom properties", () => {
  let headerCustom: HeaderSection;
  beforeEach(() => {
    const tags = Tags.fromText(TESTCUSTOMPROPERTIES);
    tags.pop(); // remove 'ENDSEC'
    headerCustom = HeaderSection.load(tags);
  });

  it("custom properties exists", () => {
    expect(headerCustom.customVars.hasTag("Custom Property 1")).toBe(true);
  });

  it("order of occurrence", () => {
    const properties = headerCustom.customVars.properties;
    expect(properties[0]).toEqual(["Custom Property 1", "Custom Value 1"]);
    expect(properties[1]).toEqual(["Custom Property 2", "Custom Value 2"]);
  });

  it("get custom property", () => {
    expect(headerCustom.customVars.get("Custom Property 1")).toBe(
      "Custom Value 1",
    );
  });

  it("get custom property 2", () => {
    expect(headerCustom.customVars.get("Custom Property 2")).toBe(
      "Custom Value 2",
    );
  });

  it("add custom property", () => {
    headerCustom.customVars.append("Custom Property 3", "Custom Value 3");
    expect(headerCustom.customVars.length).toBe(3);
    expect(headerCustom.customVars.get("Custom Property 3")).toBe(
      "Custom Value 3",
    );
  });

  it("remove custom property", () => {
    headerCustom.customVars.remove("Custom Property 1");
    expect(headerCustom.customVars.length).toBe(1);
  });

  it("remove not existing property", () => {
    expect(() => headerCustom.customVars.remove("Does not Exist")).toThrow(
      DXFValueError,
    );
  });

  it("replace custom property", () => {
    headerCustom.customVars.replace("Custom Property 1", "new value");
    expect(headerCustom.customVars.get("Custom Property 1")).toBe("new value");
  });

  it("replace not existing property", () => {
    expect(() =>
      headerCustom.customVars.replace("Does not Exist", "new value"),
    ).toThrow(DXFValueError);
  });
});

describe.each([
  ["$ACADMAINTVER", DXF2018, 90],
  ["$ACADMAINTVER", DXF2013, 70],
  ["$XCLIPFRAME", DXF2007, 290],
  ["$XCLIPFRAME", DXF2010, 280],
] as const)("version specific header vars", (name, version, expected) => {
  it(`${name} @ ${version} -> ${expected}`, () => {
    expect(versionSpecificGroupCode(name, version)).toBe(expected);
  });
});

it("version specific group code raises key error for unknown names", () => {
  // PORT: upstream raises native KeyError from `HEADER_VAR_MAP[name]`; the port
  // raises DXFKeyError.
  expect(() => versionSpecificGroupCode("$MOZMAN", DXF2000)).toThrow(
    DXFKeyError,
  );
});

const INSBASE = ` 10
0.0
 20
0.0
 30
0.0
`;

const TESTHEADER = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1009
  9
$INSBASE
 10
0.0
 20
0.0
 30
0.0
  9
$EXTMIN
 10
1.0000000000000000E+020
 20
1.0000000000000000E+020
 30
1.0000000000000000E+020
  9
$EXTMAX
 10
-1.0000000000000000E+020
 20
-1.0000000000000000E+020
 30
-1.0000000000000000E+020
  0
ENDSEC
`;

const TESTCUSTOMPROPERTIES = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1009
  9
$CUSTOMPROPERTYTAG
  1
Custom Property 1
  9
$CUSTOMPROPERTY
  1
Custom Value 1
  9
$CUSTOMPROPERTYTAG
  1
Custom Property 2
  9
$CUSTOMPROPERTY
  1
Custom Value 2
  0
ENDSEC
`;
