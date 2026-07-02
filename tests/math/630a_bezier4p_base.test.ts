// Ported from ezdxf/tests/test_06_math/test_630a_bezier4p_base.py
// PORT: upstream parametrizes each fixture over the pure-Python and Cython
// implementations (Bezier4P/CBezier4P, cubic_bezier_* / cython_*). Only the
// pure-Python implementation exists here, so every fixture collapses to a
// single variant and the parametrization is dropped.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import type { UVec } from "../../src/math/vector.js";
import { Matrix44 } from "../../src/math/matrix44.js";
import { arcAngleSpanRad } from "../../src/math/construct.js";
import {
  Bezier4P,
  cubicBezierArcParameters,
  cubicBezierFromArc,
  cubicBezierFromEllipse,
  type EllipseLike,
} from "../../src/math/bezier4p.js";

// close_vectors() from ezdxf.math.__init__ (not yet ported as a module).
function closeVectors(
  a: Iterable<Vec2 | Vec3>,
  b: Iterable<UVec>,
  relTol = 1e-9,
  absTol = 1e-12,
): boolean {
  const bs = [...b];
  let i = 0;
  for (const v1 of a) {
    if (i >= bs.length) break;
    if (!v1.isclose(bs[i]! as never, relTol, absTol)) return false;
    i++;
  }
  return true;
}

// PORT: minimal test-local ConstructionEllipse stub. ellipse.ts is unported
// (wave 5); this reproduces exactly the fields cubic_bezier_from_ellipse reads
// (center, majorAxis, minorAxis, paramSpan, startParam) plus start/end points
// used in assertions, following upstream ezdxf/math/ellipse.py:
//   minor_axis = extrusion.cross(major_axis).normalize(|major| * ratio)
//   vertex(param) = center + cos(param)*|major|*x̂ + sin(param)*|major|*ratio*ŷ
//   param_span = arc_angle_span_rad(start_param, end_param)
// with the default extrusion = Z_AXIS.
class ConstructionEllipseStub implements EllipseLike {
  readonly center: Vec3;
  readonly majorAxis: Vec3;
  readonly minorAxis: Vec3;
  readonly ratio: number;
  readonly startParam: number;
  readonly endParam: number;

  constructor(opts: {
    center: UVec;
    majorAxis: UVec;
    ratio: number;
    startParam: number;
    endParam: number;
  }) {
    this.center = new Vec3(opts.center);
    this.majorAxis = new Vec3(opts.majorAxis);
    this.ratio = opts.ratio;
    this.startParam = opts.startParam;
    this.endParam = opts.endParam;
    // extrusion = Z_AXIS by default
    this.minorAxis = new Vec3(0, 0, 1)
      .cross(this.majorAxis)
      .normalize(this.majorAxis.magnitude * this.ratio);
  }

  get paramSpan(): number {
    return arcAngleSpanRad(this.startParam, this.endParam);
  }

  private vertex(param: number): Vec3 {
    const xAxis = this.majorAxis.normalize();
    const yAxis = this.minorAxis.normalize();
    const radiusX = this.majorAxis.magnitude;
    const radiusY = radiusX * this.ratio;
    const x = xAxis.mul(Math.cos(param) * radiusX);
    const y = yAxis.mul(Math.sin(param) * radiusY);
    return this.center.add(x).add(y);
  }

  get startPoint(): Vec3 {
    return this.vertex(this.startParam);
  }

  get endPoint(): Vec3 {
    return this.vertex(this.endParam);
  }
}

const DEFPOINTS2D = Vec2.list([
  [0.0, 0.0],
  [3.0, 0.0],
  [7.0, 10.0],
  [10.0, 10.0],
]);
const DEFPOINTS3D = Vec3.list([
  [0.0, 0.0, 0.0],
  [10.0, 20.0, 20.0],
  [30.0, 10.0, 25.0],
  [40.0, 10.0, 25.0],
]);

