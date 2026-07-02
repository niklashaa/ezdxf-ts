// Port of upstream/tests/test_00_dxf_low_level_structs/test_003_dxf_binary_tag.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFBinaryTag } from "../../src/lldxf/types.js";
import { binaryDataToDxfTags } from "../../src/lldxf/tags.js";

describe("DXFBinaryTag", () => {
  it("init", () => {
    let tag = DXFBinaryTag.fromString(310, "FFFF");
    expect(tag.isEqual([310, new Uint8Array([0xff, 0xff])])).toBe(true);

    tag = new DXFBinaryTag(310, new Uint8Array([0xff, 0xff]));
    expect(tag.isEqual([310, new Uint8Array([0xff, 0xff])])).toBe(true);

    const tag2 = DXFBinaryTag.fromString(310, "FFFF");
    expect(tag2.isEqual([310, new Uint8Array([0xff, 0xff])])).toBe(true);
  });

  it("index able", () => {
    const tag = DXFBinaryTag.fromString(310, "FFFF");
    expect(tag.at(0)).toBe(310);
    expect(tag.at(1)).toEqual(new Uint8Array([0xff, 0xff]));
  });

  it("dxf str", () => {
    expect(DXFBinaryTag.fromString(310, "FFFF").tostring()).toBe("FFFF");
    expect(DXFBinaryTag.fromString(310, "FFFF").dxfstr()).toBe("310\nFFFF\n");
  });

  it("long string", () => {
    const tag = DXFBinaryTag.fromString(
      310,
      "414349532042696E61727946696C652855000000000000020000000C00000007104175746F6465736B204175746F434144071841534D203231392E302E302E3536303020556E6B6E6F776E071853756E204D61792020342031353A34373A3233203230313406000000000000F03F068DEDB5A0F7C6B03E06BBBDD7D9DF7CDB",
    );
    expect(tag.value.length).toBe(127);
    const clone = tag.clone() as DXFBinaryTag;
    expect(tag.value).toEqual(clone.value);
  });

  it("hexstr to bytes", () => {
    let s = "";
    for (let byte = 0; byte < 256; byte++) {
      s += byte.toString(16).padStart(2, "0").toUpperCase();
    }
    expect(s.length).toBe(512);
    const tag = new DXFBinaryTag(310, hexToBytes(s));
    expect(tag.value.length).toBe(256);
    for (let y = 0; y < 256; y++) {
      expect(tag.value[y]).toBe(y);
    }
    expect(tag.tostring()).toBe(s);
  });
});

// Local helper mirroring binascii.unhexlify for the test above.
function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

const ASCII = new TextEncoder();

describe("TestBinaryDataToDXFTags", () => {
  it("for preceding length tag", () => {
    const tags = binaryDataToDxfTags(ASCII.encode("0123456789"));
    expect(tags[0]!.isEqual([160, 10])).toBe(true);
  });

  it("if data tag values are bytes", () => {
    const tags = binaryDataToDxfTags(ASCII.encode("0123456789"));
    expect(tags[1]!.value).toBeInstanceOf(Uint8Array);
  });

  it("if empty data creates a length tag", () => {
    const tags = binaryDataToDxfTags(ASCII.encode(""));
    expect(tags[0]!.isEqual([160, 0])).toBe(true);
  });

  it("if tag value size is limited to chunk size", () => {
    const data = ASCII.encode("0123456789".repeat(10));
    const tags = binaryDataToDxfTags(data, 160, 310, 10);
    expect(tags.length).toBe(11);
    expect(tags[0]!.isEqual([160, 100])).toBe(true);
    expect(tags.slice(1).every((t) => (t.value as Uint8Array).length === 10)).toBe(
      true,
    );
  });

  it("if merged tag values matches source data", () => {
    const data = ASCII.encode("0123456789".repeat(10));
    const tags = binaryDataToDxfTags(data, 160, 310, 10);
    const parts = tags.slice(1).map((t) => t.value as Uint8Array);
    const total = parts.reduce((n, p) => n + p.length, 0);
    const content = new Uint8Array(total);
    let offset = 0;
    for (const p of parts) {
      content.set(p, offset);
      offset += p.length;
    }
    expect(content).toEqual(data);
  });
});
