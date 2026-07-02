// Ported from ezdxf/tests/test_06_math/test_612_ucs_pass_trough.py
import { it, expect } from "vitest";
import { Vec3, X_AXIS, Y_AXIS, Z_AXIS } from "../../src/math/vector";
import { UCS, PassTroughUCS } from "../../src/math/ucs";

it("u vectors", () => {
  const ucs = new PassTroughUCS();
  expect(ucs.ux.isEqual(X_AXIS)).toBe(true);
  expect(ucs.uy.isEqual(Y_AXIS)).toBe(true);
  expect(ucs.uz.isEqual(Z_AXIS)).toBe(true);
});

it("to wcs", () => {
  const ucs = new PassTroughUCS();
  expect(ucs.toWcs([1, 2, 3]).isEqual(new Vec3(1, 2, 3))).toBe(true);
  expect(ucs.toWcs([3, 4, 5]).isEqual(new Vec3(3, 4, 5))).toBe(true);

  const ucs2 = new UCS();
  expect(ucs.toWcs([1, 2, 3]).isEqual(ucs2.toWcs([1, 2, 3]))).toBe(true);
  expect(ucs.toWcs([3, 4, 5]).isEqual(ucs2.toWcs([3, 4, 5]))).toBe(true);
});

it("points to wcs", () => {
  const ucs = new PassTroughUCS();
  const result = [...ucs.pointsToWcs([[1, 2, 3], [3, 4, 5]])];
  const expected = [new Vec3(1, 2, 3), new Vec3(3, 4, 5)];
  expect(result.length).toBe(expected.length);
  for (let i = 0; i < result.length; i++) {
    expect(result[i]!.isEqual(expected[i]!)).toBe(true);
  }

  const ucs2 = new UCS();
  const a = [...ucs.pointsToWcs([[1, 2, 3], [3, 4, 5]])];
  const b = [...ucs2.pointsToWcs([[1, 2, 3], [3, 4, 5]])];
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) {
    expect(a[i]!.isEqual(b[i]!)).toBe(true);
  }
});

it("to ocs", () => {
  const ucs = new PassTroughUCS();
  expect(ucs.toOcs([1, 2, 3]).isEqual(new Vec3(1, 2, 3))).toBe(true);
  expect(ucs.toOcs([3, 4, 5]).isEqual(new Vec3(3, 4, 5))).toBe(true);
});

it("points to ocs", () => {
  const ucs = new PassTroughUCS();
  const result = [...ucs.pointsToOcs([[1, 2, 3], [3, 4, 5]])];
  const expected = [new Vec3(1, 2, 3), new Vec3(3, 4, 5)];
  expect(result.length).toBe(expected.length);
  for (let i = 0; i < result.length; i++) {
    expect(result[i]!.isEqual(expected[i]!)).toBe(true);
  }
});

it("from wcs", () => {
  const ucs = new PassTroughUCS();
  expect(ucs.fromWcs([1, 2, 3]).isEqual(new Vec3(1, 2, 3))).toBe(true);
  expect(ucs.fromWcs([3, 4, 5]).isEqual(new Vec3(3, 4, 5))).toBe(true);

  const ucs2 = new UCS();
  expect(ucs.fromWcs([1, 2, 3]).isEqual(ucs2.fromWcs(new Vec3(1, 2, 3)))).toBe(true);
  expect(ucs.fromWcs([3, 4, 5]).isEqual(ucs2.fromWcs(new Vec3(3, 4, 5)))).toBe(true);
});

it("points from wcs", () => {
  const points = Vec3.list([[1, 2, 3], [3, 4, 5]]);
  const ucs = new PassTroughUCS();
  const result = [...ucs.pointsFromWcs(points)];
  expect(result.length).toBe(points.length);
  for (let i = 0; i < result.length; i++) {
    expect(result[i]!.isEqual(points[i]!)).toBe(true);
  }

  const ucs2 = new UCS();
  const a = [...ucs.pointsFromWcs(points)];
  const b = [...ucs2.pointsFromWcs(points)];
  expect(a.length).toBe(b.length);
  for (let i = 0; i < a.length; i++) {
    expect(a[i]!.isEqual(b[i]!)).toBe(true);
  }
});
