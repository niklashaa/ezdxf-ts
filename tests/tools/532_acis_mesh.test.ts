//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_532_acis_mesh.py
import { describe, it, expect } from "vitest";
import {
  meshFromBody,
  load,
  bodyFromMesh,
  verticesFromBody,
} from "../../src/acis/api.js";
import { PolyhedronFaceBuilder } from "../../src/acis/mesh.js";
import { MengerSponge } from "../../src/addons/menger_sponge.js";
import * as entities from "../../src/acis/entities.js";
import * as dbg from "../../src/acis/dbg.js";
import * as forms from "../../src/render/forms.js";
import { BoundingBox } from "../../src/math/index.js";
import type { MeshBuilder } from "../../src/render/mesh.js";
import type { Face } from "../../src/acis/entities.js";
import { PRISM_SAT } from "./acisFixtures.js";

describe("TestPrismToMesh", () => {
  // The "prism" is a distorted cube: quadrilateral top/bottom faces and eight
  // connecting triangles.
  const mesh = (): MeshBuilder => meshFromBody(load(PRISM_SAT)[0]!)[0]!;

  it("mesh has 10 faces", () => {
    expect(mesh().faces.length).toBe(10);
  });
  it("mesh has 8 unique vertices", () => {
    expect(mesh().vertices.length).toBe(8);
  });
  it("all faces have at least 3 vertices", () => {
    expect(mesh().faces.every((face) => new Set(face).size >= 3)).toBe(true);
  });
  it("any face has at least 4 vertices", () => {
    expect(mesh().faces.some((face) => new Set(face).size === 4)).toBe(true);
  });
});

describe("TestPolyhedronFaceBuilder", () => {
  const builder = (): PolyhedronFaceBuilder =>
    new PolyhedronFaceBuilder(forms.cube());

  it("six faces will be created", () => {
    expect(builder().acisFaces().length).toBe(6);
  });
  it("each face gets its own plane", () => {
    const b = builder();
    const planes = new Set(b.acisFaces().map((face) => face.surface));
    expect(planes.size).toBe(6);
    expect(
      b.acisFaces().every((face) => face.surface.type === "plane-surface"),
    ).toBe(true);
  });
  it("each face has a single loop", () => {
    for (const face of builder().acisFaces()) {
      expect((face.loop as entities.Loop).nextLoop.isNone).toBe(true);
    }
  });
  it("for 24 unique coedges", () => {
    expect(getCoedges(builder().acisFaces()).size).toBe(24);
  });
  it("coedge references parent loop", () => {
    for (const coedge of getCoedges(builder().acisFaces())) {
      expect(coedge.loop.isNone).toBe(false);
    }
  });
  it("for partner coedges", () => {
    for (const coedge of getCoedges(builder().acisFaces())) {
      const partnerCoedge = coedge.partnerCoedge as entities.Coedge;
      expect(partnerCoedge.isNone).toBe(false);
      expect(coedge.sense).not.toBe(partnerCoedge.sense);
      expect(partnerCoedge.partnerCoedge).toBe(coedge);
    }
  });
  it("for 12 unique edges", () => {
    expect(getEdges(builder().acisFaces()).size).toBe(12);
  });
  it("edges have a parent coedge", () => {
    for (const edge of getEdges(builder().acisFaces())) {
      expect(edge.coedge.type).toBe("coedge");
    }
  });
  it("each edge has a unique straight line", () => {
    const edges = getEdges(builder().acisFaces());
    expect([...edges].every((e) => e.curve.type === "straight-curve")).toBe(
      true,
    );
    for (const e of edges) {
      const ray = e.curve as entities.StraightCurve;
      expect(Math.abs(ray.direction.magnitude - 1.0)).toBeLessThan(1e-9);
    }
    expect(edges.size).toBe(12);
  });
  it("for 8 unique vertices", () => {
    expect(getVertices(builder().acisFaces()).size).toBe(8);
  });
  it("for 8 unique points", () => {
    expect(getPoints(builder().acisFaces()).size).toBe(8);
  });
  it("build multiple times independent faces", () => {
    const b = builder();
    const faces1 = b.acisFaces();
    const faces2 = b.acisFaces();
    expect(isDisjoint(new Set(faces1), new Set(faces2))).toBe(true);
    expect(isDisjoint(getCoedges(faces1), getCoedges(faces2))).toBe(true);
    expect(isDisjoint(getEdges(faces1), getEdges(faces2))).toBe(true);
    expect(isDisjoint(getVertices(faces1), getVertices(faces2))).toBe(true);
    expect(isDisjoint(getPoints(faces1), getPoints(faces2))).toBe(true);
  });
});

