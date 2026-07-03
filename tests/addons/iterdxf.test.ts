// PORT-added smoke test for the string-adapted iterdxf add-on.
//
// Upstream has no `iterdxf` unit tests (it is exercised only via file-based
// examples). This test validates the port's string-I/O adaptation: build a
// document, serialize it to DXF text, then iterate the modelspace both via the
// seekable `opendxf`/`IterDXF` path and the linear `modelspace` scan, and
// round-trip through `IterDXF.export`.
import { describe, it, expect } from "vitest";
import { new as newDoc, read } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { opendxf, modelspace, single_pass_modelspace } from "../../src/addons/iterdxf.js";

function buildDoc(version: string): string {
  const doc: Drawing = newDoc(version);
  const msp = doc.modelspace();
  msp.addLine([0, 0], [10, 0]);
  msp.addLine([0, 1], [10, 1]);
  msp.addCircle([1, 1], 5);
  msp.addPoint([2, 2]);
  const p = msp.addPolyline3d([
    [0, 0],
    [1, 1],
    [2, 0],
  ]);
  void p;
  return doc.writeText();
}

describe.each(["R12", "R2000"])("iterdxf (%s)", (version) => {
  it("IterDXF.modelspace yields all supported entities", () => {
    const text = buildDoc(version);
    const loader = opendxf(text);
    const types = [...loader.modelspace()].map((e) => e.dxftype());
    loader.close();
    expect(types.filter((t) => t === "LINE").length).toBe(2);
    expect(types).toContain("CIRCLE");
    expect(types).toContain("POINT");
    expect(types).toContain("POLYLINE");
  });

  it("IterDXF.modelspace can filter by type", () => {
    const text = buildDoc(version);
    const loader = opendxf(text);
    const lines = [...loader.modelspace(["LINE"])];
    loader.close();
    expect(lines.length).toBe(2);
    expect(lines.every((e) => e.dxftype() === "LINE")).toBe(true);
  });

  it("modelspace() linear scan matches IterDXF", () => {
    const text = buildDoc(version);
    const scanned = [...modelspace(text)].map((e) => e.dxftype()).sort();
    const single = [...single_pass_modelspace(text)]
      .map((e) => e.dxftype())
      .sort();
    expect(scanned.filter((t) => t === "LINE").length).toBe(2);
    expect(single).toEqual(scanned);
  });

  it("IterDXF.export round-trips a re-readable document", () => {
    const text = buildDoc(version);
    const loader = opendxf(text);
    const writer = loader.export();
    for (const entity of loader.modelspace(["LINE"])) {
      writer.write(entity);
    }
    writer.close();
    loader.close();

    const doc2 = read(writer.getValue());
    const lines = doc2.modelspace().query("LINE");
    expect(lines.length).toBe(2);
  });
});
