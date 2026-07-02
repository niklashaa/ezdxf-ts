// Port of upstream/tests/test_07_render/test_708a_path.py
// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Path } from "../../src/path/path.js";
import { Command } from "../../src/path/commands.js";
import * as converter from "../../src/path/converter.js";
import * as tools from "../../src/path/tools.js";
import { makePath } from "../../src/path/converter.js";
import {
  Vec3,
  Vec2,
  Matrix44,
  Bezier4P,
  Bezier3P,
  BSpline,
  ConstructionEllipse,
  closeVectors,
  hasClockwiseOrientation,
  OCS,
} from "../../src/math/index.js";
import * as factory from "../../src/entities/factory.js";
import { DXFEntity } from "../../src/entities/dxfentity.js";
import { LWPolyline } from "../../src/entities/lwpolyline.js";
import { Polyline } from "../../src/entities/polyline.js";
import { Hatch } from "../../src/entities/hatch.js";
import { PolylinePath, EdgePath } from "../../src/entities/boundaryPaths.js";
// PORT: make_path dispatches on some entities only via type casts, so those
// entity modules must be imported explicitly here to register them (and their
// dxftypes) with the factory.
import "../../src/entities/ellipse.js";
import "../../src/entities/arc.js";
import "../../src/entities/circle.js";
import "../../src/entities/solid.js";
import "../../src/entities/spline.js";
import "../../src/entities/line.js";
import "../../src/path/converter.js";

it("test init", () => {
  const path = new Path();
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.length).toBe(0);
  expect(path.end.isclose([0, 0])).toBe(true);
});

it("test if path is empty", () => {
  const path = new Path();
  expect(path.length).toBe(0);
});

it("test if path is not empty", () => {
  const path = new Path([1, 0]);
  path.lineTo([2, 0]);
  expect(path.length > 0).toBe(true);
});

it("test init start", () => {
  const path = new Path([1, 2]);
  expect(path.start.isclose([1, 2])).toBe(true);
});

it("test if path with only a start point is still empty", () => {
  // Path() can not represent a point with any command
  const path = new Path([1, 1]);
  expect(path.length).toBe(0);
});

it("test line_to", () => {
  const path = new Path();
  path.lineTo([1, 2, 3]);
  expect((path.at(0) as { end: Vec3 }).end.isclose([1, 2, 3])).toBe(true);
  expect(path.end.isclose([1, 2, 3])).toBe(true);
});

it("test path requires a command to represent a point", () => {
  const path = new Path([1, 1]);
  path.lineTo([1, 1]);
  expect(path.length > 0).toBe(true);
});

it("test curve3_to", () => {
  const path = new Path();
  path.curve3To([10, 0], [5, 5]);
  const cmd = path.at(0) as { end: Vec3; ctrl: Vec3 };
  expect(cmd.end.isclose([10, 0])).toBe(true);
  expect(cmd.ctrl.isclose([5, 5])).toBe(true);
  expect(path.end.isclose([10, 0])).toBe(true);
});

it("test curve4_to", () => {
  const path = new Path();
  path.curve4To([1, 2, 3], [0, 1, 0], [0, 2, 0]);
  const cmd = path.at(0) as { end: Vec3; ctrl1: Vec3; ctrl2: Vec3 };
  expect(cmd.end.isclose([1, 2, 3])).toBe(true);
  expect(cmd.ctrl1.isclose([0, 1, 0])).toBe(true);
  expect(cmd.ctrl2.isclose([0, 2, 0])).toBe(true);
  expect(path.end.isclose([1, 2, 3])).toBe(true);
});

it("test user_data is none by default", () => {
  expect(new Path().userData).toBeNull();
});

it("test set and get user_data", () => {
  const path = new Path();
  path.userData = [1, 2, 3];
  expect(path.userData).toEqual([1, 2, 3]);
});

it("test path clones share user_data", () => {
  const path = new Path();
  const data = [1, 2, 3];
  path.userData = data;
  expect(path.clone().userData).toBe(data);
});

it("test reversed path preserves user_data", () => {
  const path = new Path();
  path.userData = "data";
  path.lineTo([1, 2, 3]);
  expect(path.reversed().userData).toBe("data");
});

it("test transformed path preserves user_data", () => {
  const path = new Path();
  path.userData = "data";
  path.lineTo([1, 2, 3]);
  expect(path.transform(new Matrix44()).userData).toBe("data");
});

it("test sub_paths inherit parent user_data", () => {
  const path = new Path();
  path.userData = "data";
  path.lineTo([1, 2, 3]);
  path.moveTo([7, 8, 9]);
  path.lineTo([7, 8, 9]);
  expect(path.hasSubPaths).toBe(true);
  for (const p of path.subPaths()) {
    expect(p.userData).toBe("data");
  }
});

it("test add_curves3", () => {
  const path = new Path();
  const c1 = new Bezier3P(Vec2.list([[0, 0], [1, 1], [2, 0]]));
  const c2 = new Bezier3P(Vec2.list([[2, 0], [1, -1], [0, 0]]));
  tools.addBezier3p(path, [c1, c2]);
  expect(path.length).toBe(2);
  expect(path.end.isclose([0, 0])).toBe(true);
});

