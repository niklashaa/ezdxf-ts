// Ported from ezdxf/tests/test_06_math/test_630b_bezier4p_functions.py
//
// PORT: upstream imports every function from ezdxf.math; here they live in the
// modules they were ported to:
//   - cubic_bezier_interpolation            → src/math/bezierInterpolation.ts
//   - quadratic_to_cubic_bezier, have_bezier_curves_g1_continuity,
//     bezier_to_bspline, split_bezier, quadratic_bezier_from_3p,
//     cubic_bezier_bbox, quadratic_bezier_bbox,
//     intersection_ray_cubic_bezier_2d     → src/math/curvetools.ts
//   - close_vectors                         → src/math/index.ts
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { Bezier4P } from "../../src/math/bezier4p.js";
import { Bezier3P } from "../../src/math/bezier3p.js";
import { cubicBezierInterpolation } from "../../src/math/bezierInterpolation.js";
import {
  quadraticToCubicBezier,
  haveBezierCurvesG1Continuity,
  bezierToBspline,
  splitBezier,
  quadraticBezierFrom3p,
  cubicBezierBbox,
  quadraticBezierBbox,
  intersectionRayCubicBezier2d,
} from "../../src/math/curvetools.js";
import { closeVectors } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";

describe("cubic_bezier_interpolation", () => {
  it("vertex interpolation", () => {
    const points: Array<[number, number]> = [
      [0, 0],
      [3, 1],
      [5, 3],
      [0, 8],
    ];
    const result = [...cubicBezierInterpolation(points)];
    expect(result.length).toBe(3);
    const [c1, c2, c3] = result;

    let p = c1!.controlPoints;
    expect(p[0].isclose([0, 0])).toBe(true);
    expect(p[1].isclose([0.9333333333333331, 0.3111111111111111])).toBe(true);
    expect(p[2].isclose([1.8666666666666663, 0.6222222222222222])).toBe(true);
    expect(p[3].isclose([3, 1])).toBe(true);

    p = c2!.controlPoints;
    expect(p[0].isclose([3, 1])).toBe(true);
    expect(p[1].isclose([4.133333333333334, 1.3777777777777778])).toBe(true);
    expect(p[2].isclose([5.466666666666667, 1.822222222222222])).toBe(true);
    expect(p[3].isclose([5, 3])).toBe(true);

    p = c3!.controlPoints;
    expect(p[0].isclose([5, 3])).toBe(true);
    expect(p[1].isclose([4.533333333333333, 4.177777777777778])).toBe(true);
    expect(p[2].isclose([2.2666666666666666, 6.088888888888889])).toBe(true);
    expect(p[3].isclose([0, 8])).toBe(true);
  });

  it("invalid bezier interpolation — at least 3 points are required", () => {
    expect([...cubicBezierInterpolation([[0, 0]])].length).toBe(0);
    expect(
      [
        ...cubicBezierInterpolation([
          [0, 0],
          [1, 0],
        ]),
      ].length,
    ).toBe(0);
  });
});

describe("quadratic_to_cubic_bezier", () => {
  // Deterministic PRNG (mulberry32) standing in for random.Random(0): the
  // assertion is a mathematical identity (a cubic exactly reproduces the
  // quadratic it was elevated from), so the exact RNG stream is irrelevant.
  function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  it("quadratic curve equals elevated cubic curve", () => {
    const rand = mulberry32(0);
    const randomVec = (): Vec3 =>
      new Vec3(rand() * 20 - 10, rand() * 20 - 10, rand() * 20 - 10);

    for (let i = 0; i < 1000; i++) {
      const quadratic = new Bezier3P([randomVec(), randomVec(), randomVec()]);
      const quadraticApprox = [...quadratic.approximate(10)];
      const cubic = quadraticToCubicBezier(quadratic);
      const cubicApprox = [...cubic.approximate(10)];

      expect(quadraticApprox.length).toBe(cubicApprox.length);
      for (let j = 0; j < quadraticApprox.length; j++) {
        expect(quadraticApprox[j]!.isclose(cubicApprox[j]! as never)).toBe(true);
      }
    }
  });
});

// G1 continuity: normalized end-tangent == normalized start-tangent of next curve
const B1 = new Bezier4P(
  Vec2.list([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 0],
  ]),
);
// B1/B2 has G1 continuity:
const B2 = new Bezier4P(
  Vec2.list([
    [3, 0],
    [4, -1],
    [5, -1],
    [6, 0],
  ]),
);
// B1/B3 has no G1 continuity:
const B3 = new Bezier4P(
  Vec2.list([
    [3, 0],
    [4, 1],
    [5, 1],
    [6, 0],
  ]),
);
// B1/B4 G1 continuity off tolerance:
const B4 = new Bezier4P(
  Vec2.list([
    [3, 0],
    [4, -1.03],
    [5, -1.0],
    [6, 0],
  ]),
);
// B1/B5 has a gap between B1 end and B5 start:
const B5 = new Bezier4P(
  Vec2.list([
    [4, 0],
    [5, -1],
    [6, -1],
    [7, 0],
  ]),
);

