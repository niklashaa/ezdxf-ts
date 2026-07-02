// Port of upstream/tests/test_02_dxf_graphics/test_249_boundary_paths.py
//  Copyright (c) 2021-2024, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3, Vec2 } from "../../src/math/index.js";
import {
  BoundaryPaths,
  BoundaryPathType,
  EdgeType,
  PolylinePath,
  EdgePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
} from "../../src/entities/index.js";
import { expectApprox } from "../helpers.js";

function eqVec(v: Vec2, x: number, y: number): void {
  expect(v.isEqual([x, y])).toBe(true);
}

it("test add polyline path", () => {
  const paths = new BoundaryPaths();
  const newPath = paths.addPolylinePath([
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 0],
  ]) as PolylinePath;
  expect(newPath.type).toBe(BoundaryPathType.POLYLINE);
  expect(newPath.vertices.length).toBe(4);

  // now check the created entity
  expect(paths.length).toBe(1);
  const path = paths.at(0) as PolylinePath;
  expect(path.type).toBe(BoundaryPathType.POLYLINE);
  expect(path.vertices.length).toBe(4);
  // vertex format: x, y, bulge_value
  expect(path.vertices[0]).toEqual([0, 0, 0]);
  expect(path.vertices[3]).toEqual([1, 0, 0]);
  expect(Number(path.is_closed)).toBe(1);
});

it("test add edge path", () => {
  const paths = new BoundaryPaths();
  const path = paths.addEdgePath();
  expect(path.type).toBe(BoundaryPathType.EDGE);
  expect(paths.hasEdgePaths).toBe(true);

  path.addLine([0, 0], [10, 0]);
  path.addArc([10, 5], 5, 270, 450, true);
  path.addEllipse([5, 10], [5, 0], 0.2, 0, 180);
  path.addLine([10, 0], [0, 0]);

  const p = paths.at(-1) as EdgePath;
  let edge = p.edges[0] as LineEdge;
  expect(edge.type).toBe(EdgeType.LINE);
  eqVec(edge.start, 0, 0);
  eqVec(edge.end, 10, 0);

  const arc = p.edges[1] as ArcEdge;
  expect(arc.type).toBe(EdgeType.ARC);
  eqVec(arc.center, 10, 5);
  expect(arc.radius).toBe(5);
  expect(arc.start_angle).toBe(270);
  expect(arc.end_angle).toBe(450);
  expect(arc.ccw).toBe(true);

  const ellipse = p.edges[2] as EllipseEdge;
  expect(ellipse.type).toBe(EdgeType.ELLIPSE);
  eqVec(ellipse.center, 5, 10);
  eqVec(ellipse.major_axis, 5, 0);
  expect(ellipse.ratio).toBe(0.2);
  expect(ellipse.start_angle).toBe(0);
  expect(ellipse.end_angle).toBe(180);
  expect(ellipse.ccw).toBe(true);

  edge = p.edges[3] as LineEdge;
  expect(edge.type).toBe(EdgeType.LINE);
  eqVec(edge.start, 10, 0);
  eqVec(edge.end, 0, 0);
});

it("test polyline path with arcs to edge path", () => {
  const paths = new BoundaryPaths();
  paths.addPolylinePath([
    [0, 0],
    [10, 0, 1],
    [10, 4],
    [0, 4, -1],
    [0, 0],
  ]);
  paths.polylineToEdgePaths();
  const path = paths.at(0) as EdgePath;
  expect(path.type).toBe(BoundaryPathType.EDGE);

  let line = path.edges[0] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  eqVec(line.start, 0, 0);
  eqVec(line.end, 10, 0);

  // counter-clockwise arc edge
  let arc = path.edges[1] as ArcEdge;
  expect(arc.type).toBe(EdgeType.ARC);
  expect(arc.center.isclose([10, 2])).toBe(true);
  expectApprox(arc.start_angle, 270);
  expectApprox(arc.end_angle, 90);
  expect(arc.ccw).toBe(true);

  line = path.edges[2] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  eqVec(line.start, 10, 4);
  eqVec(line.end, 0, 4);

  // clockwise arc edge
  arc = path.edges[3] as ArcEdge;
  expect(arc.type).toBe(EdgeType.ARC);
  expect(arc.center.isclose([0, 2])).toBe(true);
  // angles are in counter-clockwise order
  expectApprox(arc.start_angle, 270);
  expectApprox(arc.end_angle, 90);
  // but ccw flag forces clockwise DXF export
  expect(arc.ccw).toBe(false);
});

