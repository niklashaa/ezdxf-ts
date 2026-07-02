// Port of upstream/tests/test_00_dxf_low_level_structs/test_057_group_code_mapping.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  DXFAttr,
  DefSubclass,
  groupCodeMapping,
  XType,
} from "../../src/lldxf/attributes.js";

const acdbUnique = new DefSubclass("AcDbUniqueGroupCodes", {
  n1: new DXFAttr(1),
  n2: new DXFAttr(2),
  n3: new DXFAttr(3),
  n4: new DXFAttr(4),
  n5: new DXFAttr(5, { xtype: XType.callback }),
});

const acdbDublicates = new DefSubclass("AcDbDuplicateGroupCodes", {
  n1: new DXFAttr(1),
  n2: new DXFAttr(1),
  n3: new DXFAttr(1),
  n4: new DXFAttr(2),
  n5: new DXFAttr(2),
  n6: new DXFAttr(3),
});

describe("groupCodeMapping", () => {
  it("unique group codes", () => {
    const m = groupCodeMapping(acdbUnique);
    expect(m.size).toBe(5);
    // PORT: `set(type(v) for v in m.values()) == {str}` — every value is a string.
    expect([...m.values()].every((v) => typeof v === "string")).toBe(true);
  });

  it("ignored group codes", () => {
    // These group codes are ignored from logging as unprocessed tags, which
    // would happen if they are just left out:
    const m = groupCodeMapping(acdbUnique, { ignore: [1, 2] });
    expect(m.get(1)).toBe("*IGNORE");
    expect(m.get(2)).toBe("*IGNORE");
  });

  it("duplicate group codes", () => {
    const m = groupCodeMapping(acdbDublicates);
    expect(m.get(1)).toEqual(["n1", "n2", "n3"]);
    expect(m.get(2)).toEqual(["n4", "n5"]);
    expect(m.get(3)).toBe("n6");
  });

  it("callbacks are marked", () => {
    const m = groupCodeMapping(acdbUnique);
    // callbacks have to be marked with a leading "*"
    expect(m.get(5)).toBe("*n5");
  });
});
