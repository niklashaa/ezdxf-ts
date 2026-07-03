// Port of upstream/tests/test_05_tools/test_534_dwg_info.py
//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { dwgInfo } from "../../src/dwginfo.js";

const R12 = "41 43 31 30 30 39";
const R2000 = "41 43 31 30 31 35";
const R2018 = "41 43 31 30 33 32";
const R20XX = "41 43 31 30 33 33";
const unknown1 = "32 32 31 30 33 32";
const unknown2 = "";

// PORT: Python `bytes(int(x, 16) for x in s.split())`.
function data(s: string): Uint8Array {
  const parts = s.split(/\s+/).filter((x) => x.length > 0);
  return Uint8Array.from(parts.map((x) => parseInt(x, 16)));
}

describe("dwg_info", () => {
  it.each([
    [R12, "AC1009", "R12"],
    [R2000, "AC1015", "R2000"],
    [R2018, "AC1032", "R2018"],
    [R20XX, "AC1033", "unknown"],
  ])("detects version from %s", (s, ver, rel) => {
    const info = dwgInfo(data(s));
    expect(info.version).toBe(ver);
    expect(info.release).toBe(rel);
  });

  it.each([
    ["invalid", unknown1],
    ["empty", unknown2],
  ])("detects invalid input (%s)", (_id, s) => {
    const info = dwgInfo(data(s));
    expect(info.version).toBe("invalid");
    expect(info.release).toBe("invalid");
  });
});
