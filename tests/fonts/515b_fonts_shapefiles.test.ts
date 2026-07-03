// Port of upstream/tests/test_05_tools/test_515b_fonts_shapefiles.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// The upstream module is skipped at runtime when the required shapefile fonts
// (txt.shx / iso.shx / …) are not installed. The ezdxf repository does NOT ship
// txt.shx / iso.shx / standard.lff, so — exactly like upstream CI without those
// Autodesk fonts — the txt.shx-based assertions skip here too. The
// FontManager→ShapeFileFont integration path IS exercised by the extra
// "integration" block below using the shipped strokefonts (iso3098.shx).

import { describe, it, expect, beforeAll } from "vitest";
import { BoundingBox2d } from "../../src/math/index.js";
import * as fonts from "../../src/fonts/fonts.js";
import { expectApprox } from "../helpers.js";
import { loadSutFontCache } from "./sut.js";

beforeAll(() => {
  loadSutFontCache();
});

const hasTxtShx = (): boolean => {
  loadSutFontCache();
  return fonts.fontManager.hasFont("txt.shx");
};

describe.skipIf(!hasTxtShx())("txt.shx based tests (require Autodesk txt.shx)", () => {
  it("get font family for shx files", () => {
    expect(fonts.fontManager.getFontFace("txt.shx").family).toBe("txt");
  });
  it("get font family for shp files", () => {
    expect(fonts.fontManager.getFontFace("txt.shp").family).toBe("txt");
  });
  it("get font style for shx files", () => {
    const ff = fonts.fontManager.getFontFace("txt.shx");
    expect(ff.style).toBe(".shx");
    expect(ff.weightStr).toBe("Normal");
    expect(ff.widthStr).toBe("Medium");
  });
  it("best match for shape files", () => {
    expect(fonts.findBestMatch({ family: "iso" })!.style).toBe(".shx");
    expect(fonts.findBestMatch({ family: "iso", style: ".shp" })!.style).toBe(".shp");
    expect(fonts.findBestMatch({ family: "iso", style: ".lff" })!.style).toBe(".lff");
  });
  it("width value influences best match", () => {
    expect(fonts.findBestMatch({ family: "iso", width: 5 })!.filename).toBe("ISO.shx");
    expect(fonts.findBestMatch({ family: "iso", width: 6 })!.style).toBe(".shp");
    expect(fonts.findBestMatch({ family: "iso", width: 7 })!.style).toBe(".lff");
  });

  it("ShapeFileFont txt.shx metrics", () => {
    const shx = fonts.makeFont("txt.shx", 2.5);
    expectApprox(shx.spaceWidth(), 2.5);
    expectApprox(shx.textWidth("1234"), 9.1666666666);
    expectApprox(shx.textWidthEx("1234", 3, 2), 22);
    const b1 = new BoundingBox2d(shx.textPath("1234").controlVertices());
    expectApprox(b1.size.x, 9.166666666);
    expectApprox(b1.size.y, 2.5);
    const b2 = new BoundingBox2d(shx.textPathEx("1234", 3, 2).controlVertices());
    expectApprox(b2.size.x, 22);
    expectApprox(b2.size.y, 3);
  });

  it("resolve shx font name", () => {
    expect(fonts.resolveShxFontName("txt", "s")).toBe("txt.shx");
    expect(fonts.resolveShxFontName("txt.shx", "s")).toBe("txt.shx");
    expect(fonts.resolveShxFontName("txt", "tls")).toBe("standard.lff");
    expect(fonts.resolveShxFontName("txt.shx", "tls")).toBe("standard.lff");
  });
});

// ---------------------------------------------------------------------------
// FontManager -> ShapeFileFont integration using a shipped strokefont.
describe("ShapeFileFont integration (iso3098.shx)", () => {
  it("resolves a shapefile font and measures/renders text", () => {
    const shx = fonts.makeFont("iso3098.shx", 2.5);
    expect(shx.constructor.name).toBe("ShapeFileFont");
    expect(shx.spaceWidth()).toBeGreaterThan(0);
    expect(shx.textWidth("1234")).toBeGreaterThan(0);
    const box = new BoundingBox2d(shx.textPath("1234").controlVertices());
    expect(box.size.x).toBeGreaterThan(0);
    expect(box.size.y).toBeGreaterThan(0);
    const paths = shx.textGlyphPaths("1234", 2.5);
    expect(paths.length).toBe(4);
  });

  it("low-level shapefile GlyphCache measures spaces", () => {
    const cache = fonts.fontManager.getShapefileGlyphCache("iso3098.shx");
    const len = cache.getTextLength("   ", cache.fontMeasurements.capHeight);
    expect(len).toBeGreaterThan(0);
    // spaces are measured but not rendered:
    const p = cache.getTextGlyphPaths("   ", cache.fontMeasurements.capHeight);
    expect(p.length).toBe(0);
  });
});
