// Port of upstream/tests/test_08_addons/test_806_acadctb.py
// Copyright (c) 2010-2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { fileURLToPath } from "node:url";
import { existsSync, unlinkSync } from "node:fs";
import {
  PlotStyle,
  ColorDependentPlotStyles,
  NamedPlotStyles,
  PlotStyleFileParser,
  StringIO,
  colorName,
  getBool,
  load,
  COLOR_RGB,
  COLOR_ACI,
  AUTOMATIC,
  OBJECT_LINETYPE,
  OBJECT_LINEWEIGHT,
  END_STYLE_SQUARE,
  END_STYLE_OBJECT,
  JOIN_STYLE_ROUND,
  JOIN_STYLE_MITER,
  JOIN_STYLE_OBJECT,
  FILL_STYLE_SOLID,
  FILL_STYLE_CHECKERBOARD,
  FILL_STYLE_OBJECT,
  DEFAULT_LINE_WEIGHTS,
} from "../../src/addons/acadctb.js";
import { expectApprox } from "../helpers.js";

function fixture(name: string): string {
  return fileURLToPath(
    new URL(`../../upstream/tests/test_08_addons/${name}`, import.meta.url),
  );
}

describe("TestPlotStyle", () => {
  it("init", () => {
    const style = new PlotStyle(0, {
      description: "memo",
      color_policy: 3,
      physical_pen_number: 7,
      virtual_pen_number: 8,
      screen: 99,
      linepattern_size: 0.7,
      linetype: 17,
      adaptive_linetype: false,
      lineweight: 19,
      end_style: 1,
      join_style: 2,
      fill_style: 3,
    });
    expect(style.description).toBe("memo");
    expect(style.name).toBe("Color_1");
    expect(style.localizedName).toBe("Color_1");
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(true);
    expect(style.physicalPenNumber).toBe(7);
    expect(style.virtualPenNumber).toBe(8);
    expect(style.screen).toBe(99);
    expect(style.linepatternSize).toBe(0.7);
    expect(style.adaptiveLinetype).toBe(false);
    expect(style.lineweight).toBe(19);
    expect(style.endStyle).toBe(1);
    expect(style.joinStyle).toBe(2);
    expect(style.fillStyle).toBe(3);
  });

  it("get set color", () => {
    const style = new PlotStyle(0);
    style.color = [123, 23, 77];
    expect(style.color).toEqual([123, 23, 77]);
  });

  it("object color", () => {
    const style = new PlotStyle(0);
    style.color = [123, 77, 1];
    style.setObjectColor();
    expect(style.hasObjectColor()).toBe(true);
  });

  it("dithering", () => {
    const style = new PlotStyle(0);
    style.dithering = true;
    expect(style.dithering).toBe(true);
    style.dithering = false;
    expect(style.dithering).toBe(false);
  });

  it("grayscale", () => {
    const style = new PlotStyle(0);
    style.grayscale = true;
    expect(style.grayscale).toBe(true);
    style.grayscale = false;
    expect(style.grayscale).toBe(false);
  });

  it("dxf color index", () => {
    const style = new PlotStyle(0);
    expect(style.aci).toBe(1);
  });

  it("set lineweight", () => {
    const styles = new ColorDependentPlotStyles();
    const style = styles.get(5);
    style.setLineweight(0.5);
    expect(style.lineweight).toBe(13);
  });

  it("write", () => {
    const expected =
      " 0{\n" +
      '  name="Color_1\n' +
      '  localized_name="Color_1\n' +
      '  description="\n' +
      "  color=-1\n" +
      "  color_policy=1\n" +
      "  physical_pen_number=0\n" +
      "  virtual_pen_number=0\n" +
      "  screen=100\n" +
      "  linepattern_size=0.5\n" +
      "  linetype=31\n" +
      "  adaptive_linetype=TRUE\n" +
      "  lineweight=0\n" +
      "  fill_style=73\n" +
      "  end_style=4\n" +
      "  join_style=5\n" +
      " }\n";
    const style = new PlotStyle(0);
    const fp = new StringIO();
    style.write(fp);
    expect(fp.getvalue()).toBe(expected);
  });
});

