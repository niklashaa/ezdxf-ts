// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_05_tools/test_543_select.py
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import * as select from "../../src/select.js";

let msp: Modelspace;

beforeAll(() => {
  const doc = newDoc();
  const m = doc.modelspace();
  m.addPoint([0, 1]);
  m.addCircle([0, 0], 5);
  m.addLine([-1, -1], [1, 1]);
  m.addLwpolyline(
    [
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ],
    "xy",
    { close: true },
  );
  msp = m as unknown as Modelspace;
});

describe("BoundingBox vs Window", () => {
  it("all inside", () => {
    const window = new select.Window([-5, -5], [5, 5]);
    const selection = select.bboxInside(window, msp);
    expect(selection.length).toBe(4);
  });

  it("inside select point", () => {
    const window = new select.Window([-1, 0], [1, 2]);
    const selection = select.bboxInside(window, msp);
    expect(selection.length).toBe(1);
    expect(selection.at(0).dxftype()).toBe("POINT");
  });

  it("inside select point and line", () => {
    const window = new select.Window([-1, -1], [1, 1]);
    const selection = select.bboxInside(window, msp);
    expect(selection.length).toBe(2);
    expect(selection.at(0).dxftype()).toBe("POINT");
    expect(selection.at(1).dxftype()).toBe("LINE");
  });

  it("outside none", () => {
    const window = new select.Window([-5, -5], [5, 5]);
    const selection = select.bboxOutside(window, msp);
    expect(selection.length).toBe(0);
  });

  it("outside all", () => {
    const window = new select.Window([6, 6], [7, 7]);
    const selection = select.bboxOutside(window, msp);
    expect(selection.length).toBe(4);
  });

  it("overlaps all", () => {
    const window = new select.Window([0, 0], [2, 2]);
    const selection = select.bboxOverlap(window, msp);
    expect(selection.length).toBe(4);
  });

  it("overlap selects touching entities", () => {
    const window = new select.Window([5, 5], [6, 6]);
    const selection = select.bboxOverlap(window, msp);
    expect(selection.length).toBe(1);
    expect(selection.at(0).dxftype()).toBe("CIRCLE");
  });
});

describe("BoundingBox vs Circle", () => {
  it("all inside", () => {
    const circle = new select.Circle([0, 0], 10);
    const selection = select.bboxInside(circle, msp);
    expect(selection.length).toBe(4);
  });

  it("all outside", () => {
    const circle = new select.Circle([7, 7], 1);
    const selection = select.bboxOutside(circle, msp);
    expect(selection.length).toBe(4);
  });

  it("none outside", () => {
    const circle = new select.Circle([0, 0], 1);
    const selection = select.bboxOutside(circle, msp);
    expect(selection.length).toBe(0);
  });

  it("outside corner case point", () => {
    const circle = new select.Circle([1, 0], 1);
    const selection = select.bboxOutside(circle, msp.query("POINT"));
    expect(selection.length).toBe(1);
  });

  it("outside corner case polyline", () => {
    const circle = new select.Circle([0, 0], 2);
    const selection = select.bboxOutside(circle, msp.query("LWPOLYLINE"));
    expect(selection.length).toBe(0);
  });

  it("overlap all", () => {
    const circle = new select.Circle([0, 0], 1);
    const selection = select.bboxOverlap(circle, msp);
    expect(selection.length).toBe(4);
  });

  it("overlap none", () => {
    const circle = new select.Circle([7, 0], 1);
    const selection = select.bboxOverlap(circle, msp);
    expect(selection.length).toBe(0);
  });

  it("is overlapping point", () => {
    const circle = new select.Circle([0, 0], 1);
    const selection = select.bboxOverlap(circle, msp.query("POINT"));
    expect(selection.length).toBe(1);
  });

  it("is overlapping line", () => {
    const circle = new select.Circle([-1, 1], 1);
    const selection = select.bboxOverlap(circle, msp.query("LINE"));
    expect(selection.length).toBe(1);
  });
});

