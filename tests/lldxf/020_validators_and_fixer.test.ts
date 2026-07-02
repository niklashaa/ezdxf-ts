// Port of upstream/tests/test_00_dxf_low_level_structs/test_020_validators_and_fixer.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  isInIntegerRange,
  isValidAciColor,
  isValidLayerName,
  isValidLineweight,
  isNotNullVector,
  isPositive,
  fixLineweight,
  isIntegerBool,
  isValidOneLineText,
  fixOneLineText,
  isNotZero,
  isNotNegative,
  isOneOf,
  isInFloatRange,
  fitIntoFloatRange,
  fixIntegerBool,
  fitIntoIntegerRange,
  isValidBitmask,
  fixBitmask,
  isGreaterOrEqualZero,
  isHandle,
  isTransparency,
  isValidRgb,
} from "../../src/lldxf/validator.js";
// PORT: upstream also imports `is_valid_layer_color_index` and `fix_layer_color`
// from `ezdxf.entities.layer`, which is not yet ported — the two tests that use
// them are skipped below.

it("invalid layer name", () => {
  expect(isValidLayerName("Layer Layer")).toBe(true);
  expect(isValidLayerName("Layer/")).toBe(false);
  expect(isValidLayerName("Layer=")).toBe(false);
  expect(isValidLayerName("Layer;")).toBe(false);
  expect(isValidLayerName("Layer:")).toBe(false);
  expect(isValidLayerName("Layer<")).toBe(false);
  expect(isValidLayerName("Layer>")).toBe(false);
  expect(isValidLayerName("Layer`")).toBe(false);
  expect(isValidLayerName("\\Layer`")).toBe(false);
  expect(isValidLayerName('"Layer"')).toBe(false);
});

it("the asterisk in layer names", () => {
  // The `*` as first letter is used by AutoCAD for internal layer names, which
  // do not show up in the layers panel. Only the first letter can be an
  // asterisk.
  expect(isValidLayerName("*Layer")).toBe(true);
  expect(isValidLayerName("*")).toBe(false);
  expect(isValidLayerName("L*ayer")).toBe(false);
  expect(isValidLayerName("Layer*")).toBe(false);
});

it("allow dxf unicode encoding in layer names", () => {
  expect(isValidLayerName("tschüss mit \\U+00FC")).toBe(true);
});

it("allow dxf mplus encoding in layer names", () => {
  // I don't know the real name of this encoding, so I call it "mplus" encoding
  expect(isValidLayerName("\\M+5D7DF\\M+5CFDF\\M+5BCDC")).toBe(true);
});

it("strange but valid layer name", () => {
  expect(isValidLayerName("Layer|Layer")).toBe(true);
});

it("is adsk special layer", () => {
  expect(isValidLayerName("*adsk_xyz")).toBe(true);
  expect(isValidLayerName("*ADSK_xyz")).toBe(true);
  expect(isValidLayerName("ADSK_xyz*")).toBe(false);
});

it("is valid lineweight", () => {
  expect(isValidLineweight(0)).toBe(true);
  expect(isValidLineweight(50)).toBe(true);
  expect(isValidLineweight(211)).toBe(true);
  expect(isValidLineweight(-4)).toBe(false); // is too small
  expect(isValidLineweight(212)).toBe(false); // is too big
  expect(isValidLineweight(10)).toBe(false);
});

it("lineweight fixer", () => {
  expect(fixLineweight(-4)).toBe(-1); // too small, fix as BYLAYER
  expect(fixLineweight(212)).toBe(211); // too big, fix as biggest lineweight
  expect(fixLineweight(10)).toBe(13); // invalid, fix as next valid lineweight
});

it("is valid aci color", () => {
  expect(isValidAciColor(-1)).toBe(false);
  expect(isValidAciColor(0)).toBe(true);
  expect(isValidAciColor(257)).toBe(true);
  expect(isValidAciColor(258)).toBe(false);
});

it("is in integer range", () => {
  const validator = isInIntegerRange(1, 10);
  expect(validator(0)).toBe(false);
  expect(validator(1)).toBe(true);
  expect(validator(9)).toBe(true);
  expect(validator(10)).toBe(false); // exclude end value
});

it("fit into integer range", () => {
  const fixer = fitIntoIntegerRange(0, 6);
  expect(fixer(-1)).toBe(0);
  expect(fixer(0)).toBe(0);
  expect(fixer(5)).toBe(5);
  expect(fixer(6)).toBe(5); // exclude end value
});

it("is in float range", () => {
  const validator = isInFloatRange(1, 10);
  expect(validator(0)).toBe(false);
  expect(validator(1)).toBe(true);
  expect(validator(9)).toBe(true);
  expect(validator(10)).toBe(true); // include end value
});

it("fit into float range", () => {
  const fixer = fitIntoFloatRange(0.25, 4.0);
  expect(fixer(0.24)).toBe(0.25);
  expect(fixer(0.25)).toBe(0.25);
  expect(fixer(0.5)).toBe(0.5);
  expect(fixer(4.0)).toBe(4.0); // include end value
  expect(fixer(4.01)).toBe(4.0);
});

it("is not null vector", () => {
  expect(isNotNullVector([0, 0, 1])).toBe(true);
  expect(isNotNullVector([0, 1, 0])).toBe(true);
  expect(isNotNullVector([1, 0, 0])).toBe(true);
  expect(isNotNullVector([0, 0, 0])).toBe(false);
});

it("is positive value", () => {
  expect(isPositive(1)).toBe(true);
  expect(isPositive(0.5)).toBe(true);
  expect(isPositive(0)).toBe(false);
  expect(isPositive(0.0)).toBe(false);
  expect(isPositive(-1)).toBe(false);
});

