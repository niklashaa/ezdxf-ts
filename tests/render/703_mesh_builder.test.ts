// Ported from ezdxf/tests/test_07_render/test_703_mesh_builder.py
//
// PORT notes:
// - test_render_3dsolid needs the ACIS backend (phase 6) → skipped.
import { describe, it, expect } from "vitest";
import { Vec3, BoundingBox, Matrix44, closeVectors } from "../../src/math/index.js";
import * as forms from "../../src/render/forms.js";
import {
  MeshVertexMerger,
  MeshBuilder,
  MeshTransformer,
  MeshAverageVertexMerger,
  mergeConnectedPaths,
  mergeFullPatch,
  NodeMergingError,
  DegeneratedPathError,
  removeColinearFaceVertices,
  allEdges,
  getEdgeStats,
  separateMeshes,
  faceNormalsAfterTransformation,
  FaceOrientationDetector,
  volume6,
} from "../../src/render/mesh.js";
import { MengerSponge } from "../../src/addons/menger_sponge.js";
import { SierpinskyPyramid } from "../../src/addons/sierpinski_pyramid.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { DXF2000 } from "../../src/lldxf/const.js";

function reversed(face: readonly number[]): number[] {
  return [...face].reverse();
}

it("vertex merger indices", () => {
  const merger = new MeshVertexMerger();
  const indices = merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  const indices2 = merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(indices).toEqual(indices2);
});

it("vertex merger vertices", () => {
  const merger = new MeshVertexMerger();
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(
    closeVectors(merger.vertices, [
      [1, 2, 3],
      [4, 5, 6],
    ]),
  ).toBe(true);
});

it("vertex merger index of", () => {
  const merger = new MeshVertexMerger();
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(merger.index([1, 2, 3])).toBe(0);
  expect(merger.index([4, 5, 6])).toBe(1);
  expect(() => merger.index([7, 8, 9])).toThrow(RangeError);
});

it("average vertex merger indices", () => {
  const merger = new MeshAverageVertexMerger();
  const indices = merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  const indices2 = merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(indices).toEqual(indices2);
});

it("average vertex merger vertices", () => {
  const merger = new MeshAverageVertexMerger();
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(
    closeVectors(merger.vertices, [
      [1, 2, 3],
      [4, 5, 6],
    ]),
  ).toBe(true);
});

