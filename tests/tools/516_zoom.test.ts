//  Copyright (c) 2021-2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_516_zoom.py
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as zoom from "../../src/zoom.js";
import * as bbox from "../../src/bboxRoot.js";
import type { Layout, Paperspace } from "../../src/layouts/layout.js";
import { expectApprox } from "../helpers.js";

function expectVec(actual: Iterable<number>, expected: number[]): void {
  const a = [...actual];
  for (let i = 0; i < expected.length; i++) {
    expect(a[i]).toBe(expected[i]);
  }
}

describe("ModelSpace", () => {
  let msp: Layout;

  beforeAll(() => {
    const doc = newDoc();
    const m = doc.modelspace();
    m.addPoint([-25, -25]);
    m.addPoint([25, 25]);
    m.addPoint([-100, -50]);
    m.addPoint([100, 50]);
    msp = m as unknown as Layout;
  });

  function activeVport() {
    return (msp.doc as unknown as { viewports: { get(n: string): { dxf: { center: unknown; height: number } }[] } }).viewports.get("*Active")[0]!;
  }

  it("zoom center", () => {
    zoom.center(msp, [10, 10], [10, 10]);
    const vp = activeVport();
    expectVec(vp.dxf.center as Iterable<number>, [10, 10]);
    expect(vp.dxf.height).toBe(10);
  });

  it("zoom extents", () => {
    zoom.extents(msp);
    const vp = activeVport();
    expectVec(vp.dxf.center as Iterable<number>, [0, 0]);
    // 2:1 = 200 / 2 = 100 == height
    expect(vp.dxf.height).toBe(100);
  });

  it("zoom extents factor 2", () => {
    zoom.extents(msp, 2);
    const vp = activeVport();
    expectVec(vp.dxf.center as Iterable<number>, [0, 0]);
    // 2:1 = 200 / 2 = 100 * 2 == height
    expect(vp.dxf.height).toBe(200);
  });

  it("zoom window", () => {
    zoom.window(msp, [-30, -10], [0, 20]);
    const vp = activeVport();
    expectVec(vp.dxf.center as Iterable<number>, [-15, 5]);
    expect(vp.dxf.height).toBe(30);
  });

  it("zoom objects", () => {
    const points = [...(msp as unknown as Iterable<never>)].slice(0, 2);
    zoom.objects(msp, points);
    const vp = activeVport();
    expectVec(vp.dxf.center as Iterable<number>, [0, 0]);
    expect(vp.dxf.height).toBe(50);
  });

  it("zoom objects of empty set", () => {
    let vp = activeVport();
    const oldCenter = vp.dxf.center;
    const oldHeight = vp.dxf.height;
    zoom.objects(msp, []);
    vp = activeVport();
    expect((vp.dxf.center as { isclose(o: unknown): boolean }).isclose(oldCenter as never)).toBe(true);
    expect(vp.dxf.height).toBe(oldHeight);
  });
});

describe("PaperSpace", () => {
  let psp: Paperspace;

  beforeAll(() => {
    const doc = newDoc();
    const p = doc.layout("Layout1") as unknown as Paperspace;
    p.addViewport([40, 40], [40, 40], [0, 0], 1);
    p.addPoint([5, 5]);
    p.addPoint([405, 305]);
    psp = p;
  });

  it("bbox of main viewport", () => {
    psp.resetMainViewport();
    const vp = psp.mainViewport()!;
    const box = bbox.extents([vp] as never);
    expect(box.hasData).toBe(true);
    expect(box.center.isclose(vp.dxf.center as never)).toBe(true);
    expectApprox(box.size.x, vp.dxf.width as number);
    expectApprox(box.size.y, vp.dxf.height as number);
  });

  it("zoom center", () => {
    zoom.center(psp, [10, 10], [20, 15]);
    const vp = psp.mainViewport()!;
    expectVec(vp.dxf.center as Iterable<number>, [10, 10]);
    expect(vp.dxf.width).toBe(20);
    expect(vp.dxf.height).toBe(15);
  });

  it("zoom extents", () => {
    zoom.extents(psp);
    const vp = psp.mainViewport()!;
    expectVec(vp.dxf.center as Iterable<number>, [205, 155]);
    expect(vp.dxf.width).toBe(400);
    expect(vp.dxf.height).toBe(300);
  });

  it("zoom extents factor 2", () => {
    zoom.extents(psp, 2);
    const vp = psp.mainViewport()!;
    expectVec(vp.dxf.center as Iterable<number>, [205, 155]);
    expect(vp.dxf.width).toBe(800);
    expect(vp.dxf.height).toBe(600);
  });

  it("zoom window", () => {
    zoom.window(psp, [-30, -10], [0, 20]);
    const vp = psp.mainViewport()!;
    expectVec(vp.dxf.center as Iterable<number>, [-15, 5]);
    expect(vp.dxf.height).toBe(30);
  });

  it("zoom objects of empty set", () => {
    let vp = psp.mainViewport()!;
    const oldCenter = vp.dxf.center;
    const oldHeight = vp.dxf.height;
    zoom.objects(psp, []);
    vp = psp.mainViewport()!;
    expect((vp.dxf.center as { isclose(o: unknown): boolean }).isclose(oldCenter as never)).toBe(true);
    expect(vp.dxf.height).toBe(oldHeight);
  });
});