const POINTS2D: [number, number][] = [
  [0.0, 0.0],
  [0.928, 0.28],
  [1.904, 1.04],
  [2.916, 2.16],
  [3.952, 3.52],
  [5.0, 5.0],
  [6.048, 6.48],
  [7.084, 7.84],
  [8.096, 8.96],
  [9.072, 9.72],
  [10.0, 10.0],
];

const TANGENTS2D: [number, number][] = [
  [9.0, 0.0],
  [9.5400000000000009, 5.3999999999999995],
  [9.9600000000000009, 9.6000000000000014],
  [10.26, 12.600000000000001],
  [10.440000000000001, 14.4],
  [10.5, 15.0],
  [10.44, 14.399999999999999],
  [10.260000000000002, 12.600000000000001],
  [9.9599999999999973, 9.5999999999999925],
  [9.5399999999999974, 5.399999999999995],
  [9.0, 0.0],
];

describe("Bezier4P", () => {
  it("accepts 2d points", () => {
    const curve = new Bezier4P(DEFPOINTS2D);
    POINTS2D.forEach((chk, index) => {
      expect(curve.point(index * 0.1).isclose(new Vec2(chk))).toBe(true);
    });
  });

  it.skip("objects are immutable (Python tuple assignment TypeError — N/A in TS)", () => {
    // upstream asserts control_points[0] = (1, 2, 3) raises TypeError; TS arrays
    // are not immutable and controlPoints returns a fresh array each call.
  });

  it("2d tangent computation", () => {
    const dbcurve = new Bezier4P(DEFPOINTS2D);
    TANGENTS2D.forEach((chk, index) => {
      expect(dbcurve.tangent(index * 0.1).isclose(new Vec2(chk))).toBe(true);
    });
  });

  it("approximate", () => {
    const curve = new Bezier4P(
      Vec2.list([
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ]),
    );
    expect(() => [...curve.approximate(0)]).toThrow();
    const a1 = [...curve.approximate(1)];
    expect(a1.length).toBe(2);
    expect(a1[0]!.isclose([0, 0])).toBe(true);
    expect(a1[1]!.isclose([1, 0])).toBe(true);
    const a2 = [...curve.approximate(2)];
    expect(a2.length).toBe(3);
    expect(a2[0]!.isclose([0, 0])).toBe(true);
    expect(a2[1]!.isclose([0.5, 0.75])).toBe(true);
    expect(a2[2]!.isclose([1, 0])).toBe(true);
  });

  it("reverse", () => {
    const curve = new Bezier4P(DEFPOINTS2D);
    const vertices = [...curve.approximate(10)];
    const revCurve = curve.reverse();
    const revVertices = [...revCurve.approximate(10)];
    expect(closeVectors([...vertices].reverse(), revVertices)).toBe(true);
  });

  it("transform interface", () => {
    const curve = new Bezier4P(DEFPOINTS3D);
    const newCurve = curve.transform(Matrix44.translate(1, 2, 3));
    expect(
      newCurve.controlPoints[0].isEqual(new Vec3(DEFPOINTS3D[0]!).add([1, 2, 3])),
    ).toBe(true);
    // expected a new object
    expect(newCurve.controlPoints[0].isEqual(curve.controlPoints[0] as never)).toBe(
      false,
    );
  });

  it("transform returns always 3d curves", () => {
    const curve = new Bezier4P(DEFPOINTS2D);
    const newCurve = curve.transform(Matrix44.translate(1, 2, 3));
    expect([...newCurve.controlPoints[0]].length).toBe(3);
  });

  it("flattening", () => {
    const curve = new Bezier4P(
      Vec2.list([
        [0, 0],
        [1, 1],
        [2, -1],
        [3, 0],
      ]),
    );
    expect([...curve.flattening(1.0, 4)].length).toBe(5);
    expect([...curve.flattening(0.1, 4)].length).toBe(7);
  });

  it("flattening for equal start and end points", () => {
    const curve = new Bezier4P(
      Vec2.list([
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ]),
    );
    expect([...curve.flattening(0.1, 4)].length).toBe(5);
  });

  it("flattening with large elevation", () => {
    const elevation = 1.391912e19;
    const curve = new Bezier4P(
      Vec3.list([
        [0, 0, elevation],
        [1, 1, elevation],
        [2, -1, elevation],
        [3, 0, elevation],
      ]),
    );
    expect([...curve.flattening(0.1, 4)].length).toBeGreaterThan(3);
  });

  it("flattening for equal start and end points large elevation", () => {
    const elevation = 1.391912e19;
    const curve = new Bezier4P(
      Vec3.list([
        [0, 0, elevation],
        [1, 0, elevation],
        [1, 1, elevation],
        [0, 0, elevation],
      ]),
    );
    expect([...curve.flattening(0.1, 4)].length).toBe(5);
  });

  // Test based on issue #574
  const bigZ = [
    1e99, 1e79, 1e59, 1e39, 1e19, 1e9, 1e6, 1000, 0, -1e99, -1e79, -1e59, -1e39,
    -1e19, -1e9, -1e6, -1000,
  ];
  it.each(bigZ)("flattening big z coordinates (z=%s)", (z) => {
    const cp = Vec3.list([
      [888, 770, z],
      [887, 623, z],
      [901, 478, z],
      [930, 335, z],
    ]);
    const curve = new Bezier4P(cp);
    const points = [...curve.flattening(0.01)];
    // Don't care about the result, it should just not break!
    expect(points.length).toBeGreaterThan(0);
  });

  it.skip("pickle support (CPython pickle — N/A in TS)", () => {
    // upstream round-trips the curve through pickle.dumps/loads.
  });
});