describe("TestColorDependentPlotStyles", () => {
  const makeStyles = () => new ColorDependentPlotStyles("TestCase");

  it("set style", () => {
    const styles = makeStyles();
    const style = styles.newStyle(3, { description: "TestCase" });
    expect(style.namedColor).toBe(false);
    expect(style.colorType).toBeNull();
    expect(style.description).toBe("TestCase");
  });

  it("get style", () => {
    const styles = makeStyles();
    styles.newStyle(3, { description: "TestCase" });
    expect(styles.get(3).description).toBe("TestCase");
  });

  it("get color", () => {
    const styles = makeStyles();
    const style = styles.newStyle(4, { description: "TestCase" });
    style.color = [123, 17, 99];
    expect(style.namedColor).toBe(false);
    expect(style.colorType).toBe(COLOR_RGB);
    expect(styles.get(4).color).toEqual([123, 17, 99]);
  });

  it("get lineweight", () => {
    const styles = makeStyles();
    const style = styles.newStyle(5, { description: "TestCase" });
    style.setLineweight(0.7);
    expectApprox(styles.getLineweight(5) as number, 0.7, 0, 1e-6);
  });

  it("get lineweight none", () => {
    const styles = makeStyles();
    const style = styles.newStyle(5, { description: "TestCase" });
    style.setLineweight(0.0);
    expect(styles.getLineweight(5)).toBeNull();
  });

  it("get lineweight index", () => {
    const styles = makeStyles();
    expect(styles.getLineweightIndex(0.5)).toBe(13);
  });

  it("get table lineweight", () => {
    const styles = makeStyles();
    expect(styles.getTableLineweight(13)).toBe(0.5);
  });

  it("set table lineweight", () => {
    const styles = makeStyles();
    styles.setTableLineweight(7, 1.7);
    expectApprox(styles.getTableLineweight(7), 1.7, 0, 1e-6);
  });

  it("set table lineweight index error", () => {
    const styles = makeStyles();
    const indexOutOfRange = styles.lineweights.length + 7;
    const index = styles.setTableLineweight(indexOutOfRange, 7.77);
    expectApprox(styles.getTableLineweight(index), 7.77, 0, 1e-6);
  });

  it("write header", () => {
    const expected =
      'description="\n' +
      "aci_table_available=TRUE\n" +
      "scale_factor=1.0\n" +
      "apply_factor=FALSE\n" +
      "custom_lineweight_display_units=0\n";
    const styles = new ColorDependentPlotStyles();
    const fp = new StringIO();
    styles._writeHeader(fp);
    expect(fp.getvalue()).toBe(expected);
  });

  it("write aci table", () => {
    const parts: string[] = [];
    for (let index = 0; index < 255; index++) {
      parts.push(` ${index}="Color_${index + 1}`);
    }
    const expected = "aci_table{\n" + parts.join("\n") + "\n}\n";
    const styles = new ColorDependentPlotStyles();
    const fp = new StringIO();
    styles._writeAciTable(fp);
    expect(fp.getvalue()).toBe(expected);
  });

  it("write lineweights", () => {
    const expected =
      "custom_lineweight_table{\n" +
      " 0=0.00\n 1=0.05\n 2=0.09\n 3=0.10\n 4=0.13\n" +
      " 5=0.15\n 6=0.18\n 7=0.20\n 8=0.25\n 9=0.30\n" +
      " 10=0.35\n 11=0.40\n 12=0.45\n 13=0.50\n 14=0.53\n" +
      " 15=0.60\n 16=0.65\n 17=0.70\n 18=0.80\n 19=0.90\n" +
      " 20=1.00\n 21=1.06\n 22=1.20\n 23=1.40\n 24=1.58\n" +
      " 25=2.00\n 26=2.11\n}\n";
    const styles = new ColorDependentPlotStyles();
    const fp = new StringIO();
    styles._writeLineweights(fp);
    expect(fp.getvalue()).toBe(expected);
  });
});

