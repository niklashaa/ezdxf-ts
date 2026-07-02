// Port of upstream/tests/test_01_dxf_entities/test_120_style_table_entry.py
// Copyright (c) 2011-2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { Textstyle, getTextstyle } from "../../src/entities/textstyle.js";
import { DXFEntity } from "../../src/entities/dxfentity.js";

function newStyle(): Textstyle {
  return Textstyle.new({
    handle: "FFFF",
    dxfattribs: {
      name: "TEST",
      font: "NOFONT.ttf",
      width: 2.0,
    },
  }) as Textstyle;
}

describe("Textstyle table entry", () => {
  let style: Textstyle;
  beforeEach(() => {
    style = newStyle();
  });

  it("test name", () => {
    expect(style.dxf.name).toBe("TEST");
  });

  it("test font", () => {
    expect(style.dxf.font).toBe("NOFONT.ttf");
  });

  it("test width", () => {
    expect(style.dxf.width).toBe(2.0);
  });

  it("test height", () => {
    expect(style.dxf.height).toBe(0.0);
  });

  it("test oblique", () => {
    expect(style.dxf.oblique).toBe(0.0);
  });

  it("test bigfont", () => {
    expect(style.dxf.bigfont).toBe("");
  });

  it("test is backward", () => {
    expect(style.isBackward).toBe(false);
  });

  it("test set backward", () => {
    style.isBackward = true;
    expect(style.isBackward).toBe(true);
  });

  it("test is upside down", () => {
    expect(style.isUpsideDown).toBe(false);
  });

  it("test set is upside down", () => {
    style.isUpsideDown = true;
    expect(style.isUpsideDown).toBe(true);
  });

  it("test set is vertical stacked", () => {
    style.isVerticalStacked = true;
    expect(style.isVerticalStacked).toBe(true);
  });

  it("test not existing extended font data", () => {
    expect(style.hasExtendedFontData).toBe(false);
    expect(style.getExtendedFontData()).toEqual(["", false, false]);
  });

  it("test set extended font data", () => {
    style.setExtendedFontData("Arial", { italic: true, bold: true });
    expect(style.getExtendedFontData()).toEqual(["Arial", true, true]);
  });

  it("test dxf details for extended font data", () => {
    style.setExtendedFontData("Arial", { italic: true, bold: true });
    const xdata = style.getXdata("ACAD");
    expect(xdata.length).toBe(2);

    expect(xdata[0]!.code).toBe(1000);
    expect(xdata[0]!.value).toBe("Arial");

    expect(xdata[1]!.code).toBe(1071);
    expect(xdata[1]!.value).toBe(50331682);
  });
});

function newXStyle(): Textstyle {
  const style = Textstyle.new({
    handle: "FFFF",
    dxfattribs: {
      name: "OpenSans-BoldItalic",
      font: "OpenSans-BoldItalic.ttf",
    },
  }) as Textstyle;
  style.setXdata("ACAD", [
    [1000, "Open Sans"],
    [1071, 50331682],
  ]);
  return style;
}

it("test extended font data", () => {
  const xstyle = newXStyle();
  expect(xstyle.hasExtendedFontData).toBe(true);
  expect(xstyle.getExtendedFontData()).toEqual(["Open Sans", true, true]);
});

it("test discard extended font data", () => {
  const xstyle = newXStyle();
  xstyle.discardExtendedFontData();
  expect(xstyle.hasExtendedFontData).toBe(false);
});

const MALFORMED_STYLE = `0
STYLE
5
FEFE
100
AcDbTextStyleTableRecord
2
STY_EZDXF
70
0
40
0.0
41
1.5
50
30.0
71
0
42
0.0
3
txt
4

100
AcDbSymbolTableRecord
`;

it("test malformed style", () => {
  const style = Textstyle.fromText(MALFORMED_STYLE) as Textstyle;
  expect(style.dxf.name).toBe("STY_EZDXF");
  expect(style.dxf.handle).toBe("FEFE");
  expect(style.dxf.width).toBe(1.5);
  expect(style.dxf.oblique).toBe(30.0);
});

describe("get text style", () => {
  it("test get text style from non text entity", () => {
    const style = getTextstyle(new DXFEntity());
    expect(style.dxf.name).toBe("Standard");
  });

  it.skip("test get undefined text style from text entity — needs Drawing, phase 4 W6", () => {
    // upstream: doc.modelspace().add_text(..., style="Unknown") → get_textstyle
    // returns the "Standard" style.
  });

  it.skip("test get defined text style from text entity — needs Drawing, phase 4 W6", () => {
    // upstream: doc.styles.add("MyStyle", ...) then add_text(style="MyStyle")
    // → get_textstyle returns "MyStyle" with width=2, oblique=75.
  });
});