describe("have_bezier_curves_g1_continuity", () => {
  it("g1 continuity for bezier curves", () => {
    expect(haveBezierCurvesG1Continuity(B1, B2)).toBe(true);
    expect(haveBezierCurvesG1Continuity(B1, B3)).toBe(false);
    // should be outside of tolerance
    expect(haveBezierCurvesG1Continuity(B1, B4, 1e-4)).toBe(false);
    // end- and start point should match
    expect(haveBezierCurvesG1Continuity(B1, B5)).toBe(false);
  });

  it("g1 continuity for degenerated bezier curves", () => {
    expect(haveBezierCurvesG1Continuity(D1, B2)).toBe(false);
    expect(haveBezierCurvesG1Continuity(B1, D2)).toBe(false);
    expect(haveBezierCurvesG1Continuity(D1, D2)).toBe(false);
  });
});

const D1 = new Bezier4P(
  Vec2.list([
    [0, 0],
    [1, 1],
    [3, 0],
    [3, 0],
  ]),
);
const D2 = new Bezier4P(
  Vec2.list([
    [3, 0],
    [3, 0],
    [5, -1],
    [6, 0],
  ]),
);

describe("flatten degenerated bezier curves", () => {
  // Degenerated Bezier curves behave like regular curves!
  it.each([
    ["D1", D1],
    ["D2", D2],
  ])("flattening %s produces more than 4 vertices", (_name, curve) => {
    expect([...curve.flattening(0.1)].length).toBeGreaterThan(4);
  });
});

describe("bezier_to_bspline", () => {
  it.each([
    ["G1", B1, B2], // G1 continuity, the common case
    ["without G1", B1, B3], // without G1 continuity is also a regular B-spline
    ["gap", B1, B5], // regular B-spline, but first control point of B5 is lost
  ])("bezier curves to bspline (%s)", (_id, b1, b2) => {
    const bspline = bezierToBspline([b1, b2]);
    // Remove duplicate control point between two adjacent curves:
    const expected = [...b1.controlPoints, ...b2.controlPoints.slice(1)];
    expect(bspline.degree).toBe(3); // should be a cubic B-spline
    expect(closeVectors(bspline.controlPoints, expected)).toBe(true);
  });

  it("quality of bezier to bspline conversion 1", () => {
    // Close relationship between cubic Bézier- and cubic B-spline curves.
    const points0 = [...B1.approximate(10)];
    const points1 = [...bezierToBspline([B1]).approximate(10)];
    for (let i = 0; i < points0.length; i++) {
      // conversion should be perfect
      expect(points0[i]!.isclose(points1[i]! as never)).toBe(true);
    }
  });

  it("quality of bezier to bspline conversion 2", () => {
    // Remove duplicate point between the two curves:
    const points0 = [...B1.approximate(10), ...[...B2.approximate(10)].slice(1)];
    const points1 = [...bezierToBspline([B1, B2]).approximate(20)];
    for (let i = 0; i < points0.length; i++) {
      // conversion should be perfect
      expect(points0[i]!.isclose(points1[i]! as never)).toBe(true);
    }
  });

  it("bezier curves to bspline error — one or more curves expected", () => {
    expect(() => bezierToBspline([])).toThrow();
  });
});

describe("split_bezier", () => {
  const points3 = (): Vec2[] =>
    Vec2.list([
      [0, 0],
      [0, 1],
      [1.5, 0.75],
      [2, 2],
    ]);

  it.each([[-1], [2]])("t validation (t=%s)", (t) => {
    expect(() => splitBezier(points3(), t)).toThrow();
  });

  it("control point validation", () => {
    expect(() => splitBezier([new Vec2([0, 0])], 0.5)).toThrow();
  });

  it("split cubic bezier", () => {
    const [left, right] = splitBezier(points3(), 0.5);
    expect(
      closeVectors(left, [
        [0.0, 0.0],
        [0.0, 0.5],
        [0.375, 0.6875],
        [0.8125, 0.90625],
      ]),
    ).toBe(true);
    expect(
      closeVectors(right, [
        [2.0, 2.0],
        [1.75, 1.375],
        [1.25, 1.125],
        [0.8125, 0.90625],
      ]),
    ).toBe(true);
  });
});

describe("quadratic_bezier_from_3p", () => {
  it("quadratic bezier from 3 points", () => {
    const qbez = quadraticBezierFrom3p([0, 0], [3, 2], [6, 0]);
    expect(qbez.point(0.5).isclose([3, 2])).toBe(true);
  });

  it("cubic bezier from 3 points", () => {
    // PORT: upstream test mirrors a quirk — it also calls
    // quadratic_bezier_from_3p (not cubic_bezier_from_3p) here.
    const cbez = quadraticBezierFrom3p([0, 0], [3, 2], [6, 0]);
    expect(cbez.point(0.5).isclose([3, 2])).toBe(true);
  });
});

