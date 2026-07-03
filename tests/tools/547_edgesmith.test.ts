// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_05_tools/test_547_edgesmith.py
import { describe, it, expect } from "vitest";
import * as es from "../../src/edgesmith.js";
import * as em from "../../src/edgeminer.js";
import {
  Circle,
  Arc,
  Ellipse,
  LWPolyline,
  Spline,
} from "../../src/entities/index.js";
import { fitPointsToCadCv } from "../../src/math/index.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import { pyRound } from "../../src/python.js";

function newCircle(radius: number): Circle {
  const circle = Circle.new() as unknown as Circle;
  circle.dxf.radius = radius;
  return circle;
}

function newArc(radius: number, startAngle: number, endAngle: number): Arc {
  const arc = Arc.new() as unknown as Arc;
  arc.dxf.radius = radius;
  arc.dxf.start_angle = startAngle;
  arc.dxf.end_angle = endAngle;
  return arc;
}

function newEllipse(
  ratio: number,
  startParam: number,
  endParam: number,
): Ellipse {
  const ellipse = Ellipse.new() as unknown as Ellipse;
  ellipse.dxf.major_axis = [1, 0];
  ellipse.dxf.ratio = ratio;
  ellipse.dxf.start_param = startParam;
  ellipse.dxf.end_param = endParam;
  return ellipse;
}

it("test_circle_is_a_closed_entity", () => {
  expect(es.isClosedEntity(newCircle(1))).toBe(true);
});

it("test_circle_of_radius_0_is_not_a_closed_entity", () => {
  expect(es.isClosedEntity(newCircle(0))).toBe(false);
});

describe.each([
  [0, 180],
  [0, 0],
  [180, 180],
  [360, 360],
])("test_open_arc_is_not_a_closed_entity", (start, end) => {
  it(`start=${start} end=${end}`, () => {
    expect(es.isClosedEntity(newArc(1, start, end))).toBe(false);
  });
});

describe.each([
  [0, 360],
  [360, 0],
  [180, -180],
])("test_closed_arc_is_a_closed_entity", (start, end) => {
  it(`start=${start} end=${end}`, () => {
    expect(es.isClosedEntity(newArc(1, start, end))).toBe(true);
  });
});

describe.each([
  [0, Math.PI],
  [0, 0],
  [Math.PI, Math.PI],
  [Math.PI * 2, Math.PI * 2],
])("test_open_ellipse_is_not_a_closed_entity", (start, end) => {
  it(`start=${start} end=${end}`, () => {
    expect(es.isClosedEntity(newEllipse(1, start, end))).toBe(false);
  });
});

describe.each([
  [0, Math.PI * 2],
  [Math.PI * 2, 0],
  [Math.PI, -Math.PI],
])("test_closed_ellipse_is_a_closed_entity", (start, end) => {
  it(`start=${start} end=${end}`, () => {
    expect(es.isClosedEntity(newEllipse(1, start, end))).toBe(true);
  });
});

// Note: Ellipses with major_axis == (0, 0, 0) are not valid.

it("test_closed_lwpolyline_is_a_closed_entity", () => {
  const polyline = LWPolyline.new() as unknown as LWPolyline;
  polyline.closed = true;
  polyline.appendPoints([[0, 0], [10, 0], [10, 10]]);
  expect(es.isClosedEntity(polyline)).toBe(true);
});

it("test_open_lwpolyline_is_not_a_closed_entity", () => {
  const polyline = LWPolyline.new() as unknown as LWPolyline;
  polyline.closed = false;
  polyline.appendPoints([[0, 0], [10, 0], [10, 10]]);
  expect(es.isClosedEntity(polyline)).toBe(false);
});

it("test_explicit_closed_lwpolyline_is_a_closed_entity", () => {
  const polyline = LWPolyline.new() as unknown as LWPolyline;
  polyline.closed = false;
  polyline.appendPoints([[0, 0], [10, 0], [10, 10], [0, 0]]);
  expect(es.isClosedEntity(polyline)).toBe(true);
});

it("test_closed_spline", () => {
  const ct = fitPointsToCadCv([[0, 0], [10, 0], [10, 10], [0, 0]]);
  const spline = Spline.new() as unknown as Spline;
  spline.applyConstructionTool(ct);
  expect(es.isClosedEntity(spline)).toBe(true);
});

it("test_open_spline", () => {
  const ct = fitPointsToCadCv([[0, 0], [10, 0], [10, 10], [0, 10]]);
  const spline = Spline.new() as unknown as Spline;
  spline.applyConstructionTool(ct);
  expect(es.isClosedEntity(spline)).toBe(false);
});

it("test_empty_spline", () => {
  const spline = Spline.new() as unknown as Spline;
  expect(es.isClosedEntity(spline)).toBe(false);
});

