// Port of upstream/tests/test_03_dxf_layouts/test_307_groupby.py
// Copyright (C) 2018, Manfred Moitzi
// License: MIT License
//
// PORT: the `modelspace` fixture builds a Drawing (ezdxf.new + msp.add_*), which
// is phase-4/5 territory — those cases are `it.skip`. Only the calling-
// convention checks run for real. `groupby` returns a `Map` here (Python
// returned a dict); those skipped tests use dict-key/value semantics that map
// to `Map.get`.
import { describe, it, expect } from "vitest";
import { groupby } from "../../src/groupby.js";
import { DXFValueError } from "../../src/lldxf/const.js";

describe("groupby", () => {
  it.skip("groupby dxfattrib — needs Drawing/modelspace, phase 4", () => {});
  it.skip("groupby not existing dxfattrib — needs Drawing/modelspace, phase 4", () => {});
  it.skip("groupby key — needs Drawing/modelspace, phase 4", () => {});
  it.skip("groupby result — needs Drawing/modelspace, phase 4", () => {});

  it("calling convention", () => {
    // both query arguments are set
    expect(() =>
      groupby([], "layer", (e) => e.dxf.get("layer")),
    ).toThrow(DXFValueError);
    // no query argument is set
    expect(() => groupby([])).toThrow(DXFValueError);
  });
});
