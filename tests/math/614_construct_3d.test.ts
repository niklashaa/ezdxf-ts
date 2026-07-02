// Ported from ezdxf/tests/test_06_math/test_614_construct_3d.py
//
// PORT: upstream imports `ezdxf.render.forms.square` and `.circle`. Both are
// trivial generators inlined below (square = 4 corner Vec3; circle = N vertices
// on the unit circle) so no render.forms dependency is needed.
import { describe, it, expect } from "vitest";
import {
  Vec3,
  Vec2,
  NULLVEC,
  X_AXIS,
  Y_AXIS,
  Z_AXIS,
  type UVec,
} from "../../src/math/vector";
import { Matrix44 } from "../../src/math/matrix44";
import { intersectionRayRay3d } from "../../src/math/construct";
import {
  isPlanarFace,
  subdivideFace,
  intersectionLineLine3d,
  normalVector3p,
  safeNormalVector,
  subdivideNgons,
  distancePointLine3d,
  bestFitNormal,
  BarycentricCoordinates,
  linearVertexSpacing,
  isVertexOrderCcw3d,
} from "../../src/math/construct3d";
import { expectApprox } from "../helpers";

// ezdxf.render.forms.square(size, center=False)
function square(size = 1.0): Vec3[] {
  return [
    new Vec3(0, 0),
    new Vec3(size, 0),
    new Vec3(size, size),
    new Vec3(0, size),
  ];
}

// ezdxf.render.forms.circle(count, radius=1, elevation=0)
function circle(count: number, radius = 1, elevation = 0): Vec3[] {
  const delta = (2 * Math.PI) / count;
  const result: Vec3[] = [];
  let alpha = 0.0;
  for (let i = 0; i < count; i++) {
    result.push(new Vec3(Math.cos(alpha) * radius, Math.sin(alpha) * radius, elevation));
    alpha += delta;
  }
  return result;
}

// compares a yielded face (list of vector-likes) to a list of expected tuples
function faceEqual(face: readonly (Vec3 | Vec2)[], expected: readonly UVec[]): boolean {
  if (face.length !== expected.length) return false;
  return face.every((v, i) => new Vec3(v).isEqual(expected[i]!));
}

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
const REGULAR_FACE_WRONG_ORDER = Vec3.list([
  [0, 0, 0],
  [1, 1, 1],
  [1, 0, 1],
  [0, 1, 0],
]);
const ONLY_COLINEAR_EDGES = Vec3.list([
  [0, 0, 0],
  [1, 0, 0],
  [2, 0, 0],
  [3, 0, 0],
]);

describe("is_planar_face", () => {
  it("face count", () => {
    expect(isPlanarFace(REGULAR_FACE.slice(0, 3))).toBe(true);
    expect(isPlanarFace(REGULAR_FACE.slice(0, 2))).toBe(false);
  });

  it("regular face", () => {
    expect(isPlanarFace(REGULAR_FACE)).toBe(true);
  });

  it("irregular face", () => {
    expect(isPlanarFace(IRREGULAR_FACE)).toBe(false);
  });

  it("only colinear edges", () => {
    expect(isPlanarFace(ONLY_COLINEAR_EDGES)).toBe(false);
  });

  it("regular face with colinear edge", () => {
    expect(isPlanarFace(REGULAR_FACE)).toBe(true);
  });

  it("does not detect wrong order", () => {
    expect(isPlanarFace(REGULAR_FACE_WRONG_ORDER)).toBe(true);
  });
});

describe("subdivide_face", () => {
  it("subdivide square in quads", () => {
    const b = square(2);
    const result = [...subdivideFace(b, true)];
    expect(result.length).toBe(4);
    expect(faceEqual(result[0]!, [[0, 0], [1, 0], [1, 1], [0, 1]])).toBe(true);
  });

  it("subdivide square in triangles", () => {
    const b = square(2);
    const result = [...subdivideFace(b, false)];
    expect(result.length).toBe(8);
    expect(faceEqual(result[0]!, [[0, 1], [0, 0], [1, 1]])).toBe(true);
    expect(faceEqual(result[1]!, [[0, 0], [1, 0], [1, 1]])).toBe(true);
  });

  it("subdivide triangle", () => {
    const t = Vec3.list([
      [0, 0],
      [2, 0],
      [1, 2],
    ]);
    expect([...subdivideFace(t, true)].length).toBe(3);
    expect([...subdivideFace(t, false)].length).toBe(6);
  });

  it("subdivide ngons", () => {
    const hexagon = circle(6);
    const result = [...subdivideNgons([hexagon])];
    expect(result.length).toBe(6);
  });

  it("subdivide vec2 square in quads", () => {
    const b = Vec2.list(square(2));
    const result = [...subdivideFace(b, true)];
    expect(result.length).toBe(4);
    expect(faceEqual(result[0]!, [[0, 0], [1, 0], [1, 1], [0, 1]])).toBe(true);
  });
});

