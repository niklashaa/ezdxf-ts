// Port of upstream/tests/test_07_render/test_708b_path_tools.py
// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Path } from "../../src/path/path.js";
import { Command, Curve3To, Curve4To } from "../../src/path/commands.js";
import {
  bbox,
  preciseBbox,
  fitPathsIntoBox,
  transformPaths,
  transformPathsToOcs,
  toMultiPath,
  singlePaths,
  linesToCurve3,
  linesToCurve4,
  isRectangular,
} from "../../src/path/tools.js";
import {
  fromVertices,
  toPolylines3d,
  toLines,
  toLwpolylines,
  toPolylines2d,
  toHatches,
  toMpolygons,
  toBsplinesAndVertices,
  toSplinesAndPolylines,
  makePath,
} from "../../src/path/converter.js";
import {
  Vec3,
  Matrix44,
  OCS,
  BSpline,
  closeVectors,
} from "../../src/math/index.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import { BoundaryPathType, EdgeType } from "../../src/entities/boundaryPaths.js";
import type {
  EdgePath,
  LineEdge,
  SplineEdge,
} from "../../src/entities/boundaryPaths.js";
import * as forms from "../../src/render/forms.js";
import { expectApprox } from "../helpers.js";
// Register entities so factory dispatch and make_path() work:
import "../../src/entities/ellipse.js";
import "../../src/entities/arc.js";
import "../../src/entities/circle.js";
import "../../src/entities/solid.js";
import { Spline } from "../../src/entities/spline.js";
import "../../src/entities/line.js";
import "../../src/entities/lwpolyline.js";
import "../../src/entities/polyline.js";
import "../../src/entities/hatch.js";
import "../../src/entities/mpolygon.js";