it("test arc to ellipse edges", () => {
  const paths = new BoundaryPaths();
  paths.addPolylinePath(
    [
      [0, 0, 1],
      [10, 0],
      [10, 10, -0.5],
      [0, 10],
    ],
    true,
  );

  paths.polylineToEdgePaths();
  const path = paths.at(0) as EdgePath;
  expect(path.type).toBe(BoundaryPathType.EDGE);

  paths.arcEdgesToEllipseEdges();

  let edge = path.edges[0] as EllipseEdge;
  expect(edge.type).toBe(EdgeType.ELLIPSE);
  eqVec(edge.center, 5, 0);
  eqVec(edge.major_axis, 5, 0);
  expect(edge.ratio).toBe(1.0);

  let line = path.edges[1] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  eqVec(line.start, 10, 0);
  eqVec(line.end, 10, 10);

  edge = path.edges[2] as EllipseEdge;
  expect(edge.type).toBe(EdgeType.ELLIPSE);
  expect(edge.ratio).toBe(1.0);

  line = path.edges[3] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  eqVec(line.start, 0, 10);
  eqVec(line.end, 0, 0);
});

it("test ellipse edges to spline edges", () => {
  const paths = new BoundaryPaths();
  paths.addPolylinePath(
    [
      [0, 0, 1],
      [10, 0],
      [10, 10, -0.5],
      [0, 10],
    ],
    true,
  );
  paths.allToSplineEdges(32);
  const path = paths.at(0) as EdgePath;

  let edge = path.edges[0] as SplineEdge;
  expect(edge.type).toBe(EdgeType.SPLINE);
  expect(edge.control_points[0]!.isclose([0, 0])).toBe(true);
  expect(edge.control_points[edge.control_points.length - 1]!.isclose([10, 0])).toBe(true);

  edge = path.edges[2] as SplineEdge;
  expect(edge.type).toBe(EdgeType.SPLINE);
  expect(new Vec3(10, 10).isclose(edge.control_points[0]!)).toBe(true);
  expect(
    new Vec3(0, 10).isclose(edge.control_points[edge.control_points.length - 1]!),
  ).toBe(true);
});

function addEdgePath(paths: BoundaryPaths): void {
  const path = paths.addEdgePath();
  path.addLine([0, 0], [1, 0]);
  path.addLine([1, 0], [1, 1]);
  path.addLine([1, 1], [0, 1]);
  path.addLine([0, 1], [0, 0]);
}

// PORT: edge_to_polyline_paths needs the not-yet ported ezdxf.path module (phase 5).
it.skip("test edge to polyline paths (needs ezdxf.path, phase 5)", () => {
  const paths = new BoundaryPaths();
  addEdgePath(paths);
  paths.edgeToPolylinePaths(0.1);
  const path = paths.at(0) as PolylinePath;
  expect(path.type).toBe(BoundaryPathType.POLYLINE);
  expect(path.hasBulge()).toBe(false);
  expect(path.vertices.length).toBe(5);
});

