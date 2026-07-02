// Ported from ezdxf/tests/test_07_render/test_702_render_forms.py
import { describe, it, expect } from "vitest";
import { Vec3, Vec2, UCS, BoundingBox, closeVectors } from "../../src/math/index.js";
import * as forms from "../../src/render/forms.js";
import { expectApprox } from "../helpers.js";

function inVertices(v: readonly number[], vertices: readonly Vec3[]): boolean {
  const vv = new Vec3(v);
  return vertices.some((v2) => vv.isclose(v2));
}

it("circle open", () => {
  const c = [...forms.circle(8)];
  expect(c.length).toBe(8);
});

it("circle closed", () => {
  const c = [...forms.circle(8, 1, 0, true)];
  expect(c.length).toBe(9);
});

it("close polygon", () => {
  const p = forms.closePolygon(
    Vec3.generate([
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ]),
  );
  expect(p.length).toBe(5);
  expect(p[4]!.isclose([1, 0])).toBe(true);
});

it("close polygon without doublets", () => {
  const p = forms.closePolygon(
    Vec3.generate([
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [1, 0],
    ]),
  );
  expect(p.length).toBe(5);
});

it("close circle", () => {
  expect([...forms.circle(8, 1, 0, true)].length).toBe(9);
  expect(forms.closePolygon(forms.circle(8, 1, 0, true)).length).toBe(9);
  expect(forms.closePolygon(forms.circle(8, 1, 0, false)).length).toBe(9);
});

it("square", () => {
  const sq = forms.square(2);
  expect(sq.length).toBe(4);
  expect(
    closeVectors(sq, [
      [0, 0],
      [2, 0],
      [2, 2],
      [0, 2],
    ]),
  ).toBe(true);
});

it("box", () => {
  const b = forms.box(3, 2);
  expect(b.length).toBe(4);
  expect(
    closeVectors(b, [
      [0, 0],
      [3, 0],
      [3, 2],
      [0, 2],
    ]),
  ).toBe(true);
});

it("open arrow", () => {
  const a = forms.openArrow(3, 60);
  expect(a.length).toBe(3);
  expect(
    closeVectors(a, [
      [-3, 1.5],
      [0, 0],
      [-3, -1.5],
    ]),
  ).toBe(true);
});

it("closed arrow", () => {
  const a = forms.arrow2(3, 60, 45);
  expect(a.length).toBe(4);
  expect(
    closeVectors(a, [
      [-3, 1.5],
      [0, 0],
      [-3, -1.5],
      [-1.5, 0],
    ]),
  ).toBe(true);
});

it("cube", () => {
  let c = forms.cube(true);
  expect(c.vertices.length).toBe(8);
  expect(c.faces.length).toBe(6);

  c = forms.cube(false);
  expect(c.vertices.length).toBe(8);
  expect(c.faces.length).toBe(6);
});

describe("Extrude", () => {
  const profile = () => [
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ];

  it("extrude without caps", () => {
    const path = [
      [0, 0, 0],
      [0, 0, 1],
    ];
    const diag = forms.extrude(profile(), path, true, false).diagnose();
    expect(diag.nVertices).toBe(8);
    expect(diag.nFaces).toBe(4);
    expect(diag.isManifold).toBe(true);
  });

  it("extrude open profiles with caps", () => {
    const path = [
      [0, 0, 0],
      [0, 0, 1],
    ];
    const diag = forms.extrude(profile(), path, false, true).diagnose();
    expect(diag.nVertices).toBe(8);
    expect(diag.nFaces).toBe(5); // hull should have top- and bottom faces
    expect(diag.isManifold).toBe(true);
  });

  it("extrude with caps", () => {
    const path = [
      [0, 0, 0],
      [0, 0, 1],
    ];
    const diag = forms.extrude(profile(), path, true, true).diagnose();
    expect(diag.faces[0]!.length).toBe(4); // bottom face should have 4 vertices
    expect(diag.nVertices).toBe(8);
    expect(diag.nFaces).toBe(6);
    expect(diag.isManifold).toBe(true);
    expect(diag.faces[diag.faces.length - 1]!.length).toBe(4); // top face 4 vertices
  });
});

it("from profiles linear", () => {
  const bottom = Vec3.list([
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ]);
  const top = Vec3.list([
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ]);
  let mesh = forms.fromProfilesLinear([bottom, top], { close: true, caps: true });
  expect(mesh.vertices.length).toBe(8);
  expect(mesh.faces.length).toBe(6);

  mesh = forms.fromProfilesLinear([bottom, top], { close: true, caps: false });
  expect(mesh.vertices.length).toBe(8);
  expect(mesh.faces.length).toBe(4);
});