describe("TestLineAndArcToPolyline", () => {
  function makeEdges(): em.Edge[] {
    const layout = new VirtualLayout();
    layout.addLine([0, 0], [6, 0]);
    layout.addArc([6, 3], 3, 270, 90);
    layout.addLine([6, 6], [0, 6]);
    layout.addLine([0, 6], [0, 0]);
    return [...es.edgesFromEntities2d(layout)];
  }

  it("test_create_lwpolyline", () => {
    const edges = makeEdges();
    const intPnt = (point: readonly number[]): number[] =>
      point.map((v) => pyRound(v));
    const pl = es.lwpolylineFromChain(edges);
    expect(pl.lwpoints.length).toBe(5);
    expect(intPnt(pl.lwpoints.at(1))).toEqual([6, 0, 0, 0, 1]);
    expect(intPnt(pl.lwpoints.at(2))).toEqual([6, 6, 0, 0, 0]);
  });

  it("test_create_polyline2d", () => {
    const edges = makeEdges();
    const intPnt = (
      vertex: { dxf: { get(name: string): unknown } },
    ): number[] => {
      const location = vertex.dxf.get("location") as { x: number; y: number };
      const bulge = vertex.dxf.get("bulge") as number;
      return [pyRound(location.x), pyRound(location.y), pyRound(bulge)];
    };
    const pl = es.polyline2dFromChain(edges);
    expect(pl.vertices.length).toBe(5);
    expect(intPnt(pl.vertices[1]!)).toEqual([6, 0, 1]);
    expect(intPnt(pl.vertices[2]!)).toEqual([6, 6, 0]);
  });

  it("test_create_polyline_path", () => {
    // HATCH boundary path: PolylinePath
    const edges = makeEdges();
    const intPnt = (point: readonly number[]): number[] =>
      point.map((v) => pyRound(v));
    const plPath = es.polylinePathFromChain(edges);
    expect(plPath.vertices.length).toBe(5);
    expect(intPnt(plPath.vertices[1]!)).toEqual([6, 0, 1]);
    expect(intPnt(plPath.vertices[2]!)).toEqual([6, 6, 0]);
  });

  it("test_create_edge_path", () => {
    // HATCH boundary path: EdgePath
  });

  it("test_create_path", () => {
    // Path
    const edges = makeEdges();
    const path = es.path2dFromChain(edges);
    const commands = path.commands();
    expect(commands.length).toBe(5);
    expect(path.start.isclose([0, 0])).toBe(true);
    expect(path.isClosed).toBe(true);
    expect(path.hasCurves).toBe(true);
    expect(path.hasLines).toBe(true);
  });
});

describe("TestBoundingBox", () => {
  it("test_empty_sequence", () => {
    const bbox = es.boundingBox2d([]);
    expect(bbox.hasData).toBe(false);
  });

  it("test_one_edge", () => {
    const edge = em.makeEdge([0, 0], [1, 1]);
    const bbox = es.boundingBox2d([edge]);
    expect(bbox.extmin.isclose([0, 0])).toBe(true);
    expect(bbox.extmax.isclose([1, 1])).toBe(true);
  });

  it("test_more_edges", () => {
    const edge1 = em.makeEdge([0, 0], [3, 4]);
    const edge2 = em.makeEdge([-1, -2], [0, 0]);
    const bbox = es.boundingBox2d([edge1, edge2]);
    expect(bbox.extmin.isclose([-1, -2])).toBe(true);
    expect(bbox.extmax.isclose([3, 4])).toBe(true);
  });
});

describe("TestIsInsidePolygon", () => {
  const makeEdges = (): em.Edge[] => [
    em.makeEdge([0, 0], [1, 0]),
    em.makeEdge([1, 0], [1, 1]),
    em.makeEdge([1, 1], [0, 1]),
    em.makeEdge([0, 1], [0, 0]),
  ];

  it("test_is_inside_polygon", () => {
    expect(es.isInsidePolygon2d(makeEdges(), [0.5, 0.5])).toBe(true);
  });

  it("test_on_border_is_inside_polygon", () => {
    expect(es.isInsidePolygon2d(makeEdges(), [0.5, 1.0])).toBe(true);
  });

  it("test_is_outside_polygon", () => {
    expect(es.isInsidePolygon2d(makeEdges(), [0.5, 1.5])).toBe(false);
  });

  it("test_raise_exception_if_not_a_loop", () => {
    expect(() => es.isInsidePolygon2d(makeEdges().slice(0, -1), [0.5, 0.5])).toThrow();
  });
});

describe("TestIntersectingEdges", () => {
  const makeEdges = (): em.Edge[] => [
    em.makeEdge([0, -1], [0, 1]),
    em.makeEdge([1, -1], [1, 1]),
    em.makeEdge([2, -1], [2, 1]),
    em.makeEdge([3, -1], [3, 1]),
  ];

  it("test_empty_sequence", () => {
    expect(es.intersectingEdges2d([], [-1, 0.5]).length).toBe(0);
  });

  it("test_no_intersection", () => {
    expect(es.intersectingEdges2d(makeEdges(), [-2, 0], [-1, 0]).length).toBe(0);
  });

  it("test_first_intersection", () => {
    const edges = makeEdges();
    const result = es.intersectingEdges2d(edges, [-2, 0], [0.5, 0]);
    expect(result[0]!.edge.id).toBe(edges[0]!.id);
    expect(result[0]!.distance).toBeCloseTo(2, 9);
  });

  it("test_all_intersections", () => {
    const edges = makeEdges();
    const result = es.intersectingEdges2d(edges, [-2, 0], [4, 0]);
    expect(result.length).toBe(edges.length);
  });

  it("test_arbitrary_p2_v1", () => {
    const edges = makeEdges();
    const result = es.intersectingEdges2d(edges, [-2, 0]);
    expect(result.length).toBe(edges.length);
  });

  it("test_arbitrary_p2_v2", () => {
    const edges = makeEdges();
    const result = es.intersectingEdges2d(edges, [4, 0]);
    expect(result.length).toBe(0);
  });
});
