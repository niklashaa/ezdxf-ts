// Port of upstream/tests/test_05_tools/test_515a_fonts_truetype.py
// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License

import { describe, it, expect, beforeAll } from "vitest";
import { BoundingBox2d } from "../../src/math/index.js";
import * as fonts from "../../src/fonts/fonts.js";
import { expectApprox } from "../helpers.js";
import { loadSutFontCache } from "./sut.js";

beforeAll(() => {
  loadSutFontCache();
});

const TEST_FONTS: [string, string][] = [
  ["LiberationSans-Regular.ttf", "Liberation Sans"],
  ["LiberationSerif-Regular.ttf", "Liberation Serif"],
  ["LiberationMono-Regular.ttf", "Liberation Mono"],
  ["LiberationSansNarrow-Regular.ttf", "Liberation Sans Narrow"],
  ["DejaVuSans.ttf", "DejaVu Sans"],
  ["DejaVuSerif.ttf", "DejaVu Serif"],
  ["DejaVuSansMono.ttf", "DejaVu Sans Mono"],
  ["OpenSans-Regular.ttf", "Open Sans"],
  ["OpenSansCondensed-Light.ttf", "Open Sans Condensed"],
  ["NotoSansSC-Regular.otf", "Noto Sans SC"],
];

function defaultFont(): fonts.FontFace {
  return fonts.fontManager.getFontFace("default");
}

it("SUT font cache was loaded", () => {
  expect(fonts.SUT_FONT_MANAGER_CACHE).toBe(true);
});

it.each(TEST_FONTS)("test font %s is available", (ttf, family) => {
  const fontFace = fonts.fontManager.getFontFace(ttf);
  expect(fontFace.family).toBe(family);
});

it("find font face without definition returns default", () => {
  expect(fonts.findFontFace("mozman.ttf")).toBe(defaultFont());
  expect(fonts.findFontFace(null)).toBe(defaultFont());
});

it("find font face", () => {
  const ff = fonts.findFontFace("LiberationSans-Regular.ttf");
  expect(ff.filename).toBe("LiberationSans-Regular.ttf");
  expect(ff.family).toBe("Liberation Sans");
  expect(ff.style).toBe("Regular");
  expect(ff.weight).toBe(400);
  expect(ff.width).toBe(5);
});

it("get font without definition returns default", () => {
  const df = fonts.fontManager.getFontFace("default");
  expect(fonts.getFontFace("mozman.ttf")).toBe(df);
});

it("get font face with definition", () => {
  expect(fonts.getFontFace("Arial.ttf")).toBe(fonts.findFontFace("arial.ttf"));
});

it("map shx to ttf", () => {
  expect(fonts.mapShxToTtf("TXT")).toBe("txt_____.ttf");
  expect(fonts.mapShxToTtf("TXT.SHX")).toBe("txt_____.ttf");
  expect(fonts.mapShxToTtf("txt.shx")).toBe("txt_____.ttf");
});

it("map ttf to shx", () => {
  expect(fonts.mapTtfToShx("txt_____.ttf")).toBe("TXT.SHX");
  expect(fonts.mapTtfToShx("TXT_____.TTF")).toBe("TXT.SHX");
  expect(fonts.mapTtfToShx("xxx.ttf")).toBeUndefined();
});

it("get font measurement (4 fields)", () => {
  const fm = fonts.getFontMeasurements("LiberationSans-Regular.ttf");
  for (const v of [fm.baseline, fm.capHeight, fm.xHeight, fm.descenderHeight]) {
    expect(Number.isFinite(v)).toBe(true);
  }
});

it("get font measurement for shx fonts (4 fields)", () => {
  const fm = fonts.getFontMeasurements("TXT.shx");
  for (const v of [fm.baseline, fm.capHeight, fm.xHeight, fm.descenderHeight]) {
    expect(Number.isFinite(v)).toBe(true);
  }
});