describe("cubic_bezier_arc_parameters", () => {
  it("computation", () => {
    const parts = [...cubicBezierArcParameters(0, Math.PI * 2)];
    expect(parts.length).toBe(4);

    const chk = (4.0 * (Math.sqrt(2) - 1.0)) / 3.0;
    {
      const [sp, cp1, cp2, ep] = parts[0]!;
      expect(sp.isclose([1, 0])).toBe(true);
      expect(cp1.isclose([1, chk])).toBe(true);
      expect(cp2.isclose([chk, 1])).toBe(true);
      expect(ep.isclose([0, 1])).toBe(true);
    }
    {
      const [sp, cp1, cp2, ep] = parts[1]!;
      expect(sp.isclose([0, 1])).toBe(true);
      expect(cp1.isclose([-chk, 1])).toBe(true);
      expect(cp2.isclose([-1, chk])).toBe(true);
      expect(ep.isclose([-1, 0])).toBe(true);
    }
    {
      const [sp, cp1, cp2, ep] = parts[2]!;
      expect(sp.isclose([-1, 0])).toBe(true);
      expect(cp1.isclose([-1, -chk])).toBe(true);
      expect(cp2.isclose([-chk, -1])).toBe(true);
      expect(ep.isclose([0, -1])).toBe(true);
    }
    {
      const [sp, cp1, cp2, ep] = parts[3]!;
      expect(sp.isclose([0, -1])).toBe(true);
      expect(cp1.isclose([chk, -1])).toBe(true);
      expect(cp2.isclose([1, -chk])).toBe(true);
      expect(ep.isclose([1, 0])).toBe(true);
    }
  });

  it("arc params issue 708", () => {
    const cpts = [...cubicBezierArcParameters(-2.498091544796509, -0.6435011087932844)];
    const expected0: Vec3[] = [
      new Vec3(-0.8, -0.6, 0.0),
      new Vec3(-0.6111456180001683, -0.8518058426664423, 0.0),
      new Vec3(-0.3147573033330529, -1.0, 0.0),
      new Vec3(6.123233995736766e-17, -1.0, 0.0),
    ];
    expect(cpts[0]!.every((a, i) => a.isclose(expected0[i]! as never))).toBe(true);

    const expected1: Vec3[] = [
      new Vec3(6.123233995736766e-17, -1.0, 0.0),
      new Vec3(0.314757303333053, -1.0, 0.0),
      new Vec3(0.6111456180001683, -0.8518058426664423, 0.0),
      new Vec3(0.8, -0.5999999999999999, 0.0),
    ];
    expect(cpts[1]!.every((a, i) => a.isclose(expected1[i]! as never))).toBe(true);
  });
});

