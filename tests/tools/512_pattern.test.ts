// Port of upstream/tests/test_05_tools/test_512_pattern.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import * as pattern from "../../src/tools/pattern.js";

it("test load iso pattern", () => {
  const p = pattern.load();
  expect(p["ANSI31"]![0]).toEqual([45.0, [0.0, 0.0], [-2.2450640303, 2.2450640303], []]);
});

it("test load scaled iso pattern", () => {
  const p = pattern.load(1, 2);
  expect(p["ANSI31"]![0]).toEqual([45.0, [0.0, 0.0], [-4.4901280606, 4.4901280606], []]);
});

it("test load imperial pattern", () => {
  const p = pattern.load(0);
  expect(p["ANSI31"]![0]).toEqual([
    45.0,
    [0.0, 0.0],
    [-0.0883883476, 0.0883883476],
    [],
  ]);
});

it("test scale pattern", () => {
  const p = pattern.load();
  const ansi31 = p["ANSI31"]!;
  const s = pattern.scalePattern(ansi31, 2, 90);

  const [angle, base, offset] = s[0]!;
  expect(angle).toBe(135);
  expect(base).toEqual([0, 0]);
  expect(offset).toEqual([-4.4901280606, -4.4901280606]);
});

it("test scale all pattern", () => {
  const r = pattern.scaleAll(pattern.ISO_PATTERN);
  expect(Object.keys(r).length).toBe(Object.keys(pattern.ISO_PATTERN).length);
});

const TEST_PATTERN = `; Hatch Patterns adapted to ISO scaling

;; Note: Dummy pattern description used for 'Solid fill'.
*SOLID, Solid fill
45, 0,0, 0,.125
*ANSI31, ANSI Iron, Brick, Stone masonry
45, 0,0, 0,3.175
*ANSI32, ANSI Steel
45, 0,0, 0,9.525
45, 4.490128053,0, 0,9.525
*ANSI33, ANSI Bronze, Brass, Copper
45, 0,0, 0,6.35
45, 4.490128053,0, 0,6.35, 3.175,-1.5875
*ANSI34, ANSI Plastic, Rubber
45, 0,0, 0,19.05
45, 4.490128053,0, 0,19.05
45, 8.9802561314,0, 0,19.05
45, 13.4703841844,0, 0,19.05
*ANSI35, ANSI Fire brick, Refractory material
45, 0,0, 0,6.35
45, 4.490128053,0, 0,6.35, 7.9375,-1.5875,0,-1.5875
*ANSI36, ANSI Marble, Slate, Glass
45, 0,0, 5.55625,3.175, 7.9375,-1.5875,0,-1.5875
*ANSI37, ANSI Lead, Zinc, Magnesium, Sound/Heat/Elec Insulation
45, 0,0, 0,3.175
135, 0,0, 0,3.175
*ANSI38, ANSI Aluminum
45, 0,0, 0,3.175
135, 0,0, 6.35,3.175, 7.9375,-4.7625

`;

it("test parse pattern file", () => {
  const result = pattern.parse(TEST_PATTERN);
  expect(Object.keys(result).length).toBe(9);
  expect(result["SOLID"]).toEqual([
    [45.0, [0.0, 0.0], [-0.0883883476, 0.0883883476], []],
  ]);
  expect(result["ANSI33"]).toEqual([
    [45.0, [0.0, 0.0], [-4.4901280605, 4.4901280605], []],
    [45.0, [4.490128053, 0.0], [-4.4901280605, 4.4901280605], [3.175, -1.5875]],
  ]);
});

function analyse(name: string): pattern.PatternAnalyser {
  return new pattern.PatternAnalyser(pattern.ISO_PATTERN[name]!);
}

describe("TestPatternAnalyser", () => {
  it.each(["ISO02W100", "DASH", "CLAY", "FLEXIBLE"])(
    "test has horizontal lines [%s]",
    (name) => {
      expect(analyse(name).hasAngle(0)).toBe(true);
    },
  );

  it.each(["GOST_WOOD", "V_ZINC"])("test has vertical lines [%s]", (name) => {
    expect(analyse(name).hasAngle(90)).toBe(true);
  });

  it.each(["ANSI31", "BRICK_INSULATING", "BUTTERFLY", "CROSSES"])(
    "test has 45 deg lines [%s]",
    (name) => {
      expect(analyse(name).hasAngle(45)).toBe(true);
    },
  );

  it.each(["BUTTERFLY", "CROSSES"])("test has 135 deg lines [%s]", (name) => {
    expect(analyse(name).hasAngle(135)).toBe(true);
  });

  it.each(["DIAMONDS", "ESCHER"])("test has 60 deg lines [%s]", (name) => {
    expect(analyse(name).hasAngle(60)).toBe(true);
  });

  it.each(["ANSI31", "BRICK_EXISTING"])("test all 45 deg lines [%s]", (name) => {
    expect(analyse(name).allAngles(45)).toBe(true);
  });

  it.each(["ANSI31", "BRICK_EXISTING"])("test all solid lines [%s]", (name) => {
    expect(analyse(name).allSolidLines()).toBe(true);
  });

  it("test analyse ansi31", () => {
    const result = analyse("ANSI31");
    expect(result.hasAngle(45)).toBe(true);
    expect(result.allAngles(45)).toBe(true);
    expect(result.allSolidLines()).toBe(true);
    expect(result.hasDashedLine()).toBe(false);
  });

  it("test analyse checker", () => {
    const result = analyse("CHECKER");
    expect(result.hasAngle(0)).toBe(true);
    expect(result.hasAngle(90)).toBe(true);
    expect(result.allDashedLines()).toBe(true);
  });

  it("test rotated checker", () => {
    const pat = pattern.ISO_PATTERN["CHECKER"]!;
    const result = new pattern.PatternAnalyser(pattern.scalePattern(pat, 2, 45));
    expect(result.hasAngle(45)).toBe(true);
    expect(result.hasAngle(135)).toBe(true);
  });

  it("test analyse crosses", () => {
    const result = analyse("CROSSES");
    expect(result.hasAngle(45)).toBe(true);
    expect(result.hasAngle(135)).toBe(true);
    expect(result.allDashedLines()).toBe(true);
  });
});

it.each([
  [0, 0],
  [45, 45],
  [90, 90],
  [135, 135],
  [22, 15], // round to nearest 15° main angle
  [23, 30], // round to nearest 15° main angle
  [45, 45],
  [180, 0], // only 1st and 2nd quadrant
  [270, 90], // only 1st and 2nd quadrant
])("test round angle 15 deg [%i -> %i]", (angle, expected) => {
  expect(pattern.roundAngle15Deg(angle)).toBe(expected);
});
