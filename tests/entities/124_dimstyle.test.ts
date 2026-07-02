// Port of upstream/tests/test_01_dxf_entities/test_124_dimstyle_table_entry.py
// Copyright (C) 2011-2021, Manfred Moitzi
// License: MIT License
//
// PORT: upstream builds DimStyle entries through Drawing fixtures. `Drawing`,
// the DIMSTYLE table and render.arrows have all landed, so the tests are live.
// The upstream `dimstyle2` fixture uses `ezdxf.new("R2007", setup=("linetypes",))`
// to obtain the standard linetypes; `ezdxf.tools.standards` (setup) is not
// ported, so `makeDimstyle2` sets up the handful of blocks / text style /
// linetypes those tests actually touch directly instead — no behavioural change.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Drawing } from "../../src/document.js";
import { DimStyle } from "../../src/entities/dimstyle.js";
import { DXF12 } from "../../src/lldxf/const.js";
import { TagCollector, TagWriter, StringWriter } from "../../src/lldxf/tagwriter.js";

const TEXT_STYLE = "TextStyle";

function setupDoc(doc: Drawing): void {
  doc.blocks.new("left_arrow");
  doc.blocks.new("right_arrow");
  doc.blocks.new("arrow");
  doc.blocks.new("_DOT");
  doc.blocks.new("_OPEN");
  doc.styles.new(TEXT_STYLE);
}

function makeDimstyle(): DimStyle {
  const doc = Drawing.new();
  setupDoc(doc);
  return DimStyle.new({
    handle: "FFFF",
    doc,
    dxfattribs: { name: "DIMSTYLE1" },
  }) as DimStyle;
}

function makeDimstyle2(): DimStyle {
  const doc = newDoc("R2007");
  doc.blocks.new("left_arrow");
  doc.blocks.new("right_arrow");
  doc.blocks.new("TestArrow");
  doc.blocks.new("arrow");
  doc.styles.new(TEXT_STYLE);
  // Stand-ins for the linetypes that setup=("linetypes",) would provide; only
  // their existence (for handle resolution) is asserted on.
  for (const lt of ["DOT2", "DOT", "DOTX2"]) {
    if (!doc.linetypes.hasEntry(lt)) {
      doc.linetypes.new(lt);
    }
  }
  return doc.dimstyles.new("testing") as DimStyle;
}

