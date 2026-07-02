// Port of upstream/tests/test_02_dxf_graphics/test_210_polyline_1.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Polyline } from "../../src/entities/polyline.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { loadDxfStructure, loadDxfEntities } from "../../src/lldxf/loader.js";
import { EntitySection } from "../../src/sections/entities.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

const ENTITY_R12 = `0
POLYLINE
5
0
8
0
66
1
10
0.0
20
0.0
30
0.0
70
0
`;

const ENTITY_R2000 = `0
POLYLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDb2dPolyline
66
1
10
0.0
20
0.0
30
0.0
70
0
`;

// PORT: local `load_entities` helper (ezdxf.tools.test.load_entities is not
// ported); mirrors it via the loader primitives.
function loadEntities(text: string, name: string): DXFEntity[] {
  const dxf = loadDxfStructure(internalTagCompiler(text), true);
  return [...loadDxfEntities(dxf.get(name)!)];
}

describe("Polyline (test_210_polyline_1)", () => {
  it("test_registered", () => {
    expect(ENTITY_CLASSES.has("POLYLINE")).toBe(true);
  });

  it("test_default_constructor", () => {
    const entity = new Polyline();
    expect(entity.dxftype()).toBe("POLYLINE");
    expect(entity.isVirtual).toBe(true);
    expect(entity.seqend).toBe(null); // SEQEND must not exist
  });

  it("test_default_new", () => {
    const entity = Polyline.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: "7" },
    }) as Polyline;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.linetype).toBe("BYLAYER");
    // can set DXF R2007 value
    entity.dxf.shadow_mode = 1;
    expect(entity.dxf.shadow_mode).toBe(1);
  });

  describe.each([ENTITY_R12, ENTITY_R2000])("test_load_from_text", (txt) => {
    it("loads default graphic attributes", () => {
      const entity = Polyline.fromText(txt) as Polyline;
      expect(entity.dxf.layer).toBe("0");
      expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    });
  });

  it("test_polyline_3d", () => {
    const polyline = Polyline.new({ dxfattribs: { flags: Polyline.POLYLINE_3D } });
    const collector = new TagCollector(DXF2000, true, true);
    polyline.exportDxf(collector);
    expect([collector.tags[5]!.code, collector.tags[5]!.value]).toEqual([
      100,
      "AcDb3dPolyline",
    ]);
  });

  it("test_poly_face_mesh", () => {
    const polyline = Polyline.new({ dxfattribs: { flags: Polyline.POLYFACE } });
    const collector = new TagCollector(DXF2000, true, true);
    polyline.exportDxf(collector);
    expect([collector.tags[5]!.code, collector.tags[5]!.value]).toEqual([
      100,
      "AcDbPolyFaceMesh",
    ]);
  });

  it("test_polygon_mesh", () => {
    const polyline = Polyline.new({ dxfattribs: { flags: Polyline.POLYMESH } });
    const collector = new TagCollector(DXF2000, true, true);
    polyline.exportDxf(collector);
    expect([collector.tags[5]!.code, collector.tags[5]!.value]).toEqual([
      100,
      "AcDbPolygonMesh",
    ]);
  });

  it("test_copy_polyline", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const polyline = msp.addPolyline2d([
      [1, 2],
      [7, 8],
      [4, 3],
    ]);
    expect(polyline instanceof Polyline).toBe(true);
    expect(polyline.length).toBe(3);

    const copy = polyline.copy();
    expect(polyline instanceof Polyline).toBe(true);
    expect(copy.length).toBe(3);
    expect([...polyline.points()].map((p) => p.xyz)).toEqual(
      [...copy.points()].map((p) => p.xyz),
    );
    expect(polyline.vertices).not.toBe(copy.vertices);
    expect(polyline.vertices[0]).not.toBe(copy.vertices[0]);
    copy.appendVertices([[9, 9]]);
    expect(polyline.length).toBe(3);
    expect(copy.length).toBe(4);

    expect(msp.has(copy as never)).toBe(false); // is not assigned to modelspace
    // but only one polyline is stored
    expect(msp.length).toBe(1);
    msp.addEntity(copy as never);
    expect(msp.length).toBe(2);
    expect(polyline.dxf.handle).not.toBe(copy.dxf.handle);
    expect(polyline.dxf.owner).toBe(copy.dxf.owner);
    for (const vertex of copy.vertices) {
      // POLYLINE is owner of the VERTEX entities
      expect(vertex.dxf.owner).toBe(copy.dxf.handle);
    }
  });

  describe.each([
    [ENTITY_R2000, DXF2000],
    [ENTITY_R12, DXF12],
  ])("test_write_dxf", (txt, ver) => {
    it(`exports for ${ver}`, () => {
      const expected = basicTagsFromText(txt);
      const polyline = Polyline.fromText(txt) as Polyline;
      const collector = new TagCollector(ver, true, true);
      polyline.exportDxf(collector);
      expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
        expected.map((t) => [t.code, t.value]),
      );

      const collector2 = new TagCollector(ver, true, false);
      polyline.exportDxf(collector2);
      expect(collector.hasAllTags(collector2)).toBe(true);
    });
  });

  it("test_polyline2d_transform_interface", () => {
    const pline = new Polyline();
    pline.appendVertices([
      [0, 0, 0],
      [2, 0, 0],
      [1, 1, 0],
    ]);
    pline.translate(1, 1, 1);
    const vertices = pline.vertices.map((v) => v.dxf.location as Vec3);
    expect(pline.is2dPolyline).toBe(true);
    expect(vertices[0]!.isEqual([1, 1, 1])).toBe(true);
    expect(vertices[1]!.isEqual([3, 1, 1])).toBe(true);
    expect(vertices[2]!.isEqual([2, 2, 1])).toBe(true);
    expect((pline.dxf.elevation as Vec3).isEqual([0, 0, 1])).toBe(true);
    expect(new Vec3(0, 0, 1).isclose(pline.dxf.extrusion as Vec3)).toBe(true);
  });

  it("test_polyline3d_transform_interface", () => {
    const pline = Polyline.new({ dxfattribs: { flags: 8 } }) as Polyline;
    pline.appendVertices([
      [0, 0, 0],
      [2, 0, 0],
      [1, 1, 0],
    ]);
    pline.translate(1, 1, 1);
    const vertices = pline.vertices.map((v) => v.dxf.location as Vec3);
    expect(pline.is3dPolyline).toBe(true);
    expect(vertices[0]!.isEqual([1, 1, 1])).toBe(true);
    expect(vertices[1]!.isEqual([3, 1, 1])).toBe(true);
    expect(vertices[2]!.isEqual([2, 2, 1])).toBe(true);
  });

  it("test_2d_polyline_has_default_width", () => {
    expect(new Polyline().hasWidth).toBe(false);
    expect(
      (Polyline.new({ dxfattribs: { default_start_width: 0.1 } }) as Polyline).hasWidth,
    ).toBe(true);
    expect(
      (Polyline.new({ dxfattribs: { default_end_width: 0.1 } }) as Polyline).hasWidth,
    ).toBe(true);
  });

  it("test_2d_polyline_has_any_start_width", () => {
    const pline = new Polyline();
    pline.appendFormattedVertices([[0.0, 0.0, 0.1]], "xys");
    expect(pline.hasWidth).toBe(true);
  });

  it("test_2d_polyline_has_any_end_width", () => {
    const pline = new Polyline();
    pline.appendFormattedVertices([[0.0, 0.0, 0.1]], "xye");
    expect(pline.hasWidth).toBe(true);
  });

  it("test_2d_polyline_has_any_arc", () => {
    const pline = new Polyline();
    expect(pline.hasArc).toBe(false);
    pline.appendFormattedVertices([[0.0, 0.0, 1.0]], "xyb");
    expect(pline.hasArc).toBe(true);
  });

  const MALFORMED_POLYLINE = `0
POLYLINE
5
0
62
7
330
0
6
LT_EZDXF
8
LY_EZDXF
100
AcDbEntity
66
1
10
0.0
20
0.0
30
99.0
70
0
100
AcDb2dPolyline
`;

  it("test_malformed_polyline", () => {
    const entity = Polyline.fromText(MALFORMED_POLYLINE) as Polyline;
    expect(entity.dxf.layer).toBe("LY_EZDXF");
    expect(entity.dxf.linetype).toBe("LT_EZDXF");
    expect(entity.dxf.color).toBe(7);
    expect((entity.dxf.elevation as Vec3).isclose([0, 0, 99])).toBe(true);
  });

  // PORT (bridge handoff verification, task item #4): a real load of a POLYLINE
  // via the entity_linker now yields an actual `Polyline` (not the interim
  // `DXFTagStorage`), with its VERTEX sub-entities and SEQEND linked intact.
  it("loads POLYLINE as a real Polyline with linked vertices + seqend", () => {
    const doc = newDoc();
    const section = new EntitySection(
      doc as never,
      loadEntities(SIMPLE_POLYLINE_SECTION, "ENTITIES"),
    );
    const entities = [...section];
    const polyline = entities[0]!;
    expect(polyline instanceof Polyline).toBe(true);
    const pl = polyline as Polyline;
    expect(pl.vertices.length).toBe(2);
    expect(pl.at(0).dxftype()).toBe("VERTEX");
    expect((pl.at(0).dxf.location as Vec3).isEqual([0, 0])).toBe(true);
    expect((pl.at(1).dxf.location as Vec3).isEqual([1, 1])).toBe(true);
    expect(pl.seqend).not.toBe(null);
    expect(pl.seqend!.isAlive).toBe(true);
    expect(pl.seqend!.dxftype()).toBe("SEQEND");
  });
});

const SIMPLE_POLYLINE_SECTION = `  0
SECTION
  2
ENTITIES
  0
POLYLINE
  5
9A
330
6B
100
AcDbEntity
  8
0
100
AcDb2dPolyline
 66
     1
 10
0.0
 20
0.0
 30
0.0
 70
     0
  0
VERTEX
  5
9B
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDb2dVertex
 10
0.0
 20
0.0
 30
0.0
  0
VERTEX
  5
9C
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDb2dVertex
 10
1.0
 20
1.0
 30
0.0
  0
SEQEND
  5
9D
330
9A
100
AcDbEntity
  8
0
  0
ENDSEC
`;
