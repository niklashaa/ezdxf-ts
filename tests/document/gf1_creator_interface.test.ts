// GF-1 (phase 5): CreatorInterface factory-method coverage.
//
// Not a 1:1 upstream port — upstream spreads these across many entity-specific
// creation tests. This file drives every `add_*` method that GF-1 brought to
// parity through a real `Drawing`: create -> assert entity type + DXF attribs,
// and round-trips a representative document through writeText/read to confirm
// the created entities survive serialization.

import { describe, it, expect } from "vitest";
import { new as newDoc, read } from "../../src/filemanagement.js";
import { DXF2000, DXF2018, ATTRIB_TYPE_SINGLE_LINE } from "../../src/lldxf/const.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import type { DXFGraphic } from "../../src/entities/index.js";

function entitiesOfType(msp: Modelspace, type_: string): DXFGraphic[] {
  const result: DXFGraphic[] = [];
  for (const e of msp as unknown as Iterable<DXFGraphic>) {
    if (e.dxftype() === type_) {
      result.push(e);
    }
  }
  return result;
}

describe("CreatorInterface.addEllipse", () => {
  it("creates an ELLIPSE with the given geometry", () => {
    const msp = newDoc(DXF2000).modelspace();
    const ellipse = msp.addEllipse([0, 0, 0], [3, 0, 0], 0.5, 0, Math.PI);
    expect(ellipse.dxftype()).toBe("ELLIPSE");
    expect(ellipse.dxf.center.isEqual([0, 0, 0])).toBe(true);
    expect(ellipse.dxf.major_axis.isEqual([3, 0, 0])).toBe(true);
    expect(ellipse.dxf.ratio).toBe(0.5);
    expect(ellipse.dxf.start_param).toBe(0);
    expect(ellipse.dxf.end_param).toBe(Math.PI);
  });

  it("rejects an axis ratio > 1.0", () => {
    const msp = newDoc(DXF2000).modelspace();
    expect(() => msp.addEllipse([0, 0], [1, 0, 0], 2.0)).toThrow();
  });

  it("rejects a null major axis", () => {
    const msp = newDoc(DXF2000).modelspace();
    expect(() => msp.addEllipse([0, 0], [0, 0, 0])).toThrow();
  });
});

describe("CreatorInterface.addBlockref", () => {
  it("creates an INSERT for the block name", () => {
    const msp = newDoc().modelspace();
    const blockref = msp.addBlockref("TESTBLOCK", [2, 3]);
    expect(blockref.dxftype()).toBe("INSERT");
    expect(blockref.dxf.name).toBe("TESTBLOCK");
    expect(blockref.dxf.insert.isEqual([2, 3])).toBe(true);
  });

  it("rejects a non-string block name", () => {
    const msp = newDoc().modelspace();
    expect(() => msp.addBlockref(123 as unknown as string, [0, 0])).toThrow();
  });
});

describe("CreatorInterface.addAutoBlockref", () => {
  function docWithBlock() {
    const doc = newDoc();
    const block = doc.blocks.new("TEST");
    block.addAttdef("TAG1", [0, 0], "default text1");
    block.addAttdef("TAG2", [0, 5], "default text2");
    return doc;
  }

  it("wraps INSERT + ATTRIBs into an anonymous block", () => {
    const doc = docWithBlock();
    const msp = doc.modelspace();
    const blockref = msp.addAutoBlockref("TEST", [0, 0], {
      TAG1: "text1",
      TAG2: "text2",
    });
    const autoblock = doc.blocks.get(blockref.dxf.name as string)!;
    const entities = [...(autoblock as unknown as Iterable<DXFGraphic>)];
    const insert = entities[0] as DXFGraphic;
    expect(insert.dxftype()).toBe("INSERT");

    const attribs = (insert as unknown as { attribs: DXFGraphic[] }).attribs;
    const [attrib1, attrib2] = attribs;
    expect(attrib1!.dxftype()).toBe("ATTRIB");
    expect(attrib1!.dxf.tag).toBe("TAG1");
    expect(attrib1!.dxf.text).toBe("text1");
    expect(attrib1!.dxf.attribute_type).toBe(ATTRIB_TYPE_SINGLE_LINE);

    expect(attrib2!.dxf.tag).toBe("TAG2");
    expect(attrib2!.dxf.text).toBe("text2");
  });

  it("defaults an unset tag value to the empty string", () => {
    const doc = docWithBlock();
    const msp = doc.modelspace();
    const blockref = msp.addAutoBlockref("TEST", [0, 0], { TAG1: "only1" });
    const autoblock = doc.blocks.get(blockref.dxf.name as string)!;
    const insert = [...(autoblock as unknown as Iterable<DXFGraphic>)][0] as DXFGraphic;
    const attribs = (insert as unknown as { attribs: DXFGraphic[] }).attribs;
    expect(attribs[0]!.dxf.text).toBe("only1");
    expect(attribs[1]!.dxf.text).toBe("");
  });

  it("rejects a non-string block name", () => {
    const doc = docWithBlock();
    expect(() =>
      doc.modelspace().addAutoBlockref(1 as unknown as string, [0, 0], {}),
    ).toThrow();
  });
});

