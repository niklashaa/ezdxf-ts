// Port of upstream/integration_tests/test_r12writer.py
// Copyright (c) 2018-2019, Manfred Moitzi
// License: MIT License
//
// PORT: the upstream test writes to a temporary file and re-reads it with
// `ezdxf.readfile`. The browser has no filesystem, so the writer collects into
// a `StringWriter` / `BytesWriter` and the result is re-read via
// `read(text)` / `readBinary(bytes)`. The `filename` fixture and the
// file-existence checks (`test_if_exists`) are dropped as filesystem-only.
import { describe, it, expect, beforeAll } from "vitest";
import { read, readBinary } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { StringWriter, BytesWriter } from "../../src/lldxf/tagwriter.js";
import { r12writer } from "../../src/addons/r12writer.js";
import { expectVecApprox } from "../helpers.js";

const MAX_X_COORD = 1000.0;
const MAX_Y_COORD = 1000.0;
const CIRCLE_COUNT = 999;

// Shared state: the ASCII document written once, then re-read by the read tests
// (mirrors the module-scoped `filename` fixture).
let dxfText: string;

describe("r12writer integration", () => {
  beforeAll(() => {
    const stream = new StringWriter();
    r12writer(stream, (dxf) => {
      dxf.addLine([0, 0], [17, 23]);
      dxf.addArc([0, 0], 3, { start: 0, end: 175 });
      dxf.addSolid([
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]);
      dxf.addPoint([1.5, 1.5]);
      dxf.addPolyline2d([
        [5, 5],
        [7, 3],
        [7, 6],
      ]); // 2d polyline
      dxf.addPolyline2d(
        [
          [5, 5],
          [7, 3],
          [7, 6],
        ],
        { closed: true },
      ); // closed 2d polyline
      dxf.addPolyline2d(
        [
          [5, 5],
          [7, 3, 0.5],
          [7, 6],
        ],
        { format: "xyb", startWidth: 0.1, endWidth: 0.2 },
      ); // 2d polyline with bulge value
      dxf.addPolyline([
        [4, 3],
        [8, 5],
        [2, 4],
      ]); // 2d as 3d polyline
      dxf.addPolyline(
        [
          [4, 3, 2],
          [8, 5, 0],
          [2, 4, 9],
        ],
        { closed: true },
      ); // closed 3d polyline
      dxf.addText("test the text entity", { align: "MIDDLE_CENTER" });

      for (let i = 0; i < CIRCLE_COUNT; i++) {
        dxf.addCircle([MAX_X_COORD * Math.random(), MAX_Y_COORD * Math.random()], 2);
      }
    });
    dxfText = stream.getValue();
  });

  it("read r12", () => {
    const dwg = read(dxfText);
    const msp = dwg.modelspace();
    const circles = msp.query("CIRCLE");
    expect(circles.length).toBe(CIRCLE_COUNT);

    const polylines = [...msp.query("POLYLINE")] as never as Array<{
      length: number;
      isClosed: boolean;
      vertices: Array<{ dxf: { getDefault(k: string): unknown } }>;
      dxf: { get(k: string): unknown };
    }>;

    let p = polylines[0]!; // 2d polyline
    expect(p.length).toBe(3);
    expect(p.dxf.get("flags")).toBe(0);

    p = polylines[1]!; // closed 2d polyline
    expect(p.length).toBe(3);
    expect(p.dxf.get("flags")).toBe(1);
    expect(p.isClosed).toBe(true);

    p = polylines[2]!; // 2d polyline with bulge value
    expect(p.dxf.get("flags")).toBe(0);
    expect(p.vertices[0]!.dxf.getDefault("bulge")).toBe(0);
    expect(p.vertices[1]!.dxf.getDefault("bulge")).toBe(0.5);
    expect(p.vertices[2]!.dxf.getDefault("bulge")).toBe(0);
    expect(p.dxf.get("default_start_width")).toBe(0.1);
    expect(p.dxf.get("default_end_width")).toBe(0.2);

    p = polylines[3]!; // 2d as 3d polyline
    expect(p.length).toBe(3);
    expect(p.dxf.get("flags")).toBe(8);

    p = polylines[4]!; // closed 3d polyline
    expect(p.length).toBe(3);
    expect(p.dxf.get("flags")).toBe(1 + 8);
    expect(p.isClosed).toBe(true);
  });

  it("context manager writes the tail even when the body throws", () => {
    const stream = new StringWriter();
    expect(() => {
      r12writer(stream, (dxf) => {
        dxf.addLine([0, 0], [17, 23]);
        throw new Error("ValueError");
      });
    }).toThrow("ValueError");

    const dwg = read(stream.getValue());
    const entities = [...dwg.modelspace()];
    expect(entities.length).toBe(1);
    expect(entities[0]!.dxftype()).toBe("LINE");
  });

  it("write and read binary dxf", () => {
    const stream = new BytesWriter();
    r12writer(
      stream,
      (dxf) => {
        dxf.addLine([0, 0], [17, 23]);
      },
      { fmt: "bin" },
    );

    const doc: Drawing = readBinary(stream.getValue());
    const line = doc.modelspace().at(0) as never as {
      dxftype(): string;
      dxf: { get(k: string): unknown };
    };
    expect(line.dxftype()).toBe("LINE");
    expectVecApprox(line.dxf.get("start") as never, [0, 0, 0]);
    expectVecApprox(line.dxf.get("end") as never, [17, 23, 0]);
  });
});
