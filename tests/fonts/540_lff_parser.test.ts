// Port of upstream/tests/test_05_tools/test_540_lff_parser.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License

import { describe, it, expect } from "vitest";
import * as lff from "../../src/fonts/lff.js";
import { expectApprox } from "../helpers.js";

const font = (): lff.LCFont => lff.loads(EXAMPLE);

describe("lff parser", () => {
  it("load font", () => {
    const f = font();
    expect(f.name).toBe("FontName");
    expect(f.letterSpacing).toBe(3.0);
    expect(f.wordSpacing).toBe(6.75);
    expect(f.length).toBe(5);
  });

  it("glyph A", () => {
    const glyph = font().get("A".charCodeAt(0))!;
    expect(glyph.code).toBe(65);
    expect(glyph.polylines.length).toBe(2);

    const [p0, p1] = glyph.polylines;
    expect(p0!.length).toBe(2);
    expect(p1!.length).toBe(3);

    expectApprox(p0![0]![0]!, 0.8333);
    expectApprox(p1![1]![1]!, 9);
  });

  it("glyph dollar", () => {
    const glyph = font().get("$".charCodeAt(0))!;
    expect(glyph.code).toBe(36);
    expect(glyph.polylines.length).toBe(2);
    expect(glyph.polylines[1]![1]!.length).toBe(3);
    const bulge = glyph.polylines[1]![1]![2]!;
    expectApprox(bulge, 0.0935);
  });

  it("composite glyph", () => {
    const glyph = font().get(194)!;
    expect(glyph.code).toBe(194);
    expect(glyph.polylines.length).toBe(3);

    const [p0, p1, p2] = glyph.polylines;
    expect(p0!.length).toBe(2);
    expect(p1!.length).toBe(3);
    expect(p2!.length).toBe(3);

    expectApprox(p0![0]![0]!, 0.8333);
    expectApprox(p1![1]![1]!, 9);
    expectApprox(p2![0]![1]!, 11.5);
  });

  it("render glyphs", () => {
    const p = font().get(112)!.toPath();
    expect(p.hasCurves).toBe(true);
    expect(p.start.isclose([0, -3])).toBe(true);
    expect(p.end.isclose([0, 0])).toBe(true);
  });

  it("scan_int_ex", () => {
    expect(lff.scanIntEx("")).toBe(0);
    expect(lff.scanIntEx("[")).toBe(0);
    expect(lff.scanIntEx("[]")).toBe(0);
    expect(lff.scanIntEx("[a]")).toBe(10);
    expect(lff.scanIntEx("[a")).toBe(10);
    expect(lff.scanIntEx("[0000]")).toBe(0);
    expect(lff.scanIntEx("[000a]")).toBe(10);
    expect(lff.scanIntEx("[000A]")).toBe(10);
    expect(lff.scanIntEx("[000A")).toBe(10);
    expect(lff.scanIntEx("[#000A]")).toBe(10);
    expect(lff.scanIntEx("[#000A X")).toBe(10);
    expect(lff.scanIntEx("[# 0 0 0 A] X")).toBe(10);
    expect(lff.scanIntEx("[# 0. 0 0 A X")).toBe(10);
    expect(lff.scanIntEx("[# 0. 0 0 A a")).not.toBe(10);
  });
});

const EXAMPLE = `# Just a comment
# Name:              FontName
# LetterSpacing:     3
# WordSpacing:       6.75

[0024] $
2,0;2,9
0,1.5;2.39,1,A0.0935;3.235,3.81,A0.8;0.7685,5.19;1.6125,8,A-0.8;4,7.5,A-0.09

[0041] A
0.8333,2.5;5.1666,2.5
0,0;3,9;6,0

[0070] p
0,-3;0,6;2.5,6;4,4.5,A-0.4142;4,1.5;2.5,0,A-0.4142;0,0

[0078] x
0,0;4,6
0,6;4,0

[00c2] Â
C0041
1.5,11.5;3,13;4.5,11.5

`;