it("test add_curves4", () => {
  const path = new Path();
  const c1 = new Bezier4P(Vec2.list([[0, 0], [0, 1], [2, 1], [2, 0]]));
  const c2 = new Bezier4P(Vec2.list([[2, 0], [2, -1], [0, -1], [0, 0]]));
  tools.addBezier4p(path, [c1, c2]);
  expect(path.length).toBe(2);
  expect(path.end.isclose([0, 0])).toBe(true);
});

it("test add_curves3 with gap", () => {
  const path = new Path();
  const c1 = new Bezier3P(Vec2.list([[0, 0], [1, 1], [2, 0]]));
  const c2 = new Bezier3P(Vec2.list([[2, -1], [3, -2], [0, -1]]));
  tools.addBezier3p(path, [c1, c2]);
  expect(path.length).toBe(3); // added a line segment between curves
  expect(path.end.isclose([0, -1])).toBe(true);
});

it("test add_curves4 with gap", () => {
  const path = new Path();
  const c1 = new Bezier4P(Vec3.list([[0, 0, 0], [0, 1, 0], [2, 1, 0], [2, 0, 0]]));
  const c2 = new Bezier4P(Vec3.list([[2, -1, 0], [2, -2, 0], [0, -2, 0], [0, -1, 0]]));
  tools.addBezier4p(path, [c1, c2]);
  expect(path.length).toBe(3); // added a line segment between curves
  expect(path.end.isclose([0, -1, 0])).toBe(true);
});

it("test add_curves3 reverse", () => {
  const path = new Path([0, 0]);
  const c1 = new Bezier3P(Vec2.list([[2, 0], [1, 1], [0, 0]]));
  tools.addBezier3p(path, [c1]);
  expect(path.length).toBe(1);
  expect(path.end.isclose([2, 0, 0])).toBe(true);
});

it("test add_curves4 reverse", () => {
  const path = new Path([0, 0, 0]);
  const c1 = new Bezier4P(Vec3.list([[2, 0, 0], [2, 1, 0], [0, 1, 0], [0, 0, 0]]));
  tools.addBezier4p(path, [c1]);
  expect(path.length).toBe(1);
  expect(path.end.isclose([2, 0, 0])).toBe(true);
});

describe("TestSubPath", () => {
  function simpleMultiPath(): Path {
    const path = new Path([1, 0, 0]);
    path.lineTo([2, 0, 0]);
    path.moveTo([3, 0, 0]);
    return path;
  }

  it("test has no sub_paths by default", () => {
    expect(new Path().hasSubPaths).toBe(false);
  });

  it("test first move_to", () => {
    const path = new Path([1, 0, 0]);
    path.moveTo([2, 0, 0]);
    expect(path.start.isclose([2, 0, 0])).toBe(true); // should reset the start point
    expect(path.length).toBe(0); // should not add a MOVETO cmd as first cmd
    expect(path.hasSubPaths).toBe(false);
  });

  it("test multiple first move_to", () => {
    const path = new Path([1, 0, 0]);
    path.moveTo([2, 0, 0]);
    path.moveTo([3, 0, 0]);
    path.moveTo([4, 0, 0]);
    expect(path.start.isclose([4, 0, 0])).toBe(true); // should reset the start point
    expect(path.length).toBe(0); // should not add a MOVETO cmd as first cmd
    expect(path.hasSubPaths).toBe(false);
  });

  it("test move_to creates a multi path object", () => {
    const path = new Path([1, 0, 0]);
    path.lineTo([2, 0, 0]);
    path.moveTo([3, 0, 0]);
    expect(path.length).toBe(2); // should add a MOVETO cmd as last cmd
    expect(path.hasSubPaths).toBe(true); // should be a multi path object
    expect(path.end.isclose([3, 0, 0])).toBe(true); // should end at the MOVETO location
  });

  it("test merge multiple move_to commands at the end", () => {
    const path = simpleMultiPath();
    path.moveTo([4, 0, 0]);
    path.moveTo([4, 0, 0]);
    expect(path.length).toBe(2); // merge multiple MOVETO commands at the end
  });

  it("test clone multi path object", () => {
    const path = simpleMultiPath();
    const path2 = path.clone();
    expect(path2.hasSubPaths).toBe(true);
    expect(path.end.isclose(path2.end)).toBe(true);
  });

  it("test cant detect orientation of multi path object", () => {
    const path = simpleMultiPath();
    expect(() => path.hasClockwiseOrientation()).toThrow(TypeError);
  });

  it("test cant convert multi path object to clockwise orientation", () => {
    const path = simpleMultiPath();
    expect(() => path.clockwise()).toThrow(TypeError);
  });

  it("test cant convert multi path object to ccw orientation", () => {
    const path = simpleMultiPath();
    expect(() => path.counterClockwise()).toThrow(TypeError);
  });

  it("test approximate multi path object", () => {
    const path = simpleMultiPath();
    const vertices = [...path.approximate()];
    expect(vertices.length).toBe(3);
  });

  it("test flatten multi path object", () => {
    const path = simpleMultiPath();
    const vertices = [...path.flattening(0.1)];
    expect(vertices.length).toBe(3);
  });

  it("test multi path object to_wcs", () => {
    const path = simpleMultiPath();
    path.toWcs(new OCS(), 0);
    expect(path.end.isclose([3, 0, 0])).toBe(true);
  });

  it("test transform multi path object", () => {
    const path = simpleMultiPath();
    const m = Matrix44.translate(1, 1, 1);
    const path2 = path.transform(m);
    expect(path.end.isclose([3, 0, 0])).toBe(true);
    expect(path2.hasSubPaths).toBe(true);
    expect(path2.end.isclose([4, 1, 1])).toBe(true);
  });

  it("test sub_paths from single path object", () => {
    const path = new Path([1, 2, 3]);
    const paths = [...path.subPaths()];
    expect(paths.length).toBe(1);
    const s0 = paths[0]!;
    expect(s0.start.isclose([1, 2, 3])).toBe(true);
    expect(s0.end.isclose([1, 2, 3])).toBe(true);
    expect(s0.hasSubPaths).toBe(false);
    expect(s0.length).toBe(0);
  });

  it("test sub_paths from multi path object", () => {
    const path = simpleMultiPath();
    const [s0, s1] = [...path.subPaths()];
    expect(s0!.start.isclose([1, 0, 0])).toBe(true);
    expect(s0!.end.isclose([2, 0, 0])).toBe(true);
    expect(s0!.hasSubPaths).toBe(false);
    expect(s0!.length).toBe(1);

    expect(s1!.start.isclose([3, 0, 0])).toBe(true);
    expect(s1!.end.isclose([3, 0, 0])).toBe(true);
    expect(s1!.length).toBe(0);
    expect(s1!.hasSubPaths).toBe(false);
  });
});

