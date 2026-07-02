// Ported from ezdxf/tests/test_06_math/test_652_approx_param_t.py
//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// The whole module exercises ApproxParamT / ConstructionPolyline from
// ezdxf.math.curvetools, which is not ported yet (wave 5). Every test here is
// skipped until curvetools lands.
import { describe, it } from "vitest";

describe("TestGenericFeatures", () => {
  it.skip("access to construction polyline — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("get max_t — needs curvetools.ApproxParamT, wave 5", () => {});
});

describe("TestQuadraticBezier", () => {
  it.skip("start param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("end param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("certain distance — needs curvetools.ApproxParamT, wave 5", () => {});
});

describe("TestCubicBezier", () => {
  it.skip("start param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("end param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("certain distance — needs curvetools.ApproxParamT, wave 5", () => {});
});

describe("TestCubicSpline", () => {
  it.skip("max_t is not 1 — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("start param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("end param — needs curvetools.ApproxParamT, wave 5", () => {});
  it.skip("certain distance — needs curvetools.ApproxParamT, wave 5", () => {});
});
