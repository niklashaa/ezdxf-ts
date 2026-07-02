// Ported from ezdxf/tests/test_06_math/test_611_ucs.py
import { it, expect } from "vitest";
import { Vec3, X_AXIS, Y_AXIS, Z_AXIS } from "../../src/math/vector";
import { Matrix44 } from "../../src/math/matrix44";
import { UCS } from "../../src/math/ucs";
import { isClose } from "../../src/python";

const radians = (deg: number): number => (deg * Math.PI) / 180;

it("ucs init", () => {
  const ucs = new UCS();
  expect(ucs.origin.isEqual([0, 0, 0])).toBe(true);
  expect(ucs.ux.isEqual([1, 0, 0])).toBe(true);
  expect(ucs.uy.isEqual([0, 1, 0])).toBe(true);
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true);

  expect(ucs.fromWcs(new Vec3(3, 4, 5)).isEqual([3, 4, 5])).toBe(true);
  expect(ucs.toWcs(new Vec3(5, 4, 3)).isEqual([5, 4, 3])).toBe(true);
});

it("ucs init ux uy", () => {
  let ucs = new UCS(undefined, X_AXIS, Y_AXIS);
  expect(ucs.uz.isEqual(Z_AXIS)).toBe(true);
  ucs = new UCS(undefined, Y_AXIS, X_AXIS);
  expect(ucs.uz.isEqual(Z_AXIS.negate())).toBe(true);
});

it("ucs init ux uz", () => {
  const ucs = new UCS(undefined, X_AXIS, null, Z_AXIS);
  expect(ucs.uy.isEqual(Y_AXIS)).toBe(true);
});

it("ucs init uy uz", () => {
  let ucs = new UCS(undefined, null, Y_AXIS, Z_AXIS);
  expect(ucs.ux.isEqual(X_AXIS)).toBe(true);
  ucs = new UCS(undefined, null, Z_AXIS, X_AXIS);
  expect(ucs.ux.isEqual(Y_AXIS)).toBe(true);
});

it("translation", () => {
  const ucs = new UCS([3, 4, 5]);
  expect(ucs.origin.isEqual([3, 4, 5])).toBe(true);
  expect(ucs.ux.isEqual([1, 0, 0])).toBe(true);
  expect(ucs.uy.isEqual([0, 1, 0])).toBe(true);
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true);
  expect(ucs.fromWcs(new Vec3(3, 4, 5)).isEqual([0, 0, 0])).toBe(true);
  expect(ucs.toWcs(new Vec3(1, 1, 1)).isEqual([4, 5, 6])).toBe(true);
});

it("rotation", () => {
  // normalization is not necessary
  const ux = new Vec3(1, 2, 0);
  // only cartesian coord systems work
  const uy = ux.rotateDeg(90);
  const ucs = new UCS(undefined, ux, uy);
  expect(ucs.ux.isEqual(ux.normalize())).toBe(true);
  expect(ucs.uy.isEqual(uy.normalize())).toBe(true);
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true);
  expect(ucs.isCartesian).toBe(true);
});

it("matrix44 rotation", () => {
  // normalization is not necessary
  const ux = new Vec3(1, 2, 0);
  // only cartesian coord systems work
  const uy = ux.rotateDeg(90);
  const ucs = new UCS(undefined, ux, uy);
  const m = Matrix44.ucs(ux.normalize(), uy.normalize());
  expect(m.ux.isEqual(ux.normalize())).toBe(true);
  expect(m.uy.isEqual(uy.normalize())).toBe(true);
  expect(m.uz.isEqual([0, 0, 1])).toBe(true);
  expect(m.isCartesian).toBe(true);
  const v = m.transform([1, 2, 3]);
  expect(v.isEqual(ucs.toWcs([1, 2, 3]))).toBe(true);
  expect(m.ucsVertexFromWcs(v).isclose([1, 2, 3])).toBe(true);
});