describe("DimStyle table entry", () => {
  it("test dimstyle group codes", () => {
    const codes = DimStyle.CODE_TO_DXF_ATTRIB;
    expect(codes.has(105)).toBe(false);
    expect(codes.has(2)).toBe(false);
  });

  it("test name", () => {
    expect(makeDimstyle().dxf.name).toBe("DIMSTYLE1");
  });

  it("test set blk1 and blk2 arrows", () => {
    const dimstyle = makeDimstyle();
    dimstyle.setArrows("", "left_arrow", "right_arrow");
    expect(dimstyle.dxf.dimblk).toBe("");
    expect(dimstyle.dxf.dimblk1).toBe("left_arrow");
    expect(dimstyle.dxf.dimblk2).toBe("right_arrow");
  });

  it("test set both arrows", () => {
    const dimstyle = makeDimstyle();
    dimstyle.setArrows("arrow");
    expect(dimstyle.dxf.dimblk).toBe("arrow");
    expect(dimstyle.dxf.dimblk1).toBe("");
    expect(dimstyle.dxf.dimblk2).toBe("");

    dimstyle.setArrows("", "OPEN", "DOT");
    expect(dimstyle.dxf.dimblk).toBe("");
    expect(dimstyle.dxf.dimblk1).toBe("OPEN");
    expect(dimstyle.dxf.dimblk2).toBe("DOT");
  });

  it("test set tick", () => {
    const dimstyle = makeDimstyle();
    dimstyle.setTick(0.25);
    expect(dimstyle.dxf.dimtsz).toBe(0.25);
  });

  it("test set text align", () => {
    const dimstyle = makeDimstyle();
    dimstyle.setTextAlign(undefined, "above");
    expect(dimstyle.dxf.dimtad).toBe(1);
  });

  it("test set text format", () => {
    const dimstyle = makeDimstyle();
    dimstyle.setTextFormat({
      prefix: "+",
      postfix: " cm",
      rnd: 0.5,
      leadingZeros: false,
      trailingZeros: false,
    });
    expect(dimstyle.dxf.dimpost).toBe("+<> cm");
    expect(dimstyle.dxf.dimrnd).toBe(0.5);
    expect(dimstyle.dxf.dimzin).toBe(12);
  });

  it("test handle export", () => {
    const dimstyle2 = makeDimstyle2();
    const textstyle = (dimstyle2.doc as unknown as Drawing).styles.get(TEXT_STYLE);
    dimstyle2.setArrows("", "left_arrow", "right_arrow", "arrow");
    dimstyle2.dxf.dimtxsty = textstyle.dxf.name;

    const blocks = (dimstyle2.doc as unknown as Drawing).blocks;
    const leftArrow = blocks.get("left_arrow");
    const rightArrow = blocks.get("right_arrow");
    const leaderArrow = blocks.get("arrow");

    dimstyle2.setHandles();
    expect(dimstyle2.dxf.hasattr("dimblk_handle")).toBe(false);
    expect(dimstyle2.dxf.dimblk1_handle).toBe(leftArrow!.blockRecordHandle);
    expect(dimstyle2.dxf.dimblk2_handle).toBe(rightArrow!.blockRecordHandle);
    expect(dimstyle2.dxf.dimldrblk_handle).toBe(leaderArrow!.blockRecordHandle);
    expect(dimstyle2.dxf.dimtxsty_handle).toBe(textstyle.dxf.handle);
  });

  it("test resource handles export R2000", () => {
    const doc = newDoc();
    setupDoc(doc);
    const dimstyle = doc.dimstyles.add("MyStyle") as DimStyle;
    dimstyle.setArrows("arrow", "left_arrow", "right_arrow", "arrow");
    dimstyle.dxf.dimtxsty = TEXT_STYLE;
    const t = new TagCollector();
    dimstyle.exportDxf(t);
    const codes = new Set([340, 341, 342, 343, 344]);
    const handles = t.tags
      .filter((tag) => codes.has(tag.code))
      .map((tag) => tag.value as string);
    expect(handles.length).toBe(5);
    for (const handle of handles) {
      expect(doc.entitydb.has(handle)).toBe(true);
    }
  });

  it("test text stream for resource handles R2000", () => {
    const s = new StringWriter();
    const t = new TagWriter(s);

    const doc = newDoc();
    setupDoc(doc);
    const dimstyle = doc.dimstyles.add("MyStyle") as DimStyle;
    dimstyle.setArrows("arrow", "left_arrow", "right_arrow", "arrow");
    dimstyle.dxf.dimtxsty = TEXT_STYLE;

    dimstyle.exportDxf(t);
    const result = s.getValue();
    expect(result.includes("\n340\n")).toBe(true);
    expect(result.includes("\n341\n")).toBe(true);
    expect(result.includes("\n342\n")).toBe(true);
    expect(result.includes("\n343\n")).toBe(true);
    expect(result.includes("\n344\n")).toBe(true);
  });

  it("test dont write handles for R12", () => {
    const s = new StringWriter();
    const t = new TagWriter(s, DXF12, false);
    const dimstyle = makeDimstyle();
    dimstyle.exportDxf(t);
    const result = s.getValue();
    expect(result.includes("105\nFFFF\n")).toBe(false);
  });

  it("test dimstyle name", () => {
    expect(makeDimstyle2().dxf.name).toBe("testing");
  });

  it("test dimstyle blk1 and blk2 ticks", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setArrows("", "left_arrow", "right_arrow");
    expect(dimstyle2.getDxfAttrib("dimblk")).toBe("");
    expect(dimstyle2.getDxfAttrib("dimblk1")).toBe("left_arrow");
    expect(dimstyle2.getDxfAttrib("dimblk2")).toBe("right_arrow");
  });

  it("test dimstyle both ticks", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setArrows("arrow");
    expect(dimstyle2.getDxfAttrib("dimblk")).toBe("arrow");
    expect(dimstyle2.getDxfAttrib("dimblk1")).toBe(""); // closed filled
    expect(dimstyle2.getDxfAttrib("dimblk2")).toBe(""); // closed filled
    expect(dimstyle2.getDxfAttrib("dimblk1")).toBe("");
    expect(dimstyle2.getDxfAttrib("dimblk2")).toBe("");
  });

  it("test dimstyle virtual dimtxsty attribute", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.dxf.dimtxsty = TEXT_STYLE;
    expect(dimstyle2.dxf.dimtxsty).toBe(TEXT_STYLE);

    dimstyle2.setHandles();
    expect(dimstyle2.dxf.dimtxsty_handle).toBe(
      (dimstyle2.doc as unknown as Drawing).styles.get(TEXT_STYLE).dxf.handle,
    );
  });

  it("test dimstyle virtual dimldrblk attribute", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.dxf.dimldrblk = "CLOSED";

    dimstyle2.dxf.dimldrblk = "TestArrow";
    expect(dimstyle2.dxf.dimldrblk).toBe("TestArrow");
  });

  it("test dimstyle virtual linetypes attributes", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.dxf.dimltype = "DOT2";
    expect(dimstyle2.dxf.dimltype).toBe("DOT2");

    dimstyle2.dxf.dimltex1 = "DOT";
    expect(dimstyle2.dxf.dimltex1).toBe("DOT");

    dimstyle2.dxf.dimltex2 = "DOTX2";
    expect(dimstyle2.dxf.dimltex2).toBe("DOTX2");

    dimstyle2.setHandles();
    expect(dimstyle2.dxf.dimltype_handle).toBe(
      (dimstyle2.doc as unknown as Drawing).linetypes.get("DOT2").dxf.handle,
    );
    expect(dimstyle2.dxf.dimltex1_handle).toBe(
      (dimstyle2.doc as unknown as Drawing).linetypes.get("DOT").dxf.handle,
    );
    expect(dimstyle2.dxf.dimltex2_handle).toBe(
      (dimstyle2.doc as unknown as Drawing).linetypes.get("DOTX2").dxf.handle,
    );
  });

  it("test dimstyle set align", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setTextAlign(undefined, "above");
    expect(dimstyle2.dxf.dimtad).toBe(1);
    dimstyle2.setTextAlign("above1");
    expect(dimstyle2.dxf.dimjust).toBe(3);
  });

  it("test set text format 2", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setTextFormat({
      prefix: "+",
      postfix: " cm",
      rnd: 0.5,
      dec: 2,
      sep: ".",
      leadingZeros: false,
      trailingZeros: false,
    });
    expect(dimstyle2.dxf.dimpost).toBe("+<> cm");
    expect(dimstyle2.dxf.dimrnd).toBe(0.5);
    expect(dimstyle2.dxf.dimdec).toBe(2);
    expect(dimstyle2.dxf.dimdsep).toBe(".".charCodeAt(0));
    expect(dimstyle2.dxf.dimzin).toBe(12);
  });

  it("test set dimline format", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setDimlineFormat({
      color: 2,
      linetype: "DOT",
      lineweight: 18,
      extension: 0.33,
      disable1: true,
      disable2: true,
    });
    expect(dimstyle2.dxf.dimclrd).toBe(2);
    expect(dimstyle2.dxf.dimltype).toBe("DOT");
    expect(dimstyle2.dxf.dimlwd).toBe(18);
    expect(dimstyle2.dxf.dimdle).toBe(0.33);
    expect(dimstyle2.dxf.dimsd1).toBe(1);
    expect(dimstyle2.dxf.dimsd2).toBe(1);
  });

  it("test set extline format", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setExtlineFormat({
      color: 2,
      lineweight: 18,
      extension: 0.33,
      offset: 0.77,
      fixedLength: 0.5,
    });
    expect(dimstyle2.dxf.dimclre).toBe(2);
    expect(dimstyle2.dxf.dimlwe).toBe(18);
    expect(dimstyle2.dxf.dimexe).toBe(0.33);
    expect(dimstyle2.dxf.dimexo).toBe(0.77);
    expect(dimstyle2.dxf.dimfxlon).toBe(1);
    expect(dimstyle2.dxf.dimfxl).toBe(0.5);
  });

  it("test set extline1", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setExtline1("DOT", true);
    expect(dimstyle2.dxf.dimltex1).toBe("DOT");
    expect(dimstyle2.dxf.dimse1).toBe(1);
  });

  it("test set extline2", () => {
    const dimstyle2 = makeDimstyle2();
    dimstyle2.setExtline2("DOT", true);
    expect(dimstyle2.dxf.dimltex2).toBe("DOT");
    expect(dimstyle2.dxf.dimse2).toBe(1);
  });
});