it("average vertex merger index of", () => {
  const merger = new MeshAverageVertexMerger();
  merger.addVertices([
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(merger.index([1, 2, 3])).toBe(0);
  expect(merger.index([4, 5, 6])).toBe(1);
  expect(() => merger.index([7, 8, 9])).toThrow(RangeError);
});

it("mesh builder", () => {
  const msp = new VirtualLayout();
  const pyramid = new SierpinskyPyramid([0, 0, 0], 1.0, 4, 3);
  pyramid.render(msp, false);
  const meshes = msp.query("MESH");
  expect(meshes.length).toBe(256);
});

it("vertex merger", () => {
  const pyramid = new SierpinskyPyramid([0, 0, 0], 1.0, 4, 3);
  const faces = pyramid.faces();
  const mesh = new MeshVertexMerger();
  for (const vertices of pyramid) {
    mesh.addMesh(vertices, faces);
  }
  expect(mesh.vertices.length).toBe(514);
  expect(mesh.faces.length).toBe(1024);
});

it("average vertex merger", () => {
  const pyramid = new SierpinskyPyramid([0, 0, 0], 1.0, 4, 3);
  const faces = pyramid.faces();
  const mesh = new MeshAverageVertexMerger();
  for (const vertices of pyramid) {
    mesh.addMesh(vertices, faces);
  }
  expect(mesh.vertices.length).toBe(514);
  expect(mesh.faces.length).toBe(1024);
});

const REGULAR_FACE = Vec3.list([
  [0, 0, 0],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 0],
]);
const IRREGULAR_FACE = Vec3.list([
  [0, 0, 0],
  [1, 0, 1],
  [1, 1, 0],
  [0, 1, 0],
]);

it("has none planar faces", () => {
  const mesh = new MeshBuilder();
  mesh.addFace(REGULAR_FACE);
  expect(mesh.diagnose().hasNonPlanarFaces()).toBe(false);
  mesh.addFace(IRREGULAR_FACE);
  expect(mesh.diagnose().hasNonPlanarFaces()).toBe(true);
});

it("scale mesh", () => {
  const mesh = forms.cube(false);
  mesh.scale(2, 3, 4);
  const bbox = new BoundingBox(mesh.vertices);
  expect(bbox.extmin.isclose([0, 0, 0])).toBe(true);
  expect(bbox.extmax.isclose([2, 3, 4])).toBe(true);
});

it("rotate x", () => {
  const mesh = forms.cube(false);
  mesh.rotateX(Math.PI / 2);
  const bbox = new BoundingBox(mesh.vertices);
  expect(bbox.extmin.isclose([0, -1, 0])).toBe(true);
  expect(bbox.extmax.isclose([1, 0, 1])).toBe(true);
});

it("mesh bounding box", () => {
  const bbox = forms.cube().bbox();
  expect(bbox.extmin.isclose([-0.5, -0.5, -0.5])).toBe(true);
  expect(bbox.extmax.isclose([0.5, 0.5, 0.5])).toBe(true);
});

it("get face vertices", () => {
  const mesh = forms.cube(false);
  const vertices = mesh.getFaceVertices(0); // downward bottom face!
  expect(
    closeVectors(vertices, [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]),
  ).toBe(true);
});

it("index error for getting face vertices", () => {
  const mesh = forms.cube(false);
  expect(() => mesh.getFaceVertices(10)).toThrow(RangeError);
});

it("get face normal", () => {
  const mesh = forms.cube(false);
  expect(mesh.getFaceNormal(0).isclose([0, 0, -1])).toBe(true); // downward bottom face
  expect(mesh.getFaceNormal(-1).isclose([0, 0, 1])).toBe(true); // upward top face
});

describe("MeshDiagnose", () => {
  it("empty mesh is not watertight", () => {
    const mesh = new MeshBuilder();
    expect(mesh.diagnose().eulerCharacteristic).not.toBe(2);
  });

  it("single face mesh is not watertight", () => {
    const mesh = new MeshBuilder();
    mesh.addFace(REGULAR_FACE);
    expect(mesh.diagnose().eulerCharacteristic).not.toBe(2);
  });

  it("cube is watertight", () => {
    const mesh = forms.cube(false);
    expect(mesh.diagnose().eulerCharacteristic).toBe(2);
  });

  it("is watertight can not detect vertex orientation errors", () => {
    const mesh = forms.cube(false);
    mesh.faces[mesh.faces.length - 1] = reversed(mesh.faces[mesh.faces.length - 1]!);
    expect(mesh.diagnose().eulerCharacteristic).toBe(2);
  });

  it("edge balance of closed surface is not broken", () => {
    const mesh = forms.cube(false);
    expect(mesh.diagnose().isEdgeBalanceBroken).toBe(false);
  });

  it("edge balance of wrong oriented faces is broken", () => {
    const mesh = forms.cube(false);
    mesh.faces[mesh.faces.length - 1] = reversed(mesh.faces[mesh.faces.length - 1]!);
    expect(mesh.diagnose().isEdgeBalanceBroken).toBe(true);
  });

  it("edge balance of doubled faces is broken", () => {
    const mesh = forms.cube(false);
    mesh.faces.push(mesh.faces[mesh.faces.length - 1]!);
    expect(mesh.diagnose().isEdgeBalanceBroken).toBe(true);
  });

  it("total edge count of closed surface", () => {
    const mesh = forms.cube(false);
    const stats = mesh.diagnose();
    expect(stats.totalEdgeCount()).toBe(stats.nEdges * 2);
  });

  it("cube of separated faces is not watertight", () => {
    const mesh = forms.cube(false);
    const mesh2 = new MeshBuilder();
    for (const face of mesh.facesAsVertices()) {
      mesh2.addFace(face);
    }
    expect(mesh2.diagnose().eulerCharacteristic).not.toBe(2);
  });

  it("cylinder is watertight", () => {
    const mesh = forms.cylinder();
    expect(mesh.diagnose().eulerCharacteristic).toBe(2);
  });

  it.each([
    ["cube", () => forms.cube()],
    ["cylinder", () => forms.cylinder()],
    ["cone", () => forms.cone()],
    ["sphere", () => forms.sphere()],
  ])("surface normals pointing outwards: %s", (_id, make) => {
    const diagnose = make().diagnose();
    expect(diagnose.estimateFaceNormalsDirection()).toBeGreaterThan(0.9);
  });

  it("cylinder with reversed cap normals", () => {
    const c = forms.cylinder();
    for (let i = 0; i < c.faces.length; i++) {
      if (c.faces[i]!.length > 4) {
        c.faces[i] = reversed(c.faces[i]!);
      }
    }
    const diagnose = c.diagnose();
    expect(diagnose.estimateFaceNormalsDirection()).toBeLessThan(0.8);
    expect(diagnose.isEdgeBalanceBroken).toBe(true);
  });

  it("cube is manifold", () => {
    const diag = forms.cube().diagnose();
    expect(diag.isManifold).toBe(true);
  });

  it("mesh bounding box", () => {
    const bbox = forms.cube().diagnose().bbox;
    expect(bbox.extmin.isclose([-0.5, -0.5, -0.5])).toBe(true);
    expect(bbox.extmax.isclose([0.5, 0.5, 0.5])).toBe(true);
  });

  it("regular open surface", () => {
    const cube = forms.cube();
    cube.faces.pop();
    const diag = cube.diagnose();
    expect(diag.isClosedSurface).toBe(false);
  });

  it("regular cube has closed surface", () => {
    const diag = forms.cube().diagnose();
    expect(diag.isClosedSurface).toBe(true);
  });

  it("multiple cubes have closed surface", () => {
    const cube = forms.cube();
    const cube2 = cube.copy();
    cube2.translate(10);
    cube.addMesh(undefined, undefined, cube2);
    const diag = cube.diagnose();
    expect(diag.isClosedSurface).toBe(true);
  });

  it("cube with reversed face has closed surface", () => {
    const cube = forms.cube();
    cube.faces[0] = reversed(cube.faces[0]!);
    const diag = cube.diagnose();
    expect(diag.isClosedSurface).toBe(true);
  });

  it("non manifold cube has not a closed surface", () => {
    const cube = forms.cube();
    cube.faces.push(cube.faces[0]!);
    const diag = cube.diagnose();
    expect(diag.isClosedSurface).toBe(false);
  });

  it("get face normals", () => {
    const cube = forms.cube();
    expect(cube.diagnose().faceNormals.length).toBe(6);
  });
});

it("flipped cube normals pointing inwards", () => {
  const c = forms.cube();
  c.flipNormals();
  const diagnose = c.diagnose();
  expect(diagnose.estimateFaceNormalsDirection()).toBeCloseTo(-1.0, 6);
});

function makeCubePolyface() {
  const layout = new VirtualLayout();
  const p = layout.addPolyface();
  p.appendFaces(forms.cube().facesAsVertices());
  return p;
}

it("from empty polyface", () => {
  const msp = new VirtualLayout();
  const emptyPolyface = msp.addPolyface();
  const b = MeshBuilder.fromPolyface(emptyPolyface as never);
  expect(b.vertices.length).toBe(0);
  expect(b.faces.length).toBe(0);
});

it("from cube polyface", () => {
  const cubePolyface = makeCubePolyface();
  const b = MeshBuilder.fromPolyface(cubePolyface as never);
  expect(b.vertices.length).toBe(24); // unoptimized mesh builder
  expect(b.faces.length).toBe(6);
});

it("render polyface", () => {
  const msp = new VirtualLayout();
  const cubePolyface = makeCubePolyface();
  const t = MeshTransformer.fromPolyface(cubePolyface as never);
  expect(t.vertices.length).toBe(24); // unoptimized mesh builder
  expect(t.faces.length).toBe(6);
  t.renderPolyface(msp as never);
  const newPolyface = msp.at(-1) as unknown as {
    dxftype(): string;
    isPolyFaceMesh: boolean;
    vertices: unknown[];
  };
  expect(newPolyface.dxftype()).toBe("POLYLINE");
  expect(newPolyface.isPolyFaceMesh).toBe(true);
  expect(newPolyface.vertices.length).toBe(8 + 6);
  expect(newPolyface.vertices[0]).not.toBe(
    (cubePolyface as unknown as { vertices: unknown[] }).vertices[0],
  );
});

it("render 3dsolid", () => {
  // A valid DXF document is required!
  const doc = newDoc(DXF2000);
  const msp = doc.modelspace();
  const cube = forms.cube();
  const solid3d = cube.render3dsolid(msp) as { dxftype(): string };
  expect(solid3d.dxftype()).toBe("3DSOLID");
});

it("from polymesh", () => {
  const msp = new VirtualLayout();
  const polymesh = msp.addPolymesh([4, 4]);
  const b = MeshBuilder.fromPolyface(polymesh as never);
  const n = polymesh.dxf.get("n_count") as number;
  const m = polymesh.dxf.get("m_count") as number;
  const nfaces = (n - 1) * (m - 1);
  expect(b.vertices.length).toBe(nfaces * 4); // unoptimized mesh builder
  expect(b.faces.length).toBe(nfaces);
});

it("from polyface type error", () => {
  const msp = new VirtualLayout();
  const polyline = msp.addPolyline3d([
    [0, 0, 0],
    [1, 0, 0],
  ]);
  expect(() => MeshBuilder.fromPolyface(polyline as never)).toThrow(TypeError);

  const line = msp.addLine([0, 0, 0], [1, 0, 0]);
  expect(() => MeshBuilder.fromPolyface(line as never)).toThrow(TypeError);
});

function polyface1811(msp: VirtualLayout) {
  const e = msp.newEntity("POLYLINE", {
    flags: 48,
    m_count: 2,
    n_count: 6,
  }) as never as {
    appendVertex(p: readonly number[], attribs?: Record<string, unknown>): void;
  };
  const pts: readonly number[][] = [
    [25041.94191089287, 29272.95055566061, 0.0],
    [25020.29127589287, 29285.45055566061, 0.0],
    [25020.29127589287, 29310.45055566061, 0.0],
    [25041.94191089287, 29322.95055566061, 0.0],
    [25063.59254589287, 29310.45055566061, 0.0],
    [25063.59254589287, 29285.45055566061, 0.0],
    [25041.94191089287, 29272.95055566061, 50.0],
    [25020.29127589287, 29285.45055566061, 50.0],
    [25020.29127589287, 29310.45055566061, 50.0],
    [25041.94191089287, 29322.95055566061, 50.0],
    [25063.59254589287, 29310.45055566061, 50.0],
    [25063.59254589287, 29285.45055566061, 50.0],
  ];
  for (const p of pts) {
    e.appendVertex(p, { flags: 64 });
  }
  return e;
}

it("from polyface 182 1", () => {
  const msp = new VirtualLayout();
  const mesh = MeshVertexMerger.fromPolyface(polyface1811(msp) as never);
  expect(mesh.vertices.length).toBe(12);
});

function polyface1812(msp: VirtualLayout) {
  const e = msp.newEntity("POLYLINE", {
    flags: 16,
    m_count: 6,
    n_count: 3,
  }) as never as {
    appendVertex(p: readonly number[], attribs?: Record<string, unknown>): void;
  };
  const pts: readonly number[][] = [
    [16606.65151901649, 81.88147523282441, 2099.9999999999995],
    [16606.65151901649, 81.88147523282441, 1199.9999999999998],
    [16606.65151901649, 81.88147523282441, 1199.9999999999998],
    [16606.65151901649, 1281.8814752328244, 2099.9999999999995],
    [16606.65151901649, 1281.8814752328244, 1199.9999999999998],
    [16606.65151901649, 1281.8814752328244, 1199.9999999999998],
    [16626.65151901649, 1281.8814752328244, 2099.9999999999995],
    [16626.65151901649, 1281.8814752328244, 1199.9999999999998],
    [16606.65151901649, 1281.8814752328244, 1199.9999999999998],
    [16626.65151901649, 81.88147523282441, 2099.9999999999995],
    [16626.65151901649, 81.88147523282441, 1199.9999999999998],
    [16606.65151901649, 81.88147523282441, 1199.9999999999998],
    [16626.65151901649, 81.88147523282441, 2099.9999999999995],
    [16626.65151901649, 81.88147523282441, 2099.9999999999995],
    [16606.65151901649, 81.88147523282441, 2099.9999999999995],
    [16626.65151901649, 1281.8814752328244, 2099.9999999999995],
    [16626.65151901649, 1281.8814752328244, 2099.9999999999995],
    [16606.65151901649, 1281.8814752328244, 2099.9999999999995],
  ];
  for (const p of pts) {
    e.appendVertex(p, { flags: 64 });
  }
  return e;
}

it("from polyface 182 2", () => {
  const msp = new VirtualLayout();
  const mesh = MeshVertexMerger.fromPolyface(polyface1812(msp) as never);
  expect(mesh.vertices.length).toBe(8);
});

it("mesh subdivide", () => {
  const c = forms.cube().scaleUniform(10).subdivide(2);
  expect(c.vertices.length).toBe(2 * 25 + 3 * 16);
  expect(c.faces.length).toBe(16 * 6);
});

it("debug coplanar faces", () => {
  const source = new MeshBuilder();
  source.vertices = [
    new Vec3(-5.0, -5.0, -5.0), // 0
    new Vec3(-5.0, 0.0, -5.0), // 1
    new Vec3(0.0, 0.0, -5.0), // 2
    new Vec3(0.0, -5.0, -5.0), // 3
    new Vec3(-5.0, 5.0, -5.0), // 4
    new Vec3(0.0, 5.0, -5.0), // 5
    new Vec3(5.0, 5.0, -5.0), // 6
    new Vec3(5.0, 0.0, -5.0), // 7
    new Vec3(5.0, -5.0, -5.0), // 8
  ];
  source.faces = [
    [0, 1, 2, 3],
    [4, 5, 2, 1],
    [6, 7, 2, 5],
    [8, 3, 2, 7],
  ];
  const optimizedCube = source.mergeCoplanarFaces();
  expect(optimizedCube.faces.length).toBe(1);
  expect(optimizedCube.vertices.length).toBe(4);
});

it("merge coplanar faces", () => {
  const c = forms.cube().scaleUniform(10).subdivide(1);
  expect(c.vertices.length).toBe(26);
  expect(c.faces.length).toBe(24);
  const optimizedCube = c.mergeCoplanarFaces();
  expect(optimizedCube.faces.length).toBe(6);
  expect(optimizedCube.vertices.length).toBe(8);
});

it("merge disk", () => {
  const m = new MeshVertexMerger();
  const vertices = [...forms.circle(8, 1, 0, true)];
  for (let i = 0; i < vertices.length - 1; i++) {
    m.addFace([new Vec3(), vertices[i]!, vertices[i + 1]!]);
  }
  expect(m.vertices.length).toBe(9);
  expect(m.faces.length).toBe(8);

  const m2 = m.mergeCoplanarFaces();
  expect(m2.vertices.length).toBe(8);
  expect(m2.faces.length).toBe(1);
});

it("merge coplanar faces in two passes", () => {
  const c = forms.cube().scaleUniform(10).subdivide(2);
  expect(c.vertices.length).toBe(98);
  expect(c.faces.length).toBe(96);
  const optimizedCube = c.mergeCoplanarFaces(2);
  expect(optimizedCube.faces.length).toBe(6);
  expect(optimizedCube.vertices.length).toBe(8);
});

describe("MergeConnectedPaths", () => {
  it.each([[[1, 2, 3]], [[3, 2, 1]], [[1, 2, 3, 4, 5]]])(
    "non connected paths %j",
    (p) => {
      expect(mergeConnectedPaths(p, [17, 18, 19])).toEqual(p);
    },
  );

  it("connected squares same orientation", () => {
    expect(mergeConnectedPaths([1, 2, 3, 4], [4, 3, 5, 6])).toEqual([
      1, 2, 3, 5, 6, 4,
    ]);
    expect(mergeConnectedPaths([1, 2, 3, 4], [4, 5, 6, 1])).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
  });

  it("connected squares different orientation", () => {
    expect(mergeConnectedPaths([1, 2, 3, 4], [6, 5, 3, 4])).toEqual([1, 2, 3, 4]);
  });

  it("connected rect same orientation", () => {
    expect(mergeConnectedPaths([1, 2, 3, 4, 5, 6], [6, 5, 4, 7, 8, 9])).toEqual([
      1, 2, 3, 4, 7, 8, 9, 6,
    ]);
  });

  it("complex shape", () => {
    expect(
      mergeConnectedPaths([1, 2, 3, 4, 5, 6, 7, 8], [6, 9, 10, 11, 8, 7]),
    ).toEqual([1, 2, 3, 4, 5, 6, 9, 10, 11, 8]);
  });

  it("connected by one vertex", () => {
    expect(() => mergeConnectedPaths([1, 2, 3, 4], [5, 6, 7, 4])).toThrow(
      NodeMergingError,
    );
  });

  it.each([[[5, 6, 7, 4]], [[5, 6, 7, 4, 8]], [[5, 6, 7, 4, 8, 9]]])(
    "connection error %j",
    (p2) => {
      expect(() => mergeConnectedPaths([1, 2, 3, 4], p2)).toThrow(NodeMergingError);
    },
  );

  it("merge multiple paths", () => {
    const p1 = [1, 2, 9, 8];
    const p2 = [3, 4, 9, 2];
    const p3 = [5, 6, 9, 4];
    const p4 = [7, 8, 9, 6];
    let p = mergeConnectedPaths(p1, p2);
    expect(p).toEqual([1, 2, 3, 4, 9, 8]);
    p = mergeConnectedPaths(p, p3);
    expect(p).toEqual([1, 2, 3, 4, 5, 6, 9, 8]);
    p = mergeConnectedPaths(p, p4);
    expect(p).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("degenerated path", () => {
    // This creates a path [0, 1] which is invalid.
    const openSegments = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const closingSegment = [0, 8, 1];
    expect(() => mergeConnectedPaths(openSegments, closingSegment)).toThrow(
      DegeneratedPathError,
    );
  });
});

describe("RemoveColinearVertices", () => {
  it.each([
    [[]],
    [[new Vec3(0, 0)]],
    [[new Vec3(0, 0), new Vec3(1, 0)]],
  ])("simple cases without action %#", (v) => {
    expect(closeVectors([...removeColinearFaceVertices(v)], v)).toBe(true);
  });

  it.each([
    [
      [new Vec3(0, 0), new Vec3(1, 0), new Vec3(2, 0)],
    ],
    [
      [new Vec3(0, 0), new Vec3(1, 0), new Vec3(2, 0), new Vec3(3, 0)],
    ],
  ])("remove in between vertices %#", (v) => {
    expect(
      closeVectors([...removeColinearFaceVertices(v)], [v[0]!, v[v.length - 1]!]),
    ).toBe(true);
  });

  it.each([
    [[new Vec3(0, 0), new Vec3(0, 0), new Vec3(2, 0)]],
    [[new Vec3(0, 0), new Vec3(0, 0), new Vec3(0, 0), new Vec3(3, 0)]],
    [[new Vec3(0, 0), new Vec3(0, 0), new Vec3(0, 0), new Vec3(0, 0)]],
    [[new Vec3(1, 0), new Vec3(1, 0), new Vec3(0, 2), new Vec3(0, 2)]],
  ])("remove duplicated vertices %#", (v) => {
    expect(
      closeVectors([...removeColinearFaceVertices(v)], [v[0]!, v[v.length - 1]!]),
    ).toBe(true);
  });

  it("remove in between vertices with direction change", () => {
    const v = [
      new Vec3(0, 0),
      new Vec3(1, 0),
      new Vec3(2, 0),
      new Vec3(2, 1),
      new Vec3(2, 2),
      new Vec3(2, 3),
    ];
    expect(
      closeVectors([...removeColinearFaceVertices(v)], [v[0]!, v[2]!, v[v.length - 1]!]),
    ).toBe(true);
  });

  it("subdivided square", () => {
    const v = [
      new Vec3(-5.0, -5.0, -5.0),
      new Vec3(-5.0, 0.0, -5.0),
      new Vec3(-5.0, 5.0, -5.0),
      new Vec3(0.0, 5.0, -5.0),
      new Vec3(5.0, 5.0, -5.0),
      new Vec3(5.0, 0.0, -5.0),
      new Vec3(5.0, -5.0, -5.0),
      new Vec3(0.0, -5.0, -5.0),
    ];
    expect(
      closeVectors([...removeColinearFaceVertices(v)], [v[0]!, v[2]!, v[4]!, v[6]!]),
    ).toBe(true);
  });
});

describe("MergeFullPatch", () => {
  it.each([[[0, 8, 1]], [[1, 0, 8]], [[8, 1, 0]]])("fill pie %j", (seg) => {
    const openPie = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const res = mergeFullPatch(openPie, seg);
    expect(res).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});

it("all edges cube", () => {
  const mesh = forms.cube();
  const edges = [...allEdges(mesh.faces)];
  expect(edges.length).toBe(6 * 4);
  expect(new Set(edges.map((e) => `${e[0]},${e[1]}`)).size).toBe(24);
});

describe("GetEdgeStats", () => {
  const edges = () => getEdgeStats(forms.cube().faces);

  it("unique edge count", () => {
    expect(edges().size).toBe(12);
  });

  it("sum of edge count", () => {
    let sum = 0;
    for (const e of edges().values()) sum += e.count;
    expect(sum).toBe(24);
  });

  it("all balances are 0", () => {
    expect([...edges().values()].every((e) => e.balance === 0)).toBe(true);
  });

  it("invalid face orientation break the rules", () => {
    const faces = forms.cube().faces;
    faces[faces.length - 1] = reversed(faces[faces.length - 1]!);
    const edgeStats = getEdgeStats(faces);
    expect([...edgeStats.values()].every((e) => e.balance === 0)).toBe(false);
  });

  it("coincident faces break the rules", () => {
    const faces = forms.cube().faces;
    faces.push(faces[faces.length - 1]!);
    const edgeStats = getEdgeStats(faces);
    expect([...edgeStats.values()].every((e) => e.balance === 0)).toBe(false);
  });

  it("edge balance has no meaning for open surfaces", () => {
    const faces = [[0, 1, 2]];
    const edgeStats = getEdgeStats(faces);
    expect([...edgeStats.values()].every((e) => e.balance !== 0)).toBe(true);
  });
});

describe("SeparateMeshes", () => {
  it("separate a single cube returns a single cube", () => {
    const c1 = forms.cube();
    const result = [...separateMeshes(c1)];
    expect(result.length).toBe(1);
    const c2 = result[0]!;
    // vertex and face structure keeps stable for single meshes:
    expect(closeVectors(c1.vertices, c2.vertices)).toBe(true);
    expect(c1.faces).toEqual(c2.faces);
  });

  it("separate menger sponge", () => {
    const m1 = new MengerSponge().mesh();
    const result = [...separateMeshes(m1)];
    expect(result.length).toBe(1);
    const m2 = result[0]!;
    // vertex and face structure keeps stable for single meshes:
    expect(closeVectors(m1.vertices, m2.vertices)).toBe(true);
    expect(m1.faces).toEqual(m2.faces);
  });

  it("separate two cubes", () => {
    const cubes = forms.cube();
    cubes.translate(10, 0, 0);
    cubes.addMesh(undefined, undefined, forms.cube());
    // a non-broken edge balance is a requirement to work properly:
    expect(cubes.diagnose().isEdgeBalanceBroken).toBe(false);
    const result = [...separateMeshes(cubes)];
    expect(result.length).toBe(2);
  });

  it("separate two intersecting cubes", () => {
    const cubes = forms.cube();
    cubes.translate(0.2, 0.2, 0.2);
    cubes.addMesh(undefined, undefined, forms.cube());
    // a non-broken edge balance is a requirement to work properly:
    expect(cubes.diagnose().isEdgeBalanceBroken).toBe(false);
    expect(cubes.separateMeshes().length).toBe(2);
  });
});

describe("Normals", () => {
  const normals = () => [...forms.cube().faceNormals()];

  it("cube has six normals", () => {
    expect(normals().length).toBe(6);
  });

  it("all normals are normalized", () => {
    expect(normals().every((n) => Math.abs(n.magnitude - 1.0) < 1e-9)).toBe(true);
  });

  it("all normals are different", () => {
    const keys = new Set(normals().map((n) => `${n.x},${n.y},${n.z}`));
    expect(keys.size).toBe(6);
  });
});

it("concave mesh tessellation", () => {
  const profile = [
    [0, 0],
    [10, 0],
    [10, 10],
    [8, 10],
    [8, 2],
    [0, 2],
  ];
  const concavePrism = forms.extrude(
    profile,
    [
      [0, 0, 0],
      [0, 0, 10],
    ],
    true,
    true,
  );
  const diag = concavePrism.meshTessellation(3).diagnose();
  expect(diag.faces.every((face) => face.length === 3)).toBe(true);
  expect(diag.nVertices).toBe(12);
  expect(diag.nFaces).toBe(20);
  expect(diag.nEdges).toBe(30);
  expect(diag.isManifold).toBe(true);
});

it.each([
  [1, 1, 1, true],
  [-1, 1, 1, false],
  [1, -1, 1, false],
  [1, 1, -1, false],
  [-1, -1, 1, true],
  [-1, 1, -1, true],
  [1, -1, -1, true],
  [-1, -1, -1, false],
])("check face normals after transformation %#", (sx, sy, sz, expected) => {
  expect(faceNormalsAfterTransformation(Matrix44.scale(sx, sy, sz))).toBe(expected);
});

describe("FaceOrientationDetector", () => {
  it("cube has uniform face normals", () => {
    const fod = new FaceOrientationDetector(forms.cube());
    expect(fod.hasUniformFaceNormals).toBe(true);
    expect(fod.count).toEqual([6, 0]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(true);
  });

  it("multiple disconnected cubes", () => {
    const cubes = forms.cube();
    const cube1 = forms.cube();
    cube1.translate(10, 0, 0);
    cubes.addMesh(undefined, undefined, cube1);

    const fod = new FaceOrientationDetector(cubes);
    expect(fod.hasUniformFaceNormals).toBe(true);
    expect(fod.count).toEqual([6, 0]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(false);
  });

  it("flipped cube faces are also uniform", () => {
    const cube = forms.cube();
    cube.flipNormals();
    const fod = new FaceOrientationDetector(cube);
    expect(fod.hasUniformFaceNormals).toBe(true);
    expect(fod.count).toEqual([6, 0]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(true);
  });

  it("modified cube has not uniform face normals", () => {
    const cube = forms.cube();
    cube.faces[cube.faces.length - 1] = reversed(cube.faces[cube.faces.length - 1]!);
    const fod = new FaceOrientationDetector(cube);
    expect(fod.hasUniformFaceNormals).toBe(false);
    expect([...fod.backwardFaces][0]).toEqual(cube.faces[cube.faces.length - 1]);
    expect(fod.count).toEqual([5, 1]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(true);
  });

  it("torus with uniform face normals", () => {
    const fod = new FaceOrientationDetector(forms.torus());
    expect(fod.hasUniformFaceNormals).toBe(true);
    expect(fod.count).toEqual([128, 0]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(true);
  });

  it("find all backward oriented faces", () => {
    const torus = forms.torus();
    // reverse the first face (= reference face)
    torus.faces[0] = reversed(torus.faces[0]!);
    const fod = new FaceOrientationDetector(torus);
    expect(fod.hasUniformFaceNormals).toBe(false);
    expect(fod.count).toEqual([1, 127]);
    expect(fod.isManifold).toBe(true);
    expect(fod.allReachable).toBe(true);
  });

  it("detect reference face orientation", () => {
    // Calculation is tested for is_face_normal_pointing_outwards() in 661!
    const fod = new FaceOrientationDetector(forms.cube());
    expect(fod.isReferenceFacePointingOutwards()).toBe(true);
  });

  it("regular open surface", () => {
    const cube = forms.cube();
    cube.faces.pop();
    const fod = new FaceOrientationDetector(cube);
    expect(fod.isClosedSurface).toBe(false);
  });

  it("regular cube has closed surface", () => {
    const fod = new FaceOrientationDetector(forms.cube());
    expect(fod.isClosedSurface).toBe(true);
  });

  it("multiple cubes have closed surface", () => {
    const cube = forms.cube();
    const cube2 = cube.copy();
    cube2.translate(10);
    cube.addMesh(undefined, undefined, cube2);
    const fod = new FaceOrientationDetector(cube);
    expect(fod.isClosedSurface).toBe(true);
  });

  it("cube with reversed face has closed surface", () => {
    const cube = forms.cube();
    cube.faces[0] = reversed(cube.faces[0]!);
    const fod = new FaceOrientationDetector(cube);
    expect(fod.isClosedSurface).toBe(true);
  });

  it("non manifold cube has not a closed surface", () => {
    const cube = forms.cube();
    cube.faces.push(cube.faces[0]!);
    const fod = new FaceOrientationDetector(cube);
    expect(fod.isClosedSurface).toBe(false);
  });
});

it("unify cube normals by reference face", () => {
  const cube = forms.cube();
  cube.faces[cube.faces.length - 1] = reversed(cube.faces[cube.faces.length - 1]!);
  const cube2 = cube.unifyFaceNormalsByReference();
  const fod = new FaceOrientationDetector(cube2);
  expect(fod.hasUniformFaceNormals).toBe(true);
  expect(fod.count).toEqual([6, 0]);
  expect(fod.isManifold).toBe(true);
  expect(fod.allReachable).toBe(true);
  expect(fod.isReferenceFacePointingOutwards()).toBe(true);
});

it.each([[false], [true]])(
  "force unified cube normals pointing outwards: force=%s",
  (force) => {
    const cube = forms.cube();
    cube.faces[cube.faces.length - 1] = reversed(cube.faces[cube.faces.length - 1]!);
    const cube2 = cube.unifyFaceNormalsByReference(-1, { forceOutwards: force });
    const fod = new FaceOrientationDetector(cube2);
    expect(fod.isReferenceFacePointingOutwards()).toBe(force);
  },
);

it("unify cube normals by majority", () => {
  const cube = forms.cube();
  // reverse the first face (= reference face)
  cube.faces[0] = reversed(cube.faces[0]!);
  const cube2 = cube.unifyFaceNormals();
  const fod = new FaceOrientationDetector(cube2);
  expect(fod.hasUniformFaceNormals).toBe(true);
  expect(fod.count).toEqual([6, 0]);
  expect(fod.isManifold).toBe(true);
  expect(fod.allReachable).toBe(true);
});

it("unify torus normals by majority", () => {
  const torus = forms.torus();
  let faces = torus.faces;
  // remove some faces
  const removeSet = new Set([2, 3, 17, 34, 99, 100, 101, 120]);
  faces = faces.filter((_f, i) => !removeSet.has(i));
  // reverse some face normals
  for (const i of [0, 3, 17, 34, 99, 100, 101, 119]) {
    faces[i] = reversed(faces[i]!);
  }
  torus.faces = faces;

  // unify face normals
  const unifiedTorus = torus.unifyFaceNormals();
  const fod = new FaceOrientationDetector(unifiedTorus);
  expect(fod.hasUniformFaceNormals).toBe(true);
  expect(fod.count).toEqual([120, 0]);
  expect(fod.isManifold).toBe(true);
  expect(fod.allReachable).toBe(true);
});

it("volume6", () => {
  expect(
    volume6(new Vec3(0, 0, 1), new Vec3(2, 0, 1), new Vec3(1, 1, 1)),
  ).toBeCloseTo(2.0, 6);
});

it("volume of closed surface", () => {
  const diag = forms.cube().diagnose();
  expect(diag.volume()).toBeCloseTo(1.0, 6);
});

it("volume of surface with clockwise oriented vertices", () => {
  const cube = forms.cube();
  cube.flipNormals();
  expect(cube.diagnose().volume()).toBeCloseTo(-1.0, 6);
});

it.each([
  [[100, 100, 100]],
  [[-100, -100, -100]],
])("location of mesh is not relevant for volume calculation %j", (loc) => {
  const cube = forms.cube();
  cube.translate(loc as [number, number, number]);
  expect(cube.diagnose().volume()).toBeCloseTo(1.0, 6);
});

it("volume of an open surface is null", () => {
  const cube = forms.cube();
  cube.faces.pop();
  expect(cube.diagnose().volume()).toBe(0.0);
});

it("volume of two cubes in a single mesh is invalid", () => {
  const cube = forms.cube();
  const c1 = forms.cube();
  c1.translate(2, 0, 0);
  cube.addMesh(undefined, undefined, c1);
  expect(cube.vertices.length).toBe(16);
  expect(cube.faces.length).toBe(12);

  const diag = forms.cube().diagnose();
  expect(diag.volume()).toBeCloseTo(1.0, 6); // invalid result!!!
});

it("torus volume", () => {
  const r0 = 1.0;
  const r1 = 10.0;
  const realVolume = 2.0 * Math.PI ** 2 * r0 ** 2 * r1;
  const diag = forms
    .torus(64, 32, r1, r0)
    .diagnose();
  // less than 2% difference expected:
  expect(diag.volume()).toBeGreaterThan(realVolume * 0.98);
  expect(diag.volume()).toBeLessThan(realVolume);
});

it("surface area of a cube", () => {
  const diag = forms.cube().diagnose();
  expect(diag.surfaceArea()).toBeCloseTo(6.0, 6);
});

it("surface area of a torus", () => {
  const r0 = 1.0;
  const r1 = 10.0;
  const realArea = 4.0 * Math.PI ** 2 * r0 * r1;
  const diag = forms
    .torus(64, 32, r1, r0)
    .diagnose();
  // less than 2% difference expected:
  expect(diag.surfaceArea()).toBeGreaterThan(realArea * 0.98);
  expect(diag.surfaceArea()).toBeLessThan(realArea);
});

it("centroid of a cube", () => {
  const diag = forms.cube(false).diagnose();
  expect(diag.centroid().isclose([0.5, 0.5, 0.5])).toBe(true);
});
