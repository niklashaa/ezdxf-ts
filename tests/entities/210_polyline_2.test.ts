// Port of upstream/tests/test_02_dxf_graphics/test_210_polyline_2.py
// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { VTX_3D_POLYLINE_VERTEX, DXFIndexError } from "../../src/lldxf/const.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { loadDxfStructure, loadDxfEntities } from "../../src/lldxf/loader.js";
import { EntitySection } from "../../src/sections/entities.js";
import * as factory from "../../src/entities/factory.js";
import { Polyline, Polyface, Polymesh } from "../../src/entities/polyline.js";
import { Vec3 } from "../../src/math/index.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

// PORT: local `load_entities` helper (ezdxf.tools.test.load_entities is not ported).
function loadEntities(text: string, name: string): DXFEntity[] {
  const dxf = loadDxfStructure(internalTagCompiler(text), true);
  return [...loadDxfEntities(dxf.get(name)!)];
}

const loc = (v: unknown): Vec3 => v as Vec3;

describe("Polyline in a document (test_210_polyline_2)", () => {
  // PORT: pytest fixtures `doc` / `layout` are module-scoped; the shared model
  // space accumulates entities across the tests (as upstream), so the ordering
  // assertions (`layout[-1]`) and db-length deltas below match upstream.
  const doc = newDoc("R2000");
  const layout = doc.modelspace();

  it("test_create_polyline2D", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    expect(loc(polyline.at(0).dxf.location).isEqual([0.0, 0.0])).toBe(true);
    expect(loc(polyline.at(1).dxf.location).isEqual([1.0, 1.0])).toBe(true);
    expect(polyline.getMode()).toBe("AcDb2dPolyline");
  });

  it("test_create_polyline3D", () => {
    const polyline = layout.addPolyline3d([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(loc(polyline.at(0).dxf.location).isEqual([1.0, 2.0, 3.0])).toBe(true);
    expect(loc(polyline.at(1).dxf.location).isEqual([4.0, 5.0, 6.0])).toBe(true);
    expect(polyline.at(0).dxf.flags).toBe(VTX_3D_POLYLINE_VERTEX);
    expect(polyline.getMode()).toBe("AcDb3dPolyline");
  });

  it("test_add_new_sub_entities_to_entity_database", () => {
    const db = doc.entitydb;
    let dbLen = db.length;

    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    expect(db.length).toBe(dbLen + 4); // POLYLINE-VERTEX-VERTEX-SEQEND
    expect(polyline.seqend!.isAlive).toBe(true);

    dbLen = db.length;
    polyline.appendVertices([
      [2, 2],
      [3, 3],
    ]);
    expect(polyline.length).toBe(4);
    expect(polyline.vertices[polyline.vertices.length - 1]!.dxf.handle).not.toBe(null);
    // new VERTEX entities should be added to db
    expect(db.length).toBe(dbLen + 2);
  });

  it("test_export_sub_entities_to_dxf", () => {
    layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    const writer = new TagCollector();
    layout.entitySpace.exportDxf(writer);
    const structureTags = writer.tags.filter((tag) => tag.code === 0);
    expect([structureTags[0]!.code, structureTags[0]!.value]).toEqual([0, "POLYLINE"]);
    expect([structureTags[1]!.code, structureTags[1]!.value]).toEqual([0, "VERTEX"]);
    expect([structureTags[2]!.code, structureTags[2]!.value]).toEqual([0, "VERTEX"]);
    expect([structureTags[3]!.code, structureTags[3]!.value]).toEqual([0, "SEQEND"]);
  });

  it("test_vertex_layer", () => {
    const polyline = layout.addPolyline3d(
      [
        [1, 2, 3],
        [4, 5, 6],
      ],
      { dxfattribs: { layer: "polyline_layer" } },
    );
    for (const vertex of polyline.vertices) {
      expect(vertex.dxf.layer).toBe("polyline_layer");
    }
  });

  it("test_change_polyline_layer", () => {
    const polyline = layout.addPolyline3d(
      [
        [1, 2, 3],
        [4, 5, 6],
      ],
      { dxfattribs: { layer: "polyline_layer" } },
    );
    polyline.dxf.layer = "changed_layer";
    for (const vertex of polyline.vertices) {
      expect(vertex.dxf.layer).toBe("changed_layer");
    }
  });

  it("test_set_vertex", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.at(2).dxf.location = [7, 7];
    expect(loc(polyline.at(2).dxf.location).isEqual([7.0, 7.0])).toBe(true);
  });

  it("test_points", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = layout.addPolyline2d(points);
    expect([...polyline.points()].map((p, i) => p.isEqual(points[i]!))).toEqual(
      points.map(() => true),
    );
  });

  it("test_points_in_wcs", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = layout.addPolyline2d(points);
    expect(
      [...polyline.pointsInWcs()].map((p, i) => p.isEqual(points[i]!)),
    ).toEqual(points.map(() => true));
  });

  it("test_points_in_wcs_with_elevation", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = layout.addPolyline2d(points);
    polyline.dxf.elevation = [0, 0, 2];
    const expected = points.map((p) => [p[0]!, p[1]!, 2]);
    expect(
      [...polyline.pointsInWcs()].map((p, i) => p.isEqual(expected[i]!)),
    ).toEqual(expected.map(() => true));
  });

  it("test_points_in_wcs_with_ocs", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = layout.addPolyline2d(points);
    polyline.dxf.elevation = [0, 0, 7];
    polyline.dxf.extrusion = [0, 0, -1];
    const expected = [
      [0, 0, -7],
      [-1, 1, -7],
      [-2, 2, -7],
      [-3, 3, -7],
    ];
    expect(
      [...polyline.pointsInWcs()].map((p, i) => p.isEqual(expected[i]!)),
    ).toEqual(expected.map(() => true));
  });

  it("test_point_slicing", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = layout.addPolyline2d(points);
    const sliced = [...polyline.points()].slice(1, 3);
    expect(sliced[0]!.isEqual([1, 1])).toBe(true);
    expect(sliced[1]!.isEqual([2, 2])).toBe(true);
  });

  it("test_append_vertices", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    polyline.appendVertices([
      [7, 7],
      [8, 8],
    ]);
    expect(loc(polyline.at(2).dxf.location).isEqual([7.0, 7.0])).toBe(true);
    expect(polyline.length).toBe(4);
  });

  it("test_insert_vertices", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    polyline.insertVertices(0, [
      [7, 7],
      [8, 8],
    ]);
    expect(loc(polyline.at(0).dxf.location).isEqual([7, 7])).toBe(true);
    expect(loc(polyline.at(3).dxf.location).isEqual([1, 1])).toBe(true);
    expect(polyline.length).toBe(4);
  });

  it("test_delete_one_vertex", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.vertices.splice(0, 1);
    expect(loc(polyline.at(0).dxf.location).isEqual([1, 1])).toBe(true);
    expect(polyline.length).toBe(3);
  });

  it("test_delete_two_vertices", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.vertices.splice(0, 2);
    expect(loc(polyline.at(0).dxf.location).isEqual([2, 2])).toBe(true);
    expect(polyline.length).toBe(2);
  });

  it("test_polymesh_correct_casting", () => {
    const mesh1 = layout.addPolymesh([4, 4]);
    expect(mesh1.dxf.handle).not.toBe(null);
    const mesh2 = layout.at(-1);
    expect(mesh1).toBe(mesh2 as unknown as Polymesh);
    expect(mesh1.vertices).toBe((mesh2 as unknown as Polymesh).vertices);
  });

  it("test_polymesh_set_vertex", () => {
    const mesh = layout.addPolymesh([4, 4]);
    mesh.setMeshVertex([1, 1], [1, 2, 3]);
    expect(loc(mesh.getMeshVertex([1, 1]).dxf.location).isEqual([1, 2, 3])).toBe(true);
  });

  it("test_polymesh_error_n_index", () => {
    const mesh = layout.addPolymesh([4, 4]);
    expect(() => mesh.getMeshVertex([0, 4])).toThrow(DXFIndexError);
  });

  it("test_polymesh_error_m_index", () => {
    const mesh = layout.addPolymesh([4, 4]);
    expect(() => mesh.getMeshVertex([4, 0])).toThrow(DXFIndexError);
  });

  it("test_polymesh_mesh_cache", () => {
    const pos: [number, number] = [2, 1];
    const mesh = layout.addPolymesh([4, 4]);
    const cache = mesh.getMeshVertexCache();
    cache.set(pos, [1, 2, 3]);
    const vertex = mesh.getMeshVertex(pos);
    expect(loc(vertex.dxf.location).isEqual(cache.get(pos))).toBe(true);
    expect(() => cache.get([4, 0])).toThrow(DXFIndexError);
  });

  it("test_polyface_correct_casting", () => {
    const polyface1 = layout.addPolyface();
    const polyface2 = layout.at(-1);
    expect(polyface1).toBe(polyface2 as unknown as Polyface);
    expect(polyface1.vertices).toBe((polyface2 as unknown as Polyface).vertices);
  });

  it("test_polyface_create_face", () => {
    const face = layout.addPolyface();
    expect(face.length).toBe(0);
  });

  it("test_polyface_face_indices", () => {
    const face = layout.addPolyface();
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    const faceRecord = face.at(4);
    expect(faceRecord.dxf.vtx0).toBe(1);
    expect(faceRecord.dxf.vtx1).toBe(2);
    expect(faceRecord.dxf.vtx2).toBe(3);
    expect(faceRecord.dxf.vtx3).toBe(4);
  });

  it("test_polyface_add_two_face_indices", () => {
    const face = layout.addPolyface();
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    // second face has same vertices as the first face
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    const faceRecord = face.at(5); // second face
    expect(faceRecord.dxf.vtx0).toBe(1);
    expect(faceRecord.dxf.vtx1).toBe(2);
    expect(faceRecord.dxf.vtx2).toBe(3);
    expect(face.dxf.m_count).toBe(4); // vertices count
    expect(face.dxf.n_count).toBe(2); // faces count
  });

  it("test_polyface_faces", () => {
    const face = layout.addPolyface();
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
    ]);
    const result = [...face.faces()];
    expect(result.length).toBe(2);
    const points1 = result[0]!.map((vertex) => loc(vertex.dxf.location));
    // the last vertex is the face_record and is always (0,0,0)
    const expected = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [0, 0, 0],
    ];
    expect(points1.map((p, i) => p.isEqual(expected[i]!))).toEqual(
      expected.map(() => true),
    );
  });

  it("test_polyface_optimized_cube", () => {
    const face = layout.addPolyface();
    // a cube consists of 6 faces and 24 vertices; duplicated vertices are removed
    face.appendFaces(cubeFaces());
    expect(face.dxf.m_count).toBe(8); // vertices count
    expect(face.dxf.n_count).toBe(6); // faces count
  });

  it("test_export_polyline2d", () => {
    const polyline = layout.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    const collector = new TagCollector();
    polyline.exportDxf(collector);
    let tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDb2dPolyline"]);
    collector.reset();
    polyline.at(0).exportDxf(collector);
    tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbVertex"]);
    expect(tags).toContainEqual([100, "AcDb2dVertex"]);
  });

  it("test_export_polyline3d", () => {
    const polyline = layout.addPolyline3d([
      [0, 0],
      [1, 1],
    ]);
    const collector = new TagCollector();
    polyline.exportDxf(collector);
    let tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDb3dPolyline"]);
    collector.reset();
    polyline.at(0).exportDxf(collector);
    tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbVertex"]);
    expect(tags).toContainEqual([100, "AcDb3dPolylineVertex"]);
  });

  it("test_internals_polymesh", () => {
    const mesh = layout.addPolymesh([4, 4]);
    const collector = new TagCollector();
    mesh.exportDxf(collector);
    let tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbPolygonMesh"]);
    collector.reset();
    mesh.at(0).exportDxf(collector);
    tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbVertex"]);
    expect(tags).toContainEqual([100, "AcDbPolygonMeshVertex"]);
  });

  it("test_internals_polyface", () => {
    const face = layout.addPolyface();
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);

    const collector = new TagCollector();
    face.exportDxf(collector);
    let tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbPolyFaceMesh"]);

    collector.reset();
    face.at(0).exportDxf(collector);
    tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).toContainEqual([100, "AcDbVertex"]);
    expect(tags).toContainEqual([100, "AcDbPolyFaceMeshVertex"]);

    collector.reset();
    face.at(4).exportDxf(collector);
    tags = collector.tags.map((t) => [t.code, t.value]);
    expect(tags).not.toContainEqual([100, "AcDbVertex"]);
    expect(tags).toContainEqual([100, "AcDbFaceRecord"]);
  });

  it("test_new_style_polyface_face_count", () => {
    const doc2 = newDoc();
    const section = new EntitySection(
      doc2 as never,
      loadEntities(NEW_STYLE_POLYFACE, "ENTITIES"),
    );
    const entities = [...section];
    const polyface = entities[0] as unknown as Polyface;
    const faces = [...polyface.faces()];
    expect(faces.length).toBe(6);
  });

  it("test_add_virtual_polyline_to_layout", () => {
    const polyline = new Polyline();
    polyline.appendVertex([0, 0]);
    layout.addEntity(polyline as never);
    // POLYLINE must be bound to document
    expect(factory.isBound(polyline, doc as never)).toBe(true);
    // SEQEND must be bound to document
    expect(factory.isBound(polyline.seqend as never, doc as never)).toBe(true);

    expect(polyline.length).toBe(1);
    // VERTEX must be bound to document
    expect(factory.isBound(polyline.vertices[0] as never, doc as never)).toBe(true);
  });
});