it("cylinder", () => {
  let mesh = forms.cylinder(12);
  expect(mesh.faces.length).toBe(14); // 1x bottom, 1x top, 12x side
  expect(mesh.vertices.length).toBe(24); // 12x bottom, 12x top

  mesh = forms.cylinder(12, 3, 2, [1, 0, 3], { caps: false });
  expect(mesh.faces.length).toBe(12);
  expect(mesh.vertices.length).toBe(24);
  expect(inVertices([3, 0, 3], mesh.vertices)).toBe(true);
  expect(inVertices([-1, 0, 3], mesh.vertices)).toBe(true);
});

it("spline interpolation", () => {
  const vertices = [
    [0.0, 0.0],
    [1.0, 2.0],
    [3.0, 1.0],
    [5.0, 3.0],
  ];
  const result = forms.splineInterpolation(vertices, 3, "uniform", 4);
  expect(result.length).toBe(13); // (len-1) * subdivide + 1
  expect(new Vec3(0, 0, 0).isclose(result[0]!)).toBe(true); // expected start point
  expect(new Vec3(5, 3, 0).isclose(result[result.length - 1]!)).toBe(true); // end point
  expect(new Vec3(1, 2, 0).isclose(result[4]!)).toBe(true); // 2. fit point
  expect(new Vec3(3, 1, 0).isclose(result[8]!)).toBe(true); // 3. fit point
});

it("spline interpolated profiles", () => {
  const p1 = forms.circle(12, 2, 0, true);
  const p2 = forms.circle(12, 3, 2, true);
  const p3 = forms.circle(12, 1, 4, true);
  const p4 = forms.circle(12, 2, 6, true);
  const profiles = [
    ...forms.splineInterpolatedProfiles(
      [p1, p2, p3, p4].map((p) => Vec3.list(p)),
      4,
    ),
  ];
  expect(profiles.length).toBe(13); // 3*4 + 1
});

it("from profiles splines", () => {
  const p1 = [...forms.circle(12, 2, 0, true)];
  const p2 = [...forms.circle(12, 3, 2, true)];
  const p3 = [...forms.circle(12, 1, 4, true)];
  const p4 = [...forms.circle(12, 2, 6, true)];
  const mesh = forms.fromProfilesSpline([p1, p2, p3, p4], 4, { caps: true });
  expect(mesh.vertices.length).toBe(156); // 12 (circle) * 13 (profiles)
  expect(mesh.faces.length).toBe(146); // 12 (circle) * 12 + 2
});

it("cone", () => {
  const mesh = forms.cone(12, 2, [0, 0, 3]);
  expect(mesh.vertices.length).toBe(13);
  expect(mesh.faces.length).toBe(13);
});

it("rotation form", () => {
  const profile = [
    [0, 0.1],
    [1, 1],
    [3, 1.5],
    [5, 3],
  ]; // in xy-plane
  const mesh = forms.rotationForm(16, profile, 2 * Math.PI, [1, 0, 0]); // axis = x-axis
  expect(mesh.vertices.length).toBe(16 * 4);
  expect(mesh.faces.length).toBe(16 * 3);
});

it("translate", () => {
  const p = [
    [1, 2, 3],
    [4, 5, 6],
  ];
  const r = [...forms.translate(p, [3, 2, 1])];
  expect(r[0]!.isclose([4, 4, 4])).toBe(true);
  expect(r[1]!.isclose([7, 7, 7])).toBe(true);
});

it("scale", () => {
  const p = [
    [1, 2, 3],
    [4, 5, 6],
  ];
  const r = [...forms.scale(p, [3, 2, 1])];
  expect(r[0]!.isclose([3, 4, 3])).toBe(true);
  expect(r[1]!.isclose([12, 10, 6])).toBe(true);
});

it("rotate", () => {
  const p = [
    [1, 0, 3],
    [0, 1, 6],
  ];
  const r = [...forms.rotate(p, 90, true)];
  expect(r[0]!.isclose([0, 1, 3])).toBe(true);
  expect(r[1]!.isclose([-1, 0, 6])).toBe(true);
});

it("square by radius", () => {
  const corners = [...forms.ngon(4, { radius: 1 })];
  expect(corners.length).toBe(4);
  expect(corners[0]!.isclose([1, 0, 0])).toBe(true);
  expect(corners[1]!.isclose([0, 1, 0])).toBe(true);
  expect(corners[2]!.isclose([-1, 0, 0])).toBe(true);
  expect(corners[3]!.isclose([0, -1, 0])).toBe(true);
});

