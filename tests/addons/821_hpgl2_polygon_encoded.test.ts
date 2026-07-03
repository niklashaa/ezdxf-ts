// Port of upstream/tests/test_08_addons/test_821_hpgl2_polygon_encoded.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License

import { describe, it, expect } from "vitest";
import {
  peEncode,
  peDecode,
  fractionalBits,
} from "../../src/addons/hpgl2/tokenizer.js";
import { pyRound } from "../../src/python.js";

/** Concatenate byte arrays (mirrors Python `bytes + bytes`). */
function cat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

describe("TestPolylineEncoding", () => {
  it("test_8_bit", () => {
    const s = peEncode(10525);
    expect(s[0]).toBe(121);
    expect(s[1]).toBe(71);
    expect(s[2]).toBe(196);
  });

  it("test_7_bit", () => {
    const s = peEncode(10525, 0, 32);
    expect(s[0]).toBe(89);
    expect(s[1]).toBe(80);
    expect(s[2]).toBe(115);
  });
});

describe("TestPolylineDecoding", () => {
  it("test_8_bit", () => {
    const s = cat(peEncode(10525), peEncode(-10525));
    const [values, index] = peDecode(s);
    expect(values[0]).toBe(10525);
    expect(values[1]).toBe(-10525);
    expect(index).toBe(s.length);
  });

  it("test_7_bit", () => {
    const s = cat(peEncode(10525, 0, 32), peEncode(-10525, 0, 32));
    const [values, index] = peDecode(s, 0, 32);
    expect(values[0]).toBe(10525);
    expect(values[1]).toBe(-10525);
    expect(index).toBe(s.length);
  });

  it("test_8_bit_float", () => {
    const n = fractionalBits(3);
    const s = cat(peEncode(10.525, n), peEncode(-10.525, n));
    const [values, index] = peDecode(s, n);
    expect(pyRound(values[0]!, 3)).toBe(10.525);
    expect(pyRound(values[1]!, 3)).toBe(-10.525);
    expect(index).toBe(s.length);
  });
});
