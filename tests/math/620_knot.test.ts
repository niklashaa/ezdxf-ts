// Ported from ezdxf/tests/test_06_math/test_620_knot.py
// Copyright (c) 2018-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  openUniformKnotVector,
  uniformKnotVector,
  requiredKnotValues,
} from "../../src/math/bspline.js";

const openUniformOrder2 = [0.0, 0.0, 1.0, 2.0, 3.0, 4.0, 4.0];
const openUniformOrder3 = [0.0, 0.0, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 5.0, 5.0];
const openUniformOrder4 = [
  0.0, 0.0, 0.0, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 6.0, 6.0, 6.0,
];

function normalize(values: number[], maxValue: number): number[] {
  return values.map((v) => v / maxValue);
}

describe("open uniform knot vector", () => {
  it("order 2", () => {
    const result = openUniformKnotVector(5, 2, false);
    expect(result.length).toBe(requiredKnotValues(5, 2));
    expect(result).toEqual(openUniformOrder2);
    expect(openUniformKnotVector(5, 2, true)).toEqual(
      normalize(openUniformOrder2, 4.0),
    );
  });

  it("order 3", () => {
    const result = openUniformKnotVector(7, 3, false);
    expect(result.length).toBe(requiredKnotValues(7, 3));
    expect(result).toEqual(openUniformOrder3);
    expect(openUniformKnotVector(7, 3, true)).toEqual(
      normalize(openUniformOrder3, 5.0),
    );
  });

  it("order 4", () => {
    const result = openUniformKnotVector(9, 4, false);
    expect(result.length).toBe(requiredKnotValues(9, 4));
    expect(result).toEqual(openUniformOrder4);
    expect(openUniformKnotVector(9, 4, true)).toEqual(
      normalize(openUniformOrder4, 6.0),
    );
  });
});

const uniformOrder2 = [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0];
const uniformOrder3 = [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0];
const uniformOrder4 = [
  0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0, 12.0,
];

describe("uniform knot vector", () => {
  it("order 2", () => {
    const result = uniformKnotVector(5, 2, false);
    expect(result.length).toBe(requiredKnotValues(5, 2));
    expect(result).toEqual(uniformOrder2);
    expect(uniformKnotVector(5, 2, true)).toEqual(normalize(uniformOrder2, 6.0));
  });

  it("order 3", () => {
    const result = uniformKnotVector(7, 3, false);
    expect(result.length).toBe(requiredKnotValues(7, 3));
    expect(result).toEqual(uniformOrder3);
    expect(uniformKnotVector(7, 3, true)).toEqual(normalize(uniformOrder3, 9.0));
  });

  it("order 4", () => {
    const result = uniformKnotVector(9, 4, false);
    expect(result.length).toBe(requiredKnotValues(9, 4));
    expect(result).toEqual(uniformOrder4);
    expect(uniformKnotVector(9, 4, true)).toEqual(
      normalize(uniformOrder4, 12.0),
    );
  });
});
