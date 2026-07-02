// Port of upstream/tests/test_04_dxf_high_level_structs/test_422_drawing_object.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License

import { describe, it, expect, beforeAll } from "vitest";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { Drawing, decodeBase64 } from "../../src/document.js";
import { DXFValueError } from "../../src/lldxf/const.js";

const TEST_HEADER = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1009
  9
$DWGCODEPAGE
  3
ANSI_1252
  9
$HANDSEED
  5
FF
  0
ENDSEC
  0
SECTION
  2
ENTITIES
  0
ENDSEC
  0
EOF
`;

const MINIMALISTIC_DXF12 = `  0
SECTION
  2
ENTITIES
  0
ENDSEC
  0
EOF
`;

describe("Drawing object", () => {
  it("dxfversion from tags", () => {
    const doc = Drawing.fromTags(internalTagCompiler(TEST_HEADER));
    expect(doc.dxfversion).toBe("AC1009");
  });

  describe("R12 drawing", () => {
    let dwg: Drawing;
    beforeAll(() => {
      dwg = Drawing.new("AC1009");
    });

    it("dxfversion", () => {
      expect(dwg.dxfversion).toBe("AC1009");
    });

    it("acad_release", () => {
      expect(dwg.acadRelease).toBe("R12");
    });

    it("get layer", () => {
      const layer = dwg.layers.get("0");
      expect(layer.dxf.name).toBe("0");
    });

    it("error getting not existing layer", () => {
      expect(() => dwg.layers.get("TEST_NOT_EXISTING_LAYER")).toThrow(DXFValueError);
    });

    it("create layer", () => {
      const layer = dwg.layers.new("TEST_NEW_LAYER");
      expect(layer.dxf.name).toBe("TEST_NEW_LAYER");
    });

    it("error adding existing layer", () => {
      expect(() => dwg.layers.new("0")).toThrow(DXFValueError);
    });

    it("has layer", () => {
      expect(dwg.layers.hasEntry("0")).toBe(true);
    });

    it("has not layer", () => {
      expect(dwg.layers.hasEntry("TEST_LAYER_NOT_EXISTS")).toBe(false);
    });

    it("removing layer", () => {
      dwg.layers.new("TEST_NEW_LAYER_2");
      expect(dwg.layers.hasEntry("TEST_NEW_LAYER_2")).toBe(true);
      dwg.layers.remove("TEST_NEW_LAYER_2");
      expect(dwg.layers.hasEntry("TEST_NEW_LAYER_2")).toBe(false);
    });

    it("error removing not existing layer", () => {
      expect(() => dwg.layers.remove("TEST_LAYER_NOT_EXISTS")).toThrow(DXFValueError);
    });

    it("set drawing units", () => {
      dwg.units = 6;
      expect(dwg.header.get("$INSUNITS")).toBe(6);
      dwg.units = 5;
      expect(dwg.header.get("$INSUNITS")).toBe(5);
    });

    it("base64 encoding R12", () => {
      const data = dwg.encodeBase64();
      const doc = decodeBase64(data);
      expect(doc.acadRelease).toBe("R12");
    });
  });

  describe("R2000 drawing", () => {
    let dwg: Drawing;
    beforeAll(() => {
      dwg = Drawing.new("AC1015");
    });

    it("dxfversion", () => {
      expect(dwg.dxfversion).toBe("AC1015");
    });

    it("acad_release", () => {
      expect(dwg.acadRelease).toBe("R2000");
    });

    it("base64 encoding R2000", () => {
      const data = dwg.encodeBase64();
      const doc = decodeBase64(data);
      expect(doc.acadRelease).toBe("R2000");
    });
  });

  describe("minimalistic R12 (loaded from tags)", () => {
    let minR12: Drawing;
    beforeAll(() => {
      minR12 = Drawing.fromTags(internalTagCompiler(MINIMALISTIC_DXF12));
    });

    it("header section", () => {
      expect(minR12.header.get("$ACADVER")).toBe("AC1009");
      expect(minR12.header.get("$DWGCODEPAGE")).toBe("ANSI_1252");
    });

    it("layers table", () => {
      expect(minR12.layers.length).toBe(2);
      expect(minR12.layers.hasEntry("0")).toBe(true);
      expect(minR12.layers.hasEntry("Defpoints")).toBe(true);
    });

    it("styles table", () => {
      expect(minR12.styles.length).toBe(1);
      expect(minR12.styles.hasEntry("Standard")).toBe(true);
    });

    it("linetypes table", () => {
      expect(minR12.linetypes.length).toBe(3);
      expect(minR12.linetypes.hasEntry("continuous")).toBe(true);
      expect(minR12.linetypes.hasEntry("ByLayer")).toBe(true);
      expect(minR12.linetypes.hasEntry("ByBlock")).toBe(true);
    });

    it("blocks section", () => {
      expect(minR12.blocks.length).toBe(2);
      expect(minR12.blocks.has("*Model_Space")).toBe(true);
      expect(minR12.blocks.has("*Paper_Space")).toBe(true);
    });

    it("entity section", () => {
      expect(minR12.entities.length).toBe(0);
    });
  });

  describe("chain layouts and blocks", () => {
    it("unique handles across layouts and blocks", () => {
      for (const dwg of [Drawing.new("AC1009"), Drawing.new("AC1015")]) {
        const msp = dwg.modelspace();
        const lineMsp = msp.addLine([0, 0], [1, 1]);
        const blk = dwg.blocks.new("TEST_CHAIN");
        const lineBlk = blk.addLine([0, 0], [1, 1]);

        const handles = [...dwg.chainLayoutsAndBlocks()].map(
          (e) => e.dxf.handle as string,
        );
        // check for unique handles
        expect(handles.length).toBe(new Set(handles).size);

        const check = new Set([lineMsp.dxf.handle, lineBlk.dxf.handle]);
        const intersection = new Set(
          [...check].filter((h) => handles.includes(h as string)),
        );
        expect(intersection).toEqual(check);
      }
    });
  });
});