it("transformation", () => {
  const axis = Vec3.random();
  const angle = 1.5;
  const ucs = new UCS([3, 4, 5]);
  const m = Matrix44.axisRotate(axis, angle);
  const expectedOrigin = m.transform(ucs.origin);
  const expectedUx = m.transform(ucs.ux);
  const expectedUy = m.transform(ucs.uy);
  const expectedUz = m.transform(ucs.uz);
  const newUcs = ucs.transform(m);

  expect(newUcs.origin.isclose(expectedOrigin)).toBe(true);
  expect(newUcs.ux.isclose(expectedUx)).toBe(true);
  expect(newUcs.uy.isclose(expectedUy)).toBe(true);
  expect(newUcs.uz.isclose(expectedUz)).toBe(true);
});

it("none cartesian", () => {
  const ucs = new UCS(undefined, [1, 2], [0, 2]);
  expect(ucs.isCartesian).toBe(false);
});

it("arbitrary ucs", () => {
  const origin = new Vec3(3, 3, 3);
  const ux = new Vec3(1, 2, 0);
  const defPointInXyPlane = new Vec3(3, 10, 4);
  const uz = ux.cross(defPointInXyPlane.sub(origin));
  const ucs = new UCS(origin, ux, null, uz);
  const m = Matrix44.ucs(ucs.ux, ucs.uy, ucs.uz, ucs.origin);
  const defPointInUcs = ucs.fromWcs(defPointInXyPlane);

  expect(ucs.ux.isEqual(m.ux)).toBe(true);
  expect(ucs.uy.isEqual(m.uy)).toBe(true);
  expect(ucs.uz.isEqual(m.uz)).toBe(true);
  expect(ucs.origin.isEqual(m.origin)).toBe(true);

  expect(defPointInUcs.isEqual(m.ucsVertexFromWcs(defPointInXyPlane))).toBe(true);
  expect(defPointInUcs.z).toBe(0);
  expect(ucs.toWcs(defPointInUcs).isclose(defPointInXyPlane)).toBe(true);
  expect(ucs.isCartesian).toBe(true);
});

it("ucs direction to ocs direction", () => {
  const ucs = UCS.fromXAxisAndPointInXy([1, 2, 3], [2, 3, 4], [3, 2, 5]);
  expect(ucs.isCartesian).toBe(true);
  const expected: [number, number, number] = [
    -3.350073025395333, 2.9626020192591795, 6,
  ];
  expect(ucs.ucsDirectionToOcsDirection(new Vec3(2, 4, 6)).isclose(expected)).toBe(
    true,
  );
});

it("to ocs", () => {
  const ucs = new UCS(undefined, [0, 0, -1], null, [1, 0, 0]);
  expect(ucs.isCartesian).toBe(true);
  expect(ucs.toOcs([1, 0, 0]).isclose([0, -1, 0])).toBe(true);
});

it("points to ocs", () => {
  const ucs = new UCS(undefined, [0, 0, -1], null, [1, 0, 0]);
  const points: [number, number, number][] = [
    [1, 2, 3],
    [4, 5, 6],
    [9, 8, 7],
  ];
  const expected = points.map((p) => ucs.toOcs(p));
  const result = [...ucs.pointsToOcs(points)];
  expect(result.length).toBe(expected.length);
  for (let i = 0; i < result.length; i++) {
    expect(result[i]!.isEqual(expected[i]!)).toBe(true);
  }
});

it("to ocs angle deg", () => {
  const ucs = UCS.fromXAxisAndPointInXy([1, 2, 3], [2, 3, 4], [3, 2, 5]);
  const expected = 120.077450607124;
  expect(isClose(ucs.toOcsAngleDeg(45), expected)).toBe(true);
});

it("constructor functions", () => {
  // does not check the math, because this would just duplicate the implementation
  const origin = new Vec3(3, 3, 3);
  const axis = new Vec3(1, 0, -1);
  const defPoint = new Vec3(3, 10, 4);
  let ucs = UCS.fromXAxisAndPointInXy(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).z, 0)).toBe(true);

  ucs = UCS.fromXAxisAndPointInXz(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).y, 0)).toBe(true);

  ucs = UCS.fromYAxisAndPointInXy(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).z, 0)).toBe(true);

  ucs = UCS.fromYAxisAndPointInYz(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).x, 0)).toBe(true);

  ucs = UCS.fromZAxisAndPointInXz(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).y, 0)).toBe(true);

  ucs = UCS.fromZAxisAndPointInYz(origin, axis, defPoint);
  expect(ucs.isCartesian).toBe(true);
  expect(isClose(ucs.fromWcs(defPoint).x, 0)).toBe(true);
});