describe("IntersectionRayRay3d", () => {
  const ray1 = (): Vec3[] => [new Vec3(0, 0, 0), new Vec3(1, 0, 0)];
  const ray2 = (): Vec3[] => [new Vec3(0, 0, 0), new Vec3(0, 0, 1)];

  it("parallel rays return empty tuple", () => {
    const result = intersectionRayRay3d(ray1(), ray1());
    expect(result.length).toBe(0);
  });

  it("intersecting rays return one tuple", () => {
    const result = intersectionRayRay3d(ray1(), ray2());
    expect(result.length).toBe(1);
    expect(result[0]!.isEqual([0, 0, 0])).toBe(true);
  });

  it("not intersecting and not parallel rays return two tuple", () => {
    const line3: Vec3[] = [new Vec3(0, 0, 1), new Vec3(0, 1, 1)];
    const result = intersectionRayRay3d(ray1(), line3);
    expect(result.length).toBe(2);
    // returns points of closest approach on each ray
    expect(result.some((v) => v.isEqual([0, 0, 1]))).toBe(true);
    expect(result.some((v) => v.isEqual([0, 0, 0]))).toBe(true);
  });

  it("intersecting rays", () => {
    const r1: Vec3[] = [new Vec3(1, 0, 0), new Vec3(1, 1, 0)];
    const r2: Vec3[] = [new Vec3(0, 0.5, 0), new Vec3(1, 0.5, 0)];
    const result = intersectionRayRay3d(r1, r2);
    expect(result.length).toBe(1);
  });

  it("random intersecting rays", () => {
    for (let i = 0; i < 5; i++) {
      const ip = Vec3.random(5);
      const r1: Vec3[] = [ip, ip.add(Vec3.random())];
      const r2: Vec3[] = [ip, ip.sub(Vec3.random())];
      const result = intersectionRayRay3d(r1, r2);
      expect(result.length).toBe(1);
      expect(result[0]!.isclose(ip)).toBe(true);
    }
  });
});

describe("IntersectingLines3d", () => {
  const line1 = (): Vec3[] => [new Vec3(0, 0, 0), new Vec3(2, 0, 0)];
  const line2 = (): Vec3[] => [new Vec3(1, -1, 0), new Vec3(1, 1, 0)];
  const line3 = (): Vec3[] => [new Vec3(3, -1, 0), new Vec3(3, 1, 0)];
  const line4 = (): Vec3[] => [new Vec3(2, -1, 0), new Vec3(2, 1, 0)];

  it("real intersecting lines", () => {
    expect(intersectionLineLine3d(line1(), line2(), false)!.isclose([1, 0, 0])).toBe(true);
  });

  it("virtual intersecting lines", () => {
    expect(intersectionLineLine3d(line1(), line3(), true)!.isclose([3, 0, 0])).toBe(true);
  });

  it("not intersecting lines", () => {
    expect(intersectionLineLine3d(line1(), line3(), false)).toBeNull();
  });

  it("touching lines do intersect", () => {
    expect(intersectionLineLine3d(line1(), line4(), false)!.isclose([2, 0, 0])).toBe(true);
  });

  it.each([
    [4, 0],
    [0, 4],
    [4, 4],
  ])("coincident lines do not intersect (%p, %p)", (px, py) => {
    const line: Vec3[] = [new Vec3(), new Vec3(px, py)];
    expect(intersectionLineLine3d(line, line, false)).toBeNull();
  });
});