describe("TestNamedPlotStyles", () => {
  const makeStb = () => new NamedPlotStyles("TestCase");

  it("set style", () => {
    const stb = makeStb();
    const style = stb.newStyle("ezdxf", { description: "TestCase" });
    expect(style.namedColor).toBe(true);
    expect(style.colorType).toBeNull();
    expect(style.description).toBe("TestCase");
  });

  it("get style", () => {
    const stb = makeStb();
    stb.newStyle("mozman", { description: "ezdxf comment" });
    expect(stb.get("mozman").description).toBe("ezdxf comment");
  });

  it("get color", () => {
    const stb = makeStb();
    const style = stb.newStyle("mozman2");
    style.color = [123, 17, 99];
    expect(style.namedColor).toBe(true);
    // named colors has always color type: COLOR_ACI, why?
    expect(style.colorType).toBe(COLOR_ACI);
    expect(stb.get("mozman2").color).toEqual([123, 17, 99]);
  });

  it("get lineweight", () => {
    const stb = makeStb();
    const style = stb.newStyle("mozman5");
    style.setLineweight(0.7);
    expectApprox(stb.getLineweight("mozman5") as number, 0.7, 0, 1e-6);
  });

  it("get lineweight none", () => {
    const stb = makeStb();
    const style = stb.newStyle("mozman4");
    style.setLineweight(0.0);
    expect(stb.getLineweight("mozman4")).toBeNull();
  });

  it("get lineweight index", () => {
    const stb = makeStb();
    expect(stb.getLineweightIndex(0.5)).toBe(13);
  });

  it("get table lineweight", () => {
    const stb = makeStb();
    expect(stb.getTableLineweight(13)).toBe(0.5);
  });

  it("set table lineweight", () => {
    const stb = makeStb();
    stb.setTableLineweight(7, 1.7);
    expectApprox(stb.getTableLineweight(7), 1.7, 0, 1e-6);
  });

  it("set table lineweight index error", () => {
    const stb = makeStb();
    const indexOutOfRange = stb.lineweights.length + 7;
    const index = stb.setTableLineweight(indexOutOfRange, 7.77);
    expectApprox(stb.getTableLineweight(index), 7.77, 0, 1e-6);
  });

  it("write header", () => {
    const expected =
      'description="\n' +
      "aci_table_available=FALSE\n" +
      "scale_factor=1.0\n" +
      "apply_factor=FALSE\n" +
      "custom_lineweight_display_units=0\n";
    const stb = new NamedPlotStyles();
    const fp = new StringIO();
    stb._writeHeader(fp);
    expect(fp.getvalue()).toBe(expected);
  });

  it("write lineweights", () => {
    const expected =
      "custom_lineweight_table{\n" +
      " 0=0.00\n 1=0.05\n 2=0.09\n 3=0.10\n 4=0.13\n" +
      " 5=0.15\n 6=0.18\n 7=0.20\n 8=0.25\n 9=0.30\n" +
      " 10=0.35\n 11=0.40\n 12=0.45\n 13=0.50\n 14=0.53\n" +
      " 15=0.60\n 16=0.65\n 17=0.70\n 18=0.80\n 19=0.90\n" +
      " 20=1.00\n 21=1.06\n 22=1.20\n 23=1.40\n 24=1.58\n" +
      " 25=2.00\n 26=2.11\n}\n";
    const stb = new NamedPlotStyles();
    const fp = new StringIO();
    stb._writeLineweights(fp);
    expect(fp.getvalue()).toBe(expected);
  });
});

describe("TestCTBImport", () => {
  let ctb: ColorDependentPlotStyles;
  beforeAll(() => {
    ctb = load(fixture("ctbtest.ctb")) as ColorDependentPlotStyles;
  });

  it("ctb attribs", () => {
    expect(ctb.description).toBe("Comment");
    expect(ctb.applyFactor).toBe(true);
    expect(ctb.scaleFactor).toBe(2);
  });

  it("lineweight table", () => {
    const lineweights = ctb.lineweights;
    for (let i = 0; i < DEFAULT_LINE_WEIGHTS.length; i++) {
      expectApprox(DEFAULT_LINE_WEIGHTS[i]!, lineweights[i]!, 0, 1e-6);
    }
  });

  it("style 1 (all attribs user defined)", () => {
    const style = ctb.get(1);
    expect(style).toBeInstanceOf(PlotStyle);
    expect(style.aci).toBe(1);
    expect(style.colorType).toBe(COLOR_RGB);
    expect(style.color).toEqual([235, 135, 20]);
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(true);
    expect(style.hasObjectColor()).toBe(false);
    expect(style.physicalPenNumber).toBe(11);
    expect(style.virtualPenNumber).toBe(5);
    expect(style.screen).toBe(95);
    expect(style.linetype).toBe(1);
    expect(style.endStyle).toBe(END_STYLE_SQUARE);
    expect(style.joinStyle).toBe(JOIN_STYLE_ROUND);
    expect(style.fillStyle).toBe(FILL_STYLE_SOLID);
  });

  it("style 3 (all attribs default or auto)", () => {
    const style = ctb.get(3);
    expect(style).toBeInstanceOf(PlotStyle);
    expect(style.aci).toBe(3);
    expect(style.colorType).toBeNull();
    expect(style.color).toBeNull();
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(false);
    expect(style.hasObjectColor()).toBe(true);
    expect(style.physicalPenNumber).toBe(AUTOMATIC);
    expect(style.virtualPenNumber).toBe(AUTOMATIC);
    expect(style.screen).toBe(100);
    expect(style.linetype).toBe(OBJECT_LINETYPE);
    expect(style.endStyle).toBe(END_STYLE_OBJECT);
    expect(style.joinStyle).toBe(JOIN_STYLE_OBJECT);
    expect(style.fillStyle).toBe(FILL_STYLE_OBJECT);
  });
});

describe("TestCTBExport", () => {
  it("create ctb", () => {
    const filename = fileURLToPath(
      new URL(`./__tmp_new_${Date.now()}.ctb`, import.meta.url),
    );
    const styles = new ColorDependentPlotStyles("TestCTB");
    styles.save(filename);
    expect(existsSync(filename)).toBe(true);
    unlinkSync(filename);
  });
});