describe("TestTransformPaths", () => {
  it("empty paths", () => {
    const result = transformPaths([], new Matrix44());
    expect(result.length).toBe(0);
  });

  it("start point only paths", () => {
    const result = transformPaths([new Path([1, 2, 3])], new Matrix44());
    expect(result.length).toBe(1);
    expect(result[0]!.length).toBe(0);
    expect(result[0]!.start.isEqual([1, 2, 3])).toBe(true);
  });

  it("transformation is executed", () => {
    const result = transformPaths(
      [new Path([1, 2, 3])],
      Matrix44.translate(1, 1, 1),
    );
    expect(result[0]!.start.isEqual([2, 3, 4])).toBe(true);
  });

  it("one path line_to", () => {
    const path = new Path();
    path.lineTo([1, 0]);
    const result = transformPaths([path], new Matrix44());
    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.LINE_TO);
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([1, 0])).toBe(true);
  });

  it("one path curve3_to", () => {
    const path = new Path();
    path.curve3To([2, 0], [1, 1]);
    const result = transformPaths([path], new Matrix44());
    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.CURVE3_TO);
    expect((path0.at(0) as Curve3To).ctrl).toBeDefined();
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([2, 0])).toBe(true);
  });

  it("one path curve4_to", () => {
    const path = new Path();
    path.curve4To([2, 0], [0, 1], [2, 1]);
    const result = transformPaths([path], new Matrix44());
    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.CURVE4_TO);
    expect((path0.at(0) as Curve4To).ctrl1).toBeDefined();
    expect((path0.at(0) as Curve4To).ctrl2).toBeDefined();
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([2, 0])).toBe(true);
  });

  it("one path multiple command", () => {
    const path = new Path();
    path.lineTo([1, 0]);
    path.curve3To([2, 0], [2.5, 1]);
    path.curve4To([3, 0], [2, 1], [3, 1]);
    const result = transformPaths([path], new Matrix44());

    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.LINE_TO);
    expect(path0.at(1).type).toBe(Command.CURVE3_TO);
    expect(path0.at(2).type).toBe(Command.CURVE4_TO);
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([3, 0])).toBe(true);
  });

  it("two paths one command", () => {
    const pathA = new Path();
    pathA.lineTo([1, 0]);
    const pathB = new Path([2, 0]);
    pathB.lineTo([3, 0]);
    const result = transformPaths([pathA, pathB], new Matrix44());

    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.LINE_TO);
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([1, 0])).toBe(true);

    const path1 = result[1]!;
    expect(path1.at(0).type).toBe(Command.LINE_TO);
    expect(path1.start.isEqual([2, 0])).toBe(true);
    expect((path1.end as Vec3).isEqual([3, 0])).toBe(true);
  });

  it("two paths multiple commands", () => {
    const pathA = new Path();
    pathA.lineTo([1, 0]);
    pathA.curve3To([2, 0], [2.5, 1]);
    pathA.curve4To([3, 0], [2, 1], [3, 1]);

    const pathB = pathA.transform(Matrix44.translate(4, 0, 0));
    const result = transformPaths([pathA, pathB], new Matrix44());

    const path0 = result[0]!;
    expect(path0.at(0).type).toBe(Command.LINE_TO);
    expect(path0.at(1).type).toBe(Command.CURVE3_TO);
    expect(path0.at(2).type).toBe(Command.CURVE4_TO);
    expect(path0.start.isEqual([0, 0])).toBe(true);
    expect((path0.end as Vec3).isEqual([3, 0])).toBe(true);

    const path1 = result[1]!;
    expect(path1.at(0).type).toBe(Command.LINE_TO);
    expect(path1.at(1).type).toBe(Command.CURVE3_TO);
    expect(path1.at(2).type).toBe(Command.CURVE4_TO);
    expect(path1.start.isEqual([4, 0])).toBe(true);
    expect((path1.end as Vec3).isEqual([7, 0])).toBe(true);
  });

  it("multi path objects", () => {
    const path = new Path();
    path.lineTo([1, 0, 0]);
    path.moveTo([2, 0, 0]);
    const paths = transformPaths([path], Matrix44.translate(0, 1, 0));
    expect(paths.length).toBe(1);
    const path2 = paths[0]!;
    expect(path2.start.isclose([0, 1, 0])).toBe(true);
    expect(path2.length).toBe(2);
    expect((path2.end as Vec3).isclose([2, 1, 0])).toBe(true);
    expect(path2.hasSubPaths).toBe(true);
  });

  it("to ocs", () => {
    const p = new Path([0, 1, 1]);
    p.lineTo([0, 1, 3]);
    const ocs = new OCS([1, 0, 0]); // x-Axis
    const result = [...transformPathsToOcs([p], ocs)];
    const p0 = result[0]!;
    expect(ocs.fromWcs([0, 1, 1]).isEqual(p0.start)).toBe(true);
    expect(ocs.fromWcs([0, 1, 3]).isEqual(p0.at(0).end as Vec3)).toBe(true);
  });
});

describe("TestPreciseBoundingBox", () => {
  it("empty path", () => {
    const result = preciseBbox(new Path());
    expect(result.hasData).toBe(false);
  });

  it("line to", () => {
    const p = new Path();
    p.lineTo([1, 2, 3]);
    const result = preciseBbox(p);
    expect(result.size.isEqual([1, 2, 3])).toBe(true);
  });

  it("curve3 to", () => {
    const p = new Path();
    p.curve3To([2, 0], [1, 1]); // end, ctrl
    const result = preciseBbox(p);
    expectApprox(result.extmax.y, 0.5); // parabola
  });

  it("curve4 to", () => {
    const p = new Path();
    p.curve4To([2, 0], [0, 1], [2, 1]); // end, ctrl1, ctrl2
    const result = preciseBbox(p);
    expectApprox(result.extmax.y, 0.75);
  });

  it("move to", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([1, 2, 3]);
    p.lineTo([1, 0, 0]);
    const result = preciseBbox(p);
    expect(result.size.isEqual([1, 2, 3])).toBe(true);
  });
});

