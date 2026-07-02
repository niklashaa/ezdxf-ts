//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_250_virtual_boundary_path_entities.py
import { describe, it, expect } from "vitest";
import { virtualBoundaryPathEntities } from "../../src/explode.js";
import { Hatch } from "../../src/entities/hatch.js";
import { Vec3, Matrix44, OCSTransform } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";
import type { Spline } from "../../src/entities/spline.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

// Fixture "all_edge_types_hatch" from upstream conftest.py: an edge-path hatch
// with all supported edge types.
function allEdgeTypesHatch(): Hatch {
  const hatch = Hatch.new({
    dxfattribs: {
      layer: "0",
      color: 2,
      elevation: [0.0, 0.0, 0.0],
      extrusion: [0.0, 0.0, 1.0],
      pattern_name: "SOLID",
      solid_fill: 1,
      associative: 0,
      hatch_style: 0,
      pattern_type: 1,
    },
  }) as unknown as Hatch;
  const ep = hatch.paths.addEdgePath(1);
  ep.addArc([0.0, 13.0], 3.0, -90.0, 90.0, false); // clockwise ARC
  ep.addEllipse([0.0, 5.0], [0.0, 5.0], 0.6, 180.0, 360.0, false); // clockwise
  ep.addLine([0.0, 0.0], [10.0, 0.0]);
  ep.addEllipse([10.0, 5.0], [0.0, -5.0], 0.6, 0.0, 180.0, true); // ccw
  ep.addArc([10.0, 13.0], 3.0, 270.0, 450.0, true); // ccw ARC
  ep.addSpline({
    controlPoints: [
      [10.0, 16.0],
      [9.028174684192452, 16.0],
      [6.824943218065775, 12.14285714285714],
      [3.175056781934232, 19.85714285714287],
      [0.9718253158075516, 16.0],
      [0, 16.0],
    ],
    knotValues: [
      0.0, 0.0, 0.0, 0.0, 2.91547594742265, 8.746427842267952,
      11.6619037896906, 11.6619037896906, 11.6619037896906, 11.6619037896906,
    ],
    degree: 3,
    periodic: 0,
  });
  return hatch;
}

const EXPECTED_CONTROL_POINTS = [
  new Vec3(10.0, 16.0),
  new Vec3(9.028174684192452, 16.0),
  new Vec3(6.824943218065775, 12.14285714285714),
  new Vec3(3.175056781934232, 19.85714285714287),
  new Vec3(0.9718253158075516, 16.0),
  new Vec3(0, 16.0),
];

function get(entity: DXFGraphic, name: string): unknown {
  return entity.dxf.get(name);
}

describe("TestVirtualEntitiesFromEdgePath", () => {
  function paths(): DXFGraphic[][] {
    return virtualBoundaryPathEntities(allEdgeTypesHatch() as never);
  }

  it("test returns one path", () => {
    expect(paths().length).toBe(1);
  });

  it("test path has six entities", () => {
    expect(paths()[0]!.length).toBe(6);
  });

  it("test expected entity types", () => {
    const types = paths()[0]!.map((e) => e.dxftype());
    expect(types).toEqual(["ARC", "ELLIPSE", "LINE", "ELLIPSE", "ARC", "SPLINE"]);
  });

  it("test arc 0 parameters", () => {
    // source edge is a clockwise oriented ArcEdge
    const arc0 = paths()[0]![0]!;
    expect((get(arc0, "center") as Vec3).isclose([0, 13])).toBe(true);
    expectApprox(get(arc0, "radius") as number, 3);
    // ARC entity is always counter-clockwise oriented
    expectApprox(get(arc0, "start_angle") as number, -90);
    expectApprox(get(arc0, "end_angle") as number, 90);
  });

  it("test ellipse 1 parameters", () => {
    const ellipse1 = paths()[0]![1]!;
    expect((get(ellipse1, "center") as Vec3).isclose([0, 5])).toBe(true);
    expect((get(ellipse1, "major_axis") as Vec3).isclose([0, 5])).toBe(true);
    expectApprox(get(ellipse1, "ratio") as number, 0.6);
    // ELLIPSE entity params in radians, always counter-clockwise oriented
    expectApprox(get(ellipse1, "start_param") as number, Math.PI);
    expectApprox(get(ellipse1, "end_param") as number, 2 * Math.PI);
  });

  it("test line parameters", () => {
    const line = paths()[0]![2]!;
    expect((get(line, "start") as Vec3).isclose([0, 0])).toBe(true);
    expect((get(line, "end") as Vec3).isclose([10, 0])).toBe(true);
  });

  it("test ellipse 3 parameters", () => {
    const ellipse3 = paths()[0]![3]!;
    expect((get(ellipse3, "center") as Vec3).isclose([10, 5])).toBe(true);
    expect((get(ellipse3, "major_axis") as Vec3).isclose([0, -5])).toBe(true);
    expectApprox(get(ellipse3, "ratio") as number, 0.6);
    expectApprox(get(ellipse3, "start_param") as number, 0);
    expectApprox(get(ellipse3, "end_param") as number, Math.PI);
  });

  it("test arc 4 parameters", () => {
    const arc4 = paths()[0]![4]!;
    expect((get(arc4, "center") as Vec3).isclose([10, 13])).toBe(true);
    expectApprox(get(arc4, "radius") as number, 3);
    expectApprox(get(arc4, "start_angle") as number, 270);
    expectApprox(get(arc4, "end_angle") as number, 450);
  });

  it("test spline parameters", () => {
    const spline = paths()[0]![5] as unknown as Spline;
    expect(spline.dxf.get("degree")).toBe(3);
    expect(spline.controlPoints.length).toBe(6);
    expect(spline.knots.length).toBe(10);
    expect(spline.weights.length).toBe(0);
  });

  it("test spline control points", () => {
    const spline = paths()[0]![5] as unknown as Spline;
    const cps = [...spline.controlPoints];
    expect(
      cps.every((cp, i) => EXPECTED_CONTROL_POINTS[i]!.isclose(cp as never)),
    ).toBe(true);
  });

  it("test spline knots", () => {
    const spline = paths()[0]![5] as unknown as Spline;
    const expected = [
      0.0, 0.0, 0.0, 0.0, 2.91547594742265, 8.746427842267952,
      11.6619037896906, 11.6619037896906, 11.6619037896906, 11.6619037896906,
    ];
    const knots = spline.knots;
    expect(knots.length).toBe(expected.length);
    knots.forEach((k, i) => expectApprox(k, expected[i]!));
  });
});

