// Ported from ezdxf/tests/test_06_math/test_632_bezier3p.py
// PORT: upstream parametrizes over [Bezier3P, CBezier3P] (pure-Python + C ext);
// only the pure-Python implementation exists here, so the `bezier` fixture
// collapses to Bezier3P.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import type { UVec } from "../../src/math/vector.js";
import { Matrix44 } from "../../src/math/matrix44.js";
import { Bezier3P } from "../../src/math/bezier3p.js";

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

const DEFPOINTS2D = Vec2.list([[0.0, 0.0], [5.0, 5.0], [10.0, 0.0]]);
const DEFPOINTS3D = Vec3.list([
  [0.0, 0.0, 0.0],
  [50.0, 50.0, 50.0],
  [100.0, 0.0, 0.0],
]);

const POINTS2D: [number, number][] = [
  [0.0, 0.0], [1.0, 0.9], [2.0, 1.6], [3.0, 2.1], [4.0, 2.4], [5.0, 2.5],
  [6.0, 2.4], [7.0, 2.1], [8.0, 1.6], [9.0, 0.9], [10.0, 0.0],
];
const TANGENTS2D: [number, number][] = [
  [10.0, 10.0], [10.0, 8.0], [10.0, 6.0], [10.0, 4.0], [10.0, 2.0], [10.0, 0.0],
  [10.0, -2.0], [10.0, -4.0], [10.0, -6.0], [10.0, -8.0], [10.0, -10.0],
];

describe("Bezier3P", () => {
  it("accepts 2d points", () => {
    const curve = new Bezier3P(DEFPOINTS2D);
    POINTS2D.forEach((chk, index) => {
      expect(curve.point(index * 0.1).isclose(new Vec2(chk))).toBe(true);
    });
  });

  it.skip("objects are immutable (Python tuple assignment TypeError — N/A in TS)", () => {
    // upstream asserts control_points[0] = (1, 2, 3) raises TypeError; TS arrays
    // are not immutable and controlPoints returns a fresh array each call.
  });

  it("approximate", () => {
    const curve = new Bezier3P(DEFPOINTS2D);
    expect(() => [...curve.approximate(0)]).toThrow();
    const a1 = [...curve.approximate(1)];
    expect(a1[0]!.isEqual(DEFPOINTS2D[0]!)).toBe(true);
    expect(a1[1]!.isEqual(DEFPOINTS2D[DEFPOINTS2D.length - 1]!)).toBe(true);
    const a2 = [...curve.approximate(2)];
    expect(a2[0]!.isEqual(new Vec2(POINTS2D[0]!))).toBe(true);
    expect(a2[1]!.isEqual(new Vec2(POINTS2D[5]!))).toBe(true);
    expect(a2[2]!.isEqual(new Vec2(POINTS2D[POINTS2D.length - 1]!))).toBe(true);
  });

  it("first derivative", () => {
    const dbcurve = new Bezier3P(DEFPOINTS2D);
    TANGENTS2D.forEach((chk, index) => {
      expect(dbcurve.tangent(index * 0.1).isclose(new Vec2(chk))).toBe(true);
    });
  });

  it("reverse points", () => {
    const curve = new Bezier3P(DEFPOINTS2D);
    const vertices = [...curve.approximate(10)];
    const revCurve = curve.reverse();
    const revVertices = [...revCurve.approximate(10)];
    expect(closeVectors([...vertices].reverse(), revVertices)).toBe(true);
  });

  it("transformation interface", () => {
    const curve = new Bezier3P(DEFPOINTS3D);
    const next = curve.transform(Matrix44.translate(1, 2, 3));
    expect(
      next.controlPoints[0].isEqual(new Vec3(DEFPOINTS3D[0]!).add([1, 2, 3])),
    ).toBe(true);
    expect(next.controlPoints[0].isEqual(curve.controlPoints[0])).toBe(false);
  });

  it("transformation returns always 3d curves", () => {
    const curve = new Bezier3P(DEFPOINTS2D);
    const next = curve.transform(Matrix44.translate(1, 2, 3));
    expect(next.controlPoints[0].length).toBe(3);
  });

  it("flattening", () => {
    const curve = new Bezier3P(DEFPOINTS2D);
    expect([...curve.flattening(1.0, 4)].length).toBe(5);
    expect([...curve.flattening(0.1, 4)].length).toBe(9);
  });

  it.each([
    1e99, 1e79, 1e59, 1e39, 1e19, 1e9, 1e6, 1000, 0,
    -1e99, -1e79, -1e59, -1e39, -1e19, -1e9, -1e6, -1000,
  ])("flattening big z coordinates (z=%d)", (z) => {
    // Test based on issue #574
    const cp = Vec3.list([
      [888, 770, z],
      [887, 623, z],
      [901, 478, z],
    ]);
    const curve = new Bezier3P(cp);
    const points = [...curve.flattening(0.01)];
    // Don't care about the result, it should just not break!
    expect(points.length).toBeGreaterThan(0);
  });

  it("approximated length", () => {
    const length = new Bezier3P(DEFPOINTS3D).approximatedLength(64);
    expect(length).toBeCloseTo(127.12269127455725, 6);
  });

  it.skip("pickle support (CPython pickle — N/A in TS)", () => {
    // upstream round-trips through pickle; no equivalent in TS.
  });
});
