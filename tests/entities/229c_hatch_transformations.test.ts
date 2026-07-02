// Port of upstream/tests/test_02_dxf_graphics/test_229c_hatch_transformations.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// PORT — skips:
//   * WCS-mirror tests need `ezdxf.path.make_path` / `have_close_control_vertices`
//     (not yet ported, phase 5).
//   * `render.forms.box` is not ported; the box(1, 2) corner vertices are inlined.
import { describe, it, expect } from "vitest";
import { Hatch } from "../../src/entities/index.js";
import type {
  EdgePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
} from "../../src/entities/index.js";
import { Vec2, Vec3, Matrix44, arcAngleSpanDeg } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";

function m44(): Matrix44 {
  return Matrix44.chain(Matrix44.zRotate(Math.PI / 2), Matrix44.translate(1, 2, 0));
}

// render.forms.box(1.0, 2.0), lower-left corner at (0, 0):
const BOX_1_2: Vec3[] = [
  new Vec3(0, 0),
  new Vec3(1, 0),
  new Vec3(1, 2),
  new Vec3(0, 2),
];

it("test polyline path transform interface", () => {
  const hatch = Hatch.new() as Hatch;
  const vertices = BOX_1_2;
  const path = hatch.paths.addPolylinePath(vertices.map((v) => [v.x, v.y]));

  const m = m44();
  hatch.transform(m);
  const chk = [...m.transformVertices(vertices)];
  for (let i = 0; i < path.vertices.length; i++) {
    const [x, y] = path.vertices[i]!;
    expect(chk[i]!.isclose(new Vec3(x, y))).toBe(true);
  }
});

it("test edge path transform interface", () => {
  const hatch = Hatch.new() as Hatch;
  const path = hatch.paths.addEdgePath();
  path.addLine([0, 0], [10, 0]);
  path.addArc([10, 5], 5, 270, 450, true);
  path.addEllipse([5, 10], [5, 0], 0.2, 0, 180);
  const spline0 = path.addSpline({
    controlPoints: [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ],
    degree: 3,
    periodic: 1,
  });
  // the following values do not represent a mathematically valid spline
  spline0.control_points = [
    new Vec2(1, 1),
    new Vec2(2, 2),
    new Vec2(3, 3),
    new Vec2(4, 4),
  ];
  spline0.knot_values = [1, 2, 3, 4, 5, 6];
  spline0.weights = [4, 3, 2, 1];
  spline0.start_tangent = new Vec2(10, 1);
  spline0.end_tangent = new Vec2(2, 20);

  const m = m44();
  const chk = [
    ...m.transformVertices([
      new Vec3(0, 0),
      new Vec3(10, 0),
      new Vec3(10, 5),
      new Vec3(5, 10),
      new Vec3(1, 1),
      new Vec3(2, 2),
      new Vec3(3, 3),
      new Vec3(4, 4),
    ]),
  ];

  hatch.transform(m);
  const line = path.edges[0] as LineEdge;
  expect(chk[0]!.isclose(line.start)).toBe(true);
  expect(chk[1]!.isclose(line.end)).toBe(true);
  const arc = path.edges[1] as ArcEdge;
  expect(chk[2]!.isclose(arc.center)).toBe(true);
  const ellipse = path.edges[2] as EllipseEdge;
  expect(chk[3]!.isclose(ellipse.center)).toBe(true);
  const spline = path.edges[3] as SplineEdge;
  for (let i = 0; i < spline.control_points.length; i++) {
    expect(chk[4 + i]!.isclose(spline.control_points[i]!)).toBe(true);
  }
  for (let i = 0; i < spline.fit_points.length; i++) {
    expect(chk[4 + i]!.isclose(spline.fit_points[i]!)).toBe(true);
  }
  expect(m.transformDirection([10, 1, 0]).isclose(spline.start_tangent!)).toBe(true);
  expect(m.transformDirection([2, 20, 0]).isclose(spline.end_tangent!)).toBe(true);
});

function closedEdgeHatch(kind: "arc" | "ellipse"): Hatch {
  const hatch = Hatch.new() as Hatch;
  const path = hatch.paths.addEdgePath();
  if (kind === "arc") {
    path.addArc([0, 0], 1, 0, 360, true);
  } else {
    path.addEllipse([0, 0], [5, 0], 0.2, 0, 360);
  }
  return hatch;
}

describe.each(["arc", "ellipse"] as const)(
  "test full circle ellipse edge rotation [%s]",
  (kind) => {
    it("rotation preserves full 360 span", () => {
      const hatch = closedEdgeHatch(kind);
      const edge = (hatch.paths.at(0) as EdgePath).edges[0] as ArcEdge | EllipseEdge;
      expectApprox(arcAngleSpanDeg(edge.start_angle, edge.end_angle), 360);

      hatch.transform(Matrix44.zRotate((30 * Math.PI) / 180));
      const edge2 = (hatch.paths.at(0) as EdgePath).edges[0] as ArcEdge | EllipseEdge;
      expectApprox(arcAngleSpanDeg(edge2.start_angle, edge2.end_angle), 360);
    });
  },
);

it("test full circle edge scaling", () => {
  const hatch = Hatch.new() as Hatch;
  const path = hatch.paths.addEdgePath();
  const arc = path.addArc([0, 0], 1, 0, 360, true);
  hatch.transform(Matrix44.scale(0.5, 0.5, 0.5));
  expectApprox(arc.radius, 0.5);
});

function transformedCopy(entity: Hatch, matrix: Matrix44): Hatch {
  const copy = entity.copy();
  copy.transform(matrix);
  return copy;
}

describe.each([
  { sx: -1, sy: 1, extrusion: [0, 0, -1] as const, id: "mirror-x" },
  { sx: 1, sy: -1, extrusion: [0, 0, -1] as const, id: "mirror-y" },
  { sx: -1, sy: -1, extrusion: [0, 0, 1] as const, id: "mirror-xy" },
])("test ocs mirror transformations of clockwise oriented curves [$id]", ({
  sx,
  sy,
  extrusion,
}) => {
  it.each(["arc", "ellipse"] as const)("%s", (kind) => {
    const hatch = new Hatch();
    const edgePath = hatch.paths.addEdgePath();
    if (kind === "arc") {
      edgePath.addArc([7, 0], 5, 0, 180, false);
    } else {
      edgePath.addEllipse([7, 0], [5, 0], 0.7, 0, 180, false);
    }

    const transformedHatch = transformedCopy(hatch, Matrix44.scale(sx, sy, 1));

    // This tests the current implementation of OCS transformations!
    expect((transformedHatch.dxf.extrusion as Vec3).isclose(extrusion)).toBe(true);
    expect((transformedHatch.paths.at(0) as EdgePath).edges[0]!.type).toBeDefined();
    const edge0 = (transformedHatch.paths.at(0) as EdgePath).edges[0] as
      | ArcEdge
      | EllipseEdge;
    expect(edge0.ccw).toBe(false); // ccw flag should not change
  });
});

// PORT: WCS-mirror tests need ezdxf.path.make_path / have_close_control_vertices (phase 5).
describe.skip("wcs mirror transformations (needs ezdxf.path, phase 5)", () => {
  it("test wcs mirror transformations of clockwise oriented curves", () => {});
  it("test wcs mirror transformations for all edge types", () => {});
});
