// Port of upstream/tests/test_00_dxf_low_level_structs/test_010_binary_data.py
// Copyright (c) 2014-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  hexStringsToBytes,
  bytesToHexstr,
} from "../../src/tools/binarydata.js";

describe("binary data", () => {
  it("hexstr to bytes", () => {
    // Port of `unhexlify("FFFF") == b"\xff\xff"`; hexStringsToBytes wraps it.
    expect(Array.from(hexStringsToBytes(["FFFF"]))).toEqual([0xff, 0xff]);
  });

  it("hexstr data to bytes 1", () => {
    expect(Array.from(hexStringsToBytes(["FFFF"]))).toEqual([0xff, 0xff]);
  });

  it("hexstr data to bytes 2", () => {
    expect(Array.from(hexStringsToBytes(["F0F0", "1A1C"]))).toEqual([
      0xf0, 0xf0, 0x1a, 0x1c,
    ]);
  });

  it("bytes to hexstr", () => {
    expect(bytesToHexstr(new Uint8Array([0xff, 0xff]))).toBe("FFFF");
  });
});