describe("CreatorInterface.addAttdef", () => {
  it("creates a stand-alone ATTDEF", () => {
    const msp = newDoc().modelspace();
    const attdef = msp.addAttdef("TAG", [1, 2], "value", {
      height: 0.7,
      rotation: 15,
    });
    expect(attdef.dxftype()).toBe("ATTDEF");
    expect(attdef.dxf.tag).toBe("TAG");
    expect(attdef.dxf.text).toBe("value");
    expect(attdef.dxf.insert.isEqual([1, 2])).toBe(true);
    expect(attdef.dxf.height).toBe(0.7);
    expect(attdef.dxf.rotation).toBe(15);
  });
});

describe("CreatorInterface polyline family", () => {
  it("addPolyline2d creates a 2D POLYLINE", () => {
    const msp = newDoc().modelspace();
    const pline = msp.addPolyline2d(
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      null,
      { close: true },
    );
    expect(pline.dxftype()).toBe("POLYLINE");
    expect(pline.isClosed).toBe(true);
    expect([...pline.points()].length).toBe(3);
  });

  it("addPolyline3d sets the 3D polyline flag", () => {
    const msp = newDoc().modelspace();
    const pline = msp.addPolyline3d([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    expect(pline.dxftype()).toBe("POLYLINE");
    expect(pline.is3dPolyline).toBe(true);
  });

  it("addPolymesh creates an m x n mesh", () => {
    const msp = newDoc().modelspace();
    const mesh = msp.addPolymesh([4, 5]);
    expect(mesh.dxftype()).toBe("POLYLINE");
    expect(mesh.isPolygonMesh).toBe(true);
    expect(mesh.dxf.m_count).toBe(4);
    expect(mesh.dxf.n_count).toBe(5);
  });

  it("addPolyface creates a polyface mesh", () => {
    const msp = newDoc().modelspace();
    const face = msp.addPolyface();
    expect(face.dxftype()).toBe("POLYLINE");
    expect(face.isPolyFaceMesh).toBe(true);
  });
});

describe("CreatorInterface MTEXT + columns", () => {
  it("addMtext creates an MTEXT with content", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mtext = msp.addMtext("Hello");
    expect(mtext.dxftype()).toBe("MTEXT");
    expect(mtext.text).toBe("Hello");
  });

  it("addMtextStaticColumns spreads content across columns (R2000)", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mtext = msp.addMtextStaticColumns(["c1", "c2", "c3"], 5, 1, 10);
    expect(mtext.dxftype()).toBe("MTEXT");
    expect(mtext.hasColumns).toBe(true);
    expect(mtext.columns!.count).toBe(3);
  });

  it("addMtextStaticColumns works for R2018", () => {
    const msp = newDoc(DXF2018).modelspace();
    const mtext = msp.addMtextStaticColumns(["c1", "c2"], 5, 1, 10);
    expect(mtext.hasColumns).toBe(true);
    expect(mtext.columns!.count).toBe(2);
  });

  it("addMtextDynamicAutoHeightColumns creates dynamic columns", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mtext = msp.addMtextDynamicAutoHeightColumns("content", 5, 1, 10, 3);
    expect(mtext.hasColumns).toBe(true);
    expect(mtext.columns!.count).toBe(3);
  });

  it("addMtextDynamicManualHeightColumns creates one column per height", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mtext = msp.addMtextDynamicManualHeightColumns("content", 5, 1, [4, 4]);
    expect(mtext.hasColumns).toBe(true);
    expect(mtext.columns!.count).toBe(2);
  });
});

