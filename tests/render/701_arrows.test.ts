// Ported from ezdxf/tests/test_07_render/test_701_arrows.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
//
// PORT notes:
// - `"" in ARROWS` (Python __contains__) → `ARROWS.contains("")`.
// - The R12/R2000 doc tests use upstream `ezdxf.new(setup=True)`; `setup=True`
//   needs tools/standards (phase 5, not ported), so the docs are created
//   without setup here — the create_block POLYLINE/LWPOLYLINE behavior under
//   test depends only on the DXF version, not on the standard resources.
import { describe, it, expect } from "vitest";
import { ARROWS } from "../../src/render/arrows.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { BlockLayout } from "../../src/layouts/blocklayout.js";

describe("arrows", () => {
  it("filled solid arrow", () => {
    // special name: no name ""
    expect(ARROWS.contains("")).toBe(true);
    ARROWS.isAcadArrow("");
  });

  it("arrow name", () => {
    expect(ARROWS.arrowName("_CLOSEDFILLED")).toBe("");
    expect(ARROWS.arrowName("")).toBe("");
    expect(ARROWS.arrowName("_DOTSMALL")).toBe("DOTSMALL");
    expect(ARROWS.arrowName("_boxBlank")).toBe("BOXBLANK");
    expect(ARROWS.arrowName("EZ_ARROW")).toBe("EZ_ARROW");
    expect(ARROWS.arrowName("abcdef")).toBe("abcdef");
  });

  it("closed arrow doc r12", () => {
    const doc = newDoc("R12");
    const blocks = doc.blocks;
    const name = ARROWS.createBlock(blocks, ARROWS.closed);
    const arrowEntities = [...(blocks.get(name) as BlockLayout)];
    expect(arrowEntities[0]!.dxftype()).toBe("POLYLINE");
  });

  it("closed arrow doc r2000", () => {
    const doc = newDoc("R2000");
    const blocks = doc.blocks;
    const name = ARROWS.createBlock(blocks, ARROWS.closed);
    const arrowEntities = [...(blocks.get(name) as BlockLayout)];
    expect(arrowEntities[0]!.dxftype()).toBe("LWPOLYLINE");
  });

  it("render arrow", () => {
    const layout = new VirtualLayout();
    ARROWS.renderArrow(layout, ARROWS.closed, [0, 0, 0]);
    expect(layout.length).toBeGreaterThan(0);
  });

  it("virtual entities", () => {
    const entities = [...ARROWS.virtualEntities(ARROWS.closed, [0, 0, 0])];
    expect(entities.length).toBeGreaterThan(0);
  });
});
