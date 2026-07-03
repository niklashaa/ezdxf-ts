// Port of upstream/tests/test_00_dxf_low_level_structs/test_055_recover_loader.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
//
// PORT — the low-level byte loaders take a `Uint8Array` (the `BytesIO`
// equivalent). Tag values yielded by `bytesLoader`/`syncedBytesLoader` are raw
// bytes (`Uint8Array`), like Python `bytes`; the assertions compare them as byte
// arrays.
import { describe, it, expect } from "vitest";
import {
  bytesLoader,
  detectEncoding,
  syncedBytesLoader,
  _detectDxfVersion,
  _searchInt,
  _searchFloat,
  byteTagCompiler,
} from "../../src/recover.js";
import { acad_release } from "../../src/lldxf/const.js";
import { AuditError } from "../../src/audit.js";
import type { DXFTag } from "../../src/lldxf/types.js";

/** PORT: `str.encode("latin1")` — one byte per code point. */
function latin1(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

/** Assert a tag equals `[code, value]`; byte values compared as arrays. */
function tagEquals(tag: DXFTag, code: number, value: unknown): void {
  expect(tag.code).toBe(code);
  const actual = tag.value;
  if (value instanceof Uint8Array) {
    expect(Array.from(actual as Uint8Array)).toEqual(Array.from(value));
  } else if (Array.isArray(value)) {
    expect(Array.from(actual as number[])).toEqual(value);
  } else {
    expect(actual).toEqual(value);
  }
}

const HEADER = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1027
  9
$ACADMAINTVER
 70
105
  9
$DWGCODEPAGE
  3
ANSI_1252
  9
TEST
  1
ÄÖÜ
`;

const MALFORMED_GROUP_CODES = latin1(`  0x
SECTION
  +2x
HEADER
  \t9\t
$ACADVER
  1.0
AC1027
`);

const LOADERS: Array<[string, (d: Uint8Array) => IterableIterator<DXFTag>]> = [
  ["bytesLoader", bytesLoader],
  ["syncedBytesLoader", syncedBytesLoader],
];

describe("TestBytesLoader", () => {
  const data = (): Uint8Array => latin1(HEADER);

  it.each(LOADERS)("test bytes loader: %s", (_name, loader) => {
    const result = [...loader(data())];
    expect(result.length).toBe(10);
    tagEquals(result[result.length - 1]!, 1, new Uint8Array([0xc4, 0xd6, 0xdc]));
  });

  it.each(LOADERS)("test encoding detector: %s", (_name, loader) => {
    expect(detectEncoding(loader(data()))).toBe("utf8");
  });

  it.each(LOADERS)("test windows line endings CR/LF: %s", (_name, loader) => {
    const tags = [...loader(latin1("0\r\n1\r\n0\r\n2\r\n"))];
    expect(tags.length).toBe(2);
    tagEquals(tags[0]!, 0, latin1("1"));
    tagEquals(tags[1]!, 0, latin1("2"));
  });

  it.each(LOADERS)("test Linux and MacOS X line endings LF: %s", () => {
    const tags = [...bytesLoader(latin1("0\n1\n0\n2\n"))];
    expect(tags.length).toBe(2);
    tagEquals(tags[0]!, 0, latin1("1"));
    tagEquals(tags[1]!, 0, latin1("2"));
  });

  it("test line endings only CR", () => {
    expect([...syncedBytesLoader(latin1("0\r1\r0\r2\r"))]).toEqual([]);
  });

  it.each(LOADERS)("test malformed group codes: %s", (_name, loader) => {
    const tags = [...loader(MALFORMED_GROUP_CODES)];
    tagEquals(tags[0]!, 0, latin1("SECTION"));
    tagEquals(tags[1]!, 2, latin1("HEADER"));
    tagEquals(tags[2]!, 9, latin1("$ACADVER"));
    tagEquals(tags[3]!, 1, latin1("AC1027"));
  });
});

const MALFORMED_VALUE_TAGS = latin1(`  70 # int value
  42xyz
40 # float value
  47.11xyz
10 # 3D vertex
 1.0x
20
 1.0y
30
 1.0z
11 # 2D vertex
 2.0x
21
 2.0y
 0
DUMMY
`);

describe("TestByteTagCompiler", () => {
  it("test malformed value tags", () => {
    const loader = bytesLoader(MALFORMED_VALUE_TAGS);
    const msg: Array<[number, string]> = [];
    const tags = [...byteTagCompiler(loader, undefined, msg)];
    tagEquals(tags[0]!, 70, 42);
    tagEquals(tags[1]!, 40, 47.11);
    tagEquals(tags[2]!, 10, [1, 1, 1]);
    tagEquals(tags[3]!, 11, [2, 2]);
    expect(msg.length).toBe(7);
  });

  it("test malformed integer tags", () => {
    const loader = bytesLoader(latin1("70\n123x\n"));
    const msg: Array<[number, string]> = [];
    const tags = [...byteTagCompiler(loader, undefined, msg)];
    tagEquals(tags[0]!, 70, 123);
    expect(msg[0]![0]).toBe(AuditError.INVALID_INTEGER_VALUE);
  });

  it("test underlines in numbers are handled", () => {
    const loader = bytesLoader(latin1("50\n123_000.9\n70\n456_000\n"));
    const msg: Array<[number, string]> = [];
    const tags = [...byteTagCompiler(loader, undefined, msg)];
    tagEquals(tags[0]!, 50, 123000.9);
    tagEquals(tags[1]!, 70, 456000);
    expect(msg.length).toBe(0);
  });

  it.each([
    "50\n1.000 e20\n",
    "50\n1.000 E20\n",
    "50\n1.000\te20\n",
    "50\n1.000\tE20\n",
  ])("test ignore whitespace in floats: %j", (b) => {
    const loader = bytesLoader(latin1(b));
    const msg: Array<[number, string]> = [];
    const tags = [...byteTagCompiler(loader, undefined, msg)];
    tagEquals(tags[0]!, 50, 1e20);
    expect(msg[0]![0]).toBe(AuditError.INVALID_FLOATING_POINT_VALUE);
  });
});

const OUT_OF_SYNC_TAGS = `
  0
SECTION
  2
HEADER

  9
$ACADVER
  1
AC1027
  9
$ACADMAINTVER
 70
105
  9
$DWGCODEPAGE

  3
ANSI_1252
  9
TEST
  1
test
`;

it("test out of sync tags", () => {
  const result = [...syncedBytesLoader(latin1(OUT_OF_SYNC_TAGS))];
  expect(result.length).toBe(10);
});

describe("TestDetectDXFVersion", () => {
  it("test missing dxf version is r12", () => {
    expect(_detectDxfVersion([])).toBe("AC1009");
  });

  it("test detect r12", () => {
    expect(
      _detectDxfVersion([
        [9, "$ACADVER"],
        [3, "AC1009"],
      ]),
    ).toBe("AC1009");
  });

  it.each(Object.keys(acad_release))(
    "test detect all supported versions: %s",
    (ver) => {
      expect(
        _detectDxfVersion([
          [9, "$ACADVER"],
          [3, ver],
        ]),
      ).toBe(ver);
    },
  );

  it("test detect any well formed version", () => {
    expect(
      _detectDxfVersion([
        [9, "$ACADVER"],
        [3, "AC9999"],
      ]),
    ).toBe("AC9999");
  });

  it.each<[unknown]>([
    ["AC10x9"],
    ["XC1009"],
    ["0000"],
    ["AC10240"],
    [0],
    [null],
  ])("test malformed version is r12: %j", (ver) => {
    expect(
      _detectDxfVersion([
        [9, "$ACADVER"],
        [3, ver],
      ]),
    ).toBe("AC1009");
  });

  it.each([" AC1015", "AC1015 ", "  AC1015  "])(
    "test strip whitespace from version string: %j",
    (ver) => {
      expect(
        _detectDxfVersion([
          [9, "$ACADVER"],
          [3, ver],
        ]),
      ).toBe("AC1015");
    },
  );
});

describe("TestSearchIntConverter", () => {
  it.each(["0", "00", "+0", "-0"])("test valid zero int: %j", (s) => {
    expect(_searchInt(s)).toBe(0);
  });

  it.each(["+1", "1", "01"])("test valid int: %j", (s) => {
    expect(_searchInt(s)).toBe(1);
  });

  it.each([" 1", "\t1", "\r1", " \r1"])(
    "test ignore whitespace in front of int: %j",
    (s) => {
      expect(_searchInt(s)).toBe(1);
    },
  );

  it.each(["1 ", "1\t", "1\r", "1 \r"])(
    "test ignore whitespace behind int: %j",
    (s) => {
      expect(_searchInt(s)).toBe(1);
    },
  );

  it.each(["1.", "1,", "1a", "1-", "1+", "1$", "1 1", "+1 x fd fgg", "\t\r+1_ "])(
    "test ignore invalid chars behind int: %j",
    (s) => {
      expect(_searchInt(s)).toBe(1);
    },
  );

  it.each<[Uint8Array]>([
    [latin1("1.")],
    [latin1("1,")],
    [latin1("1a")],
    [latin1("1-")],
    [latin1("\t\r+1_ ")],
  ])("test if works with bytes", (b) => {
    expect(_searchInt(b)).toBe(1);
  });
});

describe("TestSearchFloatConverter", () => {
  it.each(["0", "0.0", "+0.", "-0."])("test valid zero: %j", (s) => {
    // PORT: `float("-0.")` is `-0.0`; Python `== 0.0` is True, so compare with
    // `===` (which treats `-0 === 0` as true) rather than Object.is.
    expect(_searchFloat(s) === 0.0).toBe(true);
  });

  it.each(["1", "+1", "1.", "1.0", "1e0", "1.e0", "1.0e0", "1E0", "1e+0", "1e-0"])(
    "test valid positive floats: %j",
    (s) => {
      expect(_searchFloat(s)).toBe(1.0);
    },
  );

  it.each(["-1", "-1.", "-1.0", "-1e0", "-1.e0", "-1.0e0"])(
    "test valid negative floats: %j",
    (s) => {
      expect(_searchFloat(s)).toBe(-1.0);
    },
  );

  it("test negative exponent", () => {
    expect(_searchFloat("1e-1")).toBe(0.1);
    expect(_searchFloat("-1e-1")).toBe(-0.1);
  });

  it.each([" 1.0", "\t1.0", "\r1.0", " \r1.0"])(
    "test ignore whitespace in front of float: %j",
    (s) => {
      expect(_searchFloat(s)).toBe(1.0);
    },
  );

  it.each(["1.0 ", "1.\t", "1.\r", "1. \r", "1e0 \t"])(
    "test ignore whitespace behind float: %j",
    (s) => {
      expect(_searchFloat(s)).toBe(1.0);
    },
  );

  it.each([
    "1,",
    "1a",
    "1-",
    "1+",
    "1$",
    "1 1",
    "+1 x fd fgg",
    "\t\r+1_ ",
    "1.,",
    "1.a",
    "1.-",
    "1.+",
    "1.$",
    "1. 1",
    "+1. x fd fgg",
    "\t\r+1._ ",
    "1e0,",
    "1e0a",
    "1e0-",
    "1e0+",
    "1e0$",
    "1e0 1",
    "+1e0 x fd fgg",
    "\t\r+1e0_ ",
    "  1e+0xx",
    "  1e-0xx",
    "  1E+0xx",
    "  1E-0xx",
  ])("test ignore invalid chars behind float: %j", (s) => {
    expect(_searchFloat(s)).toBe(1.0);
  });

  it.each<[Uint8Array]>([
    [latin1("1,")],
    [latin1("1a")],
    [latin1("1-")],
    [latin1("1+")],
    [latin1("1$")],
    [latin1("1 1")],
    [latin1("+1 x fd fgg")],
    [latin1("\t\r+1_ ")],
  ])("test if works bytes", (b) => {
    expect(_searchFloat(b)).toBe(1.0);
  });
});