it("heptagon by edge length", () => {
  const corners = [...forms.ngon(7, { length: 10 })];
  expect(corners.length).toBe(7);
  expect(corners[0]!.isclose([11.523824354812433, 0, 0])).toBe(true);
  expect(corners[1]!.isclose([7.184986963636852, 9.009688679024192, 0])).toBe(true);
  expect(corners[2]!.isclose([-2.564292158181384, 11.234898018587335, 0])).toBe(true);
  expect(corners[3]!.isclose([-10.382606982861683, 5, 0])).toBe(true);
  expect(corners[4]!.isclose([-10.382606982861683, -5, 0])).toBe(true);
  expect(corners[5]!.isclose([-2.564292158181387, -11.234898018587335, 0])).toBe(true);
  expect(corners[6]!.isclose([7.18498696363685, -9.009688679024192, 0])).toBe(true);
});

describe("Torus", () => {
  it("closed torus ngon faces", () => {
    const t = forms.torus(16, 8);
    const diag = t.diagnose();
    expect(diag.nVertices).toBe(16 * 8);
    expect(diag.nFaces).toBe(16 * 8);
    expect(diag.isManifold).toBe(true);
  });

  it("open torus ngon faces", () => {
    const t = forms.torus(16, 8, 1.0, 0.1, 0.0, Math.PI);
    const diag = t.diagnose();
    expect(diag.nVertices).toBe(17 * 8);
    expect(diag.nFaces).toBe(16 * 8 + 2);
    expect(diag.isManifold).toBe(true);
  });

  it.each([[2], [1], [-2]])(
    "major radius is bigger than minor radius: r=%d",
    (r) => {
      expect(() => forms.torus(16, 8, 1, r)).toThrow(Error);
    },
  );

  it("major radius is bigger than zero", () => {
    expect(() => forms.torus(16, 8, 0)).toThrow(Error);
  });

  it("minor radius is bigger than zero", () => {
    expect(() => forms.torus(16, 8, 1.0, 0)).toThrow(Error);
  });
});

it("intersection profiles", () => {
  const p0 = Vec3.list([
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 0],
  ]);
  const p1 = Vec3.list([
    [0, 0, 1],
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 1],
  ]);
  const p2 = Vec3.list([
    [0, 0, 1],
    [0, 0, 2],
    [0, 1, 2],
    [0, 1, 1],
  ]);
  const p3 = Vec3.list([
    [-1, 0, 1],
    [-1, 0, 2],
    [-1, 1, 2],
    [-1, 1, 1],
  ]);
  const profiles = forms._intersection_profiles([p0, p2], [p1, p3]);
  expect(closeVectors(profiles[0]!, p0)).toBe(true);
  expect(
    closeVectors(profiles[1]!, [
      [0, 0, 1],
      [1, 0, 2],
      [1, 1, 2],
      [0, 1, 1],
    ]),
  ).toBe(true);
  expect(closeVectors(profiles[2]!, p3)).toBe(true);
});

describe("ReferenceFrame", () => {
  it("ref z in x axis", () => {
    const ucs = forms.referenceFrameZ(new Vec3(1, 0, 0));
    expect(ucs.uy.isclose([0, 1, 0])).toBe(true);
    expect(ucs.uz.isclose([1, 0, 0])).toBe(true);
    expect(ucs.ux.isclose([0, 0, -1])).toBe(true);
  });

  it.each([[new Vec3(0, 0, 1)], [new Vec3(0, 0, -1)]])(
    "ref z in z axis raise exception %#",
    (n) => {
      expect(() => forms.referenceFrameZ(n)).toThrow();
    },
  );

  it("ref ext preserve x", () => {
    const frame = new UCS();
    const ucs = forms.referenceFrameExt(frame);
    expect(ucs.ux.isclose([1, 0, 0])).toBe(true);
    expect(ucs.uy.isclose([0, 1, 0])).toBe(true);
    expect(ucs.uz.isclose([0, 0, 1])).toBe(true);
  });

  it("ref ext preserve y", () => {
    // x-axis of previous reference frame is parallel to the Z_AXIS
    const frame = new UCS([0, 0, 0], [0, 0, 1], [0, 1, 0]);
    const ucs = forms.referenceFrameExt(frame);
    expect(ucs.ux.isclose([1, 0, 0])).toBe(true);
    expect(ucs.uy.isclose([0, 1, 0])).toBe(true);
    expect(ucs.uz.isclose([0, 0, 1])).toBe(true);
  });
});

