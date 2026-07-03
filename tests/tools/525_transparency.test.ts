// Ported from ezdxf/tests/test_05_tools/test_525_transparency.py
//
// Covers transparency2float/float2transparency in src/colors.ts.
// DXF transparency value 0x020000TT: 0x00 = fully transparent, 0xff = opaque.
import { describe, it, expect } from "vitest";
import { transparency2float, float2transparency } from "../../src/colors";
import { pyRound } from "../../src/python";

describe("transparency to float", () => {
  it.each([
    [0x02000000, 1.0],
    [0x0200007f, 0.5],
    [0x020000ff, 0.0],
    [0, 1.0],
    [127, 0.5],
    [255, 0.0],
  ])("transparency2float(0x%s) == %f", (tInt, tFloat) => {
    expect(pyRound(transparency2float(tInt), 2)).toBe(tFloat);
  });
});

describe("float to transparency", () => {
  it.each([
    [0x02000000, 1.0],
    [0x0200007f, 0.5],
    [0x020000ff, 0.0],
  ])("float2transparency(%f) == 0x%s", (tInt, tFloat) => {
    expect(float2transparency(tFloat)).toBe(tInt);
  });
});