describe("TestSpatialTransformation", () => {
  const matrix = Matrix44.yRotate((-90 * Math.PI) / 180);

  function paths(): DXFGraphic[][] {
    const hatch = allEdgeTypesHatch();
    hatch.transform(matrix);
    return virtualBoundaryPathEntities(hatch as never);
  }

  it("test wcs line", () => {
    const line = paths()[0]![2]!;
    expect((get(line, "start") as Vec3).isclose(matrix.transform([0, 0]))).toBe(true);
    expect((get(line, "end") as Vec3).isclose(matrix.transform([10, 0]))).toBe(true);
  });

  it("test wcs spline", () => {
    const spline = paths()[0]![5] as unknown as Spline;
    const expected = [...matrix.transformVertices(EXPECTED_CONTROL_POINTS)];
    const cps = [...spline.controlPoints];
    expect(
      cps.every((cp, i) => expected[i]!.isclose(cp as never)),
    ).toBe(true);
  });

  it("test ocs clockwise arc", () => {
    const arc = paths()[0]![0]!;
    const ocsTransform = new OCSTransform(new Vec3(0, 0, 1), matrix);

    const wcsCenter = ocsTransform.newOcs.toWcs(get(arc, "center") as Vec3);
    expect(wcsCenter.isclose(matrix.transform([0, 13]))).toBe(true);

    expectApprox(get(arc, "start_angle") as number, ocsTransform.transformDegAngle(-90));
    expectApprox(get(arc, "end_angle") as number, ocsTransform.transformDegAngle(90));
  });

  it("test ocs counter clockwise arc", () => {
    const arc = paths()[0]![4]!;
    const ocsTransform = new OCSTransform(new Vec3(0, 0, 1), matrix);

    const wcsCenter = ocsTransform.newOcs.toWcs(get(arc, "center") as Vec3);
    expect(wcsCenter.isclose(matrix.transform([10, 13]))).toBe(true);

    expectApprox(get(arc, "start_angle") as number, ocsTransform.transformDegAngle(270));
    expectApprox(get(arc, "end_angle") as number, ocsTransform.transformDegAngle(450));
  });

  it("test wcs clockwise ellipse", () => {
    const ellipse = paths()[0]![1]!;
    expect((get(ellipse, "center") as Vec3).isclose(matrix.transform([0, 5]))).toBe(true);
    expect(
      (get(ellipse, "major_axis") as Vec3).isclose(matrix.transformDirection([0, 5])),
    ).toBe(true);
    // ellipse normal vector
    expect(
      (get(ellipse, "extrusion") as Vec3).isclose(matrix.transformDirection([0, 0, 1])),
    ).toBe(true);
    // only the center and the major axis are transformed:
    expectApprox(get(ellipse, "start_param") as number, Math.PI);
    expectApprox(get(ellipse, "end_param") as number, 2 * Math.PI);
  });

  it("test wcs counter clockwise ellipse", () => {
    const ellipse = paths()[0]![3]!;
    expect((get(ellipse, "center") as Vec3).isclose(matrix.transform([10, 5]))).toBe(true);
    expect(
      (get(ellipse, "major_axis") as Vec3).isclose(matrix.transformDirection([0, -5])),
    ).toBe(true);
    expect(
      (get(ellipse, "extrusion") as Vec3).isclose(matrix.transformDirection([0, 0, 1])),
    ).toBe(true);
    expectApprox(get(ellipse, "start_param") as number, 0);
    expectApprox(get(ellipse, "end_param") as number, Math.PI);
  });
});