it("test add_spline", () => {
  const spline = BSpline.fromFitPoints([[2, 0], [4, 1], [6, -1], [8, 0]]);
  let path = new Path();
  tools.addSpline(path, spline);
  expect(path.start.isclose([2, 0])).toBe(true);
  expect(path.end.isclose([8, 0])).toBe(true);

  // set start point to end of spline
  path = new Path([8, 0]);
  // add reversed spline, by default the start of an empty path is set to the
  // spline start
  tools.addSpline(path, spline, 4, false);
  expect(path.start.isclose([8, 0])).toBe(true);
  expect(path.end.isclose([2, 0])).toBe(true);

  path = new Path();
  // add a line segment from (0, 0) to start of spline
  tools.addSpline(path, spline, 4, false);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([8, 0])).toBe(true);
});

it("test from_spline", () => {
  const spline = factory.new("SPLINE") as unknown as { fitPoints: unknown };
  spline.fitPoints = [[2, 0], [4, 1], [6, -1], [8, 0]];
  const path = makePath(spline as unknown as DXFEntity as never);
  expect(path.start.isclose([2, 0])).toBe(true);
  expect(path.end.isclose([8, 0])).toBe(true);
});

it("test add_ellipse", () => {
  const ellipse = new ConstructionEllipse([3, 0], [1, 0], undefined, 0.5, 0, Math.PI);
  let path = new Path();
  tools.addEllipse(path, ellipse);
  expect(path.start.isclose([4, 0])).toBe(true);
  expect(path.end.isclose([2, 0])).toBe(true);

  // set start point to end of ellipse
  path = new Path([2, 0]);
  // add reversed ellipse, by default the start of an empty path is set to the
  // ellipse start
  tools.addEllipse(path, ellipse, 1, false);
  expect(path.start.isclose([2, 0])).toBe(true);
  expect(path.end.isclose([4, 0])).toBe(true);

  path = new Path();
  // add a line segment from (0, 0) to start of ellipse
  tools.addEllipse(path, ellipse, 1, false);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([2, 0])).toBe(true);
});

it("test raises type error for unsupported objects", () => {
  expect(() => makePath(new DXFEntity() as never)).toThrow(TypeError);
  const polymesh1 = factory.new("POLYLINE", { flags: 16 }) as DXFEntity; // POLYMESH
  expect(() => makePath(polymesh1 as never)).toThrow(TypeError);
  const polymesh2 = factory.new("POLYLINE", { flags: 64 }) as DXFEntity; // POLYFACE
  expect(() => makePath(polymesh2 as never)).toThrow(TypeError);
});

it("test from_ellipse", () => {
  const ellipse = factory.new("ELLIPSE", {
    center: [3, 0],
    major_axis: [1, 0],
    ratio: 0.5,
    start_param: 0,
    end_param: Math.PI,
  }) as DXFEntity;
  const path = makePath(ellipse as never);
  expect(path.start.isclose([4, 0])).toBe(true);
  expect(path.end.isclose([2, 0])).toBe(true);
});

it("test from_arc", () => {
  const arc = factory.new("ARC", {
    center: [1, 0, 0],
    radius: 1,
    start_angle: 0,
    end_angle: 180,
  }) as DXFEntity;
  const path = makePath(arc as never);
  expect(path.start.isclose([2, 0])).toBe(true);
  expect(path.end.isclose([0, 0])).toBe(true);
});

