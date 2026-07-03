// Port of upstream/tests/test_03_dxf_layouts/test_307_groupby.py
// Copyright (C) 2018, Manfred Moitzi
// License: MIT License
//
// PORT: the `modelspace` fixture builds a Drawing (ezdxf.new + msp.add_*), which
// is phase-4/5 territory — those cases are `it.skip`. Only the calling-
// convention checks run for real. `groupby` returns a `Map` here (Python
// returned a dict); those skipped tests use dict-key/value semantics that map
// to `Map.get`.
import { describe, it, expect, beforeAll } from "vitest";
import { groupby } from "../../src/groupby.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import { DXFValueError } from "../../src/lldxf/const.js";

// PORT: the fixture builds a modelspace with add_polyline2d (color 6 on
// "lay_lines"); the LINE/POLYLINE mix is what makes "lay_lines" hold 2 entities
// and yields the (6,"lay_lines") group key. POLYLINE is now ported, so the
// fixture is reproduced faithfully.
function modelspace(): Modelspace {
  const msp = newDoc().modelspace();
  msp.addLine([0, 0], [10, 0], { layer: "lay_lines", color: 7 });
  msp.addPolyline2d(
    [
      [0, 0],
      [3, 1],
      [7, 4],
      [10, 0],
    ],
    null,
    { dxfattribs: { layer: "lay_lines", color: 6 } },
  );
  msp.addText("TEST", { dxfattribs: { layer: "lay_text", color: 6 } });
  msp.addText("TEST2", { dxfattribs: { layer: "lay_text2", color: 6 } });
  return msp;
}

describe("groupby", () => {
  let msp: Modelspace;
  beforeAll(() => {
    msp = modelspace();
  });

  it("groupby dxfattrib", () => {
    const result = groupby(msp, "layer");
    expect(result.size).toBe(3); // 3 different layers
    expect(new Set(result.keys())).toEqual(
      new Set(["lay_lines", "lay_text", "lay_text2"]),
    );
  });

  it("groupby not existing dxfattrib", () => {
    const result = groupby(msp, "xxx");
    // no result, but does not raise an error — entities not supporting the
    // dxfattrib are just ignored.
    expect(result.size).toBe(0);
  });

  it("groupby key", () => {
    // PORT: Python groups by value-equal (color, layer) tuples; a TS Map keys
    // arrays by reference, so the key function returns a value-comparable string
    // "color,layer" to reproduce the same grouping.
    const result = groupby(
      msp,
      "",
      (e) => `${e.dxf.get("color")},${e.dxf.get("layer")}`,
    );
    expect(result.size).toBe(4); // 4 different (color, layer) combinations
    expect(new Set(result.keys())).toEqual(
      new Set(["6,lay_lines", "7,lay_lines", "6,lay_text", "6,lay_text2"]),
    );
  });

  it("groupby result", () => {
    const result = groupby(msp, "layer");
    const lines = result.get("lay_lines")!;
    expect(lines.length).toBe(2);

    const text = result.get("lay_text")!;
    expect(text.length).toBe(1);

    // PORT: Python raised KeyError on a missing dict key; the Map returns
    // undefined, so a missing key is checked with `has`.
    expect(result.has("mozman")).toBe(false);
  });

  it("calling convention", () => {
    // both query arguments are set
    expect(() =>
      groupby([], "layer", (e) => e.dxf.get("layer")),
    ).toThrow(DXFValueError);
    // no query argument is set
    expect(() => groupby([])).toThrow(DXFValueError);
  });
});
