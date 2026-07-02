// Port of upstream/tests/test_02_dxf_graphics/test_218_poly_line_mesh_face.py
// Copyright (c) 2011-2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { VTX_3D_POLYLINE_VERTEX, DXFIndexError } from "../../src/lldxf/const.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import { Vec3 } from "../../src/math/index.js";

const loc = (v: unknown): Vec3 => v as Vec3;

describe("POLYLINE / POLYMESH / POLYFACE (test_218_poly_line_mesh_face)", () => {
  let msp: VirtualLayout;

  beforeEach(() => {
    msp = new VirtualLayout();
  });

  it("test_create_polyline2D", () => {
    const polyline = msp.addPolyline2d([
      [0, 0],
      [1, 1],
    ]);
    expect(loc(polyline.at(0).dxf.location).isEqual([0.0, 0.0])).toBe(true);
    expect(loc(polyline.at(1).dxf.location).isEqual([1.0, 1.0])).toBe(true);
    expect(polyline.getMode()).toBe("AcDb2dPolyline");
  });

  it("test_create_polyline3D", () => {
    const polyline = msp.addPolyline3d([
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(loc(polyline.at(0).dxf.location).isEqual([1.0, 2.0, 3.0])).toBe(true);
    expect(loc(polyline.at(1).dxf.location).isEqual([4.0, 5.0, 6.0])).toBe(true);
    expect(polyline.at(0).dxf.flags).toBe(VTX_3D_POLYLINE_VERTEX);
    expect(polyline.getMode()).toBe("AcDb3dPolyline");
  });

  it("test_polyline3d_vertex_layer", () => {
    const polyline = msp.addPolyline3d(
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

  it("test_polyline3d_change_polyline_layer", () => {
    const polyline = msp.addPolyline3d(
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

  it("test_polyline2d_set_vertex", () => {
    const polyline = msp.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.at(2).dxf.location = [7, 7];
    expect(loc(polyline.at(2).dxf.location).isEqual([7.0, 7.0])).toBe(true);
  });

  it("test_polyline2d_points", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = msp.addPolyline2d(points);
    expect([...polyline.points()].map((p, i) => p.isEqual(points[i]!))).toEqual(
      points.map(() => true),
    );
  });

  it("test_polyline2d_point_slicing", () => {
    const points = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    const polyline = msp.addPolyline2d(points);
    const sliced = [...polyline.points()].slice(1, 3);
    expect(sliced[0]!.isEqual([1, 1])).toBe(true);
    expect(sliced[1]!.isEqual([2, 2])).toBe(true);
  });

  it("test_poyline2d_append_vertices", () => {
    const polyline = msp.addPolyline2d([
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

  it("test_polyline2d_insert_vertices", () => {
    const polyline = msp.addPolyline2d([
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

  it("test_polyline2d_delete_one_vertex", () => {
    const polyline = msp.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.vertices.splice(0, 1);
    expect(loc(polyline.at(0).dxf.location).isEqual([1, 1])).toBe(true);
    expect(polyline.length).toBe(3);
  });

  it("test_polyline2d_delete_two_vertices", () => {
    const polyline = msp.addPolyline2d([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    polyline.vertices.splice(0, 2);
    expect(loc(polyline.at(0).dxf.location).isEqual([2, 2])).toBe(true);
    expect(polyline.length).toBe(2);
  });

  it("test_polymesh_create_mesh", () => {
    msp.addPolymesh([4, 4]);
    expect(true).toBe(true);
  });

  it("test_polymesh_set_vertex", () => {
    const mesh = msp.addPolymesh([4, 4]);
    mesh.setMeshVertex([1, 1], [1, 2, 3]);
    const result = mesh.getMeshVertex([1, 1]).dxf.location;
    expect(loc(result).isEqual([1, 2, 3])).toBe(true);
  });

  it("test_polymesh_error_nindex", () => {
    const mesh = msp.addPolymesh([4, 4]);
    expect(() => mesh.getMeshVertex([0, 4])).toThrow(DXFIndexError);
  });

  it("test_polymesh_error_mindex", () => {
    const mesh = msp.addPolymesh([4, 4]);
    expect(() => mesh.getMeshVertex([4, 0])).toThrow(DXFIndexError);
  });

  it("test_polymesh_mesh_cache", () => {
    const pos: [number, number] = [2, 1];
    const mesh = msp.addPolymesh([4, 4]);
    const cache = mesh.getMeshVertexCache();
    cache.set(pos, [1, 2, 3]);
    const vertex = mesh.getMeshVertex(pos);
    expect(loc(vertex.dxf.location).isEqual(cache.get(pos))).toBe(true);
    expect(() => cache.get([4, 0])).toThrow(DXFIndexError);
  });

  it("test_polyface_create_face", () => {
    const face = msp.addPolyface();
    expect(face.length).toBe(0);
  });

  it("test_polyface_add_face", () => {
    const face = msp.addPolyface();
    face.appendFace([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ]);
    const expected = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [0, 0, 0],
    ];
    expect(
      [...face.points()].map((p, i) => new Vec3(p).isEqual(expected[i]!)),
    ).toEqual(expected.map(() => true));
  });

  it("test_polyface_face_indices", () => {
    const face = msp.addPolyface();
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
    const face = msp.addPolyface();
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
    const face = msp.addPolyface();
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
    // the last vertex is the face_record and is always (0, 0, 0)
    const expected = [
      [0, 0, 0],
      [1, 1, 0],
      [2, 2, 0],
      [3, 3, 0],
      [0, 0, 0],
    ];
    expect(points1.map((p, i) => p.isEqual(expected[i]!))).toEqual(
      expected.map(() => true),
    );
  });

  it("test_polyface_optimized_cube", () => {
    const face = msp.addPolyface();
    // a cube consists of 6 faces and 24 vertices; duplicated vertices are removed
    face.appendFaces(cubeFaces());
    expect(face.dxf.m_count).toBe(8); // vertices count
    expect(face.dxf.n_count).toBe(6); // faces count
  });
});

function cubeFaces(): number[][][] {
  const p1 = [0, 0, 0];
  const p2 = [0, 0, 1];
  const p3 = [0, 1, 0];
  const p4 = [0, 1, 1];
  const p5 = [1, 0, 0];
  const p6 = [1, 0, 1];
  const p7 = [1, 1, 0];
  const p8 = [1, 1, 1];

  return [
    [p1, p5, p7, p3],
    [p1, p5, p6, p2],
    [p5, p7, p8, p6],
    [p7, p8, p4, p3],
    [p1, p3, p4, p2],
    [p2, p6, p8, p4],
  ];
}