it.each([[1], [-1]])("test from_circle (radius=%i)", (radius) => {
  const circle = factory.new("CIRCLE", {
    center: [1, 0, 0],
    radius,
  }) as DXFEntity;
  const path = makePath(circle as never);
  expect(path.start.isclose([2, 0])).toBe(true);
  expect(path.end.isclose([2, 0])).toBe(true);
  expect(path.isClosed).toBe(true);
});

it("test from_circle with zero radius", () => {
  const circle = factory.new("CIRCLE", {
    center: [1, 0, 0],
    radius: 0,
  }) as DXFEntity;
  const path = makePath(circle as never);
  expect(path.length).toBe(0);
});

it("test from_line", () => {
  const start = new Vec3(1, 2, 3);
  const end = new Vec3(4, 5, 6);
  const line = factory.new("LINE", { start, end }) as DXFEntity;
  const path = makePath(line as never);
  expect(path.start.isclose(start)).toBe(true);
  expect(path.end.isclose(end)).toBe(true);
});

it.each([["SOLID"], ["TRACE"], ["3DFACE"]])(
  "test from_quadrilateral with 4 points (%s)",
  (dxftype) => {
    const entity = factory.new(dxftype) as DXFEntity;
    entity.dxf.vtx0 = [0, 0, 0];
    entity.dxf.vtx1 = [1, 0, 0];
    entity.dxf.vtx2 = [1, 1, 0];
    entity.dxf.vtx3 = [0, 1, 0];
    const path = makePath(entity as never);
    expect(path.start.isclose([0, 0, 0])).toBe(true);
    expect(path.isClosed).toBe(true);
    expect([...path.approximate()].length).toBe(5);
  },
);

it.each([["SOLID"], ["TRACE"], ["3DFACE"]])(
  "test from_quadrilateral with 3 points (%s)",
  (dxftype) => {
    const entity = factory.new(dxftype) as DXFEntity;
    entity.dxf.vtx0 = [0, 0, 0];
    entity.dxf.vtx1 = [1, 0, 0];
    entity.dxf.vtx2 = [1, 1, 0];
    entity.dxf.vtx3 = [1, 1, 0]; // last two points are equal
    const path = makePath(entity as never);
    expect(path.isClosed).toBe(true);
    expect([...path.approximate()].length).toBe(4);
  },
);

it("test lwpolyline lines", () => {
  const pline = new LWPolyline();
  pline.appendPoints([[1, 1], [2, 1], [2, 2]], "xy");
  let path = makePath(pline);
  expect(path.start.isclose([1, 1])).toBe(true);
  expect(path.end.isclose([2, 2])).toBe(true);
  expect(path.length).toBe(2);

  pline.dxf.elevation = 1.0;
  path = makePath(pline);
  expect(path.start.isclose([1, 1, 1])).toBe(true);
  expect(path.end.isclose([2, 2, 1])).toBe(true);
});

const POINTS: Array<[number, number, number]> = [
  [0, 0, 0],
  [3, 0, -1],
  [6, 0, 0],
  [9, 0, 0],
  [9, -3, 0],
];

it("test make_path from lwpolyline with bulges", () => {
  const pline = new LWPolyline();
  pline.closed = true;
  pline.appendPoints(POINTS, "xyb");
  const path = makePath(pline);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([0, 0])).toBe(true); // closed
  expect([...path].some((cmd) => cmd.type === Command.CURVE4_TO)).toBe(true);
});

it("test make_path from full circle lwpolyline", () => {
  const pline = new LWPolyline();
  pline.closed = true;
  pline.appendPoints([[0, 0, 1], [1, 0, 1]], "xyb");
  const path = makePath(pline);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([0, 0])).toBe(true);
  expect(path.length).toBe(4);
  expect([...path].some((cmd) => cmd.type === Command.CURVE4_TO)).toBe(true);
  const vertices = [...path.flattening(0.1, 16)];
  expect(vertices.length).toBe(65);
});

it("test make_path from full circle lwpolyline issue 424", () => {
  const pline = new LWPolyline();
  pline.closed = true;
  const points: Array<[number, number, number]> = [
    [39_482_129.9462793, 3_554_328.753243976, 1.0],
    [39_482_129.95781776, 3_554_328.753243976, 1.0],
  ];
  pline.appendPoints(points, "xyb");
  const path = makePath(pline);
  expect(path.length).toBe(2);
});

const S_SHAPE: Array<[number, number, number]> = [
  [0, 0, 0],
  [5, 0, 1],
  [5, 1, 0],
  [0, 1, -1],
  [0, 2, 0],
  [5, 2, 0],
];

it("test lwpolyline s_shape", () => {
  const pline = new LWPolyline();
  pline.appendPoints(S_SHAPE, "xyb");
  const path = makePath(pline);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([5, 2])).toBe(true);
  expect([...path].some((cmd) => cmd.type === Command.CURVE4_TO)).toBe(true);
});

it("test polyline lines", () => {
  const pline = new Polyline();
  pline.appendFormattedVertices([[1, 1], [2, 1], [2, 2]], "xy");
  let path = makePath(pline);
  expect(path.start.isclose([1, 1])).toBe(true);
  expect(path.end.isclose([2, 2])).toBe(true);
  expect(path.length).toBe(2);

  pline.dxf.elevation = [0, 0, 1];
  path = makePath(pline);
  expect(path.start.isclose([1, 1, 1])).toBe(true);
  expect(path.end.isclose([2, 2, 1])).toBe(true);
});

