// Ported from ezdxf/tests/test_06_math/test_610_ocs.py
import { it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector";
import { Matrix44 } from "../../src/math/matrix44";
import { OCS } from "../../src/math/ucs";
import { pyRound } from "../../src/python";

const EXTRUSION: [number, number, number] = [
  0.7081979129501316, 0.0754851955385861, 0.7019670229772758,
];

function isClosePoints(
  p1: Iterable<number>,
  p2: Iterable<number>,
  places = 6,
): boolean {
  const a = [...p1];
  const b = [...p2];
  for (let i = 0; i < a.length; i++) {
    if (pyRound(a[i]!, places) !== pyRound(b[i]!, places)) {
      return false;
    }
  }
  return true;
}

it("wcs to ocs", () => {
  const ocs = new OCS(EXTRUSION);
  expect(
    isClosePoints(ocs.fromWcs([-9.56460754, 8.44764172, 9.97894327]), [
      9.41378764657076, 13.15481838975576, 0.8689258932616031,
    ]),
  ).toBe(true);
  expect(
    isClosePoints(ocs.fromWcs([-1.60085321, 9.29648008, 1.85322122]), [
      9.41378764657076, 1.745643639268379, 0.8689258932616031,
    ]),
  ).toBe(true);
  expect(
    isClosePoints(ocs.fromWcs([-3.56027455, 9.08762984, 3.85249348]), [
      9.41378764657076, 4.552784531093068, 0.8689258932616031,
    ]),
  ).toBe(true);
  expect(
    isClosePoints(ocs.fromWcs([-5.53851623, 8.87677359, 5.87096886]), [
      9.41378764657076, 7.386888158025531, 0.8689258932616031,
    ]),
  ).toBe(true);
});

it("ocs to wcs", () => {
  const ocs = new OCS(EXTRUSION);
  const wcs = ocs.toWcs([9.41378764657076, 13.15481838975576, 0.8689258932616031]);
  expect(isClosePoints(wcs, [-9.56460754, 8.44764172, 9.97894327])).toBe(true);
  expect(
    isClosePoints(
      ocs.toWcs([9.41378764657076, 1.745643639268379, 0.8689258932616031]),
      [-1.60085321, 9.29648008, 1.85322122],
    ),
  ).toBe(true);
  expect(
    isClosePoints(
      ocs.toWcs([9.41378764657076, 4.552784531093068, 0.8689258932616031]),
      [-3.56027455, 9.08762984, 3.85249348],
    ),
  ).toBe(true);
  expect(
    isClosePoints(
      ocs.toWcs([9.41378764657076, 7.386888158025531, 0.8689258932616031]),
      [-5.53851623, 8.87677359, 5.87096886],
    ),
  ).toBe(true);
});

it("matrix44 to ocs", () => {
  const ocs = new OCS(EXTRUSION);
  const matrix = Matrix44.ucs(ocs.ux, ocs.uy, ocs.uz);
  expect(
    isClosePoints(
      matrix.ocsFromWcs(new Vec3(-9.56460754, 8.44764172, 9.97894327)),
      [9.41378764657076, 13.15481838975576, 0.8689258932616031],
    ),
  ).toBe(true);
});

it("matrix44 to wcs", () => {
  const ocs = new OCS(EXTRUSION);
  const matrix = Matrix44.ucs(ocs.ux, ocs.uy, ocs.uz);
  expect(
    isClosePoints(
      matrix.ocsToWcs(
        new Vec3(9.41378764657076, 13.15481838975576, 0.8689258932616031),
      ),
      [-9.56460754, 8.44764172, 9.97894327],
    ),
  ).toBe(true);
});
