//  Copyright (c) 2020, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_513_reorder_entities.py
import { describe, it, expect } from "vitest";
import { DXFEntity } from "../../src/entities/index.js";
import * as reorder from "../../src/reorder.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

function makeEntities(): DXFGraphic[] {
  return [
    DXFEntity.new({ handle: "A" }),
    DXFEntity.new({ handle: "D" }),
    DXFEntity.new({ handle: "B" }),
    DXFEntity.new({ handle: "C" }),
  ] as unknown as DXFGraphic[];
}

function handles(entities: Iterable<DXFGraphic>): string[] {
  return [...entities].map((e) => e.dxf.get("handle") as string);
}

describe("reorder", () => {
  it("ascending sort order", () => {
    expect(handles(reorder.ascending(makeEntities()))).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
  });

  it("mapped ascending sort order", () => {
    // B has the same sort handle as D and D & B should show up in source order
    expect(handles(reorder.ascending(makeEntities(), { B: "D" }))).toEqual([
      "A",
      "C",
      "D",
      "B",
    ]);
  });

  it("mapping to 0 ascending sort order", () => {
    expect(handles(reorder.ascending(makeEntities(), { A: "0" }))).toEqual([
      "B",
      "C",
      "D",
      "A",
    ]);
  });

  it("full mapped ascending sort order", () => {
    expect(
      handles(
        reorder.ascending(makeEntities(), { A: "A", B: "A", C: "A", D: "A" }),
      ),
    ).toEqual(["A", "D", "B", "C"]);
  });

  it("descending sort order", () => {
    expect(handles(reorder.descending(makeEntities()))).toEqual([
      "D",
      "C",
      "B",
      "A",
    ]);
  });

  it("mapping to 0 descending sort order", () => {
    expect(handles(reorder.descending(makeEntities(), { A: "0" }))).toEqual([
      "A",
      "D",
      "C",
      "B",
    ]);
  });

  it("full mapped descending sort order", () => {
    expect(
      handles(
        reorder.descending(makeEntities(), { A: "A", B: "A", C: "A", D: "A" }),
      ),
    ).toEqual(["C", "B", "D", "A"]);
  });
});