it("test polyline with bulges", () => {
  const pline = new Polyline();
  pline.close(true);
  pline.appendFormattedVertices(POINTS, "xyb");
  const path = makePath(pline);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([0, 0])).toBe(true); // closed
  expect([...path].some((cmd) => cmd.type === Command.CURVE4_TO)).toBe(true);
});

it("test 3d polyline", () => {
  const pline = Polyline.new({ dxfattribs: { flags: 8 } }) as Polyline; // POLYLINE_3D
  pline.appendVertices([[1, 1, 1], [2, 1, 3], [2, 2, 2]]);
  const path = makePath(pline);
  expect(path.start.isclose([1, 1, 1])).toBe(true);
  expect(path.end.isclose([2, 2, 2])).toBe(true);
  expect(path.length).toBe(2);
});

const POLYLINE_POINTS: Array<[number, number, number]> = [
  // x, y, b
  [0, 0, 0],
  [2, 2, -1],
  [4, 0, 1],
  [6, 0, 0],
];

describe("TestPathFromBoundaryWithElevationAndFlippedExtrusion", () => {
  function hatch(): Hatch {
    return Hatch.new({
      dxfattribs: {
        elevation: [0, 0, 4],
        extrusion: [0, 0, -1],
      },
    }) as Hatch;
  }

  it("test from_hatch_polyline_path", () => {
    const h = hatch();
    h.paths.addPolylinePath(POLYLINE_POINTS);
    const path = makePath(h);
    expect(path.hasCurves).toBe(true);
    expect(path.length > 5).toBe(true);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(
      true,
    );
  });
});

it("test approximate lines", () => {
  const path = new Path();
  path.lineTo([1, 1]);
  path.lineTo([2, 0]);
  const vertices = [...path.approximate()];
  expect(vertices.length).toBe(3);
  expect(vertices[0]!.isclose(path.start)).toBe(true);
  expect(vertices[0]!.isclose([0, 0])).toBe(true);
  expect(vertices[2]!.isclose(path.end)).toBe(true);
  expect(vertices[2]!.isclose([2, 0])).toBe(true);
});

it("test approximate curves", () => {
  const path = new Path();
  path.curve3To([2, 0], [1, 1]);
  path.curve4To([3, 0], [2, 1], [3, 1]);
  const vertices = [...path.approximate(20)];
  expect(vertices.length).toBe(41);
  expect(vertices[0]!.isclose([0, 0])).toBe(true);
  expect(vertices[vertices.length - 1]!.isclose([3, 0])).toBe(true);
});

it("test path from hatch polyline path without bulge", () => {
  const polylinePath = new PolylinePath();
  polylinePath.setVertices([[0, 0], [0, 1], [1, 1], [1, 0]], false);
  let path = converter.fromHatchPolylinePath(polylinePath);
  expect(path.length).toBe(3);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([1, 0])).toBe(true);

  polylinePath.is_closed = true;
  path = converter.fromHatchPolylinePath(polylinePath);
  expect(path.length).toBe(4);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([0, 0])).toBe(true);
});

it("test path from hatch polyline path with bulge", () => {
  const polylinePath = new PolylinePath();
  polylinePath.setVertices([[0, 0], [1, 0, 0.5], [2, 0], [3, 0]], false);
  const path = converter.fromHatchPolylinePath(polylinePath);
  expect(path.length).toBe(4);
  expect(path.start.isclose([0, 0])).toBe(true);
  expect(path.end.isclose([3, 0])).toBe(true);

  expect(path.at(1).type).toBe(Command.CURVE4_TO);
  expect((path.at(1) as { end: Vec3 }).end.isclose([1.5, -0.25])).toBe(true);
});

function p1(): Path {
  const path = new Path();
  path.lineTo([2, 0]);
  path.curve4To([4, 0], [2, 1], [4, 1]); // end, ctrl1, ctrl2
  path.curve3To([6, 0], [5, -1]); // end, ctrl
  return path;
}

it("test path cloning", () => {
  const a = p1();
  const b = a.clone();
  const ca = [...a];
  const cb = [...b];
  for (let i = 0; i < ca.length; i++) {
    expect(ca[i]!.end.isclose(cb[i]!.end)).toBe(true);
  }
  // but have different command lists:
  b.lineTo([4, 4]);
  expect(b.length).toBe(a.length + 1);
});

it("test approximate line curves", () => {
  const vertices = [...p1().approximate(20)];
  expect(vertices.length).toBe(42);
  expect(vertices[0]!.isclose([0, 0])).toBe(true);
  expect(vertices[vertices.length - 1]!.isclose([6, 0])).toBe(true);
});