describe("TestBoundingBox", () => {
  it("empty paths", () => {
    const result = bbox([]);
    expect(result.hasData).toBe(false);
  });

  it("one path", () => {
    const p = new Path();
    p.lineTo([1, 2, 3]);
    expect(bbox([p]).size.isEqual([1, 2, 3])).toBe(true);
  });

  it("two path", () => {
    const p1 = new Path();
    p1.lineTo([1, 2, 3]);
    const p2 = new Path();
    p2.lineTo([-3, -2, -1]);
    expect(bbox([p1, p2]).size.isEqual([4, 4, 4])).toBe(true);
  });

  function quadratic(): Path {
    const p = new Path();
    p.curve3To([2, 0], [1, 1]);
    return p;
  }

  it("not precise box", () => {
    const result = bbox([quadratic()], true);
    expectApprox(result.extmax.y, 1); // control point
  });

  it("precise box", () => {
    const result = bbox([quadratic()], false);
    expectApprox(result.extmax.y, 0.5); // parabola
  });
});

function spath(): Path {
  const p = new Path();
  p.lineTo([1, 2, 3]);
  return p;
}

describe("TestFitPathsIntoBoxUniformScaling", () => {
  it("empty paths", () => {
    expect(fitPathsIntoBox([], [0, 0, 0])).toEqual([]);
  });

  it("uniform stretch paths limited by z", () => {
    const result = fitPathsIntoBox([spath()], [6, 6, 6]);
    const box = bbox(result);
    expect(box.size.isEqual([2, 4, 6])).toBe(true);
  });

  it("uniform stretch paths limited by y", () => {
    const result = fitPathsIntoBox([spath()], [6, 3, 6]);
    const box = bbox(result);
    // stretch factor: 1.5
    expect(box.size.isEqual([1.5, 3, 4.5])).toBe(true);
  });

  it("uniform stretch paths limited by x", () => {
    const result = fitPathsIntoBox([spath()], [1.2, 6, 6]);
    const box = bbox(result);
    // stretch factor: 1.2
    expect(box.size.isclose([1.2, 2.4, 3.6])).toBe(true);
  });

  it("uniform shrink paths", () => {
    const result = fitPathsIntoBox([spath()], [1.5, 1.5, 1.5]);
    const box = bbox(result);
    expect(box.size.isclose([0.5, 1, 1.5])).toBe(true);
  });

  it("project into xy", () => {
    const result = fitPathsIntoBox([spath()], [6, 6, 0]);
    const box = bbox(result);
    // z-axis is also ignored by extent detection, scaling factor = 3x
    expect(box.size.isclose([3, 6, 0])).toBe(true);
  });

  it("project into xz", () => {
    const result = fitPathsIntoBox([spath()], [6, 0, 6]);
    const box = bbox(result);
    expect(box.size.isclose([2, 0, 6])).toBe(true);
  });

  it("project into yz", () => {
    const result = fitPathsIntoBox([spath()], [0, 6, 6]);
    const box = bbox(result);
    expect(box.size.isclose([0, 4, 6])).toBe(true);
  });

  it("invalid target size", () => {
    expect(() => fitPathsIntoBox([spath()], [0, 0, 0])).toThrow();
  });
});

describe("TestFitPathsIntoBoxNonUniformScaling", () => {
  it("non uniform stretch paths", () => {
    const result = fitPathsIntoBox([spath()], [8, 7, 6], false);
    const box = bbox(result);
    expect(box.size.isEqual([8, 7, 6])).toBe(true);
  });

  it("non uniform shrink paths", () => {
    const result = fitPathsIntoBox([spath()], [1.5, 1.5, 1.5], false);
    const box = bbox(result);
    expect(box.size.isEqual([1.5, 1.5, 1.5])).toBe(true);
  });

  it("project into xy", () => {
    const result = fitPathsIntoBox([spath()], [6, 6, 0], false);
    const box = bbox(result);
    expect(box.size.isEqual([6, 6, 0])).toBe(true);
  });

  it("project into xz", () => {
    const result = fitPathsIntoBox([spath()], [6, 0, 6], false);
    const box = bbox(result);
    expect(box.size.isEqual([6, 0, 6])).toBe(true);
  });

  it("project into yz", () => {
    const result = fitPathsIntoBox([spath()], [0, 6, 6], false);
    const box = bbox(result);
    expect(box.size.isEqual([0, 6, 6])).toBe(true);
  });
});

