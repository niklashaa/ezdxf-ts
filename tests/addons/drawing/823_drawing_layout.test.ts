// Port of upstream/tests/test_08_addons/test_823_drawing_layout.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../../src/math/index.js";
import { layout } from "../../../src/addons/drawing/index.js";
import { expectApprox } from "../../helpers.js";

describe("TestPage", () => {
  it("ISO A0", () => {
    const page = new layout.Page(...layout.PAGE_SIZES["ISO A0"]!);
    expect(page.width).toBe(1189);
    expect(page.height).toBe(841);
    expect(page.units).toBe(layout.Units.mm);
    expect(page.widthInMm).toBe(1189);
    expect(page.heightInMm).toBe(841);
  });

  it("ANSI A", () => {
    const page = new layout.Page(...layout.PAGE_SIZES["ANSI A"]!);
    expect(page.width).toBe(11);
    expect(page.height).toBe(8.5);
    expect(page.units).toBe(layout.Units.inch);
    expect(page.widthInMm).toBe(279.4);
    expect(page.heightInMm).toBe(215.9);
  });

  it("screen size in pixels", () => {
    const page = new layout.Page(800, 600, layout.Units.px);
    expect(page.widthInMm).toBe(211.7);
    expect(page.heightInMm).toBe(158.8);
  });
});

describe("TestDetectFinalPage", () => {
  it("page size scale 1", () => {
    const contentSize = new Vec2(100, 200);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm),
      new layout.Settings({ scale: 1 }),
    );
    expect(page.width).toBe(100);
    expect(page.height).toBe(200);
  });

  it("page size scale 50", () => {
    const contentSize = new Vec2(1000, 2000);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm),
      new layout.Settings({ scale: 1 / 50 }),
    );
    expect(page.width).toBe(20);
    expect(page.height).toBe(40);
  });

  it("page size includes margins sc1", () => {
    const contentSize = new Vec2(100, 200);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm, layout.Margins.all2(20, 50)),
      new layout.Settings(),
    );
    expect(page.width).toBe(100 + 50 + 50);
    expect(page.height).toBe(200 + 20 + 20);
  });

  it("page size includes margins sc50", () => {
    const contentSize = new Vec2(1000, 2000);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm, layout.Margins.all2(20, 50)),
      new layout.Settings({ scale: 1 / 50 }),
    );
    expect(page.width).toBe(20 + 50 + 50);
    expect(page.height).toBe(40 + 20 + 20);
  });

  it("page size limited page height", () => {
    const contentSize = new Vec2(1000, 2000);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm, layout.Margins.all(0), 0, 841),
      new layout.Settings({ scale: 1 }),
    );
    expect(page.height).toBe(841);
    expectApprox(page.width, 420.5);
  });

  it("page size limited page width", () => {
    const contentSize = new Vec2(2000, 1000);
    const page = layout.finalPageSize(
      contentSize,
      new layout.Page(0, 0, layout.Units.mm, layout.Margins.all(0), 841, 0),
      new layout.Settings({ scale: 1 }),
    );
    expectApprox(page.height, 420.5);
    expect(page.width).toBe(841);
  });
});

describe("TestFitToPage", () => {
  const page = () => new layout.Page(200, 100);
  const pageWithMargins = () =>
    new layout.Page(220, 120, layout.Units.mm, layout.Margins.all(10));

  it("stretch width", () => {
    expectApprox(layout.fitToPage(new Vec2(100, 10), page()), 2);
  });
  it("stretch height", () => {
    expectApprox(layout.fitToPage(new Vec2(10, 20), page()), 5);
  });
  it("shrink width", () => {
    expectApprox(layout.fitToPage(new Vec2(400, 10), page()), 0.5);
  });
  it("shrink height", () => {
    expectApprox(layout.fitToPage(new Vec2(50, 200), page()), 0.5);
  });
  it("stretch width margins", () => {
    expectApprox(layout.fitToPage(new Vec2(100, 10), pageWithMargins()), 2);
  });
  it("stretch height margins", () => {
    expectApprox(layout.fitToPage(new Vec2(10, 20), pageWithMargins()), 5);
  });
  it("shrink width margins", () => {
    expectApprox(layout.fitToPage(new Vec2(400, 10), pageWithMargins()), 0.5);
  });
  it("shrink height margins", () => {
    expectApprox(layout.fitToPage(new Vec2(50, 200), pageWithMargins()), 0.5);
  });
});

describe("TestSettings", () => {
  it("rotate content", () => {
    const settings = new layout.Settings({ contentRotation: 90 });
    expect(settings.contentRotation).toBe(90);
  });

  it("invalid rotate content angle raises exception", () => {
    expect(() => new layout.Settings({ contentRotation: 45 })).toThrow();
  });
});
