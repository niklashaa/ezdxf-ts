// Port of upstream/tests/test_01_dxf_entities/test_124_dimstyle_table_entry.py
// Copyright (C) 2011-2021, Manfred Moitzi
// License: MIT License
//
// PORT: nearly every upstream test builds its DimStyle through a Drawing
// (`Drawing.new()` / `ezdxf.new(...)` fixtures `dimstyle` / `dimstyle2`) and then
// exercises doc-coupled paths (set_arrows → doc.blocks, set_handles →
// doc.styles/linetypes, resource-handle export). Drawing / the DIMSTYLE table /
// render.arrows land in phase 4 W6 (and phase 5 for ARROWS), so those tests are
// ported as it.skip with reasons. `test_dimstyle_group_codes` only inspects the
// class-static CODE_TO_DXF_ATTRIB map (the fixture value is unused), so it is
// ported as a live test without a document.
import { describe, it, expect } from "vitest";
import { DimStyle } from "../../src/entities/dimstyle.js";

describe("DimStyle table entry", () => {
  it("test dimstyle group codes", () => {
    const codes = DimStyle.CODE_TO_DXF_ATTRIB;
    expect(codes.has(105)).toBe(false);
    expect(codes.has(2)).toBe(false);
  });

  // --- `dimstyle` fixture: Drawing.new() + blocks/styles setup (phase 4 W6) ---
  it.skip("test name — needs Drawing, phase 4 W6", () => {});
  it.skip("test set blk1 and blk2 arrows — needs Drawing, phase 4 W6", () => {});
  it.skip("test set both arrows — needs Drawing, phase 4 W6", () => {});
  it.skip("test set tick — needs Drawing, phase 4 W6", () => {});
  it.skip("test set text align — needs Drawing, phase 4 W6", () => {});
  it.skip("test set text format — needs Drawing, phase 4 W6", () => {});
  it.skip("test dont write handles for R12 — needs Drawing, phase 4 W6", () => {});

  // --- `dimstyle2` fixture: ezdxf.new("R2007", setup=("linetypes",)) ---
  it.skip("test handle export — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle name — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle blk1 and blk2 ticks — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle both ticks — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle virtual dimtxsty attribute — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle virtual dimldrblk attribute — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle virtual linetypes attributes — needs Drawing, phase 4 W6", () => {});
  it.skip("test dimstyle set align — needs Drawing, phase 4 W6", () => {});
  it.skip("test set text format 2 — needs Drawing, phase 4 W6", () => {});
  it.skip("test set dimline format — needs Drawing, phase 4 W6", () => {});
  it.skip("test set extline format — needs Drawing, phase 4 W6", () => {});
  it.skip("test set extline1 — needs Drawing, phase 4 W6", () => {});
  it.skip("test set extline2 — needs Drawing, phase 4 W6", () => {});

  // --- module-level ezdxf.new() tests ---
  it.skip("test resource handles export R2000 — needs Drawing, phase 4 W6", () => {});
  it.skip("test text stream for resource handles R2000 — needs Drawing, phase 4 W6", () => {});
});