describe("cubic_bezier_bbox / quadratic_bezier_bbox", () => {
  it("linear curve", () => {
    const bbox = cubicBezierBbox(
      new Bezier4P(
        Vec2.list([
          [0, 0],
          [1, 1],
          [2, 2],
          [3, 3],
        ]),
      ),
    );
    expect(bbox.extmin.isclose([0, 0, 0])).toBe(true);
    expect(bbox.extmax.isclose([3, 3, 0])).toBe(true);
  });

  it("reverse linear curve", () => {
    const bbox = cubicBezierBbox(
      new Bezier4P(
        Vec2.list([
          [3, 3],
          [2, 2],
          [-2, -2],
          [-3, -3],
        ]),
      ),
    );
    expect(bbox.extmin.isclose([-3, -3, 0])).toBe(true);
    expect(bbox.extmax.isclose([3, 3, 0])).toBe(true);
  });

  it("cubic bezier curve with one extrema", () => {
    const curve = new Bezier4P(
      Vec2.list([
        [0, 0],
        [0, 1],
        [2, 1],
        [2, 0],
      ]),
    );
    const bbox = cubicBezierBbox(curve);
    expectApprox(bbox.extmax.y, 0.75);
  });

  it("cubic bezier curve with two extrema", () => {
    const curve = new Bezier4P(
      Vec2.list([
        [0, 0],
        [0, 1],
        [2, -1],
        [2, 0],
      ]),
    );
    const bbox = cubicBezierBbox(curve);
    expectApprox(bbox.extmin.y, -0.28867513459481287);
    expectApprox(bbox.extmax.y, +0.28867513459481287);
  });

  it("closed 3d cubic bezier curve", () => {
    const curve = new Bezier4P(
      Vec3.list([
        [0, 0, -1],
        [2, 3, 0],
        [-2, 3, 0],
        [0, 0, -1],
      ]),
    );
    const bbox = cubicBezierBbox(curve);
    expectApprox(bbox.extmin.x, -0.5773502691896258);
    expectApprox(bbox.extmin.z, -1.0);
    expectApprox(bbox.extmax.x, +0.5773502691896258);
    expectApprox(bbox.extmax.y, +2.25);
    expectApprox(bbox.extmax.z, -0.25);
  });

  it("quadratic bezier curve box", () => {
    const curve = new Bezier3P(
      Vec2.list([
        [0, 0],
        [1, 1],
        [2, 0],
      ]),
    );
    const bbox = quadraticBezierBbox(curve);
    expectApprox(bbox.extmax.y, 0.5);
  });
});

describe("intersection_ray_cubic_bezier_2d", () => {
  const curve = (): Bezier4P =>
    new Bezier4P(
      Vec2.list([
        [0, -2],
        [2, 6],
        [4, -6],
        [6, 2],
      ]),
    );

  it("no intersection", () => {
    expect(intersectionRayCubicBezier2d([0, -6], [1, -6], curve()).length).toBe(0);
  });

  it("one intersection point", () => {
    const points = intersectionRayCubicBezier2d([3, -6], [3, 6], curve());
    expect(points.length).toBe(1);
    expect(points[0]!.isclose([3, 0])).toBe(true);
  });

  it("two intersection points", () => {
    const points = intersectionRayCubicBezier2d([-1.4, -2.5], [7.1, 3.9], curve());
    expect(points.length).toBe(2);
    const expected: Array<[number, number]> = [
      [0.18851028511733303, -1.3039451970881237],
      [2.5249135145844264, 0.4552289992165126],
    ];
    for (let i = 0; i < expected.length; i++) {
      expect(points[i]!.isclose(expected[i]!)).toBe(true);
    }
  });

  it("three intersection points", () => {
    const points = intersectionRayCubicBezier2d([0, 0], [1, 0], curve());
    expect(points.length).toBe(3);
    const expected: Array<[number, number]> = [
      [0.6762099922755492, 0.0],
      [3.0, 0.0],
      [5.323790007724451, 0.0],
    ];
    for (let i = 0; i < expected.length; i++) {
      expect(points[i]!.isclose(expected[i]!)).toBe(true);
    }
  });

  it("collinear ray and curve", () => {
    const c = new Bezier4P(
      Vec2.list([
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ]),
    );
    const ip = intersectionRayCubicBezier2d([0, 0], [1, 0], c);
    expect(ip.length).toBe(1);
    expect(ip[0]!.isclose([0, 0])).toBe(true); // ???
  });

  it.each([[0], [0.5], [1], [3]])("linear ray and curve (x=%s)", (x) => {
    const c = new Bezier4P(
      Vec2.list([
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
      ]),
    );
    // ray defined in +y direction
    let ip = intersectionRayCubicBezier2d([x, -1], [x, 0], c);
    expect(ip.length).toBe(1);
    expect(ip[0]!.isclose([x, 0])).toBe(true);
    // ray defined in -y direction
    ip = intersectionRayCubicBezier2d([x, 2], [x, 1], c);
    expect(ip.length).toBe(1);
    expect(ip[0]!.isclose([x, 0])).toBe(true);
  });
});
