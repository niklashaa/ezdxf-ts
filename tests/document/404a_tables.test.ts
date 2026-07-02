// Port of upstream/tests/test_04_dxf_high_level_structs/test_404a_tables.py
// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// PORT — fake-doc pattern: `TablesSection` only needs a document with a real
// `EntityDB` + `dxfversion`; `LayerTable` additionally reads `materials` /
// `plotstyles`, stubbed here. This replaces the upstream `ezdxf.new().tables`
// fixture (a full Drawing lands in phase-4 W6).
//
// PORT — skipped cases:
//   * `test_getattr_upper_case` / `test_error_getattr` rely on Python
//     `__getattr__` raising `AttributeError`; there is no equivalent in TS.
//   * `test_export_multiple_shape_file_entries` asserts the presence of the
//     default STANDARD text style ("txt") that ezdxf.new() creates — needs a
//     full Drawing.

import { describe, it, expect, beforeEach } from "vitest";
import { TablesSection } from "../../src/sections/tables.js";
import { type TableDocument } from "../../src/sections/table.js";
import { EntityDB } from "../../src/entitydb.js";
import { rgb2int } from "../../src/colors.js";
import { DXFValueError, DXFTableEntryError } from "../../src/lldxf/const.js";

function fakeDoc(dxfversion = "AC1027"): TableDocument {
  return {
    entitydb: new EntityDB(),
    dxfversion,
    isLoading: false,
    materials: { get: (_n: string) => "0" },
    plotstyles: { get: (_n: string) => "0" },
  } as unknown as TableDocument;
}

function newTables(): TablesSection {
  return new TablesSection(fakeDoc());
}

describe("generic table features", () => {
  let tables: TablesSection;
  beforeEach(() => {
    tables = newTables();
  });

  it("constructor", () => {
    expect(tables.layers).not.toBeNull();
    expect(tables.linetypes).not.toBeNull();
    expect(tables.appids).not.toBeNull();
    expect(tables.styles).not.toBeNull();
    expect(tables.dimstyles).not.toBeNull();
    expect(tables.views).not.toBeNull();
    expect(tables.viewports).not.toBeNull();
    expect(tables.ucs).not.toBeNull();
    expect(tables.block_records).not.toBeNull();
  });

  it.skip("getattr upper case (Python __getattr__ AttributeError)", () => {
    // tables.LINETYPES raises AttributeError in Python; no TS equivalent.
  });

  it.skip("error getattr (Python __getattr__ AttributeError)", () => {
    // tables.test raises AttributeError in Python; no TS equivalent.
  });

  it("get entry by handle", () => {
    const layer = tables.layers.add("Test0");
    expect(tables.layers.getEntryByHandle(layer.dxf.handle as string)).toBe(
      layer,
    );
  });

  it("get non existing entry by handle", () => {
    expect(tables.layers.getEntryByHandle("FEFE")).toBeUndefined();
  });

  it("get handle of entry", () => {
    const layer = tables.layers.add("Test1");
    expect(tables.layers.getHandleOfEntry("test1")).toBe(layer.dxf.handle);
  });

  it("get handle of non existing entry", () => {
    expect(tables.layers.getHandleOfEntry("test2")).toBe("");
  });

  it("get entry by handle is type safe", () => {
    const arial = tables.styles.add("Arial0", { font: "arial.ttf" });
    expect(
      tables.layers.getEntryByHandle(arial.dxf.handle as string),
    ).toBeUndefined();
  });
});

