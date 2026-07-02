// Ported from ezdxf/tests/test_06_math/test_661_is_face_normal_pointing_outwards.py
//
// PORT: upstream builds meshes via ezdxf.render.forms (cube/torus/cone). The
// cube is a trivial 8-vertex/6-quad fixture and is inlined here (matching
// forms._cube0_vertices + forms.cube_faces); the torus and cone cases use the
// ported render.forms generators.
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector";
import { isFaceNormalPointingOutwards } from "../../src/math/construct3d";
import * as forms from "../../src/render/forms.js";

const COUNT = 11;

// ezdxf.render.forms._cube0_vertices ('mass' center at origin)
const CUBE0_VERTICES = [
  new Vec3(-0.5, -0.5, -0.5),
  new Vec3(+0.5, -0.5, -0.5),
  new Vec3(+0.5, +0.5, -0.5),
  new Vec3(-0.5, +0.5, -0.5),
  new Vec3(-0.5, -0.5, +0.5),
  new Vec3(+0.5, -0.5, +0.5),
  new Vec3(+0.5, +0.5, +0.5),
  new Vec3(-0.5, +0.5, +0.5),
];

// ezdxf.render.forms.cube_faces (6 quads, ccw / outward normals)
const CUBE_FACES = [
  [0, 3, 2, 1], // bottom, normal = -Z
  [1, 2, 6, 5], // right, normal = +X
  [3, 7, 6, 2], // back, normal = +Y
  [0, 4, 7, 3], // left, normal = -X
  [0, 1, 5, 4], // front, normal = -Y
  [4, 5, 6, 7], // top, normal = +Z
];

function cubeFacesAsVertices(flip = false): Vec3[][] {
  return CUBE_FACES.map((face) => {
    const verts = face.map((i) => CUBE0_VERTICES[i]!);
    return flip ? verts.slice().reverse() : verts;
  });
}

describe("is_face_normal_pointing_outwards", () => {
  it("cube with ccw vertex orientation", () => {
    const faces = cubeFacesAsVertices(false);
    faces.forEach((face, index) => {
      expect(isFaceNormalPointingOutwards(faces, face), `index = ${index}`).toBe(true);
    });
  });

  it("cube with clockwise vertex orientation", () => {
    const faces = cubeFacesAsVertices(true);
    faces.forEach((face, index) => {
      expect(isFaceNormalPointingOutwards(faces, face), `index = ${index}`).toBe(false);
    });
  });

  it("torus with ccw vertex orientation", () => {
    const mesh = forms.torus(16, COUNT);
    const faces = [...mesh.facesAsVertices()];
    faces.forEach((face, index) => {
      expect(isFaceNormalPointingOutwards(faces, face), `index = ${index}`).toBe(true);
    });
  });

  it("torus with clockwise vertex orientation", () => {
    const mesh = forms.torus(16, COUNT);
    mesh.flipNormals();
    const faces = [...mesh.facesAsVertices()];
    faces.forEach((face, index) => {
      expect(isFaceNormalPointingOutwards(faces, face), `index = ${index}`).toBe(false);
    });
  });

  it("flipped cone", () => {
    const cone = forms.cone(3);
    cone.flipNormals();
    const faces = [...cone.facesAsVertices()];
    faces.forEach((face, index) => {
      expect(isFaceNormalPointingOutwards(faces, face), `index = ${index}`).toBe(false);
    });
  });
});
