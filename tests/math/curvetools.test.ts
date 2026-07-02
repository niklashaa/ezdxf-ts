// Hand-written tests, no upstream equivalent.
// Exercises ezdxf/src/ezdxf/math/curvetools.py port (src/math/curvetools.ts).
// Expected values derived from the ported Bezier3P/Bezier4P/BSpline behavior
// and cross-checked against the underlying geometry.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { Bezier3P } from "../../src/math/bezier3p.js";
import { Bezier4P } from "../../src/math/bezier4p.js";
import {
  quadraticToCubicBezier,
  bezierToBspline,
  haveBezierCurvesG1Continuity,
  reverseBezierCurves,
  splitBezier,
  quadraticBezierFrom3p,
  cubicBezierFrom3p,
  cubicBezierBbox,
  quadraticBezierBbox,
  intersectionParamsRayCubicBezier,
  intersectionRayCubicBezier2d,
} from "../../src/math/curvetools.js";
import { expectVecApprox } from "../helpers.js";

const q = (): Bezier3P<Vec2> =>
  new Bezier3P<Vec2>([new Vec2(0, 0), new Vec2(1, 2), new Vec2(2, 0)]);

describe("quadraticToCubicBezier", () => {
  it("elevates a quadratic to an equivalent cubic curve", () => {
    const c = quadraticToCubicBezier(q());
    const cp = c.controlPoints;
    expect(cp.length).toBe(4);
    // control_1 = start + 2/3 (control - start); control_2 = end + 2/3 (control - end)
    expectVecApprox(cp[0]!, [0, 0]);
    expectVecApprox(cp[1]!, [2 / 3, 4 / 3]);
    expectVecApprox(cp[2]!, [4 / 3, 4 / 3]);
    expectVecApprox(cp[3]!, [2, 0]);
    // the elevated cubic and the original quadratic agree at the midpoint
    expectVecApprox(c.point(0.5), q().point(0.5));
  });
});

describe("bezierToBspline", () => {
  it("joins two quadratics into one cubic B-spline", () => {
    const spline = bezierToBspline([
      q(),
      new Bezier3P<Vec2>([new Vec2(2, 0), new Vec2(3, -2), new Vec2(4, 0)]),
    ]);
    expect(spline.order).toBe(4);
    // n curves → each cubic has 4 control points, sharing joints → 4 + 3(n-1)
    expect(spline.controlPoints.length).toBe(7);
    expect([...spline.knots()]).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2]);
  });

  it("raises on empty input", () => {
    expect(() => bezierToBspline([])).toThrow(Error);
  });
});

describe("haveBezierCurvesG1Continuity", () => {
  const b1 = new Bezier4P<Vec2>([
    new Vec2(0, 0),
    new Vec2(1, 0),
    new Vec2(2, 0),
    new Vec2(3, 0),
  ]);

  it("is true for collinear tangents at a shared endpoint", () => {
    const b2 = new Bezier4P<Vec2>([
      new Vec2(3, 0),
      new Vec2(4, 0),
      new Vec2(5, 0),
      new Vec2(6, 0),
    ]);
    expect(haveBezierCurvesG1Continuity(b1, b2)).toBe(true);
  });

  it("is false for a kink at the shared endpoint", () => {
    const b3 = new Bezier4P<Vec2>([
      new Vec2(3, 0),
      new Vec2(4, 1),
      new Vec2(5, 2),
      new Vec2(6, 3),
    ]);
    expect(haveBezierCurvesG1Continuity(b1, b3)).toBe(false);
  });

  it("is false when the endpoints do not meet", () => {
    const far = new Bezier4P<Vec2>([
      new Vec2(10, 0),
      new Vec2(11, 0),
      new Vec2(12, 0),
      new Vec2(13, 0),
    ]);
    expect(haveBezierCurvesG1Continuity(b1, far)).toBe(false);
  });
});

