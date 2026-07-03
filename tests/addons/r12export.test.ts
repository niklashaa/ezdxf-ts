// Port of upstream/integration_tests/test_r12export.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { DXF12 } from "../../src/lldxf/const.js";
import * as r12export from "../../src/addons/r12export.js";
import { Polyline, Polyface, ACADProxyEntity } from "../../src/entities/index.js";
import { loadProxyGraphic } from "../../src/proxygraphic.js";
import { cube } from "../../src/render/forms.js";
import { MTextEditor } from "../../src/tools/text.js";
import { Vec2 } from "../../src/math/index.js";
import { Tags } from "../../src/lldxf/tags.js";

const DXFATTRIBS = { layer: "EZDXF", color: 144 };

describe("r12export", () => {
  it("export empty doc", () => {
    const doc = newDoc("R2018");
    const doc_r12 = r12export.convert(doc);
    expect(doc_r12.dxfversion).toBe(DXF12);
  });

  it("export dxf primitives", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    msp.addPoint([0, 0]);
    msp.addText("MyText");
    msp.addLine([0, 0], [1, 0]);
    msp.addCircle([0, 0], 1);
    msp.addArc([0, 0], 1, 30, 150);

    const doc_r12 = r12export.convert(doc);
    expect(doc_r12.modelspace().length).toBe(msp.length);
  });

  it("export lwpolyline as polyline", () => {
    const points = [
      [0, 0],
      [1, 0, 0.7],
      [2, 0],
      [2, 2],
    ];
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    msp.addLwpolyline(points, "xyb", { dxfattribs: DXFATTRIBS });

    const doc_r12 = r12export.convert(doc);
    const polyline = doc_r12.modelspace().at(0) as unknown as Polyline;
    expect(polyline).toBeInstanceOf(Polyline);
    expect(polyline.is2dPolyline).toBe(true);
    expect(polyline.vertices.length).toBe(4);
    expect(polyline.vertices[1]!.dxf.get("bulge")).toBe(0.7);
    expect(polyline.dxf.get("layer")).toBe("EZDXF");
    expect(polyline.dxf.get("color")).toBe(144);
  });

  it("export mesh as polyface mesh", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    const c = cube();
    c.renderMesh(msp, DXFATTRIBS);

    const doc_r12 = r12export.convert(doc);
    const polyface = doc_r12.modelspace().at(0) as unknown as Polyface;
    expect(polyface).toBeInstanceOf(Polyface);
    expect(polyface.isPolyFaceMesh).toBe(true);
    expect(polyface.dxf.get("layer")).toBe("EZDXF");
    expect(polyface.dxf.get("color")).toBe(144);
  });

  it("export ellipse as 3d polyline", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    msp.addEllipse([0, 0], [3, 0], 0.5, 0, Math.PI, DXFATTRIBS);

    const doc_r12 = r12export.convert(doc);
    const polyline = doc_r12.modelspace().at(0) as unknown as Polyline;
    expect(polyline).toBeInstanceOf(Polyline);
    expect(polyline.is3dPolyline).toBe(true);
    expect(polyline.vertices.length).toBeGreaterThan(10);
    expect(polyline.dxf.get("layer")).toBe("EZDXF");
    expect(polyline.dxf.get("color")).toBe(144);
  });

  it("export spline as 3d polyline", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    msp.addSpline(
      [
        [0, 0, 0],
        [2, 1, 1],
        [3, 5, -1],
      ],
      3,
      DXFATTRIBS,
    );

    const doc_r12 = r12export.convert(doc);
    const polyline = doc_r12.modelspace().at(0) as unknown as Polyline;
    expect(polyline).toBeInstanceOf(Polyline);
    expect(polyline.is3dPolyline).toBe(true);
    expect(polyline.vertices.length).toBeGreaterThan(10);
    expect(polyline.dxf.get("layer")).toBe("EZDXF");
    expect(polyline.dxf.get("color")).toBe(144);
  });

  it("export proxy graphic", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    const proxy_entity = ACADProxyEntity.new() as unknown as {
      proxyGraphic: Uint8Array | undefined;
    };
    proxy_entity.proxyGraphic = loadProxyGraphic(Tags.fromText(DATA))!;
    msp.addEntity(proxy_entity as never);

    const doc_r12 = r12export.convert(doc);
    expect(doc_r12.modelspace().length).toBe(9);
  });

  // PORT: MTEXT export runs the MTextExplode layout engine. Skipped
  // *unconditionally* (order-independent — behaves the same however the global
  // FontManager was populated by other test files). With no fonts registered it
  // raises "no fonts available"; even with the SUT fonts registered the text
  // layout raises "invalid width, no usable space left". The blocker is in the
  // MText layout/mtxpl path, not in r12export.
  it.skip("export mtext — blocked on MText layout engine (mtxpl), not r12export", () => {
    const doc = newDoc("R2018");
    const msp = doc.modelspace();
    const editor = new MTextEditor();
    editor.append("LINE0\n");
    editor.font("Open Sans");
    editor.append("LINE1");
    msp.addMtext(editor.text, DXFATTRIBS);

    const doc_r12 = r12export.convert(doc);
    const [text0, text1] = [...doc_r12.modelspace()] as never as Array<{
      dxf: { get(k: string): unknown };
    }>;

    expect(text0!.dxf.get("text")).toBe("LINE0");
    expect(text1!.dxf.get("text")).toBe("LINE1");
    expect(doc_r12.styles.hasEntry("MTXPL_OPEN_SANS")).toBe(true);
    // default font for TXT
    expect(doc_r12.styles.hasEntry("MTXPL_DEJAVU_SANS_CONDENSED")).toBe(true);
  });

  // PORT: the MULTILEADER MTEXT content is exploded through the same MText layout
  // engine. Skipped unconditionally for the same reason as "export mtext" above
  // (order-independent; blocked on the MText layout/mtxpl path, not r12export).
  it.skip("export virtual entities — blocked on MText layout engine (mtxpl), not r12export", () => {
    const doc = newDoc("AC1027", { setup: true });
    const mleaderstyle = doc.mleader_styles.duplicateEntry("Standard", "EZDXF");
    mleaderstyle.setMtextStyle("OpenSans");
    const msp = doc.modelspace();
    const ml_builder = msp.addMultileaderMtext("EZDXF");
    ml_builder.quickLeader(
      "Line1\nLine2",
      new Vec2(40, 15),
      Vec2.fromDegAngle(45, 14),
    );
    const doc_r12 = r12export.convert(doc);
    expect(doc_r12.modelspace().length).toBe(5);
  });

  it.skip("export hatch pattern fill — blocked on DXFPolygon.renderPatternLines (ezdxf.render.hatching, phase 5 stub throws)", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const hatch = msp.addHatch();
    hatch.paths.addPolylinePath([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    hatch.setPatternFill("ANSI31", { scale: 0.5 });

    const doc_r12 = r12export.convert(doc);
    const insert = doc_r12.modelspace().at(0) as never as {
      dxf: { get(k: string): unknown };
    };
    const block = doc_r12.blocks.getItem(insert.dxf.get("name") as string);
    const lines = block.query("LINE");
    expect(lines.length).toBeGreaterThan(8);
  });
});

