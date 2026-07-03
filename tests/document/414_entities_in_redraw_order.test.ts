// Port of the `TestEntitiesInRedrawOrder` class from
// upstream/tests/test_04_dxf_high_level_structs/test_414_block_reference_content.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
//
// PORT: only the redraw-order class is ported here — it is the coverage for
// `BaseLayout.entitiesInRedrawOrder` (layouts/base.ts, wired to reorder.ts).
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { BlockLayout } from "../../src/layouts/blocklayout.js";
import type { DXFGraphic } from "../../src/entities/index.js";

describe("TestEntitiesInRedrawOrder", () => {
  let blk: BlockLayout;
  beforeAll(() => {
    const d = newDoc();
    blk = d.blocks.new("BLK0") as unknown as BlockLayout;
    const line0 = blk.addLine([0, 0], [1, 0]);
    const line1 = blk.addLine([0, 0], [0, 1]);
    const line2 = blk.addLine([0, 0], [1, 1]);
    // shuffle entities
    const e = blk.entitySpace.entities;
    e[0] = line2 as unknown as (typeof e)[number];
    e[1] = line0 as unknown as (typeof e)[number];
    e[2] = line1 as unknown as (typeof e)[number];
    const msp = d.modelspace();
    msp.addBlockref("Test1", [10, 10]);
  });

  it("test ascending redraw order", () => {
    const entities = [...blk.entitiesInRedrawOrder()] as DXFGraphic[];
    const handles = entities.map((e) => e.dxf.handle as string);
    expect(handles[0]! < handles[1]!).toBe(true);
    expect(handles[1]! < handles[2]!).toBe(true);
  });

  it("test descending redraw order", () => {
    const entities = [...blk.entitiesInRedrawOrder(true)] as DXFGraphic[];
    const handles = entities.map((e) => e.dxf.handle as string);
    expect(handles[0]! > handles[1]!).toBe(true);
    expect(handles[1]! > handles[2]!).toBe(true);
  });
});