describe("TestPathToBsplineAndVertices", () => {
  it("empty path", () => {
    const result = [...toBsplinesAndVertices(new Path())];
    expect(result).toEqual([]);
  });

  it("only vertices", () => {
    const p = fromVertices([
      [1, 0],
      [2, 0],
      [3, 1],
    ]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(1);
    expect((result[0] as Vec3[]).length).toBe(3);
  });

  it("one quadratic bezier", () => {
    const p = new Path();
    p.curve3To([4, 0], [2, 2]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(1);
    const cpnts = (result[0] as BSpline).controlPoints;
    // A quadratic bezier is converted to a cubic bezier curve, which has a
    // precise cubic B-spline representation.
    expect(cpnts.length).toBe(4);
    expect(cpnts[0]!.isEqual([0, 0])).toBe(true);
    expect(cpnts[3]!.isEqual([4, 0])).toBe(true);
  });

  it("one cubic bezier", () => {
    const p = new Path();
    p.curve4To([4, 0], [1, 2], [3, 2]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(1);
  });

  it("adjacent cubic beziers with G1 continuity", () => {
    const p = new Path();
    p.curve4To([4, 0], [1, 2], [3, 2]);
    p.curve4To([8, 0], [5, -2], [7, -2]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(1);
  });

  it("adjacent cubic beziers without G1 continuity", () => {
    const p = new Path();
    p.curve4To([4, 0], [1, 2], [3, 2]);
    p.curve4To([8, 0], [5, 2], [7, 2]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(2);
  });

  it("multiple segments", () => {
    const p = new Path();
    p.curve4To([4, 0], [1, 2], [3, 2]);
    p.lineTo([6, 0]);
    p.curve3To([8, 0], [7, 1]);
    const result = [...toBsplinesAndVertices(p)];
    expect(result.length).toBe(3);
  });
});

describe("TestToEntityConverter", () => {
  function makePath0(): Path {
    const p = new Path();
    p.lineTo([4, 0, 0]);
    p.curve4To([0, 0, 0], [3, 1, 1], [1, 1, 1]);
    return p;
  }

  function makePath1(): Path {
    const p = new Path([0, 0, 1]);
    p.curve4To([4, 0, 1], [1, 1, 1], [3, 1, 1]);
    return p;
  }

  it("empty to_polylines3d", () => {
    expect([...toPolylines3d([])]).toEqual([]);
  });

  it("to_polylines3d", () => {
    const polylines = [...toPolylines3d(makePath0())];
    expect(polylines.length).toBe(1);
    const p0 = polylines[0]!;
    expect(p0.dxftype()).toBe("POLYLINE");
    expect(p0.is3dPolyline).toBe(true);
    expect(p0.length).toBe(18);
    expect(p0.vertices[0]!.dxf.location.isEqual([0, 0, 0])).toBe(true);
    expect(p0.vertices[p0.vertices.length - 1]!.dxf.location.isEqual([0, 0, 0])).toBe(
      true,
    );
  });

  it("empty to_lines", () => {
    expect([...toLines([])]).toEqual([]);
  });

  it("to_lines", () => {
    const lines = [...toLines(makePath0())];
    expect(lines.length).toBe(17);
    const l0 = lines[0]!;
    expect(l0.dxftype()).toBe("LINE");
    expect(l0.dxf.start.isEqual([0, 0, 0])).toBe(true);
    expect(l0.dxf.end.isEqual([4, 0, 0])).toBe(true);
  });

  it("empty to_lwpolyline", () => {
    expect([...toLwpolylines([])]).toEqual([]);
  });

  it("empty path to_lwpolyline", () => {
    expect([...toLwpolylines([new Path()])]).toEqual([]);
  });

  it("to_lwpolylines", () => {
    const polylines = [...toLwpolylines(makePath0())];
    expect(polylines.length).toBe(1);
    const p0 = polylines[0]!;
    expect(p0.dxftype()).toBe("LWPOLYLINE");
    expect([...p0.at(0)]).toEqual([0, 0, 0, 0, 0]); // x, y, swidth, ewidth, bulge
    expect([...p0.at(-1)]).toEqual([0, 0, 0, 0, 0]);
  });

  it("to_lwpolylines with wcs elevation", () => {
    const polylines = [...toLwpolylines(makePath1())];
    const p0 = polylines[0]!;
    expect(p0.dxf.elevation).toBe(1);
  });

  it("to_lwpolylines with ocs", () => {
    const m = Matrix44.xRotate(Math.PI / 4);
    const path = makePath1().transform(m);
    const extrusion = m.transform([0, 0, 1]);
    const polylines = [...toLwpolylines(path, { extrusion })];
    const p0 = polylines[0]!;
    expectApprox(p0.dxf.elevation as number, 1);
    expect((p0.dxf.extrusion as Vec3).isclose(extrusion)).toBe(true);
    const first = [...p0.at(0)];
    [0, 0, 0, 0, 0].forEach((v, i) => expectApprox(first[i]!, v, 1e-6, 1e-12));
    const last = [...p0.at(-1)];
    [4, 0, 0, 0, 0].forEach((v, i) => expectApprox(last[i]!, v, 1e-6, 1e-12));
  });

  it("multi path to_lwpolylines", () => {
    const path = new Path();
    path.lineTo([1, 0, 0]);
    path.moveTo([2, 0, 0]);
    path.lineTo([3, 0, 0]);
    const polylines = [...toLwpolylines(path)];
    expect(polylines.length).toBe(2);
    expect(polylines[0]!.length).toBe(2);
    expect(polylines[1]!.length).toBe(2);
  });

  it("empty to_polylines2d", () => {
    expect([...toPolylines2d([])]).toEqual([]);
  });

  it("to_polylines2d", () => {
    const polylines = [...toPolylines2d(makePath0())];
    expect(polylines.length).toBe(1);
    const p0 = polylines[0]!;
    expect(p0.dxftype()).toBe("POLYLINE");
    expect(p0.is2dPolyline).toBe(true);
    expect(p0.vertices[0]!.dxf.location.isEqual([0, 0, 0])).toBe(true);
    expect(p0.vertices.at(-1)!.dxf.location.isEqual([0, 0, 0])).toBe(true);
  });

  it("to_polylines2d with wcs elevation", () => {
    const polylines = [...toPolylines2d(makePath1())];
    const p0 = polylines[0]!;
    expect((p0.dxf.elevation as Vec3).isEqual([0, 0, 1])).toBe(true);
  });

  it("to_polylines2d with ocs", () => {
    const m = Matrix44.xRotate(Math.PI / 4);
    const path = makePath1().transform(m);
    const extrusion = m.transform([0, 0, 1]);
    const polylines = [...toPolylines2d(path, { extrusion })];
    const p0 = polylines[0]!;
    expect((p0.dxf.elevation as Vec3).isclose([0, 0, 1])).toBe(true);
    expect((p0.dxf.extrusion as Vec3).isclose(extrusion)).toBe(true);
    expect(p0.vertices[0]!.dxf.location.isclose([0, 0, 1])).toBe(true);
    expect(p0.vertices.at(-1)!.dxf.location.isclose([4, 0, 1])).toBe(true);
  });

  it("empty to_hatches", () => {
    expect([...toHatches([])]).toEqual([]);
  });

  it("to poly path hatches", () => {
    const hatches = [...toHatches(makePath0(), { edgePath: false })];
    expect(hatches.length).toBe(1);
    const h0 = hatches[0]!;
    expect(h0.dxftype()).toBe("HATCH");
    expect(h0.paths.length).toBe(1);
  });

  it("to poly path hatches with wcs elevation", () => {
    const hatches = [...toHatches(makePath1(), { edgePath: false })];
    const ho = hatches[0]!;
    expect((ho.dxf.elevation as Vec3).isclose([0, 0, 1])).toBe(true);
  });

  it("to poly path hatches with ocs", () => {
    const m = Matrix44.xRotate(Math.PI / 4);
    const path = makePath1().transform(m);
    const extrusion = m.transform([0, 0, 1]);
    const hatches = [...toHatches(path, { edgePath: false, extrusion })];
    const h0 = hatches[0]!;
    expect((h0.dxf.elevation as Vec3).isclose([0, 0, 1])).toBe(true);
    expect((h0.dxf.extrusion as Vec3).isclose(extrusion)).toBe(true);
    const polypath0 = h0.paths.at(0) as unknown as {
      vertices: Array<readonly number[]>;
    };
    expect(polypath0.vertices[0]!.every((a) => Math.abs(a) < 1e-12)).toBe(true);
    expect(
      polypath0.vertices[polypath0.vertices.length - 1]!.every(
        (a) => Math.abs(a) < 1e-12,
      ),
    ).toBe(true);
  });

  it("to edge path hatches", () => {
    const hatches = [...toHatches(makePath0(), { edgePath: true })];
    expect(hatches.length).toBe(1);
    const h0 = hatches[0]!;
    expect(h0.dxftype()).toBe("HATCH");
    expect(h0.paths.length).toBe(1);
    const edgePath = h0.paths.at(0) as EdgePath;
    expect(edgePath.type).toBe(BoundaryPathType.EDGE);
    const [line, spline] = edgePath.edges as [LineEdge, SplineEdge];
    expect(line.type).toBe(EdgeType.LINE);
    expect(line.start.isEqual([0, 0])).toBe(true);
    expect(line.end.isEqual([4, 0])).toBe(true);
    expect(spline.type).toBe(EdgeType.SPLINE);
    expect(
      closeVectors(spline.control_points, [
        [4, 0],
        [3, 1],
        [1, 1],
        [0, 0],
      ]),
    ).toBe(true);
  });

  it("to_splines_and_polylines", () => {
    const entities = [...toSplinesAndPolylines([makePath0()])];
    expect(entities.length).toBe(2);
    const polyline = entities[0]! as unknown as {
      dxftype(): string;
      vertices: Array<{ dxf: { location: Vec3 } }>;
    };
    const spline = entities[1]! as unknown as {
      dxftype(): string;
      controlPoints: Iterable<number[]>;
    };
    expect(polyline.dxftype()).toBe("POLYLINE");
    expect(spline.dxftype()).toBe("SPLINE");
    expect(polyline.vertices[0]!.dxf.location.isclose([0, 0])).toBe(true);
    expect(polyline.vertices[1]!.dxf.location.isclose([4, 0])).toBe(true);
    expect(
      closeVectors(Vec3.list(spline.controlPoints), [
        [4, 0, 0],
        [3, 1, 1],
        [1, 1, 1],
        [0, 0, 0],
      ]),
    ).toBe(true);
  });

  it("to_mpolygons returns expected dxf type", () => {
    // Works internally like to_hatches() but with polyline paths as
    // boundaries only.
    const polygons = [
      ...toMpolygons(makePath0(), {
        dxfattribs: {
          color: 6, // boundary line color
          fill_color: 1,
        },
      }),
    ];
    expect(polygons.length).toBe(1);
    const mp = polygons[0]!;
    expect(mp.dxftype()).toBe("MPOLYGON");
    expect(mp.paths.length).toBe(1);
    expect(mp.dxf.color).toBe(6);
    expect(mp.dxf.fill_color).toBe(1);
  });
});

// Issue #224 regression test
function makeIssue224Ellipse() {
  const layout = new VirtualLayout();
  return layout.addEllipse([1999.488177113287, -1598.02265357955, 0.0], [629.968069297, 0.0, 0.0], 0.495263197, -1.261396328799999, -0.2505454928, {
    layer: "0",
    linetype: "Continuous",
    color: 3,
    extrusion: [0.0, 0.0, -1.0],
  });
}

it("to_multi_path", () => {
  const p0 = new Path([1, 0, 0]);
  p0.lineTo([2, 0, 0]);
  p0.moveTo([3, 0, 0]); // will be replaced by move_to(4, 0, 0)
  const p1 = new Path([4, 0, 0]);
  p1.lineTo([5, 0, 0]);
  p1.moveTo([6, 0, 0]);
  const path = toMultiPath([p0, p1]);
  expect(path.hasSubPaths).toBe(true);
  expect(path.start.isEqual([1, 0, 0])).toBe(true);
  expect((path.end as Vec3).isEqual([6, 0, 0])).toBe(true);
  expect(path.at(1).type).toBe(Command.MOVE_TO);
  expect((path.at(1).end as Vec3).isEqual([4, 0, 0])).toBe(true);
});

it("to_multi_path ignores empty paths", () => {
  const p0 = new Path([1, 0, 0]);
  p0.lineTo([2, 0, 0]);
  const empty = new Path([100, 0, 0]);
  const path = toMultiPath([p0, empty]);
  expect(path.length).toBe(1);
  expect(path.hasSubPaths).toBe(false);
  expect((path.end as Vec3).isclose([2, 0, 0])).toBe(true);
});

it("single_paths from a single path object", () => {
  const p = new Path([1, 0, 0]);
  expect([...singlePaths([p])].length).toBe(1);
});

it("single_paths from a multi path object", () => {
  const p = new Path([1, 0, 0]);
  p.lineTo([2, 0, 0]); // 1st sub-path
  p.moveTo([3, 0, 0]); // 2nd sub-path
  p.lineTo([4, 0, 0]);
  p.moveTo([5, 0, 0]); // 3rd sub-path
  const paths = [...singlePaths([p])];
  expect(paths.length).toBe(3);
});

it("issue 224 end points", () => {
  const ellipse = makeIssue224Ellipse();
  const p = makePath(ellipse);

  expect(ellipse.startPoint.isclose(p.start)).toBe(true);
  expect(ellipse.endPoint.isclose(p.end)).toBe(true);

  // end point locations measured in BricsCAD:
  expect(ellipse.startPoint.isclose([2191.3054, -1300.8375], 1e-9, 1e-4)).toBe(true);
  expect(ellipse.endPoint.isclose([2609.787, -1520.6677], 1e-9, 1e-4)).toBe(true);
});

it("issue 494 make_path from spline defined by fit points and tangents", () => {
  const spline = makePath494Spline();
  const p = makePath(spline);
  expect(p.length > 0).toBe(true);
});

describe("TestAllLinesToCurveConverter", () => {
  it("create a curve3 command", () => {
    let path = new Path();
    path.lineTo([1, 0]);
    path = linesToCurve3(path);
    expect(path.at(0).type).toBe(Command.CURVE3_TO);
  });

  it("create a curve4 command", () => {
    let path = new Path();
    path.lineTo([1, 0]);
    path = linesToCurve4(path);
    expect(path.at(0).type).toBe(Command.CURVE4_TO);
  });

  it.each([linesToCurve3, linesToCurve4])(
    "line to curve creates a linear segment",
    (func) => {
      const v1 = 1,
        v2 = 2;
      let path = new Path([v1, v1, v1]);
      path.lineTo([v2, v2, v2]);
      path = func(path);
      const vertices = [...path.flattening(1)];
      expect(vertices.length > 2).toBe(true);
      expect(
        vertices.every(
          (v) =>
            Math.abs(v.x - v.y) < 1e-9 * Math.max(Math.abs(v.x), Math.abs(v.y)) + 1e-12 &&
            Math.abs(v.x - v.z) < 1e-9 * Math.max(Math.abs(v.x), Math.abs(v.z)) + 1e-12,
        ),
      ).toBe(true);
    },
  );

  it("remove line segments of zero length at the start", () => {
    let path = new Path();
    path.lineTo([0, 0]); // line segment of length==0 should be removed
    path.lineTo([1, 0]);
    path = linesToCurve4(path);
    expect(path.length).toBe(1);
    expect(path.start.isEqual([0, 0])).toBe(true);
    expect(path.at(0).type).toBe(Command.CURVE4_TO);
    expect((path.at(0).end as Vec3).isEqual([1, 0])).toBe(true);
  });

  it("remove line segments of zero length between commands", () => {
    let path = new Path();
    path.lineTo([1, 0]);
    path.lineTo([1, 0]); // line segment of length==0 should be removed
    path.lineTo([2, 0]);
    path = linesToCurve4(path);
    expect(path.length).toBe(2);
    expect(path.start.isEqual([0, 0])).toBe(true);
    expect(path.at(0).type).toBe(Command.CURVE4_TO);
    expect((path.at(0).end as Vec3).isEqual([1, 0])).toBe(true);
    expect(path.at(1).type).toBe(Command.CURVE4_TO);
    expect((path.at(1).end as Vec3).isEqual([2, 0])).toBe(true);
  });

  it("remove line segments of zero length at the end", () => {
    let path = new Path();
    path.lineTo([1, 0]);
    path.lineTo([1, 0]); // line segment of length==0 should be removed
    path = linesToCurve4(path);
    expect(path.length).toBe(1);
    expect(path.start.isEqual([0, 0])).toBe(true);
    expect(path.at(0).type).toBe(Command.CURVE4_TO);
    expect((path.at(0).end as Vec3).isEqual([1, 0])).toBe(true);
  });

  it("does not remove a line representing a single point", () => {
    let path = new Path([1, 0]);
    path.lineTo([1, 0]); // represents the point (1, 0)
    path = linesToCurve4(path);
    expect(path.length).toBe(1);
    expect(path.at(0).type).toBe(Command.LINE_TO);
  });

  it.each([
    [0, 1e-11], // uses absolute tolerance of 1e-12 near zero!
    [10, 1e-8], // uses relative tolerance of 1e-9 away from zero!
  ])("for very short line segments", (start, delta) => {
    let path = new Path([start, 0, 0]);
    path.lineTo([start + delta, 0, 0]);
    path = linesToCurve4(path);
    expect(path.length).toBe(1);
    expect(path.at(0).type).toBe(Command.CURVE4_TO);
    expect([...path.flattening(1)].length > 3).toBe(true);
  });

  it.each([
    [0, 1e-12], // uses absolute tolerance of 1e-12 near zero!
    [10, 1e-9], // uses relative tolerance of 1e-9 away from zero!
  ])("which length is too short to create a curve", (start, delta) => {
    let path = new Path([start, 0, 0]);
    path.lineTo([start + delta, 0, 0]);
    path = linesToCurve4(path);
    expect(path.length).toBe(1);
    // should not remove a single line segment representing a point
    expect(path.at(0).type).toBe(Command.LINE_TO);
    expect([...path.flattening(1)].length).toBe(2);
  });
});

describe("TestIsRectangular", () => {
  it("empty path", () => {
    expect(isRectangular(new Path())).toBe(false);
  });

  it("less than four corners", () => {
    const p = fromVertices([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    expect(isRectangular(p)).toBe(false);
  });

  it("open square", () => {
    const p = fromVertices([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect(isRectangular(p)).toBe(true);
  });

  it("closed square", () => {
    const p = fromVertices([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]);
    expect(isRectangular(p)).toBe(true);
  });

  it("rectangle", () => {
    const p = fromVertices([
      [0, 0],
      [2, 0],
      [2, 1],
      [0, 1],
    ]);
    expect(isRectangular(p)).toBe(true);
  });

  it("parallelogram", () => {
    const p = fromVertices([
      [0, 0],
      [2, 0],
      [3, 1],
      [1, 1],
    ]);
    expect(isRectangular(p)).toBe(false);
  });

  it("non aligned square", () => {
    const p = fromVertices(forms.rotate(forms.square(2), 30));
    expect(isRectangular(p, false)).toBe(true);
  });
});

it("polyline with bulge value greater one", () => {
  const msp = new VirtualLayout();
  const pline = msp.addLwpolyline([
    [0, 0, 0, 0, 2],
    [1, 0],
  ]);
  const p = makePath(pline, { segments: 12 });
  expect(p.length).toBe(4);
});

// --- helpers requiring entity construction ------------------------------------

function makePath494Spline() {
  const spline = Spline.new({
    dxfattribs: {
      degree: 3,
      start_tangent: [0.9920663924871818, 0.1257150464243202, 0.0],
      end_tangent: [0.9999448476387669, -0.0105024606965807, 0.0],
    },
  }) as Spline;
  spline.fitPoints = [
    [209.5080107190219, 206.963463282597, 0.0],
    [209.55254921431026, 206.96662062623636, 0.0],
  ];
  return spline;
}
