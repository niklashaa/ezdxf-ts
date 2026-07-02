// Ported from ezdxf/tests/test_05_tools/test_501_truecolor.py
//
// Covers the root module ezdxf.colors (src/colors.ts). RGB/RGBA are classes
// here rather than NamedTuples, so upstream tuple `==` comparisons become
// spread-to-array `toEqual` comparisons.
import { describe, it, expect } from "vitest";
import { int2rgb, rgb2int, aci2rgb, luminance, RGB, RGBA } from "../../src/colors";

it("int2rgb splits an RGB integer into channels", () => {
  const { r, g, b } = int2rgb(0xa0b0c0);
  expect(r).toBe(0xa0);
  expect(g).toBe(0xb0);
  expect(b).toBe(0xc0);
});

it("rgb2int combines an (r, g, b) tuple", () => {
  expect(rgb2int([0xa0, 0xb0, 0xc0])).toBe(0xa0b0c0);
});

it("aci2rgb converts ACI to (r, g, b)", () => {
  expect([...aci2rgb(1)]).toEqual([255, 0, 0]);
  expect([...aci2rgb(7)]).toEqual([255, 255, 255]);
});

it("aci2rgb(0) raises", () => {
  expect(() => aci2rgb(0)).toThrow(RangeError);
});

it("aci2rgb(256) raises", () => {
  expect(() => aci2rgb(256)).toThrow(RangeError);
});

it("luminance orders colors from dark to light", () => {
  const black = luminance([0, 0, 0]);
  const blue = luminance([0, 0, 255]);
  const red = luminance([255, 0, 0]);
  const green = luminance([0, 255, 0]);
  const yellow = luminance([255, 255, 0]);
  const cyan = luminance([0, 255, 255]);
  const magenta = luminance([255, 0, 255]);
  const white = luminance([255, 255, 255]);

  expect(black).toBe(0.0);
  expect(white).toBe(1.0);
  expect(
    black < blue &&
      blue < red &&
      red < magenta &&
      magenta < green &&
      green < cyan &&
      cyan < yellow &&
      yellow < white,
  ).toBe(true);
});

describe("TestRGB", () => {
  it("from_hex", () => {
    expect([...RGB.fromHex("#aabbcc")]).toEqual([0xaa, 0xbb, 0xcc]);
  });

  it("from_hex with alpha", () => {
    expect([...RGB.fromHex("#aabbccdd")]).toEqual([0xaa, 0xbb, 0xcc]);
  });

  it("from_floats", () => {
    expect([...RGB.fromFloats([1, 0.5, 0])]).toEqual([255, 128, 0]);
  });

  it("to_floats", () => {
    expect(new RGB(255, 128, 0).toFloats()).toEqual([1.0, 0.5019607843137255, 0.0]);
  });

  it("to_hex", () => {
    expect(RGB.fromHex("#aabbcc").toHex()).toBe("#aabbcc");
  });

  it("luminance", () => {
    const rgb = RGB.fromHex("#aabbcc");
    expect(rgb.luminance).toBe(luminance(rgb));
  });
});

describe("TestRGBA", () => {
  it("from_hex", () => {
    expect([...RGBA.fromHex("#aabbccdd")]).toEqual([0xaa, 0xbb, 0xcc, 0xdd]);
  });

  it("to_hex", () => {
    expect(RGBA.fromHex("#aabbccdd").toHex()).toBe("#aabbccdd");
  });

  it("from_floats", () => {
    expect([...RGBA.fromFloats([1, 0.5, 0, 0])]).toEqual([255, 128, 0, 0]);
    expect([...RGBA.fromFloats([1, 0.5, 0, 1])]).toEqual([255, 128, 0, 255]);
  });

  it("to_floats", () => {
    expect(new RGBA(255, 128, 0, 255).toFloats()).toEqual([
      1.0, 0.5019607843137255, 0.0, 1.0,
    ]);
  });

  it("luminance", () => {
    const rgba = RGBA.fromHex("#aabbcc");
    expect(rgba.luminance).toBe(luminance(rgba));
  });

  it("default alpha channel is opaque", () => {
    expect([...new RGBA(0xaa, 0xbb, 0xcc)]).toEqual([0xaa, 0xbb, 0xcc, 0xff]);
    expect([...RGBA.fromHex("#aabbcc")]).toEqual([0xaa, 0xbb, 0xcc, 0xff]);
    expect([...RGBA.fromFloats([1, 0.5, 0])]).toEqual([255, 128, 0, 255]);
  });
});
