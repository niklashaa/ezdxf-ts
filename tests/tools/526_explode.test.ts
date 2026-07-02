//  Copyright (c) 2021-2022, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_526_explode.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as explode from "../../src/explode.js";
import type { Insert } from "../../src/entities/insert.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";
import type { Vec3 } from "../../src/math/index.js";

// Module-scoped fixture: a document whose modelspace is reused across tests,
// with a block "BLK1" containing a single LINE (0, 0) -> (1, 0).
const doc = newDoc();
{
  const block = doc.blocks.new("BLK1");
  block.addLine([0, 0], [1, 0]);
}
const msp = doc.modelspace();

describe("test_526_explode", () => {
  it("test virtual entities from insert", () => {
    const insert = msp.addBlockref("BLK1", [0, 0]) as unknown as Insert;
    const result = [...explode.virtualBlockReferenceEntities(insert)];
    expect(result.length).toBe(1);
  });

  it("test transparency of virtual entities from insert", () => {
    const insert = msp.addBlockref("BLK1", [0, 0]) as unknown as Insert;
    const line = [...explode.virtualBlockReferenceEntities(insert)][0] as DXFGraphic;
    expect(line.transparency).toBe(0.0);
    expect(line.dxf.hasattr("transparency")).toBe(false);
  });

  it("test complex target coordinate system", () => {
    const block2 = doc.blocks.new("BLK2");
    const insert0 = block2.addBlockref("BLK1", [0, 0]);
    insert0.dxf.rotation = 30;
    insert0.dxf.xscale = 7;
    insert0.dxf.yscale = 3;
    insert0.dxf.zscale = 1;

    // this raises an internal InsertTransformationError!
    insert0.dxf.extrusion = [1, 1, 1];

    const insert = msp.addBlockref("BLK2", [0, 0]) as unknown as Insert;
    insert.dxf.rotation = 30;
    insert.dxf.xscale = 2;
    insert.dxf.yscale = -5;
    insert.dxf.zscale = 1;

    const line = [...explode.virtualBlockReferenceEntities(insert)][0] as DXFGraphic;
    expect((line.dxf.get("start") as Vec3).isclose([0, 0, 0])).toBe(true);
    expect(
      (line.dxf.get("end") as Vec3).isclose([
        -2.755149853494064, -18.089844737258662, 2.857738033247041,
      ]),
    ).toBe(true);
  });

  it("test explode scaled block ref containing a hatch", () => {
    const block = doc.blocks.new("HATCH_BLK");
    const hatch = block.addHatch();
    hatch.paths.addPolylinePath([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    hatch.setPatternFill("ANSI33");

    const insert = msp.addBlockref("HATCH_BLK", [0, 0, 0]) as unknown as Insert;
    insert.scale(10, 20, 1);
    const explodedHatch = insert.explode().entities[0] as DXFGraphic;
    expect(explodedHatch.dxf.get("pattern_scale")).toBe(10);
  });
});