describe("layer table entry", () => {
  let tables: TablesSection;
  beforeEach(() => {
    tables = newTables();
  });

  it("add layer", () => {
    const layer = tables.layers.add("NEW_LAYER", {
      color: 2,
      trueColor: rgb2int([0x10, 0x20, 0x30]),
      linetype: "DASHED",
      lineweight: 18,
      plot: true,
    });
    expect(layer.dxf.name).toBe("NEW_LAYER");
    expect(layer.dxf.color).toBe(2);
    expect(layer.dxf.true_color).toBe(0x00102030);
    expect(layer.dxf.linetype).toBe("DASHED"); // no check if line type exist!
    expect(layer.dxf.lineweight).toBe(18);
    expect(layer.dxf.plot).toBe(1);
  });

  it("check invalid aci color", () => {
    expect(() => tables.layers.add("INVALID_ACI", { color: 300 })).toThrow(
      DXFValueError,
    );
  });

  it("check invalid line weight", () => {
    expect(() =>
      tables.layers.add("INVALID_LINE_WEIGHT", { lineweight: 300 }),
    ).toThrow(DXFValueError);
  });

  it("add new line type", () => {
    const ltype = tables.linetypes.add("SIMPLE_LINE_TYPE", [0.2, 0.1, -0.1], {
      description: "description",
    });
    expect(ltype.dxf.name).toBe("SIMPLE_LINE_TYPE");
    expect(ltype.dxf.description).toBe("description");
    // Correct pattern creation is tested in test suite 121.
  });
});

describe("text style table", () => {
  let tables: TablesSection;
  beforeEach(() => {
    tables = newTables();
  });

  it("add new ttf font text style", () => {
    const style = tables.styles.add("NEW_STYLE", {
      font: "Arial.ttf",
      dxfattribs: { flags: 3 },
    });
    expect(style.dxf.name).toBe("NEW_STYLE");
    expect(style.dxf.font).toBe("Arial.ttf");
    expect(style.dxf.flags).toBe(3);
  });

  it("add new shape file", () => {
    const style = tables.styles.addShx("shapes1.shx");
    expect(style.dxf.name).toBe(""); // shape files have no name
    expect(style.dxf.font).toBe("shapes1.shx");
    expect(style.dxf.flags).toBe(1);
    expect(style.isShapeFile).toBe(true);

    // can not add same shape file twice:
    expect(() => tables.styles.addShx("shapes1.shx")).toThrow(
      DXFTableEntryError,
    );
  });

  it("add multiple shape files", () => {
    const style1 = tables.styles.addShx("shapes4.shx");
    const style2 = tables.styles.addShx("shapes5.shx");
    expect(tables.styles.findShx(style1.dxf.font as string)).not.toBeUndefined();
    expect(tables.styles.findShx(style2.dxf.font as string)).not.toBeUndefined();
  });

  it("get shape file", () => {
    const style = tables.styles.getShx("shapes2.shx");
    expect(style.dxf.name).toBe(""); // shape files have no name
    expect(style.dxf.font).toBe("shapes2.shx");
    expect(style.dxf.flags).toBe(1);

    const style2 = tables.styles.getShx("shapes2.shx");
    expect(style).toBe(style2);
  });

  it("find shape file", () => {
    tables.styles.addShx("shapes3.shx");
    const style = tables.styles.findShx("shapes3.shx");
    expect(style!.dxf.font).toBe("shapes3.shx");
  });

  it("if shape file entry exist", () => {
    expect(tables.styles.findShx("unknown.shx")).toBeUndefined();
  });

  it("discard shape files", () => {
    const style1 = tables.styles.addShx("shapes6.shx");
    const style2 = tables.styles.addShx("shapes7.shx");
    tables.styles.discardShx("shapes6.shx");
    tables.styles.discardShx("shapes7.shx");
    expect(tables.styles.findShx(style1.dxf.font as string)).toBeUndefined();
    expect(tables.styles.findShx(style2.dxf.font as string)).toBeUndefined();
  });

  it("discard not existing shape file", () => {
    expect(tables.styles.findShx("shapes8.shx")).toBeUndefined();
    tables.styles.discardShx("shapes8.shx"); // should not raise an exception
  });

  it.skip("export multiple shape file entries (needs Drawing default STANDARD, phase 4 W6)", () => {
    // Asserts the default STANDARD text style font "txt" from ezdxf.new().
  });
});

describe("line type table", () => {
  let tables: TablesSection;
  beforeEach(() => {
    tables = newTables();
  });

  it("add new line type", () => {
    const ltype = tables.linetypes.add("SIMPLE_LINE_TYPE", [0.2, 0.1, -0.1], {
      description: "description",
    });
    expect(ltype.dxf.name).toBe("SIMPLE_LINE_TYPE");
    expect(ltype.dxf.description).toBe("description");
    // Correct pattern creation is tested in test suite 121.
  });
});
