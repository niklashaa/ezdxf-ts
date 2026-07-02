// Ported from ezdxf/tests/test_06_math/test_615_rytz_axis.py
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import {
  rytzAxisConstruction,
  ArithmeticError,
} from "../../src/math/ellipse.js";

describe("rytz axis construction", () => {
  it("exception", () => {
    // orthogonal axis
    expect(() =>
      rytzAxisConstruction(new Vec3(5, 0, 0), new Vec3(0, 3, 0)),
    ).toThrow(ArithmeticError);
    // colinear axis
    expect(() =>
      rytzAxisConstruction(new Vec3(5, 0, 0), new Vec3(4, 0, 0)),
    ).toThrow(ArithmeticError);
  });

  it("simple case", () => {
    const [, , ratio] = rytzAxisConstruction(
      new Vec3(3, 0, 0),
      new Vec3(-2, 2, 0),
    );
    expect(ratio < 1).toBe(true);
  });
});
