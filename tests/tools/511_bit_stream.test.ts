// Port of upstream/tests/test_05_tools/test_511_bit_stream.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { BitStream, EndOfBufferError } from "../../src/tools/binarydata.js";

describe("BitStream", () => {
  it("read bit", () => {
    const bs = new BitStream(new Uint8Array([0xaa]));
    expect(bs.readBit()).toBe(1);
    expect(bs.readBit()).toBe(0);
    expect(bs.readBit()).toBe(1);
    expect(bs.readBit()).toBe(0);
    expect(bs.readBit()).toBe(1);
    expect(bs.readBit()).toBe(0);
    expect(bs.readBit()).toBe(1);
    expect(bs.readBit()).toBe(0);
    expect(() => bs.readBit()).toThrow(EndOfBufferError);
  });

  it("read bits", () => {
    const bs = new BitStream(new Uint8Array([0x0f, 0x0f]));
    expect(bs.readBits(4)).toBe(0);
    expect(bs.readBits(2)).toBe(3);
    expect(bs.readBits(3)).toBe(6);
    expect(bs.readBits(4)).toBe(1);
    expect(bs.readBits(3)).toBe(7);
  });

  it("read unsigned byte", () => {
    const bs = new BitStream(new Uint8Array([0x0f, 0x0f]));
    expect(bs.readBits(4)).toBe(0);
    expect(bs.readUnsignedByte()).toBe(0xf0);
  });

  it("read signed byte", () => {
    const bs = new BitStream(new Uint8Array([0x0f, 0xf0]));
    expect(bs.readBits(4)).toBe(0);
    expect(bs.readSignedByte()).toBe(-1);
  });

  it("read unsigned short", () => {
    // little endian!
    const bs = new BitStream(new Uint8Array([0x0c, 0xda, 0xb0]));
    expect(bs.readBits(4)).toBe(0);
    expect(bs.readUnsignedShort()).toBe(0xabcd);
    expect(bs.readBits(4)).toBe(0);
  });

  it("read aligned unsigned short", () => {
    // little endian!
    const bs = new BitStream(new Uint8Array([0x00, 0xcd, 0xab]));
    expect(bs.readUnsignedByte()).toBe(0);
    expect(bs.readUnsignedShort()).toBe(0xabcd);
  });

  it("read unsigned long", () => {
    // little endian!
    const bs = new BitStream(new Uint8Array([0x00, 0x0e, 0xfc, 0xda, 0xb0]));
    expect(bs.readBits(4)).toBe(0);
    expect(bs.readUnsignedLong()).toBe(0xabcdef00);
    expect(bs.readBits(4)).toBe(0);
  });

  it("read aligned unsigned long", () => {
    // little endian!
    const bs = new BitStream(new Uint8Array([0x00, 0xef, 0xcd, 0xab]));
    expect(bs.readUnsignedLong()).toBe(0xabcdef00);
  });

  it("read bitshort", () => {
    let bs = new BitStream(new Uint8Array([0xe0]));
    expect(bs.readBitShort()).toBe(256); // 11
    expect(bs.readBitShort()).toBe(0); // 10
    bs = new BitStream(new Uint8Array([0x00, 0xff, 0xff]));
    bs.readBits(6);
    expect(bs.readBitShort()).toBe(-1);
    expect(new BitStream(new Uint8Array([0x7f, 0x00])).readBitShort()).toBe(252);
  });

  it("read signed modular chars", () => {
    const bs = new BitStream(
      new Uint8Array([
        0b11101001, 0b10010111, 0b11100110, 0b00110101, 0b10000010, 0b00100100,
        0b10000101, 0b01001011,
      ]),
    );
    expect(bs.readSignedModularChars()).toBe(112823273);
    expect(bs.readSignedModularChars()).toBe(4610);
    expect(bs.readSignedModularChars()).toBe(-1413);
  });

  it("read unsigned modular chars", () => {
    const bs = new BitStream(
      new Uint8Array([
        0b11101001, 0b10010111, 0b11100110, 0b00110101, 0b10000010, 0b00100100,
        0b10000101, 0b01001011,
      ]),
    );
    expect(bs.readUnsignedModularChars()).toBe(112823273);
    expect(bs.readUnsignedModularChars()).toBe(4610);
    expect(bs.readUnsignedModularChars()).toBe(9605);
  });

  it("read modular shorts", () => {
    const bs = new BitStream(
      new Uint8Array([0b00110001, 0b11110100, 0b10001101, 0b00000000]),
    );
    expect(bs.readModularShorts()).toBe(4650033);
  });

  it("read object type", () => {
    expect(
      new BitStream(new Uint8Array([0b00000000, 0b01000000])).readObjectType(),
    ).toBe(1);
    expect(
      new BitStream(new Uint8Array([0b01000000, 0b01000000])).readObjectType(),
    ).toBe(1 + 0x1f0);
    expect(
      new BitStream(
        new Uint8Array([0b10000000, 0b01000000, 0b01000000]),
      ).readObjectType(),
    ).toBe(257);
    expect(
      new BitStream(
        new Uint8Array([0b11000000, 0b01000000, 0b01000000]),
      ).readObjectType(),
    ).toBe(257);
  });
});
