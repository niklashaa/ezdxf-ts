// Port of upstream/tests/test_00_dxf_low_level_structs/test_056_special_string_decoding.py
// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
//
// PORT: upstream imports `ezdxf.has_dxf_unicode` / `ezdxf.decode_dxf_unicode`
// from the package top level, which are plain re-exports of the same-named
// functions in `ezdxf.lldxf.encoding`. Since the ezdxf package namespace is not
// ported (phase 4), these are imported directly from the encoding module — the
// exercised functions are identical, so every test below runs for real.
import { describe, it, expect } from "vitest";
import {
  hasDxfUnicode,
  decodeDxfUnicode,
  decodeMifToUnicode,
  hasMifEncoding,
} from "../../src/lldxf/encoding.js";

describe("unicode encoding", () => {
  it("has dxf unicode encoding", () => {
    expect(hasDxfUnicode("\\U+039B")).toBe(true);
    expect(hasDxfUnicode("\\\\U+039B")).toBe(true);
  });

  it("has dxf unicode encoding lower case", () => {
    expect(hasDxfUnicode("\\U+039b")).toBe(true);
    expect(hasDxfUnicode("\\\\U+039b")).toBe(true);
  });

  it("has not dxf unicode encoding", () => {
    expect(hasDxfUnicode("\\U+039")).toBe(false);
    expect(hasDxfUnicode("\\U+")).toBe(false);
    expect(hasDxfUnicode("ABC")).toBe(false);
    expect(hasDxfUnicode("")).toBe(false);
  });

  it("decode empty string", () => {
    expect(decodeDxfUnicode("")).toBe("");
  });

  it("decode regular escape sequences", () => {
    expect(decodeDxfUnicode("\n\r\t")).toBe("\n\r\t");
  });

  it("decode regular string without encoding", () => {
    expect(decodeDxfUnicode("abc")).toBe("abc");
  });

  it("successive chars", () => {
    const result = decodeDxfUnicode(
      "abc\\U+039B\\U+0391\\U+0393\\U+0395\\U+03A1xyz",
    );
    expect(result).toBe("abcΛΑΓΕΡxyz");
  });

  it("successive chars lowercase", () => {
    const result = decodeDxfUnicode(
      "abc\\U+039b\\U+0391\\U+0393\\U+0395\\U+03a1xyz",
    );
    expect(result).toBe("abcΛΑΓΕΡxyz");
  });

  it("extra backslash", () => {
    const result = decodeDxfUnicode(
      "abc\\U+039B\\\\U+0391\\\\U+0393\\\\U+0395\\\\U+03A1xyz",
    );
    expect(result).toBe("abcΛ\\Α\\Γ\\Ε\\Ρxyz");
  });

  it("extra digits", () => {
    const result = decodeDxfUnicode(
      "abc\\U+039B0\\U+03911\\U+03932\\U+03953\\U+03A1xyz",
    );
    expect(result).toBe("abcΛ0Α1Γ2Ε3Ρxyz");
  });
});

describe("MIF encoding", () => {
  it("has mif encoding", () => {
    expect(hasMifEncoding("\\M+5D7DF\\M+5CFDF\\M+5BCDC")).toBe(true);
  });

  it("has mif encoding lower case", () => {
    expect(hasMifEncoding("\\M+5d7df\\M+5cfdf\\M+5bccd")).toBe(true);
  });

  it("has not mif encoding", () => {
    expect(hasMifEncoding("M+5BCDC")).toBe(false);
    expect(hasMifEncoding("\\M+5BCD")).toBe(false); // 5 hex digits expected
  });

  it("decode mif encoding", () => {
    expect(decodeMifToUnicode("abc")).toBe("abc");
    expect(decodeMifToUnicode("\\M+5D7DF\\M+5CFDF\\M+5BCDC")).toBe("走线架");
    expect(decodeMifToUnicode("*\\M+5D7DF*")).toBe("*走*");
    expect(decodeMifToUnicode("\\M+5D7DF\\M+5CFDFM+5BCDC")).toBe(
      "走线M+5BCDC",
    );
  });

  it("decode mif encoding lower case", () => {
    expect(decodeMifToUnicode("abc")).toBe("abc");
    expect(decodeMifToUnicode("\\M+5d7df\\M+5cfdf\\M+5bcDC")).toBe("走线架");
    expect(decodeMifToUnicode("*\\M+5D7df*")).toBe("*走*");
    expect(decodeMifToUnicode("\\M+5D7DF\\M+5cFDfM+5BCdC")).toBe(
      "走线M+5BCdC",
    );
  });

  it("decode empty string", () => {
    expect(decodeMifToUnicode("")).toBe("");
  });

  it("decode regular escape sequences", () => {
    expect(decodeMifToUnicode("\n\r\t")).toBe("\n\r\t");
  });

  it("decode regular string without mif encoding", () => {
    expect(decodeMifToUnicode("abc")).toBe("abc");
  });
});