it("test transform", () => {
  const p2 = p1().transform(Matrix44.translate(1, 1, 0));
  expect(p2.start.isclose([1, 1])).toBe(true);
  expect((p2.at(0) as { end: Vec3 }).end.isclose([3, 1])).toBe(true); // line to location
  const c1 = p2.at(1) as { end: Vec3; ctrl1: Vec3; ctrl2: Vec3 };
  expect(c1.end.isclose([5, 1])).toBe(true); // cubic to location
  expect(c1.ctrl1.isclose([3, 2])).toBe(true); // cubic ctrl1
  expect(c1.ctrl2.isclose([5, 2])).toBe(true); // cubic ctrl2
  const c2 = p2.at(2) as { end: Vec3; ctrl: Vec3 };
  expect(c2.end.isclose([7, 1])).toBe(true); // quadratic to location
  expect(c2.ctrl.isclose([6, 0])).toBe(true); // quadratic ctrl
  expect(p2.end.isclose([7, 1])).toBe(true);
});

it("test control_vertices", () => {
  const vertices = p1().controlVertices();
  expect(
    closeVectors(vertices, [[0, 0], [2, 0], [2, 1], [4, 1], [4, 0], [5, -1], [6, 0]]),
  ).toBe(true);
  let path = new Path();
  expect(path.controlVertices().length).toBe(0);
  expect(closeVectors(path.controlVertices(), [...path.approximate(2)])).toBe(true);
  path = converter.fromVertices([[0, 0], [1, 0]]);
  expect(path.controlVertices().length).toBe(2);
});

it("test has_clockwise_orientation", () => {
  let path = converter.fromVertices([[0, 0], [1, 0], [1, 1], [0, 1]]);
  expect(path.hasClockwiseOrientation()).toBe(false);

  path = new Path();
  path.lineTo([2, 0]);
  path.curve4To([4, 0], [2, 1], [4, 1]); // end, ctrl1, ctrl2
  expect(path.hasClockwiseOrientation()).toBe(true);
});

describe("TestReversePath", () => {
  it("test reversing empty path", () => {
    const p = new Path();
    expect(p.reversed().length).toBe(0);
  });

  it("test reversing one line", () => {
    const p = new Path();
    p.lineTo([1, 0]);
    const p2 = p.reversed().controlVertices();
    expect(closeVectors(p2, [[1, 0], [0, 0]])).toBe(true);
  });

  it("test reversing one curve3", () => {
    const p = new Path();
    p.curve3To([3, 0], [1.5, 1]);
    const p2 = p.reversed().controlVertices();
    expect(closeVectors(p2, [[3, 0], [1.5, 1], [0, 0]])).toBe(true);
  });

  it("test reversing one curve4", () => {
    const p = new Path();
    p.curve4To([3, 0], [1, 1], [2, 1]);
    const p2 = p.reversed().controlVertices();
    expect(closeVectors(p2, [[3, 0], [2, 1], [1, 1], [0, 0]])).toBe(true);
  });

  it("test reversing path ctrl vertices", () => {
    const p2 = p1().reversed();
    expect(
      closeVectors(p2.controlVertices(), [...p1().controlVertices()].reverse()),
    ).toBe(true);
  });

  it("test reversing path approx", () => {
    const p2 = p1().reversed();
    const v1 = [...p1().approximate()];
    const v2 = [...p2.approximate()];
    expect(closeVectors(v1, [...v2].reverse())).toBe(true);
  });

  it("test reversing multi path", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    p.lineTo([3, 0, 0]);
    const r = p.reversed();
    expect(r.hasSubPaths).toBe(true);
    expect(r.length).toBe(3);
    expect(r.start.isclose([3, 0, 0])).toBe(true);
    expect(r.end.isclose([0, 0, 0])).toBe(true);

    const [r0, r1] = [...r.subPaths()];
    expect(r0!.start.isclose([3, 0, 0])).toBe(true);
    expect(r0!.end.isclose([2, 0, 0])).toBe(true);
    expect(r1!.start.isclose([1, 0, 0])).toBe(true);
    expect(r1!.end.isclose([0, 0, 0])).toBe(true);
  });

  it("test reversing multi path with a move_to cmd at the end", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    // The last move_to will become the first move_to.
    const r = p.reversed();
    expect(r.length).toBe(1);
    expect(r.start.isclose([1, 0, 0])).toBe(true);
    expect(r.end.isclose([0, 0, 0])).toBe(true);
    expect(r.hasSubPaths).toBe(false);
  });
});

it("test cw and ccw orientation", () => {
  const cwPath = p1().clockwise();
  const ccwPath = p1().counterClockwise();
  expect(hasClockwiseOrientation(cwPath.controlVertices())).toBe(true);
  expect(hasClockwiseOrientation(ccwPath.controlVertices())).toBe(false);
});

