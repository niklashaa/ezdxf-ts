// Ported from ezdxf/tests/test_06_math/test_652_approx_param_t.py
//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
import { describe, it, beforeAll, expect } from "vitest";
import { ApproxParamT } from "../../src/math/polyline.js";
import { Bezier3P } from "../../src/math/bezier3p.js";
import { Bezier4P } from "../../src/math/bezier4p.js";
import { BSpline, openUniformKnotVector } from "../../src/math/bspline.js";
import { Vec2 } from "../../src/math/vector.js";
import { expectApprox } from "../helpers.js";

describe("TestGenericFeatures", () => {
  const curve = (): Bezier3P<Vec2> =>
    new Bezier3P<Vec2>(
      Vec2.list([
        [0, 0],
        [1, 2],
        [2, 4],
      ]) as Vec2[],
    );

  it("access to construction polyline", () => {
    const approx = new ApproxParamT(curve(), { segments: 100 });
    expectApprox(approx.polyline.length, 4.472135954999586);
  });

  it("get max_t", () => {
    const approx = new ApproxParamT(curve(), { segments: 100 });
    expect(approx.maxT).toBe(1.0);
  });
});

describe("TestQuadraticBezier", () => {
  let approx: ApproxParamT;
  beforeAll(() => {
    approx = new ApproxParamT(
      new Bezier3P<Vec2>(
        Vec2.list([
          [0, 0],
          [1, 2],
          [2, 4],
        ]) as Vec2[],
      ),
    );
  });

  it("start param", () => {
    expectApprox(approx.paramT(0), 0.0);
  });

  it("end param", () => {
    expectApprox(approx.paramT(approx.polyline.length), 1.0);
  });

  it("certain distance", () => {
    const t = 0.4472135954999581;
    expectApprox(approx.paramT(2.0), t);
    expectApprox(approx.distance(t), 2.0);
  });
});

describe("TestCubicBezier", () => {
  let approx: ApproxParamT;
  beforeAll(() => {
    approx = new ApproxParamT(
      new Bezier4P<Vec2>(
        Vec2.list([
          [0, 0],
          [1, 2],
          [2, 4],
          [3, 1],
        ]) as Vec2[],
      ),
    );
  });

  it("start param", () => {
    expectApprox(approx.paramT(0), 0.0);
  });

  it("end param", () => {
    expectApprox(approx.paramT(approx.polyline.length), 1.0);
  });

  it("certain distance", () => {
    const t = 0.31949832059570293;
    expectApprox(approx.paramT(2.0), t);
    expectApprox(approx.distance(t), 2.0);
  });
});

describe("TestCubicSpline", () => {
  const points: [number, number][] = [
    [0, 0],
    [1, 2],
    [2, 4],
    [3, 1],
    [4, 2],
  ];
  // by default knot values are normalized in the range [0, 1], this creates a
  // not normalized knot vector in the range [0, 2]:
  const spline = (): BSpline =>
    new BSpline(points, 4, openUniformKnotVector(points.length, 4));
  const makeApprox = (): ApproxParamT =>
    new ApproxParamT(spline(), { maxT: spline().maxT });

  it("max_t is not 1", () => {
    expectApprox(spline().maxT, 2.0);
  });

  it("start param", () => {
    const approx = makeApprox();
    expectApprox(approx.paramT(0), 0.0);
    expectApprox(approx.distance(0.0), 0.0);
  });

  it("end param", () => {
    const approx = makeApprox();
    const length = approx.polyline.length;
    expectApprox(approx.paramT(length), 2.0);
    expectApprox(approx.distance(2.0), length);
  });

  it("certain distance", () => {
    const approx = makeApprox();
    const t = 0.6692720686599521;
    expectApprox(approx.paramT(3.0), t);
    expectApprox(approx.distance(t), 3.0);
  });
});