describe("Extrude2", () => {
  it("divide path count", () => {
    const p = [new Vec3(), new Vec3(3, 0)];
    expect(forms._divide_path_into_steps(p, 3).length).toBe(2);
    expect(forms._divide_path_into_steps(p, 2).length).toBe(3);
    expect(forms._divide_path_into_steps(p, 1).length).toBe(4);
    expect(forms._divide_path_into_steps(p, 0.5).length).toBe(7);
  });

  it("divide path vertices", () => {
    let p = [new Vec3(), new Vec3(3, 0)];
    expect(
      closeVectors(
        forms._divide_path_into_steps(p, 1.0),
        Vec3.list([
          [0, 0],
          [1, 0],
          [2, 0],
          [3, 0],
        ]),
      ),
    ).toBe(true);

    p = [new Vec3(), new Vec3(1, 0), new Vec3(2, 0), new Vec3(3, 0)];
    expect(
      closeVectors(
        forms._divide_path_into_steps(p, 1.0),
        Vec3.list([
          [0, 0],
          [1, 0],
          [2, 0],
          [3, 0],
        ]),
      ),
    ).toBe(true);
  });

  it("divide path into equally spaced segments", () => {
    const p = [new Vec3(), new Vec3(1.5, 0), new Vec3(3, 0)];
    expect(
      closeVectors(
        forms._divide_path_into_steps(p, 1.0),
        Vec3.list([
          [0, 0],
          [0.75, 0],
          [1.5, 0],
          [2.25, 0],
          [3, 0],
        ]),
      ),
    ).toBe(true);
  });

  it("divide path has to include all source vertices", () => {
    const p = [
      new Vec3(),
      new Vec3(1, 0),
      new Vec3(1.5, 0),
      new Vec3(2, 0),
      new Vec3(3, 0),
    ];
    expect(
      closeVectors(
        forms._divide_path_into_steps(p, 1.0),
        Vec3.list([
          [0, 0],
          [1, 0],
          [1.5, 0],
          [2, 0],
          [3, 0],
        ]),
      ),
    ).toBe(true);
  });

  it("partial path factors", () => {
    const p = forms._partial_path_factors(
      Vec3.list([
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
        [4, 0],
      ]),
    );
    p.forEach((v, i) => expectApprox(v, [0, 0.25, 0.5, 0.75, 1.0][i]!));
  });

  it("extrude square without intermediate profiles", () => {
    const profile = forms.square(1, true);
    const path = [
      [0, 0],
      [10, 0],
    ];
    const mesh = forms.extrudeTwistScale(profile, path, { close: true, stepSize: 0.0 });
    expect(mesh.vertices.length).toBe(8);
  });

  it("extrude square with intermediate profiles", () => {
    const profile = forms.square(1, true);
    const path = [
      [0, 0],
      [0, 0, 10],
    ];
    const mesh = forms.extrudeTwistScale(profile, path, { close: true, stepSize: 1.0 });
    expect(mesh.vertices.length).toBe(11 * 4);
    expect(mesh.faces.length).toBe(10 * 4);
  });

  it("extrude with twist", () => {
    const mesh = forms.extrudeTwistScale(
      forms.square(1, true),
      [
        [0, 0],
        [0, 0, 10],
      ],
      { close: true, stepSize: 1.0, twist: Math.PI / 2 },
    );
    expect(
      closeVectors(mesh.vertices.slice(-4), [
        new Vec3(0.5, 0.5, 10.0),
        new Vec3(0.5, -0.5, 10.0),
        new Vec3(-0.5, 0.5, 10.0),
        new Vec3(-0.5, -0.5, 10.0),
      ]),
    ).toBe(true);
  });

  it("extrude with scale", () => {
    const mesh = forms.extrudeTwistScale(
      forms.square(1, true),
      [
        [0, 0],
        [0, 0, 10],
      ],
      { close: true, stepSize: 1.0, scale: 2.0 },
    );
    expect(
      closeVectors(mesh.vertices.slice(-4), [
        new Vec3(1.0, -1.0, 10.0),
        new Vec3(-1.0, -1.0, 10.0),
        new Vec3(1.0, 1.0, 10.0),
        new Vec3(-1.0, 1.0, 10.0),
      ]),
    ).toBe(true);
  });
});