it("is integer bool", () => {
  expect(isIntegerBool(0)).toBe(true);
  expect(isIntegerBool(1)).toBe(true);
  expect(isIntegerBool(2)).toBe(false);
  expect(isIntegerBool(-1)).toBe(false);
});

it("fix integer bool", () => {
  expect(fixIntegerBool(0)).toBe(0);
  expect(fixIntegerBool(1)).toBe(1);
  expect(fixIntegerBool(null)).toBe(0);
  expect(fixIntegerBool("")).toBe(0);
  expect(fixIntegerBool("A")).toBe(1);
  expect(fixIntegerBool(2)).toBe(1);
  expect(fixIntegerBool(-1)).toBe(1);
});

const INVALID_ONE_LINE_TEXTS = [
  "test\ntext\r",
  "test\r\ntext",
  "testtext^",
  "test\ntext^",
  "test\ntext^\r",
];

it.each(INVALID_ONE_LINE_TEXTS)("is valid one line text: %j", (invalidText) => {
  expect(isValidOneLineText(invalidText)).toBe(false);
});

it.each(INVALID_ONE_LINE_TEXTS)(
  "fix invalid one line text: %j",
  (invalidText) => {
    expect(fixOneLineText(invalidText)).toBe("testtext");
  },
);

it("is not negative", () => {
  expect(isNotNegative(-1)).toBe(false);
  expect(isNotNegative(-1e-9)).toBe(false);
  expect(isNotNegative(0)).toBe(true);
  expect(isNotNegative(1e-9)).toBe(true);
  expect(isNotNegative(1)).toBe(true);
});

it("is not zero", () => {
  expect(isNotZero(-1)).toBe(true);
  expect(isNotZero(-1e-9)).toBe(true);
  expect(isNotZero(1e-9)).toBe(true);
  expect(isNotZero(1)).toBe(true);
  expect(isNotZero(0)).toBe(false);
  expect(isNotZero(0.0)).toBe(false);
  expect(isNotZero(1e-12)).toBe(false);
  expect(isNotZero(-1e-12)).toBe(false);
});

it("is one of", () => {
  const validator = isOneOf(new Set([1, 3, 5]));
  expect(validator(0)).toBe(false);
  expect(validator(2)).toBe(false);
  expect(validator(4)).toBe(false);
  expect(validator(1)).toBe(true);
  expect(validator(3)).toBe(true);
  expect(validator(5)).toBe(true);
});

it("is greater or equal zero", () => {
  expect(isGreaterOrEqualZero(-1)).toBe(false);
  expect(isGreaterOrEqualZero(0)).toBe(true);
  expect(isGreaterOrEqualZero(1)).toBe(true);
});

it("is valid bitmask", () => {
  const validator = isValidBitmask(3);
  expect(validator(0)).toBe(true);
  expect(validator(1)).toBe(true);
  expect(validator(2)).toBe(true);
  expect(validator(3)).toBe(true);
  expect(validator(4)).toBe(false);
});

it("fix bitmask", () => {
  const fixer = fixBitmask(3);
  expect(fixer(0)).toBe(0);
  expect(fixer(1)).toBe(1);
  expect(fixer(2)).toBe(2);
  expect(fixer(3)).toBe(3);
  expect(fixer(4)).toBe(0);
  expect(fixer(5)).toBe(1);
});

// PORT: targets `ezdxf.entities.layer` (is_valid_layer_color_index /
// fix_layer_color), not validator.py — skipped until that module is ported.
describe.skip("layer color helpers (ezdxf.entities.layer — not ported)", () => {
  it.each([255, -7, -1, 1, 7, 255])("is valid layer color %i", () => {});
  it.each([256, 0, 256])("is not valid layer color %i", () => {});
});

it.each(["0", "100", "FEFE"])("is a handle: %s", (handle) => {
  expect(isHandle(handle)).toBe(true);
});

it.each([null, 0, 0x200000, "xyz"])("is not a handle: %j", (handle) => {
  expect(isHandle(handle)).toBe(false);
});

it.each([
  0x02000000, // 100% transparent
  0x0200007f, // 50% transparent
  0x020000ff, // opaque
  0x01000000, // ByBlock
])("is transparency: %i", (t) => {
  expect(isTransparency(t)).toBe(true);
});

it.each([null, 0, 127, 255, 0x01000001])("is not transparency: %j", (t) => {
  expect(isTransparency(t)).toBe(false);
});

it.each([
  [0, 0, 0],
  [0, 0, 0],
  [255, 255, 255],
  [255, 255, 255],
])("is valid rgb: %j", (...rgb) => {
  expect(isValidRgb(rgb)).toBe(true);
});

it.each([
  null,
  1,
  1.0,
  "1",
  [0],
  [0, 0],
  [0, 0, 0, 0],
  [-1, 0, 0],
  [256, 0, 0],
  ["0", 0, 0],
  // PORT: upstream also has `(0.0, 0, 0)` ("no floats!"), untestable here — JS
  // cannot distinguish `0.0` from `0`; see skipped test below.
])("is not valid rgb: %j", (rgb) => {
  expect(isValidRgb(rgb)).toBe(false);
});

// PORT: upstream `(0.0, 0, 0)` — a float inside an otherwise-valid RGB triple.
// JavaScript has no int/float distinction, so `[0.0, 0, 0]` is identical to the
// valid `[0, 0, 0]` case and cannot be represented as invalid.
it.skip("is not valid rgb with float component (JS has no int/float distinction)", () => {});
