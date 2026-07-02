// Milestone A — round-trip smoke test (see docs/PLAN_DOCUMENT.md).
//
// For DXF R12 and R2018: ezdxf.new -> add one of each ported graphic entity to
// the modelspace -> writeText -> read back -> assert the entity count / types /
// attributes survive. Plus: with options.writeFixedMetaDataForTesting on, a
// write -> read -> write cycle produces IDENTICAL text (deterministic output).

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { new as newDoc, read } from "../../src/filemanagement.js";
import { options } from "../../src/options.js";
import type { Modelspace } from "../../src/layouts/layout.js";

function addPortedEntities(msp: Modelspace, withLwpolyline: boolean): string[] {
  const types: string[] = [];
  msp.addLine([0, 0], [1, 1]);
  types.push("LINE");
  msp.addPoint([2, 3]);
  types.push("POINT");
  msp.addCircle([3, 3], 5);
  types.push("CIRCLE");
  msp.addArc([3, 3], 5, 30, 60);
  types.push("ARC");
  msp.addText("smoke");
  types.push("TEXT");
  msp.addSolid([
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]);
  types.push("SOLID");
  msp.addTrace([
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]);
  types.push("TRACE");
  msp.add3dface([
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ]);
  types.push("3DFACE");
  msp.addShape("TestShape", [1, 2], 3.0);
  types.push("SHAPE");
  if (withLwpolyline) {
    msp.addLwpolyline([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    types.push("LWPOLYLINE");
  }
  return types;
}

describe.each([
  ["R12", false],
  ["R2018", true],
])("round-trip %s", (version, withLwpolyline) => {
  it("preserves entity count and types across writeText -> read", () => {
    const doc = newDoc(version);
    const msp = doc.modelspace();
    const expectedTypes = addPortedEntities(msp, withLwpolyline);

    const text = doc.writeText();
    const doc2 = read(text);
    const msp2 = doc2.modelspace();

    const loaded = [...msp2].map((e) => e.dxftype());
    expect(loaded.length).toBe(expectedTypes.length);
    // types survive (order preserved in the ENTITIES section)
    expect(loaded).toEqual(expectedTypes);
  });

  it("preserves a LINE's start/end attributes", () => {
    const doc = newDoc(version);
    doc.modelspace().addLine([1, 2, 0], [3, 4, 0]);
    const doc2 = read(doc.writeText());
    const line = [...doc2.modelspace()].find((e) => e.dxftype() === "LINE")!;
    expect((line.dxf.start as { isclose(o: unknown): boolean }).isclose([1, 2, 0])).toBe(
      true,
    );
    expect((line.dxf.end as { isclose(o: unknown): boolean }).isclose([3, 4, 0])).toBe(
      true,
    );
  });
});

describe("deterministic output (writeFixedMetaDataForTesting)", () => {
  beforeEach(() => {
    options.writeFixedMetaDataForTesting = true;
  });
  afterEach(() => {
    options.writeFixedMetaDataForTesting = false;
  });

  it("write -> read -> write is byte-identical for R2018", () => {
    const doc = newDoc("R2018");
    addPortedEntities(doc.modelspace(), true);
    const text1 = doc.writeText();
    const text2 = read(text1).writeText();
    expect(text2).toBe(text1);
  });

  // PORT / DXF quirk: R12 does not store TABLE-head handles, so on reload the
  // nine table heads are re-assigned fresh handles (Drawing._load ->
  // tables.createTableHandles), which advances $HANDSEED. Every byte except the
  // $HANDSEED value is deterministic — this is inherent R12 behavior, identical
  // to upstream ezdxf.
  it("write -> read -> write is deterministic for R12 (modulo $HANDSEED)", () => {
    const doc = newDoc("R12");
    addPortedEntities(doc.modelspace(), false);
    const text1 = doc.writeText();
    const text2 = read(text1).writeText();
    const normalize = (s: string): string =>
      s.replace(/\$HANDSEED\n\s*5\n[0-9A-Fa-f]+/, "$HANDSEED\n  5\nSEED");
    expect(normalize(text2)).toBe(normalize(text1));
  });
});
