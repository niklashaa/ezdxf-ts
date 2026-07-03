// Ported from ezdxf/tests/test_05_tools/test_502_raw_color.py
//
// Covers the raw-color encode/decode round trip in src/colors.ts. Distinct from
// 501_colors (which covers int2rgb/aci2rgb/luminance): these exercise the packed
// 32-bit raw color representation used by DXF group code 420-style values.
import { it, expect } from "vitest";
import {
  decodeRawColor,
  encodeRawColor,
  RGB,
  COLOR_TYPE_BY_BLOCK,
  COLOR_TYPE_BY_LAYER,
  COLOR_TYPE_ACI,
  COLOR_TYPE_RGB,
} from "../../src/colors";
import { BYBLOCK, BYLAYER } from "../../src/lldxf/const";

it("decode by block", () => {
  expect(decodeRawColor(-1056964608)).toEqual([COLOR_TYPE_BY_BLOCK, BYBLOCK]);
});

it("encode by block", () => {
  expect(encodeRawColor(BYBLOCK)).toBe(-1056964608);
});

it("decode by layer", () => {
  expect(decodeRawColor(-1073741824)).toEqual([COLOR_TYPE_BY_LAYER, BYLAYER]);
});

it("encode by layer", () => {
  expect(encodeRawColor(BYLAYER)).toBe(-1073741824);
});

it("decode aci", () => {
  expect(decodeRawColor(-1023410164)).toEqual([COLOR_TYPE_ACI, 12]);
});

it("encode aci", () => {
  expect(encodeRawColor(12)).toBe(-1023410164);
});

it("decode rgb", () => {
  // PORT: RGB is a class here, not a tuple; compare against an RGB instance.
  expect(decodeRawColor(-1039526882)).toEqual([COLOR_TYPE_RGB, new RGB(10, 20, 30)]);
});

it("encode rgb", () => {
  // PORT: encodeRawColor takes an RGB here, not a bare tuple.
  expect(encodeRawColor(new RGB(10, 20, 30))).toBe(-1039526882);
});