describe("BoundingBox vs Polygon", () => {
  it.each([
    [[]],
    [[[0, 0]]],
    [
      [
        [0, 0],
        [0, 0],
      ],
    ],
    [
      [
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    ],
  ])("invalid vertex count %#", (vertices) => {
    expect(() => new select.Polygon(vertices as number[][])).toThrow();
  });

  it("all inside", () => {
    const polygon = new select.Polygon([
      [-5, -5],
      [5, -5],
      [5, 5],
      [-5, 5],
    ]);
    const selection = select.bboxInside(polygon, msp);
    expect(selection.length).toBe(4);
  });

  it("circle not inside", () => {
    const polygon = new select.Polygon([
      [-2, -2],
      [2, -2],
      [2, 2],
      [-2, 2],
    ]);
    const selection = select.bboxInside(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(0);
  });

  it("circle is not inside concave polygon", () => {
    const polygon = new select.Polygon([
      [-10, -10],
      [10, -10],
      [10, 10],
      [0, 0],
      [-10, 10],
    ]);
    let selection = select.bboxInside(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(0);

    selection = select.bboxOutside(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(0);
  });

  it("all outside", () => {
    const polygon = new select.Polygon([
      [6, 6],
      [7, 6],
      [7, 7],
      [6, 7],
    ]);
    const selection = select.bboxOutside(polygon, msp);
    expect(selection.length).toBe(4);
  });

  it("point is outside", () => {
    const polygon = new select.Polygon([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    const selection = select.bboxOutside(polygon, msp.query("POINT"));
    expect(selection.length).toBe(1);
  });

  it("line is not outside", () => {
    const polygon = new select.Polygon([
      [-1, -3],
      [1, -3],
      [0, 3],
    ]);
    const selection = select.bboxOutside(polygon, msp.query("LINE"));
    expect(selection.length).toBe(0);
  });

  it("all overlap", () => {
    const polygon = new select.Polygon([
      [-5, -5],
      [5, -5],
      [5, 5],
      [-5, 5],
    ]);
    const selection = select.bboxOverlap(polygon, msp);
    expect(selection.length).toBe(4);
  });

  it("point not overlaps", () => {
    const polygon = new select.Polygon([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    const selection = select.bboxOverlap(polygon, msp.query("POINT"));
    expect(selection.length).toBe(0);
  });

  it("line overlaps", () => {
    const polygon = new select.Polygon([
      [-1, -3],
      [1, -3],
      [0, 3],
    ]);
    const selection = select.bboxOverlap(polygon, msp.query("LINE"));
    expect(selection.length).toBe(1);
  });

  it("circle overlaps", () => {
    const polygon = new select.Polygon([
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]);
    const selection = select.bboxOverlap(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(1);
  });

  it("concave", () => {
    const polygon = new select.Polygon([
      [-10, -10],
      [-10, -20],
      [20, -20],
      [20, 20],
      [10, 20],
      [10, -10],
    ]);
    let selection = select.bboxInside(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(0);

    selection = select.bboxOutside(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(1);

    selection = select.bboxOverlap(polygon, msp.query("CIRCLE"));
    expect(selection.length).toBe(0);
  });
});

describe("BoundingBox intersects fence", () => {
  it.each([[[]], [[[0, 0]]]])("invalid vertex count %#", (vertices) => {
    expect(() =>
      select.bboxCrossesFence(vertices as number[][], msp),
    ).toThrow();
  });

  it("overlap all except point", () => {
    const selection = select.bboxCrossesFence(
      [
        [-5, 0],
        [5, 0],
      ],
      msp,
    );
    expect(selection.length).toBe(3);
  });

  it("can not select point", () => {
    const selection = select.bboxCrossesFence(
      [
        [-5, 1],
        [5, 1],
      ],
      msp.query("POINT"),
    );
    expect(selection.length).toBe(0);
  });

  it("select nothing inside a closed fence", () => {
    const selection = select.bboxCrossesFence(
      [
        [-9, -9],
        [-9, 9],
        [9, 9],
        [-9, 9],
        [-9, -9],
      ],
      msp,
    );
    expect(selection.length).toBe(0);
  });

  it("select by touching bbox corner", () => {
    const selection = select.bboxCrossesFence(
      [
        [0, 10],
        [10, 0],
      ],
      msp,
    );
    expect(selection.length).toBe(1);
  });
});

it("point selects all", () => {
  const selection = select.pointInBbox([0, 1], msp);
  expect(selection.length).toBe(4);
});

it("all entities chained by bounding boxes", () => {
  const doc = newDoc();
  const m = doc.modelspace();
  for (let x = 0; x < 10; x++) {
    m.addLine([x, 0], [x + 1.01, 1]);
  }

  const start = [...(m as unknown as Iterable<never>)].at(-1)!;
  const selected = select.bboxChained(start, m);
  expect(selected.length).toBe(10);
});

describe("PlanarSearchIndex", () => {
  it("circle select radius 1", () => {
    const psi = new select.PlanarSearchIndex(msp);
    const result = psi.detectionPointInCircle([0, 0], 1);
    expect(result.length).toBe(1);
    expect(result[0]!.dxftype()).toBe("POINT");
  });

  it("circle select radius 2", () => {
    const psi = new select.PlanarSearchIndex(msp);
    const result = psi.detectionPointInCircle([0, 0], 2);
    expect(result.length).toBe(2);
    const types = new Set(result.map((e) => e.dxftype()));
    expect(types.has("POINT")).toBe(true);
    expect(types.has("LINE")).toBe(true);
  });

  it("circle select all", () => {
    const psi = new select.PlanarSearchIndex(msp);
    const result = psi.detectionPointInCircle([0, 0], 8);
    expect(result.length).toBe(4);
  });

  it("rect select", () => {
    const psi = new select.PlanarSearchIndex(msp);
    const result = psi.detectionPointInRect([-1, -1], [1, 1]);
    expect(result.length).toBe(2);
    const types = new Set(result.map((e) => e.dxftype()));
    expect(types.has("POINT")).toBe(true);
    expect(types.has("LINE")).toBe(true);
  });

  it("rect select all", () => {
    const psi = new select.PlanarSearchIndex(msp);
    const result = psi.detectionPointInRect([-5, -5], [5, 5]);
    expect(result.length).toBe(4);
  });
});
