// Port of upstream/tests/test_05_tools/test_515c_fonts_lff.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Upstream skips this module when "standard.lff" is not installed. The ezdxf
// repository does not ship standard.lff / iso.lff, so the standard.lff-based
// assertions skip here too (matching upstream CI). The FontManager→LibreCadFont
// integration path is exercised by the extra "integration" block using the
// shipped strokefont iso3098.lff.

import { describe, it, expect, beforeAll } from "vitest";
import * as fonts from "../../src/fonts/fonts.js";
import { preciseBbox } from "../../src/path/tools.js";
import { expectApprox } from "../helpers.js";
import { loadSutFontCache } from "./sut.js";

const FONT = "standard.lff";

beforeAll(() => {
  loadSutFontCache();
});

const hasStandardLff = (): boolean => {
  loadSutFontCache();
  return fonts.fontManager.hasFont(FONT);
};

const TOL = 0.001;

describe.skipIf(!hasStandardLff())("standard.lff based tests (require standard.lff)", () => {
  it("get font family for lff files", () => {
    expect(fonts.fontManager.getFontFace("standard.lff").family).toBe("standard");
  });

  it("LibreCadFont metrics", () => {
    const lff = fonts.makeFont(FONT, 2.5);
    expect(lff.name).toBe(FONT);
    expectApprox(lff.spaceWidth(), 1.875, TOL);
    expectApprox(lff.textWidth("1234"), 7.578981985029027, TOL);
    expectApprox(lff.textWidthEx("1234", 3, 2), 18.189556764069664, TOL);

    const textPath = lff.textPath("1234");
    expect(textPath.commandCodes()).toEqual([
      1, 1, 4, 1, 3, 3, 1, 1, 4, 1, 3, 3, 4, 1, 3, 3, 1, 3, 3, 1, 4, 1, 1, 4, 1,
    ]);
    const box = textPath.bbox();
    expect(box.size.x).toBeGreaterThan(6);
    expectApprox(box.size.y, 2.5789819850290274, TOL);

    const textPathEx = lff.textPathEx("1234", 3, 2);
    const box2 = preciseBbox(textPathEx.toPath());
    expect(box2.size.x).toBeGreaterThan(16);
    expectApprox(box2.size.y, 3, TOL);
  });

  it("low level glyph cache measures spaces", () => {
    const cache = fonts.fontManager.getLffGlyphCache(FONT);
    expect(cache.getTextLength("   ", cache.fontMeasurements.capHeight)).toBe(20.25);
  });

  it("map shx to lff", () => {
    expect(fonts.mapShxToLff("txt")).toBe("standard.lff");
    expect(fonts.mapShxToLff("txt.shx")).toBe("standard.lff");
    expect(fonts.mapShxToLff("iso")).toBe("iso.lff");
    expect(fonts.mapShxToLff("iso.shx")).toBe("iso.lff");
    expect(fonts.mapShxToLff("unknown.shx")).toBe("unknown.shx");
  });
});

// ---------------------------------------------------------------------------
// FontManager -> LibreCadFont integration using a shipped strokefont.
describe("LibreCadFont integration (iso3098.lff)", () => {
  it("resolves a lff font and measures/renders text", () => {
    const lff = fonts.makeFont("iso3098.lff", 2.5);
    expect(lff.constructor.name).toBe("LibreCadFont");
    expect(lff.name).toBe("iso3098.lff");
    expect(lff.spaceWidth()).toBeGreaterThan(0);
    expect(lff.textWidth("1234")).toBeGreaterThan(0);
    const textPath = lff.textPath("1234");
    expect(textPath.length).toBeGreaterThan(0);
    expect(textPath.bbox().size.y).toBeGreaterThan(0);
    const paths = lff.textGlyphPaths("1234", 2.5);
    expect(paths.length).toBe(4);
  });
});
