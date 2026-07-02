// Ported from ezdxf/tests/test_06_math/test_661_is_face_normal_pointing_outwards.py
//
// PORT: upstream builds meshes via ezdxf.render.forms (cube/torus/cone,
// unported, phase 5). The cube is a trivial 8-vertex/6-quad fixture and is
// inlined here (matching forms._cube0_vertices + forms.cube_faces). The
// torus(minor_count=11) and cone(3) cases need the full mesh generators and are
// skipped with a reason.
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector";
import { isFaceNormalPointingOutwards } from "../../src/math/construct3d";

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

  it.skip("torus with ccw vertex orientation — needs render.forms.torus, phase 5", () => {});
  it.skip("torus with clockwise vertex orientation — needs render.forms.torus, phase 5", () => {});
  it.skip("flipped cone — needs render.forms.cone, phase 5", () => {});
});
