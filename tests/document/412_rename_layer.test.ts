// Port of upstream/tests/test_04_dxf_high_level_structs/test_412_rename_layer.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";

const LAYER = "test";

function makeDoc(): Drawing {
  const doc = newDoc("R2000");
  doc.layers.new(LAYER);
  const msp = doc.modelspace();
  msp.addText("A", { dxfattribs: { layer: LAYER } });
  const blk = doc.blocks.new("TEST");
  blk.addText("A", { dxfattribs: { layer: LAYER } });
  return doc;
}

it("rename layer", () => {
  const dxf = makeDoc();
  const NEW_LAYER = "XYZ";
  const layer = dxf.layers.get(LAYER);
  layer.rename(NEW_LAYER);

  expect(dxf.layers.hasEntry(NEW_LAYER)).toBe(true);

  const msp = dxf.modelspace();
  expect(msp.at(0).dxf.layer).toBe(NEW_LAYER);

  const blk = dxf.blocks.get("TEST")!;
  expect(blk.at(0).dxf.layer).toBe(NEW_LAYER);
});

it("rename layer errors", () => {
  const dxf = makeDoc();
  let layer = dxf.layers.get(LAYER);
  expect(() => layer.rename("XXX*")).toThrow(); // ValueError -> native Error
  expect(() => layer.rename(LAYER)).toThrow();

  layer = dxf.layers.get("0");
  expect(() => layer.rename(LAYER)).toThrow();

  layer = dxf.layers.get("DEFPOINTS");
  expect(() => layer.rename(LAYER)).toThrow();
});
