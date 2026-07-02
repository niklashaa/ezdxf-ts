// Port of upstream/tests/test_00_dxf_low_level_structs/test_043_filter_invalid_point_codes.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { filterInvalidPointCodes } from "../../src/lldxf/repair.js";

it("invalid y coord after xyz", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [30, 3],
      [20, 0],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
    [30, 3],
  ]);
});

it("invalid y coord after xy", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [21, 2],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
  ]);
});

it("z axis after valid point", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [30, 3],
      [30, 0],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
    [30, 3],
  ]);
});

it("misplaced z axis", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [1, "Text"],
      [30, 0],
      [1, "xxx"],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
    [1, "Text"],
    [1, "xxx"],
  ]);
});

it("correct xy axis", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [10, 1],
      [20, 0],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
    [10, 1],
    [20, 0],
  ]);
});

it("invalid single x axis", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [10, 1],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
  ]);
});

it("preserve leading 0 tag", () => {
  const result = [
    ...filterInvalidPointCodes([
      [0, "SECTION"],
      [10, 1],
      [20, 2],
    ]),
  ];
  expect(result).toEqual([
    [0, "SECTION"],
    [10, 1],
    [20, 2],
  ]);
});

it("preserve elevation group code 38", () => {
  const result = [
    ...filterInvalidPointCodes([
      [10, 1],
      [20, 2],
      [38, 0],
    ]),
  ];
  expect(result).toEqual([
    [10, 1],
    [20, 2],
    [38, 0],
  ]);
});
