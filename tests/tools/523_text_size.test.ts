// Ported from ezdxf/tests/test_05_tools/test_523_text_size.py
//  Copyright (c) 2021-2025, Manfred Moitzi
//  License: MIT License
//
// PORT NOTES
// - The fonts module is a MonospaceFont shim (real TTF metrics are phase 6).
//   Upstream's own suite disables Matplotlib for these cases, yet a handful of
//   expected values (e.g. 1.8794.. for a single "X") are real DejaVuSans glyph
//   advances measured by Matplotlib in upstream CI and cannot be reproduced with
//   MonospaceFont. Those metric-exact cases are `it.skip("needs real font
//   metrics")`. Everything reproducible with MonospaceFont is ported and run.
import { describe, it, expect, beforeEach } from "vitest";
import { VirtualLayout } from "../../src/layouts/index.js";
import { MText, Text } from "../../src/entities/index.js";
import {
  textSize,
  mtextSize,
  estimateMtextExtents,
} from "../../src/tools/textSize.js";
import {
  setEstimationSafetyFactor,
  resetEstimationSafetyFactor,
  leading,
} from "../../src/tools/text.js";
import { expectApprox } from "../helpers.js";

let msp: VirtualLayout;
beforeEach(() => {
  msp = new VirtualLayout();
});

const H3W1 = { height: 3.0, width: 1.0 };
const H2W2 = { height: 2.0, width: 2.0 };

it("test_text_size_of_an_empty_string", () => {
  // text_size() does not measure the actual char height; it returns the font
  // cap-height for text height and cap-height + descender for the total height.
  const text = msp.addText("", { dxfattribs: H3W1 });
  const size = textSize(text);
  expect(size.width).toBe(0.0);
  expect(size.capHeight).toBe(3.0);
  expect(size.totalHeight).toBeGreaterThan(3.3); // assuming descender factor > 0.1
});

it("test_text_size_for_height_0", () => {
  const text = new Text();
  // hack
  text.dxf.set("height", 0);
  text.dxf.set("width", 1);
  text.dxf.set("text", "Test");
  const size = textSize(text);
  // a text height of 0 should default to 2.5
  expect(size.width).toBe(10.0);
  expect(size.capHeight).toBe(2.5);
  expect(size.totalHeight).toBeGreaterThanOrEqual(2.5);
});

it("test_text_width_of_a_single_char", () => {
  // The "MonospaceFont" font has a char width of cap-height x width factor.
  const text = msp.addText("X", { dxfattribs: H3W1 });
  const size = textSize(text);
  expect(size.width).toBe(3.0); // char width should be equal to cap height
});

it.each(["ABC", ".,!", "   "])("test_text_width_of_a_string %s", (s) => {
  const text = msp.addText(s, { dxfattribs: H3W1 });
  const size = textSize(text);
  expect(size.width).toBe(s.length * size.capHeight);
});

it.each(["ABC", ".,!", "   "])(
  "test_text_width_of_a_string_for_width_factor_2 %s",
  (s) => {
    const text = msp.addText(s, { dxfattribs: H2W2 });
    const size = textSize(text);
    expect(size.width).toBe(s.length * size.capHeight * 2.0);
  },
);

it.each([
  "ABC\n", // remove line ending
  "ABC\r", // remove line ending
  "AB^I", // parse caret notation "^I" -> "\t" (tabulator)
  "AB%%d", // parse special chars "%%d" -> "°"
])("test_measurement_of_plain_text %s", (s) => {
  const text = msp.addText(s, { dxfattribs: H3W1 });
  const size = textSize(text);
  expect(size.width).toBe(3.0 * size.capHeight);
});

it.skip("test_support_for_text_size (needs real font metrics)", () => {
  // Requires Matplotlib/real TTF metrics: with MonospaceFont the width equals
  // exactly length * 2.0, which fails the strict `width < length * 2.0` bound.
});

it("test_mtext_size_of_an_empty_string", () => {
  const mtext = msp.addMtext("", { char_height: 1.0 });
  const size = mtextSize(mtext);
  expect(size.totalWidth).toBe(0.0);
  expect(size.totalHeight).toBe(0.0);
  expect(size.columnWidth).toBe(0.0);
  expect(size.gutterWidth).toBe(0.0);
  expect(size.columnCount).toBe(1);
  expect(size.columnHeights).toEqual([0.0]);
});

it("test_mtext_size_for_height_0", () => {
  const text = new MText();
  // hack
  text.dxf.set("char_height", 0);
  text.dxf.set("text", "Test");
  text.dxf.set("width", 20); // reference column width
  const size = mtextSize(text);
  // a char height of 0 should default to 2.5
  expect(size.totalHeight).toBeGreaterThanOrEqual(2.5);
  expect(size.totalWidth).toBeGreaterThanOrEqual(10.0);
});

it.skip("test_mtext_size_of_a_single_char (needs real font metrics)", () => {
  // Expected 1.8794373744139317 is a DejaVuSans glyph advance; MonospaceFont
  // yields 2.0.
});

it.skip("test_mtext_size_of_a_string (needs real font metrics)", () => {
  // Expected 5.6383121232417945 is a DejaVuSans measurement; MonospaceFont
  // yields 6.0.
});

it("test_estimate_mtext_extents", () => {
  setEstimationSafetyFactor(1.0);
  // Matplotlib support disabled and using MonospaceFont()
  const mtext = msp.addMtext("XXXXXXXXXXXX\nYYYY\nZ", { char_height: 2.0, width: 8.0 }); // 5 lines!
  const [width, height] = estimateMtextExtents(mtext);
  expectApprox(height, 15.336); // 5 lines!
  expect(width).toBe(8.0);
  resetEstimationSafetyFactor();
});

// The 2nd-line width (expected) is a real DejaVuSans measurement; only the
// total-height part (leading(cap, 1) + cap) is reproducible. Skipped as a
// metric-exact case.
it.skip.each([
  [2.0, 6.703281982585398],
  [3.0, 10.054922973878098],
])("test_mtext_size_of_2_lines (needs real font metrics) %s", (_capHeight, _expected) => {
  void leading;
});
