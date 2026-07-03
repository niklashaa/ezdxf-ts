// Port of upstream/tests/test_02_dxf_graphics/test_216_dimlines_R12.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
//
// End-to-end exercise of the standards `setup="all"` path: the EZDXF DIMSTYLE
// and the whole DIMENSION override + render pipeline on an R12 document.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { ARROWS } from "../../src/render/arrows.js";

type Msp = ReturnType<Drawing["modelspace"]>;
type Block = { query(q: string): { length: number } };

describe("dimlines R12", () => {
  // upstream: @pytest.fixture(scope="module") def dxf12()
  let dxf12: Drawing;
  beforeAll(() => {
    dxf12 = newDoc("R12", { setup: "all" });
  });

  it("dimstyle standard exists", () => {
    expect(dxf12.dimstyles.hasEntry("EZDXF")).toBe(true);
  });

  it("dimstyle override", () => {
    const msp: Msp = dxf12.modelspace();
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dxfattribs: { dimstyle: "EZDXF" },
    });
    const dimline = dimstyle.dimension;
    expect(dimline.dxf.dimstyle).toBe("EZDXF");

    const preset = new Map<string, unknown>([
      ["dimtxsty", "TEST"], // virtual attribute - 'dimtxsty_handle' stores the text style handle
      ["dimexe", 0.777],
      ["dimblk", ARROWS.dot_blank],
    ]);
    dimstyle.update(preset);
    expect(dimstyle.getItem("dimtxsty")).toBe("TEST");
    expect(dimstyle.getItem("dimexe")).toBe(0.777);

    expect(dimstyle.getItem("invalid")).toBeNull();

    // ignores invalid attributes
    dimstyle.update(new Map<string, unknown>([["invalid", 7]]));
    expect(dimstyle.getItem("invalid")).toBe(7);
    const dstyleOrig = dimstyle.get_dstyle_dict();
    expect(dstyleOrig.size).toBe(0);

    dimstyle.commit();
    // check group code 5 handling for 'dimblk'
    const data = dimline.getXdataList("ACAD", "DSTYLE");
    for (const tag of data) {
      if (tag.value === ARROWS.dot_blank) {
        expect(tag.code).toBe(
          1000, // "Despite group code 5, 'dimblk' should be treated as string, not as handle"
        );
      }
    }

    const dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.get("dimexe")).toBe(0.777);
    // unsupported DXF DimStyle attributes are not stored in dstyle
    expect(dstyle.has("dimtxsty")).toBe(false); // dimtxsty is not a DXF12 attribute
  });

  it("dimstyle override arrows", () => {
    const msp: Msp = dxf12.modelspace();
    const preset = {
      dimblk: "XYZ",
      dimblk1: "ABC",
      dimblk2: "DEF",
      dimldrblk: "ZZZLDR", // not supported by DXF12, but used by ezdxf for rendering
    };

    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dimstyle: "EZDXF",
      override: preset,
    });

    expect(dimstyle.getItem("dimblk")).toBe("XYZ");
    expect(dimstyle.getItem("dimblk1")).toBe("ABC");
    expect(dimstyle.getItem("dimblk2")).toBe("DEF");
    expect(dimstyle.getItem("dimldrblk")).toBe("ZZZLDR");

    const dstyleOrig = dimstyle.get_dstyle_dict();
    expect(dstyleOrig.size).toBe(0);

    dimstyle.commit();
    let dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.get("dimblk")).toBe("XYZ");
    expect(dstyle.get("dimblk1")).toBe("ABC");
    expect(dstyle.get("dimblk2")).toBe("DEF");
    expect(dstyle.has("dimldrblk")).toBe(false); // not supported by DXF12

    dimstyle.set_arrows("BLK", "B1", "B2", "LBLK");
    expect(dimstyle.getItem("dimblk")).toBe("BLK");
    expect(dimstyle.getItem("dimblk1")).toBe("B1");
    expect(dimstyle.getItem("dimblk2")).toBe("B2");
    // not supported by DXF12, but used by ezdxf for rendering
    expect(dimstyle.getItem("dimldrblk")).toBe("LBLK");

    dimstyle.commit();
    dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.get("dimblk")).toBe("BLK");
    expect(dstyle.get("dimblk1")).toBe("B1");
    expect(dstyle.get("dimblk2")).toBe("B2");
    expect(dstyle.has("dimnldrblk")).toBe(false); // not supported by DXF12
  });

  it("dimstyle override linetypes", () => {
    const msp: Msp = dxf12.modelspace();
    const preset = {
      dimltype: "DOT",
      dimltex1: "DOT2",
      dimltex2: "DOTX2",
    };
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dimstyle: "EZDXF",
      override: preset,
    });
    expect(dimstyle.getItem("dimltype")).toBe("DOT");
    expect(dimstyle.getItem("dimltex1")).toBe("DOT2");
    expect(dimstyle.getItem("dimltex2")).toBe("DOTX2");

    dimstyle.commit();
    const dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.has("dimltype")).toBe(false); // not supported by DXF12
    expect(dstyle.has("dimltype_handle")).toBe(false);
    expect(dstyle.has("dimltex1")).toBe(false);
    expect(dstyle.has("dimltex1_handle")).toBe(false);
    expect(dstyle.has("dimltex2")).toBe(false);
    expect(dstyle.has("dimltex2_handle")).toBe(false);
  });

  it("horizontal dimline", () => {
    const msp: Msp = dxf12.modelspace();
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0]);
    const dimline = dimstyle.dimension;
    expect(dimline.dxf.dimstyle).toBe("EZDXF");

    dimstyle.render();
    const blockName = dimline.dxf.geometry as string;
    expect(blockName.startsWith("*D")).toBe(true);

    // shortcut for: block = dxf12.blocks.get(block_name)
    const block = dimline.get_geometry_block() as Block;
    expect(block.query("TEXT").length).toBe(1);
    expect(block.query("INSERT").length).toBe(2);
    expect(block.query("LINE").length).toBe(3); // dimension line + 2 extension lines
    expect(block.query("POINT").length).toBe(3); // def points
  });
});