it.each([[true], [false]])("helix positive pitch goes up: ccw=%s", (ccw) => {
  const bbox = new BoundingBox(forms.helix(2.0, 1.0, 10, 16, ccw));
  expect(bbox.extmax.isclose([2, 2, 10])).toBe(true);
  expect(bbox.extmin.isclose([-2, -2, 0])).toBe(true);
});

it.each([[true], [false]])("helix negative pitch goes down: ccw=%s", (ccw) => {
  const bbox = new BoundingBox(forms.helix(2.0, -1.0, 10, 16, ccw));
  expect(bbox.extmax.isclose([2, 2, 0])).toBe(true);
  expect(bbox.extmin.isclose([-2, -2, -10])).toBe(true);
});

it("turtle turn left", () => {
  const vertices = [...forms.turtle("10 l 10 l 10")];
  expect(vertices.length).toBe(4);
  expect(vertices[0]!.isEqual(new Vec2(0, 0))).toBe(true);
  expect(vertices[vertices.length - 1]!.isclose([0, 10])).toBe(true);
});

it("turtle turn right", () => {
  const vertices = [...forms.turtle("10 r 10 r 10")];
  expect(vertices.length).toBe(4);
  expect(vertices[0]!.isEqual(new Vec2(0, 0))).toBe(true);
  expect(vertices[vertices.length - 1]!.isclose([0, -10])).toBe(true);
});

it("turtle move relative", () => {
  const vertices = [...forms.turtle("@10,10")];
  expect(vertices.length).toBe(2);
  expect(vertices[vertices.length - 1]!.isclose([10, 10])).toBe(true);
});

describe("Cylinder2p", () => {
  it("default arguments", () => {
    const cylinder = forms.cylinder2p(16);
    const diag = cylinder.diagnose();
    expect(diag.nFaces).toBe(16 + 2);
  });

  it("cylinder height of 0 raises value error", () => {
    expect(() =>
      forms.cylinder2p(16, 1, [0, 0, 0], [0, 0, 0]),
    ).toThrow(Error);
  });

  it.each([
    ["arbitrary", [1, 2, 3], [3, 2, 1]],
    ["+z axis", [0, 0, -3], [0, 0, 3]],
    ["-z axis", [0, 0, 3], [0, 0, -3]],
    ["+x axis", [1, 0, 0], [3, 0, 0]],
    ["-x axis", [-1, 0, 0], [-3, 0, 0]],
    ["+y axis", [0, 1, 0], [0, 3, 0]],
    ["-y axis", [0, -1, 0], [0, -3, 0]],
  ])("various directions: %s", (_id, s, e) => {
    const cylinder = forms.cylinder2p(16, 1, s, e);
    const diag = cylinder.diagnose();
    expect(diag.nFaces).toBe(16 + 2);
  });

  it("final location for negative z axis", () => {
    const cylinder = forms.cylinder2p(16, 1, [0, 0, -2], [0, 0, -4]);
    const bbox = cylinder.bbox();
    expect(bbox.extmax.isclose([1, 1, -2])).toBe(true);
    expect(bbox.extmin.isclose([-1, -1, -4])).toBe(true);
  });
});

describe("Cone2p", () => {
  it("default arguments", () => {
    const cone = forms.cone2p(16);
    const diag = cone.diagnose();
    expect(diag.nFaces).toBe(16 + 1);
  });

  it("cylinder height of 0 raises value error", () => {
    expect(() => forms.cone2p(16, 1, [0, 0, 0], [0, 0, 0])).toThrow(Error);
  });

  it.each([
    ["arbitrary", [1, 2, 3], [3, 2, 1]],
    ["+z axis", [0, 0, -3], [0, 0, 3]],
    ["-z axis", [0, 0, 3], [0, 0, -3]],
    ["+x axis", [1, 0, 0], [3, 0, 0]],
    ["-x axis", [-1, 0, 0], [-3, 0, 0]],
    ["+y axis", [0, 1, 0], [0, 3, 0]],
    ["-y axis", [0, -1, 0], [0, -3, 0]],
  ])("various directions: %s", (_id, s, e) => {
    const cone = forms.cone2p(16, 1, s, e);
    const diag = cone.diagnose();
    expect(diag.nFaces).toBe(16 + 1);
  });

  it("final location for negative z axis", () => {
    const cone = forms.cone2p(16, 1, [0, 0, -2], [0, 0, -4]);
    const bbox = cone.bbox();
    expect(bbox.extmax.isclose([1, 1, -2])).toBe(true);
    expect(bbox.extmin.isclose([-1, -1, -4])).toBe(true);
  });
});
