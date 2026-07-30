// Port of upstream/src/ezdxf/fonts/__init__.py (phase 6 — real font machinery).
// `fonts.ts` is the public surface (make_font, resolution helpers, font types);
// shapefile/lff are exposed as sub-namespaces (both define a `GlyphCache`).
export * from "./fontMeasurements.js";
export * from "./fontFace.js";
export * from "./glyphs.js";
export * from "./fonts.js";
export * from "./fontManager.js";
export * from "./ttfParser.js";
export * from "./ttfonts.js";
export * as shapefile from "./shapefile.js";
export * as lff from "./lff.js";