it("rotate x axis", () => {
  const ucs = new UCS().rotate([1, 0, 0], radians(90));
  expect(ucs.ux.isclose([1, 0, 0])).toBe(true);
  expect(ucs.uy.isclose([0, 0, 1])).toBe(true);
  expect(ucs.uz.isclose([0, -1, 0])).toBe(true);
});

it("rotate y axis", () => {
  const ucs = new UCS().rotate([0, 1, 0], radians(90));
  expect(ucs.ux.isclose([0, 0, -1])).toBe(true);
  expect(ucs.uy.isclose([0, 1, 0])).toBe(true);
  expect(ucs.uz.isclose([1, 0, 0])).toBe(true);
});

it("rotate z axis", () => {
  const ucs = new UCS().rotate([0, 0, 1], radians(90));
  expect(ucs.ux.isclose([0, 1, 0])).toBe(true);
  expect(ucs.uy.isclose([-1, 0, 0])).toBe(true);
  expect(ucs.uz.isclose([0, 0, 1])).toBe(true);
});

it("rotate local x", () => {
  let ucs = new UCS();
  expect(ucs.ux.isEqual([1, 0, 0])).toBe(true); // WCS x-axis
  expect(ucs.uy.isEqual([0, 1, 0])).toBe(true); // WCS y-axis
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true); // WCS z-axis
  ucs = ucs.rotateLocalX(Math.PI / 2);
  expect(ucs.ux.isclose([1, 0, 0])).toBe(true); // WCS x-axis
  expect(ucs.uy.isclose([0, 0, 1])).toBe(true); // WCS z-axis
  expect(ucs.uz.isclose([0, -1, 0])).toBe(true); // WCS -y-axis
});

it("rotate local y", () => {
  let ucs = new UCS();
  expect(ucs.ux.isEqual([1, 0, 0])).toBe(true); // WCS x-axis
  expect(ucs.uy.isEqual([0, 1, 0])).toBe(true); // WCS y-axis
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true); // WCS z-axis
  ucs = ucs.rotateLocalY(Math.PI / 2);
  expect(ucs.ux.isclose([0, 0, -1])).toBe(true); // WCS -z-axis
  expect(ucs.uy.isclose([0, 1, 0])).toBe(true); // WCS y-axis
  expect(ucs.uz.isclose([1, 0, 0])).toBe(true); // WCS x-axis
});

it("rotate local z", () => {
  let ucs = new UCS();
  expect(ucs.ux.isEqual([1, 0, 0])).toBe(true); // WCS x-axis
  expect(ucs.uy.isEqual([0, 1, 0])).toBe(true); // WCS y-axis
  expect(ucs.uz.isEqual([0, 0, 1])).toBe(true); // WCS z-axis
  ucs = ucs.rotateLocalZ(Math.PI / 2);
  expect(ucs.ux.isclose([0, 1, 0])).toBe(true); // WCS y-axis
  expect(ucs.uy.isclose([-1, 0, 0])).toBe(true); // WCS -x-axis
  expect(ucs.uz.isclose([0, 0, 1])).toBe(true); // WCS z-axis
});

it("shift ucs", () => {
  const ucs = new UCS();
  ucs.shift([1, 2, 3]);
  expect(ucs.origin.isEqual([1, 2, 3])).toBe(true);
  ucs.shift([1, 2, 3]);
  expect(ucs.origin.isEqual([2, 4, 6])).toBe(true);
});

it("moveto", () => {
  const ucs = new UCS();
  ucs.moveto([1, 2, 3]);
  expect(ucs.origin.isEqual([1, 2, 3])).toBe(true);
  ucs.moveto([3, 2, 1]);
  expect(ucs.origin.isEqual([3, 2, 1])).toBe(true);
});
