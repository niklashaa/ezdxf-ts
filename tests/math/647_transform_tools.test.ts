// Ported from ezdxf/tests/test_06_math/test_647_transform_tools.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Matrix44 } from "../../src/math/matrix44.js";
import { Vec3, Z_AXIS } from "../../src/math/vector.js";
import { arcAngleSpanDeg } from "../../src/math/construct.js";
import { OCSTransform } from "../../src/math/transformtools.js";
import { expectApprox } from "../helpers.js";

const radians = (deg: number): number => (deg * Math.PI) / 180.0;

it("transform angle without ocs", () => {
  const ocs = new OCSTransform(new Vec3(0, 0, 1), Matrix44.zRotate(Math.PI / 2));
  expectApprox(ocs.transformAngle(0), Math.PI / 2);
});

it("transform length without ocs", () => {
  const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(2, 3, 4));
  expectApprox(ocs.transformLength([2, 0, 0]), 2 * 2);
  expectApprox(ocs.transformLength([0, 2, 0]), 2 * 3);
  expectApprox(ocs.transformLength([0, 0, 2]), 2 * 4);
});

describe("TestTransformThickness", () => {
  it.each([-2, 0, 2])("no transformation (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, new Matrix44());
    expectApprox(ocs.transformThickness(thickness), thickness);
  });

  it.each([-2, 0, 2])("reflection in x axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, 1, 1));
    expect(ocs.newOcs.uz.isclose(Z_AXIS.negate())).toBe(true);
    expectApprox(ocs.transformThickness(thickness), -thickness);
  });

  it.each([-2, 0, 2])("reflection in y axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(1, -2, 1));
    expect(ocs.newOcs.uz.isclose(Z_AXIS.negate())).toBe(true);
    expectApprox(ocs.transformThickness(thickness), -thickness);
  });

  it.each([-2, 0, 2])("reflection in z axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(1, 1, -2));
    expect(ocs.newOcs.uz.isclose(Z_AXIS)).toBe(true);
    expectApprox(ocs.transformThickness(thickness), -2 * thickness);
  });

  it.each([-2, 0, 2])("reflection in x and y axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, -2, 1));
    expect(ocs.newOcs.uz.isclose(Z_AXIS)).toBe(true);
    expectApprox(ocs.transformThickness(thickness), thickness);
  });

  it.each([-2, 0, 2])("reflection in x and z axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, 1, -2));
    expect(ocs.newOcs.uz.isclose(Z_AXIS.negate())).toBe(true);
    expectApprox(ocs.transformThickness(thickness), 2 * thickness);
  });

  it.each([-2, 0, 2])("reflection in y and z axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(1, -2, -2));
    expect(ocs.newOcs.uz.isclose(Z_AXIS.negate())).toBe(true);
    expectApprox(ocs.transformThickness(thickness), 2 * thickness);
  });

  it.each([-2, 0, 2])("reflection in x y and z axis (thickness=%s)", (thickness) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, -2, -2));
    expect(ocs.newOcs.uz.isclose(Z_AXIS)).toBe(true);
    expectApprox(ocs.transformThickness(thickness), -2 * thickness);
  });
});

describe("TestTransformWidth", () => {
  it.each([-2, 0, 2])("no transformation (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, new Matrix44());
    expectApprox(ocs.transformWidth(width), Math.abs(width));
  });

  it.each([-2, 0, 2])("uniform scaling for all axis (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, -2, -2));
    expectApprox(ocs.transformWidth(width), 2 * Math.abs(width));
  });

  it.each([-2, 0, 2])("x scaling (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(2, 1, 1));
    expectApprox(ocs.transformWidth(width), 2 * Math.abs(width));
  });

  it.each([-2, 0, 2])("y scaling (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(1, 2, 1));
    expectApprox(ocs.transformWidth(width), 2 * Math.abs(width));
  });

  it.each([-2, 0, 2])("non uniform xy scaling for x (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-3, -2, 1));
    expectApprox(ocs.transformWidth(width), 3 * Math.abs(width));
  });

  it.each([-2, 0, 2])("non uniform xy scaling for y (width=%s)", (width) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.scale(-2, -3, 1));
    expectApprox(ocs.transformWidth(width), 3 * Math.abs(width));
  });
});

const TEST_ANGLES: [number, number][] = [
  [0, 0],
  [0, 90],
  [0, 180],
  [0, 360],
  [0, 0],
  [0, -90],
  [0, -180],
];

function normalizeAngles(s: number, e: number): [number, number] {
  s = ((s % 360.0) + 360.0) % 360.0;
  e = ((e % 360.0) + 360.0) % 360.0;
  while (e < s) {
    e += 360;
  }
  return [s, e];
}

describe("TestTransformCCWAngles", () => {
  it.each(TEST_ANGLES)("no transformation (s=%s, e=%s)", (s, e) => {
    const ocs = new OCSTransform(Z_AXIS, new Matrix44());
    const [ns, ne] = ocs.transformCcwArcAnglesDeg(s, e);
    expectApprox(ns, s);
    expectApprox(ne, e);
  });

  const ROTATIONS = [45, 90, 180, 270, -45, -90, -180];
  const rotationCases: [number, number, number][] = [];
  for (const rotation of ROTATIONS) {
    for (const [s, e] of TEST_ANGLES) {
      rotationCases.push([s, e, rotation]);
    }
  }

  it.each(rotationCases)("rotation (s=%s, e=%s, rot=%s)", (s, e, rotation) => {
    const ocs = new OCSTransform(Z_AXIS, Matrix44.zRotate(radians(rotation)));
    const newAngles = normalizeAngles(...ocs.transformCcwArcAnglesDeg(s, e));
    const expected = normalizeAngles(s + rotation, e + rotation);
    expectApprox(newAngles[0], expected[0]);
    expectApprox(newAngles[1], expected[1]);
  });

  const REFLECTIONS: [number, number, string][] = [
    [-1, 1, "x"],
    [1, -1, "y"],
    [-1, -1, "xy"],
  ];
  const REFLECT_ROTATIONS = [45, 90, 180, 270, -45, -90, -180, -270];
  const reflectionCases: [number, number, number, number, number][] = [];
  for (const [sx, sy] of REFLECTIONS) {
    for (const rotation of REFLECT_ROTATIONS) {
      for (const [s, e] of TEST_ANGLES) {
        reflectionCases.push([s, e, rotation, sx, sy]);
      }
    }
  }

  it.each(reflectionCases)(
    "reflections (s=%s, e=%s, rot=%s, sx=%s, sy=%s)",
    (s, e, rotation, sx, sy) => {
      const m = Matrix44.chain(Matrix44.scale(sx, sy, 1), Matrix44.zRotate(rotation));
      const expectedStart = m.transform(Vec3.fromDegAngle(s));
      const expectedEnd = m.transform(Vec3.fromDegAngle(e));
      const expectedAngleSpan = arcAngleSpanDeg(s, e);

      const ocs = new OCSTransform(Z_AXIS, m);
      const [newS, newE] = ocs.transformCcwArcAnglesDeg(s, e);
      const wcsStart = ocs.newOcs.toWcs(Vec3.fromDegAngle(newS));
      const wcsEnd = ocs.newOcs.toWcs(Vec3.fromDegAngle(newE));
      expectApprox(arcAngleSpanDeg(newS, newE), expectedAngleSpan);
      expect(wcsStart.isclose(expectedStart)).toBe(true);
      expect(wcsEnd.isclose(expectedEnd)).toBe(true);
    },
  );
});