function getCoedges(faces: Face[]): Set<entities.Coedge> {
  const coedges = new Set<entities.Coedge>();
  for (const face of faces) {
    for (const coedge of (face.loop as entities.Loop).coedges()) {
      coedges.add(coedge);
    }
  }
  return coedges;
}

function getEdges(faces: Face[]): Set<entities.Edge> {
  const edges = new Set<entities.Edge>();
  for (const face of faces) {
    for (const coedge of (face.loop as entities.Loop).coedges()) {
      edges.add(coedge.edge as entities.Edge);
    }
  }
  return edges;
}

function getVertices(faces: Face[]): Set<entities.Vertex> {
  const vertices = new Set<entities.Vertex>();
  for (const face of faces) {
    for (const coedge of (face.loop as entities.Loop).coedges()) {
      vertices.add((coedge.edge as entities.Edge).startVertex as entities.Vertex);
      vertices.add((coedge.edge as entities.Edge).endVertex as entities.Vertex);
    }
  }
  return vertices;
}

function getPoints(faces: Face[]): Set<entities.Point> {
  const points = new Set<entities.Point>();
  for (const face of faces) {
    for (const coedge of (face.loop as entities.Loop).coedges()) {
      const edge = coedge.edge as entities.Edge;
      points.add((edge.startVertex as entities.Vertex).point as entities.Point);
      points.add((edge.endVertex as entities.Vertex).point as entities.Point);
    }
  }
  return points;
}

function isDisjoint<T>(a: Set<T>, b: Set<T>): boolean {
  for (const x of a) {
    if (b.has(x)) return false;
  }
  return true;
}

it("test rebuild mesh from acis body", () => {
  // Convert a cube-mesh into an ACIS body and back to a MeshBuilder.
  const cube = forms.cube();
  const body = bodyFromMesh(cube);
  const cube2 = meshFromBody(body)[0]!;
  expect(vertexSet(cube.vertices)).toEqual(vertexSet(cube2.vertices));
  expect(facesSet(cube)).toEqual(facesSet(cube2));
});

function vertexSet(vertices: readonly { x: number; y: number; z: number }[]): Set<string> {
  return new Set(vertices.map((v) => `${v.x},${v.y},${v.z}`));
}

function facesSet(mesh: MeshBuilder): Set<string> {
  const s = new Set<string>();
  for (const face of mesh.facesAsVertices()) {
    s.add(JSON.stringify(face.map((v) => [v.x, v.y, v.z])));
  }
  return s;
}

describe("TestTransformCenterOfMeshToOriginAtConversionToAcisBody", () => {
  const body = (): entities.Body => bodyFromMesh(forms.cube(false));

  it("transformation matrix for translation", () => {
    const matrix = (body().transform as entities.Transform).matrix;
    const translation = matrix.getRow(3).slice(0, 3);
    // translation ~ (0.5, 0.5, 0.5)
    expect(Math.abs(translation[0]! - 0.5)).toBeLessThan(1e-9);
    expect(Math.abs(translation[1]! - 0.5)).toBeLessThan(1e-9);
    expect(Math.abs(translation[2]! - 0.5)).toBeLessThan(1e-9);
  });

  it("if acis points are centered around the origin", () => {
    const debugger_ = new dbg.AcisDebugger(body());
    const vertices = [...debugger_.filterType("point")].map(
      (p) => (p as entities.Point).location,
    );
    const bbox = new BoundingBox(vertices);
    expect(bbox.extmin.isclose([-0.5, -0.5, -0.5])).toBe(true);
    expect(bbox.extmax.isclose([0.5, 0.5, 0.5])).toBe(true);
  });
});

it("test non manifold detection", () => {
  const cube = forms.cube(false);
  // duplicate last face
  cube.faces.push(cube.faces[cube.faces.length - 1]!);
  const body = bodyFromMesh(cube);
  const debugger_ = new dbg.AcisDebugger(body);
  expect(debugger_.isManifold()).toBe(false);
});

it("body from menger sponge is manifold", () => {
  const sponge = new MengerSponge().mesh();
  const body = bodyFromMesh(sponge);
  const debugger_ = new dbg.AcisDebugger(body);
  expect(debugger_.isManifold()).toBe(true);
});

it("test vertices from body", () => {
  const cube = forms.cube();
  const body = bodyFromMesh(cube);
  const vertices = verticesFromBody(body);
  const extents = new BoundingBox(vertices);
  expect(extents.extmin.isclose([-0.5, -0.5, -0.5])).toBe(true);
  expect(extents.extmax.isclose([0.5, 0.5, 0.5])).toBe(true);
  expect(vertices.length).toBe(6 * 4 * 2); // 6 faces x 4 edges x 2 vertices
});
