// Port of upstream/tests/test_05_tools/test_510_byte_stream.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { ByteStream } from "../../src/tools/binarydata.js";

/** Latin-1 byte string literal → Uint8Array (mirrors Python `b"..."`). */
function b(...bytes: number[]): Uint8Array {
  return new Uint8Array(bytes);
}

const A = 0x41,
  B = 0x42,
  C = 0x43,
  D = 0x44;

describe("ByteStream", () => {
  it("init", () => {
    const bs = new ByteStream(b(A, B, C, D, A, B, C, 0x00));
    expect(bs.index).toBe(0);
    expect(bs.buffer.length).toBe(8);
  });

  it("read padded string", () => {
    const bs = new ByteStream(b(A, B, C, D, A, B, C, 0x00));
    const s = bs.readPaddedString();
    expect(s).toBe("ABCDABC");
    expect(bs.index).toBe(8);
    expect(bs.hasData).toBe(false);
  });

  it("read padded string with alignment", () => {
    const bs = new ByteStream(b(A, B, C, D, 0x00));
    const s = bs.readPaddedString();
    expect(s).toBe("ABCD");
    expect(bs.index).toBe(8);
    expect(bs.hasData).toBe(false);
  });

  it("read padded unicode string", () => {
    const bs = new ByteStream(
      b(A, 0, B, 0, C, 0, D, 0, 0, 0),
    );
    const s = bs.readPaddedUnicodeString();
    expect(s).toBe("ABCD");
    expect(bs.index).toBe(12);
    expect(bs.hasData).toBe(false);
  });

  it("read doubles", () => {
    // struct.pack("3d", 1.0, 2.0, 3.0)
    const data = new Uint8Array(24);
    const view = new DataView(data.buffer);
    view.setFloat64(0, 1.0, true);
    view.setFloat64(8, 2.0, true);
    view.setFloat64(16, 3.0, true);
    const bs = new ByteStream(data);
    const x = bs.readStruct("d")[0];
    const y = bs.readStruct("d")[0];
    const z = bs.readStruct("d")[0];
    expect([x, y, z]).toEqual([1.0, 2.0, 3.0]);
    expect(bs.index).toBe(24);
    expect(bs.hasData).toBe(false);
  });
});