describe("reverseBezierCurves", () => {
  it("reverses both the curve order and each curve's control points", () => {
    const c1 = q();
    const c2 = new Bezier3P<Vec2>([new Vec2(2, 0), new Vec2(3, -2), new Vec2(4, 0)]);
    const rev = reverseBezierCurves([c1, c2]);
    // first output curve is the reversed second input curve
    const cp = rev[0]!.controlPoints;
    expectVecApprox(cp[0]!, [4, 0]);
    expectVecApprox(cp[1]!, [3, -2]);
    expectVecApprox(cp[2]!, [2, 0]);
  });
});

describe("splitBezier", () => {
  it("splits a quadratic at t=0.5 via De Casteljau", () => {
    const [left, right] = splitBezier(
      [new Vec2(0, 0), new Vec2(1, 2), new Vec2(2, 0)],
      0.5,
    );
    expectVecApprox(left[0]!, [0, 0]);
    expectVecApprox(left[1]!, [0.5, 1]);
    expectVecApprox(left[2]!, [1, 1]);
    expectVecApprox(right[0]!, [2, 0]);
    expectVecApprox(right[1]!, [1.5, 1]);
    expectVecApprox(right[2]!, [1, 1]);
    // the split point is shared by both halves
    expectVecApprox(left[left.length - 1]!, right[right.length - 1]!);
  });

  it("raises on too few control points or out-of-range t", () => {
    expect(() => splitBezier([new Vec2(0, 0)], 0.5)).toThrow(Error);
    expect(() =>
      splitBezier([new Vec2(0, 0), new Vec2(1, 1), new Vec2(2, 0)], 1.5),
    ).toThrow(Error);
  });
});

describe("quadraticBezierFrom3p / cubicBezierFrom3p", () => {
  it("passes through the middle point at its parameter", () => {
    const qbez = quadraticBezierFrom3p([0, 0], [1, 1], [2, 0]);
    expectVecApprox(qbez.point(0.5), [1, 1, 0]);
    const cbez = cubicBezierFrom3p([0, 0], [1, 1], [2, 0]);
    expectVecApprox(cbez.point(0.5), [1, 1, 0]);
  });
});

describe("cubicBezierBbox / quadraticBezierBbox", () => {
  it("bounds a symmetric cubic curve including its interior extremum", () => {
    const cub = new Bezier4P<Vec3>([
      new Vec3(0, 0),
      new Vec3(1, 2),
      new Vec3(3, 2),
      new Vec3(4, 0),
    ]);
    const bb = cubicBezierBbox(cub);
    expectVecApprox(bb.extmin, [0, 0, 0]);
    expectVecApprox(bb.extmax, [4, 1.5, 0]);
  });

  it("bounds a quadratic curve including its apex", () => {
    const bb = quadraticBezierBbox(q());
    expectVecApprox([bb.extmin.x, bb.extmin.y], [0, 0]);
    expectVecApprox([bb.extmax.x, bb.extmax.y], [2, 1]);
  });
});

describe("intersectionRayCubicBezier2d", () => {
  const cub = new Bezier4P<Vec3>([
    new Vec3(0, 0),
    new Vec3(1, 2),
    new Vec3(3, 2),
    new Vec3(4, 0),
  ]);

  it("returns the parameters of a horizontal ray crossing the curve twice", () => {
    const params = intersectionParamsRayCubicBezier(
      new Vec2(0, 1),
      new Vec2(4, 1),
      cub.controlPoints,
    );
    expect(params.length).toBe(2);
    // symmetric curve → parameters are symmetric about 0.5
    expectVecApprox(
      [params[0]! + params[1]!],
      [1.0],
    );
  });

  it("returns the intersection points in start-to-end order", () => {
    const ip = intersectionRayCubicBezier2d([0, 1], [4, 1], cub);
    expect(ip.length).toBe(2);
    expect(ip[0]!.x).toBeLessThan(ip[1]!.x);
    // both intersection points lie on the ray y = 1
    expectVecApprox([ip[0]!.y, ip[1]!.y], [1, 1]);
  });
});