function edgePathFixture(): EdgePath {
  const ep = new EdgePath();
  ep.addLine(
    [70.79594401862802, 38.81021154906707],
    [61.49705431814723, 38.81021154906707],
  );
  ep.addEllipse(
    [49.64089977339618, 36.43095770602131],
    [16.69099826506408, 6.96203799241026],
    0.173450304570581,
    348.7055398636587,
    472.8737032507014,
    true,
  );
  ep.addLine(
    [47.21845383585098, 38.81021154906707],
    [32.00406637283394, 38.81021154906707],
  );
  ep.addArc(
    [27.23255482392775, 37.32841621274949],
    4.996302620946588,
    17.25220809399113,
    162.7477919060089,
    true,
  );
  ep.addLine(
    [22.46104327502155, 38.81021154906707],
    [15.94617981131185, 38.81021154906707],
  );
  ep.addLine(
    [15.94617981131185, 38.81021154906707],
    [15.94617981131185, 17.88970141145027],
  );
  ep.addLine(
    [15.94617981131185, 17.88970141145027],
    [22.07965616927404, 17.88970141145026],
  );
  ep.addSpline({
    controlPoints: [
      [22.07965616927404, 17.88970141145027],
      [23.44151487263461, 19.56130038573538],
      [28.24116384863678, 24.26061858002495],
      [35.32501805918895, 14.41241846270862],
      [46.6153937930182, 11.75667640124574],
      [47.53794331191931, 23.11460620899234],
      [51.8076764251228, 12.06821526039212],
      [60.37405963053161, 14.60131364832752],
      [63.71393926002737, 20.24075830571701],
      [67.36423789268184, 19.07462271006858],
      [68.72358721334537, 17.88970141145026],
    ],
    knotValues: [
      2.825276861104652, 2.825276861104652, 2.825276861104652, 2.825276861104652,
      8.585563484895022, 22.93271064560279, 29.77376253023298, 35.89697937194972,
      41.26107011625705, 51.23489795733507, 54.82267350174899, 59.57512798605262,
      59.57512798605262, 59.57512798605262, 59.57512798605262,
    ],
    degree: 3,
    periodic: 0,
  });
  ep.addLine(
    [68.72358721334535, 17.88970141145027],
    [70.79594401862802, 17.88970141145027],
  );
  ep.addLine(
    [70.79594401862802, 17.88970141145027],
    [70.79594401862802, 38.81021154906707],
  );
  return ep;
}

it("test from_edge_path", () => {
  const path = converter.fromHatchEdgePath(edgePathFixture());
  expect(path.hasSubPaths).toBe(false);
  expect(path.length).toBe(19);
});

it("test from_edge_path with two closed loops", () => {
  const ep = new EdgePath();
  // 1st loop: closed segments
  ep.addLine([0, 0], [0, 1]);
  ep.addLine([0, 1], [1, 1]);
  ep.addLine([1, 1], [0, 1]);
  ep.addLine([0, 1], [0, 0]);

  // 2nd loop: closed segments
  ep.addLine([2, 0], [3, 0]);
  ep.addLine([3, 0], [3, 1]);
  ep.addLine([3, 1], [2, 1]);
  ep.addLine([2, 1], [2, 0]);
  const path = converter.fromHatchEdgePath(ep);
  expect(path.hasSubPaths).toBe(true); // should return a multi-path
  expect([...path.subPaths()].length).toBe(2); // expected two sub paths
});

const LOOP = [new Vec2(0, 0), new Vec2(1, 0), new Vec2(1, 1), new Vec2(0, 1)];
const [A, B, C, D] = LOOP as [Vec2, Vec2, Vec2, Vec2];

it("test edge_path loops with gaps should be closed", () => {
  // behavior based on issue #706
  const ep = new EdgePath();
  ep.addLine(A, B); // gap B -> C
  ep.addLine(C, D); // gap D -> A
  const path = converter.fromHatchEdgePath(ep);
  expect(path.length).toBe(4);
  expect(path.isClosed).toBe(true); // expected a closed loop
});

const EDGE_CASES: Array<[[Vec2, Vec2], [Vec2, Vec2], [Vec2, Vec2], [Vec2, Vec2]]> = [
  [[A, B], [B, C], [C, D], [D, A]], // case 0: consecutive order
  [[D, C], [C, B], [B, A], [A, D]], // case 1: reversed order
  [[A, B], [C, B], [C, D], [D, A]], // case 2
  [[A, B], [C, B], [D, C], [D, A]], // case 3
  [[A, B], [D, A], [D, C], [B, C]], // case 4
  [[A, B], [D, A], [D, C], [C, B]], // case 5
  [[A, B], [D, A], [C, D], [B, C]], // case 6
  [[A, B], [B, C], [A, D], [C, D]], // case 7
];

it.each(EDGE_CASES.map((c, i) => [i, c] as const))(
  "test edge_path closed loop (case %i)",
  (_i, [e0, e1, e2, e3]) => {
    const ep = new EdgePath();
    ep.addLine(e0[0], e0[1]);
    ep.addLine(e1[0], e1[1]);
    ep.addLine(e2[0], e2[1]);
    ep.addLine(e3[0], e3[1]);
    const path = converter.fromHatchEdgePath(ep);
    expect([...path.subPaths()].length).toBe(1); // expected one closed loop
    expect(path.controlVertices().length).toBe(5);
    expect(path.isClosed).toBe(true); // expected a closed loop
  },
);