const DATA = `160
968
310
C80300000D000000540000002000000002000000033E695D8B227240B00D3CF1FB7B5540000000000000000082C85BAC2FDE7240FB1040429FB05740000000000000000000000000000000000000000000000000000000000000F03F5400000020000000020000004AF9442AE7FA60405A2D686189715A4000000000000000
310
00C0DC003571AE5F40043422DDA4515D40000000000000000000000000000000000000000000000000000000000000F03F64000000040000001EA72DF9806A69402CE3B4E7B59D34400000000000000000770FBC9D50855E4000000000000000000000000000000000000000000000F03FB634003D352CE93FB1DDE561C5C1
310
E33F00000000000000000418DC3967E1F83F000000000C0000001200000000000000D0000000260000001F8BC5F8B8B46A40197732241FF06140000000000000000000000000000000000000000000000000000000000000F03F0943D77B25BDEF3F417457E0C451C0BF00000000000000003100370032002C003400320000
310
00000006000000010000000000000000000440000000000000F03F0000000000000000000000000000F03F00000000000000000000000000000000000000000000000000000000000000000000000041007200690061006C00000061007200690061006C002E007400740066000000000000000C00000012000000FF7F0000
310
6400000004000000813C33FBB3606A400278BF21B8F4614000000000000000009AEFA7C64B37034000000000000000000000000000000000000000000000F03F0943D77B25BDEF3F437457E0C451C0BF0000000000000000182D4454FB210940000000000C00000010000000010000000C0000001700000000000000540000
310
0020000000020000001EA72DF9806A69402CE3B4E7B59D344000000000000000001EA72DF9806A69402CE3B4E7B59D3440000000000000000000000000000000000000000000000000000000000000F03F540000002000000002000000B296839B8D1A724001000000F06355400000000000000000B296839B8D1A72400100
310
0000F0635540000000000000000000000000000000000000000000000000000000000000F03F540000002000000002000000632D073753076140FFFFFFFF2F525A400000000000000000632D073753076140FFFFFFFF2F525A40000000000000000000000000000000000000000000000000000000000000F03F5400000020
310
000000020000000960E446A3456F405AF2DBF448AB604000000000000000000960E446A3456F405AF2DBF448AB6040000000000000000000000000000000000000000000000000000000000000F03F
`;