describe("CreatorInterface SPLINE family", () => {
  it("addSpline stores fit points", () => {
    const msp = newDoc(DXF2000).modelspace();
    const spline = msp.addSpline([
      [0, 0],
      [1, 1],
      [2, 0],
    ]);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(spline.fitPoints.length).toBe(3);
  });

  it("addOpenSpline builds an open-uniform B-spline from control points", () => {
    const msp = newDoc(DXF2000).modelspace();
    const spline = msp.addOpenSpline([
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 1],
    ]);
    expect(spline.controlPoints.length).toBe(4);
  });

  it("addRationalSpline stores weights", () => {
    const msp = newDoc(DXF2000).modelspace();
    const spline = msp.addRationalSpline(
      [
        [0, 0],
        [1, 1],
        [2, 0],
      ],
      [1, 2, 1],
    );
    expect(spline.controlPoints.length).toBe(3);
    expect([...spline.weights]).toEqual([1, 2, 1]);
  });

  it("addSplineControlFrame interpolates control points through fit points", () => {
    const msp = newDoc(DXF2000).modelspace();
    const spline = msp.addSplineControlFrame([
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 1],
    ]);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(spline.controlPoints.length).toBeGreaterThan(0);
  });

  it("addCadSplineControlFrame reproduces CAD control points", () => {
    const msp = newDoc(DXF2000).modelspace();
    const spline = msp.addCadSplineControlFrame([
      [0, 0],
      [1, 1],
      [2, 0],
      [3, 1],
    ]);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(spline.controlPoints.length).toBeGreaterThan(0);
  });
});

describe("CreatorInterface HATCH / MPOLYGON", () => {
  it("addHatch creates a solid-fill HATCH", () => {
    const msp = newDoc(DXF2000).modelspace();
    const hatch = msp.addHatch(3);
    expect(hatch.dxftype()).toBe("HATCH");
    expect(hatch.dxf.solid_fill).toBe(1);
    expect(hatch.dxf.color).toBe(3);
    expect(hatch.dxf.pattern_name).toBe("SOLID");
  });

  it("addMpolygon without fill color is not solid-filled", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mp = msp.addMpolygon();
    expect(mp.dxftype()).toBe("MPOLYGON");
    expect(mp.dxf.solid_fill).toBe(0);
  });

  it("addMpolygon with fill color is solid-filled", () => {
    const msp = newDoc(DXF2000).modelspace();
    const mp = msp.addMpolygon(1, 5);
    expect(mp.dxf.solid_fill).toBe(1);
    expect(mp.dxf.fill_color).toBe(5);
  });
});

describe("CreatorInterface IMAGE / WIPEOUT", () => {
  it("addImage computes pixel vectors from size-in-units", () => {
    const doc = newDoc(DXF2000);
    const imageDef = doc.objects.addImageDef("image.png", [640, 480]);
    const msp = doc.modelspace();
    const image = msp.addImage(imageDef, [1, 2], [6.4, 4.8]);
    expect(image.dxftype()).toBe("IMAGE");
    expect(image.dxf.insert.isEqual([1, 2])).toBe(true);
    // 6.4 units / 640 px = 0.01 units per pixel along the (unrotated) x axis
    expect(image.dxf.u_pixel.x).toBeCloseTo(0.01);
  });

  it("addWipeout creates a WIPEOUT and installs wipeout variables", () => {
    const doc = newDoc(DXF2000);
    const msp = doc.modelspace();
    const wipeout = msp.addWipeout([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect(wipeout.dxftype()).toBe("WIPEOUT");
    expect(doc.rootdict.has("ACAD_WIPEOUT_VARS")).toBe(true);
  });
});

describe("CreatorInterface round-trip through writeText/read", () => {
  it("preserves created entities across serialization (R2000)", () => {
    const doc = newDoc(DXF2000);
    const msp = doc.modelspace();
    msp.addEllipse([0, 0], [2, 0, 0], 0.5);
    msp.addBlockref("BLK", [0, 0]);
    msp.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    msp.addMtext("round-trip");
    msp.addSpline([
      [0, 0],
      [1, 1],
      [2, 0],
    ]);
    msp.addHatch(7);
    const text = doc.writeText();

    const reread = read(text).modelspace();
    expect(entitiesOfType(reread, "ELLIPSE").length).toBe(1);
    expect(entitiesOfType(reread, "INSERT").length).toBe(1);
    expect(entitiesOfType(reread, "POLYLINE").length).toBe(1);
    expect(entitiesOfType(reread, "MTEXT").length).toBe(1);
    expect(entitiesOfType(reread, "SPLINE").length).toBe(1);
    expect(entitiesOfType(reread, "HATCH").length).toBe(1);
  });
});