describe("TestPathFromEdgePathWithElevationAndFlippedExtrusion", () => {
  it("test line edge", () => {
    const ep = new EdgePath();
    ep.addLine(A, B);
    ep.addLine(B, C);
    ep.addLine(C, D);
    ep.addLine(D, A);
    const path = converter.fromHatchEdgePath(ep, new OCS([0, 0, -1]), 4);
    expect([...path.subPaths()].length).toBe(1); // expected one closed loop
    expect(path.controlVertices().length).toBe(5);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(true);
    expect(path.isClosed).toBe(true); // expected a closed loop
  });

  it("test arc edge", () => {
    const ep = new EdgePath();
    ep.addArc([5.0, 5.0], 5.0, 0, 90, true);
    ep.addLine([5, 10], [10, 5]);
    const path = converter.fromHatchEdgePath(ep, new OCS([0, 0, -1]), 4);
    expect(path.length).toBe(2);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(true);
  });

  it("test ellipse edge", () => {
    const ep = new EdgePath();
    ep.addEllipse([5.0, 5.0], [5.0, 0.0], 1, 0, 90, true);
    ep.addLine([5, 10], [10, 5]);
    const path = converter.fromHatchEdgePath(ep, new OCS([0, 0, -1]), 4);
    expect(path.length).toBe(2);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(true);
  });

  it("test spline edge", () => {
    const ep = new EdgePath();
    ep.addSpline({ fitPoints: [[10, 5], [8, 5], [6, 8], [5, 10]] });
    ep.addLine([5, 10], [10, 5]);
    const path = converter.fromHatchEdgePath(ep, new OCS([0, 0, -1]), 4);
    expect(path.length > 2).toBe(true);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(true);
  });

  it("test from_complex_edge_path", () => {
    const path = converter.fromHatchEdgePath(edgePathFixture(), new OCS([0, 0, -1]), 4);
    expect(path.hasSubPaths).toBe(false);
    expect(path.length).toBe(19);
    expect(path.controlVertices().every((v) => Math.abs(v.z - -4) < 1e-9)).toBe(true);
  });
});

it("test extend path by another none empty path", () => {
  const p0 = new Path([1, 0, 0]);
  p0.lineTo([2, 0, 0]);
  const p = new Path([3, 0, 0]);
  p.lineTo([3, 0, 0]);
  p0.extendMultiPath(p);
  expect(p0.hasSubPaths).toBe(true);
  expect(p0.start.isclose([1, 0, 0])).toBe(true);
  expect(p0.end.isclose([3, 0, 0])).toBe(true);
});

it("test extend path by another single path", () => {
  const path = new Path([1, 0, 0]);
  path.lineTo([2, 0, 0]);
  const p = new Path([3, 0, 0]);
  p.lineTo([4, 0, 0]);
  path.extendMultiPath(p);
  expect(path.hasSubPaths).toBe(true);
  expect(path.start.isclose([1, 0, 0])).toBe(true);
  expect(path.end.isclose([4, 0, 0])).toBe(true);
});

it("test extend path by another multi path", () => {
  const path = new Path([1, 0, 0]);
  path.lineTo([2, 0, 0]);
  const p = new Path([3, 0, 0]);
  p.lineTo([4, 0, 0]);
  p.moveTo([5, 0, 0]);
  path.extendMultiPath(p);
  expect(path.hasSubPaths).toBe(true);
  expect(path.start.isclose([1, 0, 0])).toBe(true);
  expect(path.end.isclose([5, 0, 0])).toBe(true);
});

it("test append empty path", () => {
  const path = new Path([1, 0, 0]);
  path.lineTo([2, 0, 0]);
  const start = path.start;
  const end = path.end;
  path.appendPath(new Path());
  expect(start.isclose(path.start) && end.isclose(path.end)).toBe(true);
});

it("test append path without a gap", () => {
  const a = new Path([1, 0, 0]);
  a.lineTo([2, 0, 0]);
  const b = new Path([2, 0, 0]);
  b.lineTo([3, 0, 0]);
  a.appendPath(b);
  expect(a.start.isclose([1, 0])).toBe(true);
  expect(a.end.isclose([3, 0])).toBe(true);
  expect(a.length).toBe(2);
});

it("test append path with a gap", () => {
  const a = new Path([1, 0, 0]);
  a.lineTo([2, 0, 0]);
  const b = new Path([3, 0, 0]);
  b.lineTo([4, 0, 0]);
  a.appendPath(b);
  expect(a.start.isclose([1, 0])).toBe(true);
  expect(a.end.isclose([4, 0])).toBe(true);
  expect(a.length).toBe(3);
});

describe("TestCloseSubPath", () => {
  it("test close last sub_path", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    p.lineTo([3, 0, 0]);
    p.closeSubPath();
    expect(p.end.isclose([2, 0, 0])).toBe(true);
  });

  it("test does nothing if last sub_path is closed", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    p.lineTo([3, 0, 0]);
    p.lineTo([2, 0, 0]);
    expect(p.length).toBe(4);
    p.closeSubPath();
    expect(p.length).toBe(4);
    expect(p.end.isclose([2, 0, 0])).toBe(true);
  });

  it("test does nothing if last sub_path is empty", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    expect(p.length).toBe(2);
    p.closeSubPath();
    expect(p.length).toBe(2);
    expect(p.end.isclose([2, 0, 0])).toBe(true);
  });

  it("test close single path", () => {
    const p = new Path([1, 0, 0]);
    p.lineTo([3, 0, 0]);
    p.closeSubPath();
    expect(p.end.isclose([1, 0, 0])).toBe(true);
  });
});
