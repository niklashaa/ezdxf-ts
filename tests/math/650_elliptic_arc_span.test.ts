// Ported from ezdxf/tests/test_06_math/test_650_elliptic_arc_span.py
import { describe, it, expect } from "vitest";
import { ellipseParamSpan } from "../../src/math/construct2d.js";
import {
  arcAngleSpanDeg,
  arcAngleSpanRad,
} from "../../src/math/construct.js";
import { expectApprox } from "../helpers.js";

const radians = (deg: number): number => (deg * Math.PI) / 180.0;
const degrees = (rad: number): number => (rad * 180.0) / Math.PI;

const NO_CURVE: [number, number][] = [
  [0, 0],
  [90, 90],
  [-90, -90],
  [180, 180],
  [-180, -180],
  [270, 270],
  [-270, -270],
  [360, 360],
  [-360, -360],
  [720, 720],
  [-720, -720],
];

const CLOSED_CURVE: [number, number][] = [
  [0, 360],
  [360, 0],
  [-360, 0],
  [0, -360],
  [90, 450],
  [180, 540],
  [180, -180],
  [-180, 180],
  [90, -270],
  [-90, 270],
];

const PARTIAL_ARC: [number, number, number][] = [
  [0, 90, 90],
  [0, -90, 270],
  [0, 180, 180],
  [0, -180, 180],
  [180, 360, 180],
  [-180, -360, 180],
  [-90, 360, 90],
  [90, -360, 270],
  [-90, -360, 90],
  [90, 360, 270],
  [360, 90, 90], // start angle 360 is 0
  [360, -90, 270], // start angle 360 is 0
  [-360, 90, 90], // start angle -360 is 0
  [-360, -90, 270], // start angle -360 is 0
  [30, -30, 300], // crossing 0 deg
  [-30, 30, 60], // crossing 0 deg
  [90, -90, 180],
  [-90, 90, 180],
  [360, 400, 40],
  [400, 360, 320],
];

// TestArcParamSpan and its two subclasses share the same parametrizations; the
// only difference is the `span` implementation.
function arcParamSpanSuite(name: string, span: (s: number, e: number) => number) {
  describe(name, () => {
    it.each(NO_CURVE)("no curve start=%s end=%s", (start, end) => {
      expectApprox(span(start, end), 0);
    });

    it.each(CLOSED_CURVE)("closed curve start=%s end=%s", (start, end) => {
      expectApprox(span(start, end), 360.0);
    });

    it.each(PARTIAL_ARC)(
      "partial arc start=%s end=%s",
      (start, end, expected) => {
        expectApprox(span(start, end), expected);
      },
    );
  });
}

arcParamSpanSuite("TestArcParamSpan", (s, e) => arcAngleSpanDeg(s, e));
arcParamSpanSuite("TestEllipseParamSpan", (s, e) =>
  degrees(ellipseParamSpan(radians(s), radians(e))),
);
arcParamSpanSuite("TestArcParamSpanRadians", (s, e) =>
  degrees(arcAngleSpanRad(radians(s), radians(e))),
);

const PI2 = Math.PI / 2.0;
const TAU = 2.0 * Math.PI;

describe("TestParamSpan", () => {
  // Preserved old param span test.
  // This tests work without degrees-radians-degrees conversion
  it.each([
    [0, 0],
    [Math.PI, Math.PI],
    [TAU, TAU],
    [0, 0],
    [-Math.PI, -Math.PI],
    [-TAU, -TAU],
  ])("no ellipse start=%s end=%s", (start, end) => {
    expect(ellipseParamSpan(start, end)).toBe(0.0);
  });

  it.each([
    [0, TAU],
    [TAU, 0],
    [Math.PI, -Math.PI],
    [0, -TAU],
    [-TAU, 0],
    [-Math.PI, Math.PI],
  ])("full ellipse start=%s end=%s", (start, end) => {
    expectApprox(ellipseParamSpan(start, end), TAU);
  });

  it.each([
    [0, PI2, PI2],
    [PI2, 0, Math.PI * 1.5],
    [PI2, Math.PI, PI2],
    [PI2, -PI2, Math.PI],
    [Math.PI, 0, Math.PI],
    [0, Math.PI, Math.PI],
    [0, -PI2, Math.PI * 1.5],
    [-PI2, 0, PI2],
    [-PI2, -Math.PI, Math.PI * 1.5],
    [-PI2, PI2, Math.PI],
    [-Math.PI, 0, Math.PI],
    [0, -Math.PI, Math.PI],
  ])("elliptic arc start=%s end=%s", (start, end, expected) => {
    expectApprox(ellipseParamSpan(start, end), expected);
  });
});
