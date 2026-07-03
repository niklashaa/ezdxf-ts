// Port of upstream/tests/test_05_tools/test_528_difftags.py
//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { diffTags, OpCode, roundTags } from "../../src/tools/difftags.js";
import { Tags } from "../../src/lldxf/tags.js";
import { dxftag } from "../../src/lldxf/types.js";

const A = dxftag(0, "TagA");
const B = dxftag(0, "TagB");
const C = dxftag(0, "TagC");
const D = dxftag(0, "TagD");

describe("difftags", () => {
  it("equal string tags", () => {
    const a = new Tags([A, B]);
    const result = [...diffTags(a, a)];
    expect(result).toEqual([[OpCode.equal, 0, 2, 0, 2]]);
  });

  it("round tags", () => {
    const a = new Tags([dxftag(40, 1.0001), dxftag(40, 2.0001)]);
    const b = [...roundTags(a, 3)];
    expect(b[0]!.value).toBe(1.0);
    expect(b[1]!.value).toBe(2.0);
  });

  it("equal rounded float tags", () => {
    const a = new Tags([dxftag(40, 1.0001), dxftag(40, 2.0001)]);
    const b = new Tags([dxftag(40, 1.0002), dxftag(40, 2.0002)]);
    const result = [...diffTags(a, b, 3)];
    expect(result).toEqual([[OpCode.equal, 0, 2, 0, 2]]);
  });

  it("equal vertex tags", () => {
    const a = new Tags([A, dxftag(10, [1, 2, 3])]);
    const result = [...diffTags(a, a)];
    expect(result).toEqual([[OpCode.equal, 0, 2, 0, 2]]);
  });

  it("prepend tag", () => {
    const a = new Tags([A, B]);
    const b = new Tags([C, A, B]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.insert, 0, 0, 0, 1],
      [OpCode.equal, 0, 2, 1, 3],
    ]);
  });

  it("insert tag", () => {
    const a = new Tags([A, B]);
    const b = new Tags([A, C, B]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 1, 0, 1],
      [OpCode.insert, 1, 1, 1, 2],
      [OpCode.equal, 1, 2, 2, 3],
    ]);
  });

  it("append tag", () => {
    const a = new Tags([A, B]);
    const b = new Tags([A, B, C]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 2, 0, 2],
      [OpCode.insert, 2, 2, 2, 3],
    ]);
  });

  it("replace last tag", () => {
    const a = new Tags([A, B]);
    const b = new Tags([A, C]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 1, 0, 1],
      [OpCode.replace, 1, 2, 1, 2],
    ]);
  });

  it("replace inner tag", () => {
    const a = new Tags([A, B, C]);
    const b = new Tags([A, D, C]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 1, 0, 1],
      [OpCode.replace, 1, 2, 1, 2],
      [OpCode.equal, 2, 3, 2, 3],
    ]);
  });

  it("delete last tag", () => {
    const a = new Tags([A, B, C]);
    const b = new Tags([A, B]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 2, 0, 2],
      [OpCode.delete, 2, 3, 2, 2],
    ]);
  });

  it("delete inner tag", () => {
    const a = new Tags([A, B, C]);
    const b = new Tags([A, C]);
    const result = [...diffTags(a, b)];
    expect(result).toEqual([
      [OpCode.equal, 0, 1, 0, 1],
      [OpCode.delete, 1, 2, 1, 1],
      [OpCode.equal, 2, 3, 1, 2],
    ]);
  });
});
