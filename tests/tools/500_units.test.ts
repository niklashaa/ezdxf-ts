// Ported from ezdxf/tests/test_05_tools/test_500_units.py
//
// Covers src/units.ts (DrawingUnits, PaperSpaceUnits, conversionFactor,
// unitName). Python's callable `u("m")` (DrawingUnits.__call__) is `u.call("m")`
// here; `from_msp`/`to_msp` are `fromMsp`/`toMsp`.
import { describe, it, expect } from "vitest";
import {
  DrawingUnits,
  PaperSpaceUnits,
  conversionFactor,
  unitName,
} from "../../src/units";
import { isClose } from "../../src/python";

it("1 drawing unit = 1 m", () => {
  const u = new DrawingUnits(1, "m");
  expect(7 * u.call("m")).toBe(7);
  // rounding errors!
  expect(isClose(7 * u.call("dm"), 0.7)).toBe(true);
  expect(7 * u.call("cm")).toBe(0.07);
  expect(7 * u.call("mm")).toBe(0.007);
  expect(7 * u.call("km")).toBe(7000);
  expect(isClose(7 * u.call("ft"), 2.1336)).toBe(true);
  expect(isClose(70 * u.call("in"), 1.778)).toBe(true);
  expect(isClose(7 * u.call("yd"), 6.4008)).toBe(true);
});

it("easy usage", () => {
  const u = new DrawingUnits(1, "m");
  const cm = u.call("cm");
  expect(100 * cm).toBe(1);
});

it("1 drawing unit = 2 m", () => {
  const u = new DrawingUnits(2, "m");
  expect(1 * u.call("m")).toBe(2);
  expect(7 * u.call("m")).toBe(14);
  expect(7 * u.call("cm")).toBe(0.14);
  expect(7 * u.call("mm")).toBe(0.014);
  expect(7 * u.call("km")).toBe(14000);
});

it("1 drawing unit = 1 ft", () => {
  const u = new DrawingUnits(1, "ft");
  expect(isClose(1 * u.call("ft"), 1)).toBe(true);
  expect(isClose(10 * u.call("yd"), 30)).toBe(true);
  expect(isClose(100 * u.call("in"), 8.3333333333)).toBe(true);
  expect(Math.round(u.call("mi"))).toBe(5280);
  expect(isClose(100 * u.call("m"), 328.0839895)).toBe(true);
  expect(isClose(u.call("km"), 3280.839895)).toBe(true);
});

it("1 drawing unit = 2 ft", () => {
  const u = new DrawingUnits(2, "ft");
  expect(isClose(1 * u.call("ft"), 2)).toBe(true);
  expect(isClose(10 * u.call("yd"), 60)).toBe(true);
});

it("1 drawing unit = 1 in", () => {
  const u = new DrawingUnits(1, "in");
  expect(isClose(1 * u.call("ft"), 12)).toBe(true);
  expect(isClose(1 * u.call("yd"), 36)).toBe(true);
  expect(Math.round(u.call("mi"))).toBe(63360);
  expect(isClose(100 * u.call("m"), 3937.007874)).toBe(true);
  expect(isClose(u.call("km"), 39370.07874)).toBe(true);
  expect(isClose(100 * u.call("dm"), 393.7007874)).toBe(true);
  expect(isClose(100 * u.call("cm"), 39.37007874)).toBe(true);
  expect(isClose(100 * u.call("mm"), 3.937007874)).toBe(true);
  expect(isClose(100 * u.call("µm"), 0.003937007874)).toBe(true);
});

it("paper space scale 1:1", () => {
  let psu = new PaperSpaceUnits(new DrawingUnits(1, "m"), "mm", 1.0);
  expect(psu.fromMsp(1, "m")).toBe(1000);
  expect(psu.fromMsp(10, "cm")).toBe(100);
  expect(psu.fromMsp(10, "mm")).toBe(10);

  psu = new PaperSpaceUnits(new DrawingUnits(1, "yd"), "in", 1.0);
  expect(Math.round(psu.fromMsp(1, "yd"))).toBe(36);
  expect(Math.round(psu.fromMsp(1, "ft"))).toBe(12);
});

it("paper space scale 1:100", () => {
  let psu = new PaperSpaceUnits(new DrawingUnits(1, "m"), "mm", 100.0);
  expect(psu.fromMsp(1, "m")).toBe(10);
  expect(psu.fromMsp(500, "cm")).toBe(50);

  psu = new PaperSpaceUnits(new DrawingUnits(1, "yd"), "in", 100.0);
  expect(Number(psu.fromMsp(1, "yd").toFixed(2))).toBe(0.36);
  expect(Number(psu.fromMsp(1, "ft").toFixed(2))).toBe(0.12);
});

it("paper space default", () => {
  let psu = new PaperSpaceUnits();
  expect(psu.fromMsp(1, "m")).toBe(1000);

  psu = new PaperSpaceUnits(undefined, undefined, 100);
  expect(psu.fromMsp(1, "m")).toBe(10);
});

it("paper space to model space metric", () => {
  const psu = new PaperSpaceUnits(new DrawingUnits(1, "m"), undefined, 100);
  expect(psu.toMsp(10, "mm")).toBe(1);
  expect(psu.toMsp(5, "cm")).toBe(5);
});

it("paper space to model space US", () => {
  const psu = new PaperSpaceUnits(new DrawingUnits(1, "yd"), undefined, 100);
  expect(isClose(psu.toMsp(1, "in"), 2.77777777777)).toBe(true);
});

describe("conversion factor", () => {
  it.each([
    [6, 4, 1000], // m in mm
    [4, 6, 0.001], // mm in m
    [6, 5, 100], // m in cm
    [5, 6, 0.01], // cm in m
    [5, 4, 10], // cm in mm
    [4, 5, 0.1], // mm in cm
  ])("conversionFactor(%i, %i) == %f", (source, target, factor) => {
    expect(conversionFactor(source, target)).toBeCloseTo(factor, 6);
  });
});

describe("conversion type error", () => {
  it.each([
    [0, 6], // 0 = unitless
    [6, 0],
    [0, 0],
  ])("conversionFactor(%i, %i) throws TypeError", (source, target) => {
    expect(() => conversionFactor(source, target)).toThrow(TypeError);
  });
});

it("conversion invalid units", () => {
  // PORT: Python `IndexError` → `ValueError` → native Error here.
  expect(() => conversionFactor(25, 6)).toThrow();
});

it("unit name valid input", () => {
  expect(unitName(0)).toBe("Unitless");
  expect(unitName(1)).toBe("Inches");
});

it("unit name invalid input", () => {
  expect(unitName(-1)).toBe("unitless");
});
