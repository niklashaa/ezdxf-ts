// Port of upstream/tests/test_08_addons/test_801_r12spline.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { R12Spline } from "../../src/render/r12spline.js";

const CONTROL_POINTS: [number, number][] = [
  [8.55, 2.96],
  [8.55, -0.03],
  [2.75, -0.03],
  [2.76, 3.05],
  [4.29, 1.78],
  [6.79, 3.05],
];

describe("R12Spline", () => {
  const msp = () => newDoc("R12").modelspace();

  it("r12 quadratic spline", () => {
    const spline = new R12Spline(CONTROL_POINTS, 2, false);
    const polyline = spline.render(msp(), 40);
    expect(polyline.dxftype()).toBe("POLYLINE");
    expect(polyline.dxf.layer).toBe("0");
    expect(polyline.length).toBe(41 + CONTROL_POINTS.length);
    expect(polyline.isClosed).toBe(false);
  });

  it("r12 cubic spline", () => {
    const spline = new R12Spline(CONTROL_POINTS, 3, false);
    const polyline = spline.render(msp(), 40);
    expect(polyline.dxftype()).toBe("POLYLINE");
    expect(polyline.dxf.layer).toBe("0");
    expect(polyline.length).toBe(41 + CONTROL_POINTS.length);
    expect(polyline.isClosed).toBe(false);
  });

  it("r12 cubic spline closed", () => {
    const spline = new R12Spline(CONTROL_POINTS, 3, true);
    const polyline = spline.render(msp(), 40);
    expect(polyline.dxftype()).toBe("POLYLINE");
    expect(polyline.dxf.layer).toBe("0");
    expect(polyline.length).toBe(41 + CONTROL_POINTS.length);
    expect(polyline.isClosed).toBe(true);
  });
});