const RH_ORTHO: [Vec3, Vec3, Vec3, Vec3][] = [
  [NULLVEC, X_AXIS, Y_AXIS, Z_AXIS],
  [NULLVEC, Y_AXIS, X_AXIS, Z_AXIS.negate()],
  [NULLVEC, Z_AXIS, X_AXIS, Y_AXIS],
  [NULLVEC, X_AXIS, Z_AXIS, Y_AXIS.negate()],
  [NULLVEC, Y_AXIS, Z_AXIS, X_AXIS],
  [NULLVEC, Z_AXIS, Y_AXIS, X_AXIS.negate()],
];

describe("normal_vector_3p", () => {
  it.each(RH_ORTHO)("normal vector for 3 points", (a, b, c, r) => {
    expect(normalVector3p(a, b, c).isEqual(r)).toBe(true);
  });
});

describe("safe_normal_vector", () => {
  it("regular", () => {
    const vertices = Vec3.list([
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ]);
    expect(safeNormalVector(vertices).isclose([0, 0, 1])).toBe(true);
  });

  it("for coincident vertices", () => {
    const vertices = Vec3.list([
      [0, 0, 0],
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ]);
    expect(safeNormalVector(vertices).isclose([0, 0, 1])).toBe(true);
  });

  it("for colinear vertices", () => {
    const vertices = Vec3.list([
      [0, 0, 0],
      [0.5, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ]);
    expect(safeNormalVector(vertices).isclose([0, 0, 1])).toBe(true);
  });

  it("raises exception for undefined normal vector", () => {
    const vertices = Vec3.list([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
    ]);
    expect(() => safeNormalVector(vertices)).toThrow();
  });
});

describe("distance_point_line_3d", () => {
  it.each<[UVec[], number]>([
    [[[10, 3], [0, 0], [1, 0]], 3], // left of line
    [[[-10, 0], [0, 0], [1, 0]], 0], // on line
    [[[2, -4], [0, 0], [1, 0]], 4], // right of line
    [[[5, 0], [0, 5], [0, 2]], 5],
    [[[1, 0, 1], [1, 1, 1], [0, 0, 0]], 0.8164965809277259],
  ])("distance point line 3d", (points, expected) => {
    const [p, a, b] = [...Vec3.generate(points)];
    expectApprox(distancePointLine3d(p!, a!, b!), expected);
  });

  it.each([1e-99, 1e-9, 0, 1e9, 1e99])(
    "no line (start close to end) x=%p",
    (x) => {
      const s = new Vec3(1, 0, x);
      const e = new Vec3(1, 0, x);
      expect(() => distancePointLine3d(new Vec3(1, 0, 0), s, e)).toThrow();
    },
  );
});

describe("best_fit_normal", () => {
  it.each(RH_ORTHO)("returns right handed normals", (a, b, c, r) => {
    expect(bestFitNormal([a, b, c]).isEqual(r)).toBe(true);
  });

  const vertices = Vec3.list([
    [0, 0],
    [3, 0],
    [3, 4],
    [4, 8],
    [1, 5],
    [0, 2],
  ]);
  const matrix = Matrix44.chain(
    Matrix44.xRotate(0.75),
    Matrix44.translate(2, 3, 4),
  );

  it("transformed counter clockwise vertices ccw", () => {
    const v = [...matrix.transformVertices(vertices)];
    const normal = matrix.transformDirection(Z_AXIS);
    expect(bestFitNormal(v).isclose(normal)).toBe(true);
  });

  it("transformed clockwise vertices", () => {
    const v = [...matrix.transformVertices([...vertices].reverse())];
    const normal = matrix.transformDirection(Z_AXIS.negate());
    expect(bestFitNormal(v).isclose(normal)).toBe(true);
  });
});

describe("BarycentricCoordinates", () => {
  const bc = () => new BarycentricCoordinates([0, 0, 0], [5, 0, 0], [5, 4, 0]);

  it("basic coords", () => {
    const b = bc();
    expect(b.fromCartesian(b.a).isEqual([1, 0, 0])).toBe(true);
    expect(b.fromCartesian(b.b).isEqual([0, 1, 0])).toBe(true);
    expect(b.fromCartesian(b.c).isEqual([0, 0, 1])).toBe(true);
  });

  it("center of mass property", () => {
    const b = bc();
    const p = b.a.add(b.b).add(b.c).div(3);
    const coords = b.fromCartesian(p);
    expect(coords.isclose([1 / 3.0, 1 / 3.0, 1 / 3.0])).toBe(true);
  });

  it.each<[UVec]>([[[0, 4, 0]], [[0, -1, 0]], [[7, 0, 0]]])(
    "point outside triangle",
    (p) => {
      const b = bc();
      const pv = new Vec3(p);
      const coords = b.fromCartesian(pv);
      expect(coords.xyz.some((b0) => b0 < 0)).toBe(true);
      expectApprox(coords.x + coords.y + coords.z, 1.0);
      expect(pv.isclose(b.toCartesian(coords))).toBe(true);
    },
  );

  it.each<[UVec]>([[[4, 1, 0]], [[4, 1, 1]], [[4, 1, -1]]])(
    "point inside triangle (normal projection)",
    (p) => {
      const b = bc();
      const coords = b.fromCartesian(p);
      expect(coords.xyz.every((b0) => 0 <= b0 && b0 <= 1)).toBe(true);
      expectApprox(coords.x + coords.y + coords.z, 1.0);
    },
  );
});

describe("linear_vertex_spacing", () => {
  it.each([-1, 0, 1, 2, 3])("returns always two or more vertices (count=%p)", (count) => {
    expect(linearVertexSpacing(new Vec3(), new Vec3(1, 0), count).length).toBeGreaterThanOrEqual(2);
  });

  it("works if start is equal to end", () => {
    expect(linearVertexSpacing(new Vec3(), new Vec3(), 5).length).toBe(5);
  });

  it.each([2, 3, 4, 5])("correct spacing in Q1 (count=%p)", (count) => {
    const x = count - 1;
    const vertices = linearVertexSpacing(new Vec3(), new Vec3(x, x, x), count);
    expect(vertices.length).toBe(count);
    for (let i = 0; i < count; i++) {
      expect(vertices[i]!.isclose([i, i, i])).toBe(true);
    }
  });

  it.each([2, 3, 4, 5])("correct spacing in Q3 (count=%p)", (count) => {
    const x = count - 1;
    const vertices = linearVertexSpacing(new Vec3(), new Vec3(-x, -x, -x), count);
    expect(vertices.length).toBe(count);
    for (let i = 0; i < count; i++) {
      expect(vertices[i]!.isclose([-i, -i, -i])).toBe(true);
    }
  });
});

const I_BEAM = Vec3.list([
  [0, 0],
  [3, 0],
  [3, 1],
  [2, 1],
  [2, 2],
  [3, 2],
  [3, 3],
  [0, 3],
  [0, 2],
  [1, 2],
  [1, 1],
  [0, 1],
]);

describe("is_vertex_order_ccw_3d", () => {
  it("xy plane", () => {
    expect(isVertexOrderCcw3d(I_BEAM, new Vec3(0, 0, 1))).toBe(true);
  });

  it("xy plane inv", () => {
    expect(isVertexOrderCcw3d(I_BEAM, new Vec3(0, 0, -1))).toBe(false);
  });

  it("yz plane up", () => {
    const m = Matrix44.xRotate(Math.PI / 2);
    const vertices = [...m.transformVertices(I_BEAM)];
    expect(isVertexOrderCcw3d(vertices, new Vec3(0, 1, 0))).toBe(true);
  });

  it("yz plane inv", () => {
    const m = Matrix44.xRotate(Math.PI / 2);
    const vertices = [...m.transformVertices(I_BEAM)];
    expect(isVertexOrderCcw3d(vertices, new Vec3(0, -1, 0))).toBe(false);
  });

  it("xz plane up", () => {
    const m = Matrix44.yRotate(Math.PI / 2);
    const vertices = [...m.transformVertices(I_BEAM)];
    expect(isVertexOrderCcw3d(vertices, new Vec3(1, 0, 0))).toBe(true);
  });

  it("xz plane inv", () => {
    const m = Matrix44.yRotate(Math.PI / 2);
    const vertices = [...m.transformVertices(I_BEAM)];
    expect(isVertexOrderCcw3d(vertices, new Vec3(-1, 0, 0))).toBe(false);
  });

  it("square xy plane", () => {
    const sq = Vec3.list([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect(isVertexOrderCcw3d(sq, new Vec3(0, 0, 1))).toBe(true);
    expect(isVertexOrderCcw3d(sq, new Vec3(0, 0, -1))).toBe(false);
  });
});