describe("TestFontFace", () => {
  it.skip("same font faces have equal hash values (CPython __hash__)", () => {
    // Not portable: relies on Python NamedTuple __hash__ identity.
  });

  it("is italic", () => {
    expect(new fonts.FontFace("", "", "italic").isItalic).toBe(true);
    expect(new fonts.FontFace("", "", "oblique-italic").isItalic).toBe(true);
    expect(new fonts.FontFace("", "", "").isItalic).toBe(false);
    expect(new fonts.FontFace().isItalic).toBe(false);
  });

  it("is oblique", () => {
    expect(new fonts.FontFace("", "", "oblique").isOblique).toBe(true);
    expect(new fonts.FontFace("", "", "oblique-italic").isOblique).toBe(true);
    expect(new fonts.FontFace("", "", "").isOblique).toBe(false);
    expect(new fonts.FontFace().isOblique).toBe(false);
  });

  it("is bold", () => {
    expect(new fonts.FontFace().isBold).toBe(false);
    expect(new fonts.FontFace("", "", "", 300).isBold).toBe(false);
    expect(new fonts.FontFace("", "", "", 500).isBold).toBe(true);
    expect(new fonts.FontFace("", "", "", 700).isBold).toBe(true);
    expect(new fonts.FontFace("", "", "", 900).isBold).toBe(true);
  });

  it("weight str", () => {
    expect(new fonts.FontFace("", "", "", -1000).weightStr).toBe("Thin");
    expect(new fonts.FontFace("", "", "", 0).weightStr).toBe("Thin");
    expect(new fonts.FontFace("", "", "", 90).weightStr).toBe("Thin");
    expect(new fonts.FontFace("", "", "", 110).weightStr).toBe("Thin");
    expect(new fonts.FontFace("", "", "", 390).weightStr).toBe("Normal");
    expect(new fonts.FontFace("", "", "", 410).weightStr).toBe("Normal");
    expect(new fonts.FontFace("", "", "", 890).weightStr).toBe("Black");
    expect(new fonts.FontFace("", "", "", 950).weightStr).toBe("Black");
    expect(new fonts.FontFace("", "", "", 3000).weightStr).toBe("Black");
  });

  it("width str", () => {
    expect(new fonts.FontFace("", "", "", 400, -1000).widthStr).toBe("UltraCondensed");
    expect(new fonts.FontFace("", "", "", 400, 0).widthStr).toBe("UltraCondensed");
    expect(new fonts.FontFace("", "", "", 400, 1).widthStr).toBe("UltraCondensed");
    expect(new fonts.FontFace("", "", "", 400, 5).widthStr).toBe("Medium");
    expect(new fonts.FontFace("", "", "", 400, 9).widthStr).toBe("UltraExpanded");
    expect(new fonts.FontFace("", "", "", 400, 1000).widthStr).toBe("UltraExpanded");
  });
});

describe("TestFontMeasurements", () => {
  const def = (): fonts.FontMeasurements =>
    new fonts.FontMeasurements(1.3, 1.0, 0.5, 0.25);

  it("total height", () => {
    expect(def().totalHeight).toBe(1.25);
  });
  it("scale", () => {
    const fm = def().scale(2);
    expect(fm.baseline).toBe(2.6);
    expect(fm.totalHeight).toBe(2.5);
  });
  it("shift", () => {
    const fm = def().shift(1.0);
    expect(fm.baseline).toBe(2.3);
    expect(fm.totalHeight).toBe(1.25);
  });
  it("scale from baseline", () => {
    const fm = def().scaleFromBaseline(2.0);
    expect(fm.baseline).toBe(1.3);
    expect(fm.capHeight).toBe(2.0);
    expect(fm.xHeight).toBe(1.0);
    expect(fm.descenderHeight).toBe(0.5);
    expect(fm.totalHeight).toBe(2.5);
  });
  it("cap top", () => {
    expect(def().capTop).toBe(2.3);
  });
  it("x top", () => {
    expect(def().xTop).toBe(1.8);
  });
  it("bottom", () => {
    expect(def().bottom).toBe(1.05);
  });
});

describe("TestMonospaceFont", () => {
  const mono = (): fonts.AbstractFont => fonts.makeFont("*monospace", 2.5, 0.75);

  it("space width", () => {
    expectApprox(mono().spaceWidth(), 1.875);
  });
  it("text width", () => {
    expectApprox(mono().textWidth("1234"), 7.5);
  });
  it("text width ex", () => {
    expectApprox(mono().textWidthEx("1234", 3, 1), 12);
  });
  it("text path", () => {
    const box = new BoundingBox2d(mono().textPath("1234").controlVertices());
    expectApprox(box.size.x, 7.5);
    expectApprox(box.size.y, 2.5);
  });
  it("text path ex", () => {
    const box = new BoundingBox2d(mono().textPathEx("1234", 3, 1).controlVertices());
    expectApprox(box.size.x, 12);
    expectApprox(box.size.y, 3);
  });
});

describe("TestTrueTypeFont", () => {
  // Plausibility checks only — not an exact test of the rendering engine.
  const ttf = (): fonts.AbstractFont => fonts.makeFont("DejaVuSans.ttf", 2.5);

  it("space width", () => {
    expect(ttf().spaceWidth()).toBeGreaterThan(1);
  });
  it("text width", () => {
    expect(ttf().textWidth("1234")).toBeGreaterThan(7.5);
  });
  it("text width ex", () => {
    expect(ttf().textWidthEx("1234", 3, 2)).toBeGreaterThan(19);
  });
  it("text path", () => {
    const box = new BoundingBox2d(ttf().textPath("1234").controlVertices());
    expect(box.size.x).toBeGreaterThan(7.5);
    expect(box.size.y).toBeGreaterThan(2.5);
  });
  it("text path ex", () => {
    const box = new BoundingBox2d(ttf().textPathEx("1234", 3, 2).controlVertices());
    expect(box.size.x).toBeGreaterThan(19);
    expect(box.size.y).toBeGreaterThan(3);
  });
});

// These upstream tests are marked skipif(platform != Windows).
it.skip("find font file by best match (Windows only)", () => {});
it.skip("find generic font family (Windows only)", () => {});
