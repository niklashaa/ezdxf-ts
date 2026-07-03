// Hand-written focused tests for Drawing methods that previously threw stale
// `PORT: ... phase N` errors and are now implemented:
//   * createAllArrowBlocks  (document.ts → render/arrows ARROWS.createBlock)
//   * write(stream, "bin") / writeBinary  (document.ts → BinaryTagWriter)
//   * pageSetup             (document.ts → tools/standards PAGE_SIZES)
// No upstream unit test targets these directly, so these are hand-written.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { ARROWS } from "../../src/render/arrows.js";
import { DXFVersionError } from "../../src/lldxf/const.js";

describe("Drawing.createAllArrowBlocks", () => {
  it("creates a BLOCK definition for every standard AutoCAD arrow", () => {
    const doc = newDoc();
    doc.createAllArrowBlocks();
    // '_DOT' is the block for the acad "DOT" arrow, '_CLOSEDFILLED' for "".
    expect(doc.blocks.has("_DOT")).toBe(true);
    expect(doc.blocks.has("_CLOSEDFILLED")).toBe(true);
    // Every acad arrow name maps to an existing block.
    for (const name of ARROWS.acadArrows) {
      expect(doc.blocks.has(ARROWS.blockName(name))).toBe(true);
    }
  });
});

describe("Drawing binary DXF output", () => {
  it("writeBinary returns bytes starting with the sentinel signature", () => {
    const doc = newDoc(); // R2013 (AC1027) → UTF-8 output encoding
    const bytes = doc.writeBinary();
    expect(bytes).toBeInstanceOf(Uint8Array);
    const sentinel = new TextEncoder().encode("AutoCAD Binary DXF\r\n\x1a\x00");
    expect(bytes.slice(0, sentinel.length)).toEqual(sentinel);
    // A real drawing is far larger than just the signature.
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("write() rejects an unknown output format", () => {
    const doc = newDoc();
    expect(() => doc.writeBinary("zzz")).toThrow(RangeError);
  });
});

describe("Drawing.pageSetup", () => {
  it("creates a paperspace layout for a known paper format", () => {
    const doc = newDoc();
    const psp = doc.pageSetup("MyLayout", "ISO A3");
    expect(psp).toBeTruthy();
    expect(doc.layoutNames()).toContain("MyLayout");
  });

  it("throws for an unknown paper format", () => {
    const doc = newDoc();
    expect(() => doc.pageSetup("L1", "NO SUCH FORMAT")).toThrow(RangeError);
  });

  it("is not supported for DXF R12", () => {
    const doc = newDoc("AC1009"); // R12
    expect(() => doc.pageSetup("L1", "ISO A3")).toThrow(DXFVersionError);
  });
});