describe("cubic_bezier_from_arc", () => {
  it("from circular arc", () => {
    const curves = [...cubicBezierFromArc(undefined, undefined, undefined, 90)];
    expect(curves.length).toBe(1);

    const bezier4p = curves[0]!;
    const cpoints = bezier4p.controlPoints;
    expect(cpoints.length).toBe(4);
    expect(cpoints[0].isclose([1, 0, 0])).toBe(true);
    expect(cpoints[1].isclose([1.0, 0.5522847498307933, 0.0])).toBe(true);
    expect(cpoints[2].isclose([0.5522847498307935, 1.0, 0.0])).toBe(true);
    expect(cpoints[3].isclose([0, 1, 0])).toBe(true);
  });

  it("from circular full arc", () => {
    const curves = [...cubicBezierFromArc(undefined, undefined, 180, -180)];
    expect(curves.length).toBe(4);
  });
});

describe("cubic_bezier_from_ellipse", () => {
  it("bezier curves from simple elliptic arc", () => {
    const ellipse = new ConstructionEllipseStub({
      center: [1, 1],
      majorAxis: [2, 0],
      ratio: 0.5,
      startParam: 0,
      endParam: Math.PI / 2,
    });
    const curves = [...cubicBezierFromEllipse(ellipse)];
    expect(curves.length).toBe(1);

    const [p1, p2, p3, p4] = curves[0]!.controlPoints;
    expect(p1.isclose([3, 1, 0])).toBe(true);
    expect(p2.isclose([3.0, 1.5522847498307932, 0])).toBe(true);
    expect(p3.isclose([2.104569499661587, 2.0, 0])).toBe(true);
    expect(p4.isclose([1, 2, 0])).toBe(true);
  });

  it("bezier curves from complex elliptic arc", () => {
    const ellipse = new ConstructionEllipseStub({
      center: [49.64089977339618, 36.43095770602131, 0.0],
      majorAxis: [16.69099826506408, 6.96203799241026, 0.0],
      ratio: 0.173450304570581,
      startParam: 5.427509144462117,
      endParam: 7.927025930557775,
    });
    const curves = [...cubicBezierFromEllipse(ellipse)];

    expect(curves[0]!.controlPoints[0].isclose(ellipse.startPoint as never)).toBe(true);
    // upstream uses control_points[-1]; the cubic curve always has 4 points.
    expect(curves[1]!.controlPoints[3].isclose(ellipse.endPoint as never)).toBe(true);
  });

  it("bezier curves ellipse issue 708", () => {
    const ellipse = new ConstructionEllipseStub({
      center: [1.5, 0.375, 0.0],
      majorAxis: [0.625, 0.0, 0.0],
      ratio: 1.0,
      startParam: -2.498091544796509,
      endParam: -0.6435011087932844,
    });
    const curves = [...cubicBezierFromEllipse(ellipse)];
    const expected0: Vec3[] = [
      new Vec3(0.9999999999999999, 1.6653345369377348e-16, 0.0),
      new Vec3(1.1180339887498947, -0.15737865166652631, 0.0),
      new Vec3(1.3032766854168418, -0.2499999999999999, 0.0),
      new Vec3(1.4999999999999998, -0.25, 0.0),
    ];
    expect(
      curves[0]!.controlPoints.every((a, i) => a.isclose(expected0[i]! as never)),
    ).toBe(true);

    const expected1: Vec3[] = [
      new Vec3(1.4999999999999998, -0.25, 0.0),
      new Vec3(1.696723314583158, -0.25, 0.0),
      new Vec3(1.881966011250105, -0.15737865166652654, 0.0),
      new Vec3(2.0, -5.551115123125783e-17, 0.0),
    ];
    expect(
      curves[1]!.controlPoints.every((a, i) => a.isclose(expected1[i]! as never)),
    ).toBe(true);
  });
});
