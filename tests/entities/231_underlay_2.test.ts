// Port of upstream/tests/test_02_dxf_graphics/test_231_underlay_2.py
// Copyright (c) 2016-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { PdfDefinition, PdfUnderlay } from "../../src/entities/underlay.js";
import { Vec3 } from "../../src/math/index.js";

const PDF_DEFINITION = `  0
PDFDEFINITION
  5
DEAD1
330
DEAD2
100
AcDbUnderlayDefinition
  1
underlay.pdf
  2
underlay_key
`;

const PDF_UNDERLAY = `  0
PDFUNDERLAY
  5
DEAD3
330
DEAD4
100
AcDbEntity
  8
0
100
AcDbUnderlayReference
340
DEAD1
 10
0.0
 20
0.0
 30
0.0
 41
2.5
 42
2.5
 43
2.5
280
  2
281
   100
282
     0
`;

let doc: Drawing;
beforeAll(() => {
  doc = newDoc("R2000");
});

function makePdfDef(): PdfDefinition {
  return PdfDefinition.fromText(PDF_DEFINITION, doc) as unknown as PdfDefinition;
}
function makePdf(): PdfUnderlay {
  return PdfUnderlay.fromText(PDF_UNDERLAY, doc) as unknown as PdfUnderlay;
}

it("pdf def properties", () => {
  const pdfDef = makePdfDef();
  expect(pdfDef.dxftype()).toBe("PDFDEFINITION");
  expect(pdfDef.entityName).toBe("PDFUNDERLAY");
});

it("pdf def dxf attribs", () => {
  const pdfDef = makePdfDef();
  expect(pdfDef.dxf.filename).toBe("underlay.pdf");
  expect(pdfDef.dxf.name).toBe("underlay_key");
});

it("pdf properties", () => {
  expect(makePdf().dxftype()).toBe("PDFUNDERLAY");
});

it("pdf dxf attribs", () => {
  const pdf = makePdf();
  expect((pdf.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(pdf.dxf.scale_x).toBe(2.5);
  expect(pdf.dxf.scale_y).toBe(2.5);
  expect(pdf.dxf.scale_z).toBe(2.5);
  expect(pdf.scaling).toEqual([2.5, 2.5, 2.5]);
  expect(pdf.dxf.flags).toBe(2);
  expect(pdf.clipping).toBe(false);
  expect(pdf.on).toBe(true);
  expect(pdf.monochrome).toBe(false);
  expect(pdf.adjustForBackground).toBe(false);
  expect(pdf.dxf.contrast).toBe(100);
  expect(pdf.dxf.fade).toBe(0);
  expect(pdf.dxf.underlay_def_handle).toBe("DEAD1");
});

it("get boundary path", () => {
  expect(makePdf().boundaryPath).toEqual([]);
});

it("reset boundary path", () => {
  const pdf = makePdf();
  pdf.resetBoundaryPath();
  expect(pdf.boundaryPath).toEqual([]);
  expect(pdf.clipping).toBe(false);
});

it("set boundary path", () => {
  const pdf = makePdf();
  pdf.setBoundaryPath([[0, 0], [640, 180], [320, 360]]); // 3 vertices triangle
  expect(pdf.clipping).toBe(true);
  expect(pdf.boundaryPath).toEqual([[0, 0], [640, 180], [320, 360]]);
});

it("set scale", () => {
  const pdf = makePdf();
  pdf.scaling = [1.2, 1.3, 1.4];
  expect(pdf.scaling).toEqual([1.2, 1.3, 1.4]);

  pdf.scaling = 1.7;
  expect(pdf.scaling).toEqual([1.7, 1.7, 1.7]);
});

it("new pdf underlay def", () => {
  const newD = newDoc("R2000");
  const rootdict = newD.rootdict;
  expect(rootdict.has("ACAD_PDFDEFINITIONS")).toBe(false);
  const underlayDef = newD.addUnderlayDef("underlay.pdf", "pdf", "u1");

  // check internals pdf_def_owner -> ACAD_PDFDEFINITIONS
  const pdfDict = rootdict.at("ACAD_PDFDEFINITIONS") as unknown as { dxf: { handle: string } };
  expect(underlayDef.dxf.owner).toBe(pdfDict.dxf.handle);

  expect(underlayDef.dxf.filename).toBe("underlay.pdf");
  expect(underlayDef.dxf.name).toBe("u1");
});

it("new pdf", () => {
  const newD = newDoc("R2000");
  const msp = newD.modelspace();
  const underlayDef = newD.addUnderlayDef("underlay.pdf");
  const underlay = msp.addUnderlay(underlayDef, [0, 0, 0], 2);
  expect((underlay.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect(underlay.dxf.scale_x).toBe(2);
  expect(underlay.dxf.scale_y).toBe(2);
  expect(underlay.dxf.scale_z).toBe(2);
  expect(underlayDef.dxf.handle).toBe(underlay.dxf.underlay_def_handle);
  expect(underlay.clipping).toBe(false);
  expect(underlay.on).toBe(true);
  expect(underlay.monochrome).toBe(false);
  expect(underlay.adjustForBackground).toBe(true);
  expect(underlay.dxf.flags).toBe(10);

  const underlayDef2 = underlay.getUnderlayDef();
  expect(underlayDef.dxf.handle).toBe(underlayDef2!.dxf.handle);
});

describe("copy and transform underlay", () => {
  let cdoc: Drawing;
  let underlayDef: ReturnType<Drawing["addUnderlayDef"]>;
  let msp: ReturnType<Drawing["modelspace"]>;
  beforeAll(() => {
    cdoc = newDoc();
    underlayDef = cdoc.addUnderlayDef("underlay.pdf");
    msp = cdoc.modelspace();
  });

  it("copied underlay has same underlay definition", () => {
    const underlay = msp.addUnderlay(underlayDef, [0, 0, 0], 2);
    const clone = underlay.copy();
    msp.addEntity(clone);
    expect(underlay.getUnderlayDef()).toBe(
      (clone as unknown as PdfUnderlay).getUnderlayDef(),
    );
  });

  it("underlay definition has reactor handles to copies", () => {
    const underlay = msp.addUnderlay(underlayDef, [0, 0, 0], 2);
    const clone = underlay.copy();
    msp.addEntity(clone);

    expect(underlayDef.reactors!.has(underlay.dxf.handle as string)).toBe(true);
    expect(underlayDef.reactors!.has(clone.dxf.handle as string)).toBe(true);
  });

  it("transform underlay", () => {
    const underlay = msp.addUnderlay(underlayDef, [0, 0, 0], 2);
    underlay.translate(1, 2, 3);
    expect((underlay.dxf.insert as Vec3).isEqual([1, 2, 3])).toBe(true);
  });
});