describe("TestSTBImport", () => {
  let stb: NamedPlotStyles;
  beforeAll(() => {
    stb = load(fixture("stbtest.stb")) as NamedPlotStyles;
  });

  it("stb attribs", () => {
    expect(stb.description).toBe("STB file for ezdxf testing");
    expect(stb.applyFactor).toBe(true);
    expect(stb.scaleFactor).toBe(2);
  });

  it("normal (fixed default values)", () => {
    const style = stb.get("Normal");
    expect(style).toBeInstanceOf(PlotStyle);
    expect(style.index).toBe(0);
    expect(style.color).toBeNull();
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(false);
    expect(style.hasObjectColor()).toBe(true);
    expect(style.colorType).toBeNull();
    expect(style.physicalPenNumber).toBe(AUTOMATIC);
    expect(style.virtualPenNumber).toBe(AUTOMATIC);
    expect(style.screen).toBe(100);
    expect(style.linetype).toBe(OBJECT_LINETYPE);
    expect(style.lineweight).toBe(OBJECT_LINEWEIGHT);
    expect(style.endStyle).toBe(END_STYLE_OBJECT);
    expect(style.joinStyle).toBe(JOIN_STYLE_OBJECT);
    expect(style.fillStyle).toBe(FILL_STYLE_OBJECT);
  });

  it("style 1 (all attribs user defined)", () => {
    const style = stb.get("Style_1");
    expect(style).toBeInstanceOf(PlotStyle);
    expect(style.name).toBe("Style_1");
    expect(style.localizedName).toBe("Style 1");
    expect(style.colorType).toBe(COLOR_ACI);
    expect(style.color).toEqual([235, 135, 20]);
    expect(style.namedColor).toBe(false);
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(true);
    expect(style.hasObjectColor()).toBe(false);
    expect(style.physicalPenNumber).toBe(11);
    expect(style.virtualPenNumber).toBe(5);
    expect(style.screen).toBe(95);
    expect(style.linetype).toBe(1);
    expect(style.endStyle).toBe(END_STYLE_SQUARE);
    expect(style.joinStyle).toBe(JOIN_STYLE_ROUND);
    expect(style.fillStyle).toBe(FILL_STYLE_SOLID);
  });

  it("mozman (all attribs user defined)", () => {
    const style = stb.get("mozman");
    expect(style).toBeInstanceOf(PlotStyle);
    expect(style.name).toBe("mozman");
    expect(style.localizedName).toBe("mozman");
    expect(style.colorType).toBe(COLOR_ACI);
    expect(style.color).toEqual([255, 0, 255]);
    expect(style.namedColor).toBe(true);
    expect(style.dithering).toBe(true);
    expect(style.grayscale).toBe(false);
    expect(style.hasObjectColor()).toBe(false);
    expect(style.physicalPenNumber).toBe(AUTOMATIC);
    expect(style.virtualPenNumber).toBe(AUTOMATIC);
    expect(style.screen).toBe(90);
    expect(style.linetype).toBe(4);
    expect(style.endStyle).toBe(END_STYLE_SQUARE);
    expect(style.joinStyle).toBe(JOIN_STYLE_MITER);
    expect(style.fillStyle).toBe(FILL_STYLE_CHECKERBOARD);
  });
});

describe("TestSTBExport", () => {
  it("create stb", () => {
    const filename = fileURLToPath(
      new URL(`./__tmp_new_${Date.now()}.stb`, import.meta.url),
    );
    const styles = new NamedPlotStyles("TestSTB");
    styles.save(filename);
    expect(existsSync(filename)).toBe(true);
    unlinkSync(filename);
  });
});

describe("TestFunctions", () => {
  it("color name", () => {
    expect(colorName(0)).toBe("Color_1");
  });

  it("get bool", () => {
    expect(getBool(true)).toBe(true);
    expect(getBool("true")).toBe(true);
    expect(getBool(false)).toBe(false);
    expect(getBool("false")).toBe(false);
    expect(() => getBool("falsch")).toThrow();
  });
});

it("parser ignores unknown appendix", () => {
  const parser = new PlotStyleFileParser(
    "custom_lineweight_table{\n" +
      ' 0=0.0076200000000 (+7.Z+"8V?S_LC )\n' +
      " 1=0.0254\n" +
      ' 6=0.17780000000   (  44F=@";"QC\\\\SM0)\n' +
      " 7=0.2\n" +
      " 10=0.35560000000 (44F=@\";\"UC_SN )\n" +
      " 11=0.4\n" +
      "}\n",
  );
  const table = parser.get("custom_lineweight_table", {}) as Record<
    string,
    string
  >;
  expect(table["0"]).toBe("0.0076200000000");
  expect(table["1"]).toBe("0.0254");
  expect(table["6"]).toBe("0.17780000000");
  expect(table["7"]).toBe("0.2");
  expect(table["10"]).toBe("0.35560000000");
  expect(table["11"]).toBe("0.4");
});