describe("TestValidatingBoundaryPaths", () => {
  it("test spline edge has valid knot count", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    const spline = edgePath.addSpline({
      controlPoints: [
        [0, 0],
        [1, 1],
        [2, 0],
        [3, 1],
      ],
      knotValues: [1, 2, 3, 4, 5, 6, 7, 8],
    });
    expect(spline.isValid()).toBe(true);

    spline.knot_values = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    expect(spline.isValid()).toBe(false);
    spline.knot_values = [0, 0, 0, 0];
    expect(spline.isValid()).toBe(false);

    expect(paths.isValid()).toBe(false);
  });

  it("test spline edge has enough control points", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    const spline = edgePath.addSpline({
      controlPoints: [
        [0, 0],
        [1, 1],
        [2, 0],
      ],
      knotValues: [1, 2, 3, 4, 5, 6, 7], // correct degree + count + 1!
    });
    expect(spline.isValid()).toBe(false);
  });

  it("test spline edge has enough fit points", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    const spline = edgePath.addSpline({
      fitPoints: [
        [0, 0],
        [1, 1],
        [2, 0],
      ],
    });
    expect(spline.isValid()).toBe(true);
    spline.fit_points = [new Vec2(0, 0)];
    expect(spline.isValid()).toBe(false);
  });
});

it("test real start point of arc edge", () => {
  const paths = new BoundaryPaths();
  const edgePath = paths.addEdgePath();
  let arcEdge = edgePath.addArc([1, 0], 1, 0, 180, true);
  expect(arcEdge.realStartPoint.isclose([2, 0])).toBe(true);
  arcEdge = edgePath.addArc([1, 0], 1, 0, 180, false);
  expect(arcEdge.realStartPoint.isclose([0, 0])).toBe(true);
});

it("test real start point of ellipse edge", () => {
  const paths = new BoundaryPaths();
  const edgePath = paths.addEdgePath();
  let arcEdge = edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180, true);
  expect(arcEdge.realStartPoint.isclose([2, 0])).toBe(true);
  arcEdge = edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180, false);
  expect(arcEdge.realStartPoint.isclose([0, 0])).toBe(true);
});

it("test real end point of arc edge", () => {
  const paths = new BoundaryPaths();
  const edgePath = paths.addEdgePath();
  let arcEdge = edgePath.addArc([1, 0], 1, 0, 180, true);
  expect(arcEdge.realEndPoint.isclose([0, 0])).toBe(true);
  arcEdge = edgePath.addArc([1, 0], 1, 0, 180, false);
  expect(arcEdge.realEndPoint.isclose([2, 0])).toBe(true);
});

it("test real end point of ellipse edge", () => {
  const paths = new BoundaryPaths();
  const edgePath = paths.addEdgePath();
  let arcEdge = edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180, true);
  expect(arcEdge.realEndPoint.isclose([0, 0])).toBe(true);
  arcEdge = edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180, false);
  expect(arcEdge.realEndPoint.isclose([2, 0])).toBe(true);
});

describe("TestCloseGapsOfEdgePaths", () => {
  it("test gap between line edges", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addLine([0, 0], [1, 0]);
    edgePath.addLine([1.1, 0], [1, 1]);
    edgePath.addLine([1, 1], [0, 0]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(4);
  });

  it("test gap between last and first line", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addLine([0, 0], [1, 0]);
    edgePath.addLine([1, 0], [1, 1]);
    edgePath.addLine([1, 1], [0, 0.1]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(4);
  });

  it("test gap between arc and line ccw", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addArc([1, 0], 1, 0, 180);
    edgePath.addLine([0, 0], [1.9, 0]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(3);
  });

  it("test gap between arc and line cw", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addArc([1, 0], 1, 0, 180, false);
    edgePath.addLine([1.9, 0], [0, 0]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(3);
  });

  it("test gap between ellipse and line ccw", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180);
    edgePath.addLine([0, 0], [1.9, 0]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(3);
  });

  it("test gap between ellipse and line cw", () => {
    const paths = new BoundaryPaths();
    const edgePath = paths.addEdgePath();
    edgePath.addEllipse([1, 0], [1, 0], 1, 0, 180, false);
    edgePath.addLine([1.9, 0], [0, 0]);
    edgePath.closeGaps(0.01);
    expect(edgePath.edges.length).toBe(3);
  });
});
