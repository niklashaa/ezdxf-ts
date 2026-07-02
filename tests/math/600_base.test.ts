// Ported from ezdxf/tests/test_06_math/test_600_base.py
//
// DECLINED (reported to team lead):
//   - test_xround: `xround` is defined in ezdxf/math/__init__.py (package level),
//     NOT in construct2d. It has not been ported yet (belongs in src/math/index.ts).
//   - test_linspace: exercises numpy's `np.linspace` directly — not an ezdxf
//     function, nothing in the port to test.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import {
  isPointLeftOfLine,
  pointToLineRelation,
  enclosingAngles,
  closestPoint,
  decdeg2dms,
  area,
} from "../../src/math/construct2d.js";
import { expectApprox, expectVecApprox } from "../helpers.js";

const radians = (deg: number): number => (deg * Math.PI) / 180.0;

describe("construct2d base", () => {
  it("left of line", () => {
    expect(
      isPointLeftOfLine(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(0.1, 1)),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(1, 0), new Vec2(0, 0), new Vec2(0, -1)),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(-1, -1), new Vec2(0, 0), new Vec2(0.1, 1)),
    ).toBe(true);
  });

  it("point to line relation left", () => {
    expect(
      pointToLineRelation(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(0.1, 1)),
    ).toBe(-1);
    expect(
      pointToLineRelation(new Vec2(1, 0), new Vec2(0, 0), new Vec2(0, -1)),
    ).toBe(-1);
    expect(
      pointToLineRelation(new Vec2(-1, -1), new Vec2(0, 0), new Vec2(0.1, 1)),
    ).toBe(-1);
  });

  it("left of line or on the line", () => {
    // vertical line
    expect(
      isPointLeftOfLine(new Vec2(1, 0), new Vec2(0, 0), new Vec2(0, 1), true),
    ).toBe(false);
    expect(
      isPointLeftOfLine(new Vec2(0, 0.5), new Vec2(0, 0), new Vec2(0, 1), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(-1, 0.5), new Vec2(0, 0), new Vec2(0, 1), true),
    ).toBe(true);
    // horizontal line
    expect(
      isPointLeftOfLine(new Vec2(0, 1), new Vec2(0, 0), new Vec2(1, 0), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(0, 0), new Vec2(0, 0), new Vec2(1, 0), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(0, -1), new Vec2(0, 0), new Vec2(1, 0), true),
    ).toBe(false);
    // 45 deg line
    expect(
      isPointLeftOfLine(new Vec2(0, 0), new Vec2(0, 0), new Vec2(1, 1), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(0.5, 0.5), new Vec2(0, 0), new Vec2(1, 1), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(1, 1), new Vec2(0, 0), new Vec2(1, 1), true),
    ).toBe(true);
    expect(
      isPointLeftOfLine(new Vec2(0.5, 0.49), new Vec2(0, 0), new Vec2(1, 1), true),
    ).toBe(false);
  });

  it("point to line relation on line", () => {
    // vertical line
    expect(pointToLineRelation(new Vec2(0, 2), new Vec2(0, 0), new Vec2(0, 1))).toBe(0);
    expect(pointToLineRelation(new Vec2(0, -1), new Vec2(0, 0), new Vec2(0, 1))).toBe(0);
    expect(pointToLineRelation(new Vec2(0, 0.5), new Vec2(0, 0), new Vec2(0, 1))).toBe(0);
    // horizontal line
    expect(pointToLineRelation(new Vec2(1, 0), new Vec2(0, 0), new Vec2(1, 0))).toBe(0);
    expect(pointToLineRelation(new Vec2(-1, 0), new Vec2(0, 0), new Vec2(1, 0))).toBe(0);
    expect(pointToLineRelation(new Vec2(0, 0), new Vec2(0, 0), new Vec2(1, 0))).toBe(0);
    // 45 deg line
    expect(pointToLineRelation(new Vec2(0, 0), new Vec2(0, 0), new Vec2(1, 1))).toBe(0);
    expect(pointToLineRelation(new Vec2(0.5, 0.5), new Vec2(0, 0), new Vec2(1, 1))).toBe(0);
    expect(pointToLineRelation(new Vec2(1, 1), new Vec2(0, 0), new Vec2(1, 1))).toBe(0);
    expect(pointToLineRelation(new Vec2(-0.5, -0.5), new Vec2(0, 0), new Vec2(1, 1))).toBe(0);
  });

  it("enclosing angles", () => {
    expect(
      enclosingAngles(radians(45), radians(45), radians(45), true),
    ).toBe(true);
    expect(
      enclosingAngles(radians(45), radians(45), radians(45), false),
    ).toBe(true);

    expect(
      enclosingAngles(radians(90), radians(45), radians(135), true),
    ).toBe(true);
    expect(
      enclosingAngles(radians(90), radians(45), radians(135), false),
    ).toBe(false);

    expect(
      enclosingAngles(radians(0), radians(45), radians(135), true),
    ).toBe(false);
    expect(
      enclosingAngles(radians(0), radians(45), radians(135), false),
    ).toBe(true);

    expect(
      enclosingAngles(radians(45), radians(50), radians(40), true),
    ).toBe(false);
    expect(
      enclosingAngles(radians(45), radians(50), radians(40), false),
    ).toBe(true);

    expect(
      enclosingAngles(radians(90), radians(135), radians(45), true),
    ).toBe(false);
    expect(
      enclosingAngles(radians(90), radians(135), radians(45), false),
    ).toBe(true);

    expect(
      enclosingAngles(radians(270), radians(135), radians(45), true),
    ).toBe(true);
    expect(
      enclosingAngles(radians(270), radians(135), radians(45), false),
    ).toBe(false);
  });

  it("no points", () => {
    expect(closestPoint([0, 0], [])).toBeNull();
  });

  it("one point", () => {
    expectVecApprox(closestPoint([0, 0], [[1, 1]])!, new Vec3([1, 1]));
  });

  it("two points", () => {
    expectVecApprox(
      closestPoint([0, 0], [[0, 0, 1], [1, 1, 1]])!,
      new Vec3([0, 0, 1]),
    );
  });

  it("more points", () => {
    expectVecApprox(
      closestPoint([0, 0], [[0, 0, 1], [1, 1, 1], [2, 2, 2], [0, 0, -0.5]])!,
      new Vec3([0, 0, -0.5]),
    );
  });

  it("decdeg2dms", () => {
    const ss = 1.0 / 3600.0;
    const mm = 1.0 / 60.0;
    for (const value of linspace(-2, 2, 71)) {
      const [d, m, s] = decdeg2dms(value);
      const result = d + m * mm + s * ss;
      expectApprox(value, result);
    }
    expect(decdeg2dms(-1)).toEqual([-1, 0, 0]);
    expect(decdeg2dms(0)).toEqual([0, 0, 0]);
    expect(decdeg2dms(1)).toEqual([1, 0, 0]);
  });

  it("area", () => {
    expect(
      area([[4, 6], [4, -4], [8, -4], [8, -8], [-4, -8], [-4, 6]]),
    ).toBe(128);
  });
});

/** Minimal np.linspace(start, stop, num) with inclusive endpoints. */
function linspace(start: number, stop: number, num: number): number[] {
  if (num <= 0) return [];
  if (num === 1) return [start];
  const step = (stop - start) / (num - 1);
  const out: number[] = [];
  for (let i = 0; i < num; i++) {
    out.push(start + step * i);
  }
  return out;
}
