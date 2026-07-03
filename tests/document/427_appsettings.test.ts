// Port of upstream/tests/test_04_dxf_high_level_structs/test_427_appsettings.py
//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { newDoc } from "../../src/filemanagement.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import * as appsettings from "../../src/appsettings.js";
import type { Drawing } from "../../src/document.js";

// PORT: upstream `@pytest.fixture(scope="module")` — one shared document reused
// (and mutated) across the tests in this file.
let doc: Drawing;
beforeAll(() => {
  doc = newDoc();
});

describe("appsettings", () => {
  it("set current layer", () => {
    appsettings.setCurrentLayer(doc, "0");
    expect(doc.header.get("$CLAYER")).toBe("0");
  });

  it("invalid layer raises exception", () => {
    expect(() => appsettings.setCurrentLayer(doc, "INVALID")).toThrow(
      DXFValueError,
    );
  });

  it("set current aci color", () => {
    appsettings.setCurrentColor(doc, 7);
    expect(doc.header.get("$CECOLOR")).toBe(7);
  });

  it("invalid aci color raises exception", () => {
    expect(() => appsettings.setCurrentColor(doc, 300)).toThrow(DXFValueError);
  });

  it("set current linetype", () => {
    doc.linetypes.add("TEST", [0.0]);
    appsettings.setCurrentLinetype(doc, "TEST");
    expect(doc.header.get("$CELTYPE")).toBe("TEST");
  });

  it("invalid linetype raises exception", () => {
    expect(() => appsettings.setCurrentLinetype(doc, "INVALID")).toThrow(
      DXFValueError,
    );
  });

  it("set current lineweight", () => {
    appsettings.setCurrentLineweight(doc, 50);
    expect(doc.header.get("$CELWEIGHT")).toBe(50);
  });

  it("invalid lineweight raises exception", () => {
    expect(() => appsettings.setCurrentLineweight(doc, 300)).toThrow(
      DXFValueError,
    );
  });

  it("set current linetype scale", () => {
    appsettings.setCurrentLinetypeScale(doc, 2.0);
    expect(doc.header.get("$CELTSCALE")).toBe(2.0);
  });

  it("invalid linetype scale raises exception", () => {
    expect(() => appsettings.setCurrentLinetypeScale(doc, 0)).toThrow(
      DXFValueError,
    );
  });

  it("set current textstyle", () => {
    doc.styles.add("TEST", { font: "arial.ttf" });
    appsettings.setCurrentTextstyle(doc, "TEST");
    expect(doc.header.get("$TEXTSTYLE")).toBe("TEST");
  });

  it("invalid textstyle raises exception", () => {
    expect(() => appsettings.setCurrentTextstyle(doc, "INVALID")).toThrow(
      DXFValueError,
    );
  });

  it("set current dimstyle", () => {
    doc.dimstyles.add("TEST");
    appsettings.setCurrentDimstyle(doc, "TEST");
    expect(doc.header.get("$DIMSTYLE")).toBe("TEST");
  });

  it("invalid dimstyle raises exception", () => {
    expect(() => appsettings.setCurrentDimstyle(doc, "INVALID")).toThrow(
      DXFValueError,
    );
  });
});
