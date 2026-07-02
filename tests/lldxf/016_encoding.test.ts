// Copyright (C) 2016-2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { encode } from "../../src/lldxf/encoding.js";

// PORT: upstream registers the DXF unicode encoder as a codec error-handler
//   codecs.register_error("dxfreplace", dxf_backslash_replace)
// CPython invokes it via str.encode(..., errors="dxfreplace"). JS has no codec
// registry; `encode()` applies the same replacement logic inline, so this
// registration step is dropped.

/** Byte array from a latin1/ASCII string (matches Python b"..." with \xNN). */
function latin1Bytes(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  return out;
}

/**
 * PORT: Python's `bytes.decode("utf8", errors="surrogateescape")`. Valid UTF-8
 * sequences decode to their code points; every other byte >= 0x80 becomes the
 * surrogate escape U+DC00+byte (U+DC80..U+DCFF). This is the inverse of the
 * surrogate-escape branch in `encode()`, so decode->encode round-trips bytes.
 */
function decodeUtf8SurrogateEscape(data: Uint8Array): string {
  let result = "";
  let i = 0;
  const n = data.length;
  while (i < n) {
    const b0 = data[i]!;
    if (b0 < 0x80) {
      result += String.fromCharCode(b0);
      i += 1;
    } else if (b0 >= 0xc2 && b0 <= 0xdf) {
      const b1 = data[i + 1];
      if (b1 !== undefined && b1 >= 0x80 && b1 <= 0xbf) {
        result += String.fromCodePoint(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        i += 2;
      } else {
        result += String.fromCharCode(0xdc00 + b0);
        i += 1;
      }
    } else if (b0 >= 0xe0 && b0 <= 0xef) {
      const b1 = data[i + 1];
      const b2 = data[i + 2];
      const lo = b0 === 0xe0 ? 0xa0 : 0x80;
      const hi = b0 === 0xed ? 0x9f : 0xbf;
      if (
        b1 !== undefined &&
        b1 >= lo &&
        b1 <= hi &&
        b2 !== undefined &&
        b2 >= 0x80 &&
        b2 <= 0xbf
      ) {
        result += String.fromCodePoint(
          ((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f),
        );
        i += 3;
      } else {
        result += String.fromCharCode(0xdc00 + b0);
        i += 1;
      }
    } else if (b0 >= 0xf0 && b0 <= 0xf4) {
      const b1 = data[i + 1];
      const b2 = data[i + 2];
      const b3 = data[i + 3];
      const lo = b0 === 0xf0 ? 0x90 : 0x80;
      const hi = b0 === 0xf4 ? 0x8f : 0xbf;
      if (
        b1 !== undefined &&
        b1 >= lo &&
        b1 <= hi &&
        b2 !== undefined &&
        b2 >= 0x80 &&
        b2 <= 0xbf &&
        b3 !== undefined &&
        b3 >= 0x80 &&
        b3 <= 0xbf
      ) {
        result += String.fromCodePoint(
          ((b0 & 0x07) << 18) |
            ((b1 & 0x3f) << 12) |
            ((b2 & 0x3f) << 6) |
            (b3 & 0x3f),
        );
        i += 4;
      } else {
        result += String.fromCharCode(0xdc00 + b0);
        i += 1;
      }
    } else {
      // invalid lead byte (0x80..0xC1, 0xF5..0xFF): escape it (always >= 0x80)
      result += String.fromCharCode(0xdc00 + b0);
      i += 1;
    }
  }
  return result;
}

describe("encoding", () => {
  it("ascii encoding", () => {
    expect([...encode("123改", "ascii")]).toEqual(latin1Bytes("123\\U+6539"));
  });

  it.each([
    ["300\n\udcb7\udc9e\udcff\n", "300\n\xb7\x9e\xff\n"],
    ["123改", "123\\U+6539"],
  ])(
    "surrogate escape support in dxf replace encoder (%j)",
    (s, e) => {
      expect([...encode(s, "ascii")]).toEqual(latin1Bytes(e));
    },
  );

  it.each([0, 1, 2])(
    "XRECORD handling of dxf replace encoder (XRECORD_%i.bin)",
    (n) => {
      const url = new URL(
        `../../upstream/tests/test_00_dxf_low_level_structs/XRECORD_${n}.bin`,
        import.meta.url,
      );
      const data = new Uint8Array(readFileSync(url));
      const s = decodeUtf8SurrogateEscape(data);
      const result = encode(s, "utf8");
      expect([...result]).toEqual([...data]);
    },
  );
});