function cubeFaces(): number[][][] {
  // cube corner points
  const p1 = [0, 0, 0];
  const p2 = [0, 0, 1];
  const p3 = [0, 1, 0];
  const p4 = [0, 1, 1];
  const p5 = [1, 0, 0];
  const p6 = [1, 0, 1];
  const p7 = [1, 1, 0];
  const p8 = [1, 1, 1];

  // define the 6 cube faces; every face adds 4 vertices, 6x4 = 24 vertices
  return [
    [p1, p5, p7, p3],
    [p1, p5, p6, p2],
    [p5, p7, p8, p6],
    [p7, p8, p4, p3],
    [p1, p3, p4, p2],
    [p2, p6, p8, p4],
  ];
}

const NEW_STYLE_POLYFACE = `  0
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
AcDbPolyFaceMesh
 66
     1
 10
0.0
 20
0.0
 30
0.0
 70
    64
 71
     8
 72
     6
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
AcDbPolyFaceMeshVertex
 10
0.0
 20
0.0
 30
0.802929163112954
 70
   192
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
AcDbPolyFaceMeshVertex
 10
0.4434395109072581
 20
0.0
 30
0.802929163112954
 70
   192
  0
VERTEX
  5
9D
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.4434395109072581
 20
0.4434395109072581
 30
0.802929163112954
 70
   192
  0
VERTEX
  5
9E
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.0
 20
0.4434395109072581
 30
0.802929163112954
 70
   192
  0
VERTEX
  5
9F
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.4434395109072581
 20
0.0
 30
1.246368674020211
 70
   192
  0
VERTEX
  5
A0
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.0
 20
0.0
 30
1.246368674020211
 70
   192
  0
VERTEX
  5
A1
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.4434395109072581
 20
0.4434395109072581
 30
1.246368674020211
 70
   192
  0
VERTEX
  5
A2
330
9A
100
AcDbEntity
  8
0
100
AcDbVertex
100
AcDbPolyFaceMeshVertex
 10
0.0
 20
0.4434395109072581
 30
1.246368674020211
 70
   192
  0
VERTEX
  5
A3
330
9A
100
AcDbEntity
  8
0
 62
     1
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     1
 72
     2
 73
     3
 74
     4
  0
VERTEX
  5
A4
330
9A
100
AcDbEntity
  8
0
 62
     2
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     1
 72
     2
 73
     5
 74
     6
  0
VERTEX
  5
A5
330
9A
100
AcDbEntity
  8
0
 62
     3
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     2
 72
     3
 73
     7
 74
     5
  0
VERTEX
  5
A6
330
9A
100
AcDbEntity
  8
0
 62
     4
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     3
 72
     7
 73
     8
 74
     4
  0
VERTEX
  5
A7
330
9A
100
AcDbEntity
  8
0
 62
     5
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     1
 72
     4
 73
     8
 74
     6
  0
VERTEX
  5
A8
330
9A
100
AcDbEntity
  8
0
 62
     6
100
AcDbFaceRecord
 10
0.0
 20
0.0
 30
0.0
 70
   128
 71
     6
 72
     5
 73
     7
 74
     8
  0
SEQEND
  5
A9
330
9A
100
AcDbEntity
  8
0
  0
ENDSEC
`;
