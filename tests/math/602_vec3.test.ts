// Ported from ezdxf/tests/test_06_math/test_602_vec3.py
// PORT: upstream parametrizes over [Vec3, CVec3] (pure-Python + C ext). There
// is only one TypeScript implementation, so the `vec3` fixture collapses to Vec3.
import { describe, it, expect } from "vitest";
import { Vec3, ZeroDivisionError } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";
import { pyMod } from "../../src/python.js";

const TAU = Math.PI * 2;

describe("Vec3", () => {
  it("default constructor", () => {
    expect(new Vec3().isEqual([0, 0, 0])).toBe(true);
  });

  it("init one param", () => {
    expect(new Vec3([2, 3]).isEqual([2, 3, 0])).toBe(true);
    expect(new Vec3([2, 3, 4]).isEqual([2, 3, 4])).toBe(true);
  });

  it("invalid one param init", () => {
    expect(() => new Vec3(0 as unknown as number[])).toThrow(TypeError);
    expect(() => new Vec3([0])).toThrow(TypeError);
  });

  it("invalid param count", () => {
    expect(() => new (Vec3 as any)(1, 2, 3, 4)).toThrow(TypeError);
    expect(() => new Vec3([1, 2, 3, 4])).toThrow(TypeError);
  });

  it("init two params", () => {
    expect(new Vec3(1, 2).isEqual([1, 2, 0])).toBe(true);
  });

  it("init three params", () => {
    expect(new Vec3(1, 2, 3).isEqual([1, 2, 3])).toBe(true);
  });

  it("immutable attributes", () => {
    const v = new Vec3();
    // getter-only properties: assignment throws TypeError in strict mode.
    expect(() => {
      (v as unknown as { x: number }).x = 1.0;
    }).toThrow();
    expect(() => {
      (v as unknown as { y: number }).y = 1.0;
    }).toThrow();
    expect(() => {
      (v as unknown as { z: number }).z = 1.0;
    }).toThrow();
  });

  it("from angle", () => {
    const angle = (50 * Math.PI) / 180;
    const length = 3.0;
    expect(
      Vec3.fromAngle(angle, length).isEqual([
        Math.cos(angle) * length,
        Math.sin(angle) * length,
        0,
      ]),
    ).toBe(true);

    const length2 = 7;
    const angle2 = 45;
    const v = Vec3.fromDegAngle(angle2, length2);
    const x = Math.cos((angle2 * Math.PI) / 180) * length2;
    const y = Math.sin((angle2 * Math.PI) / 180) * length2;
    expect(v.isEqual([x, y])).toBe(true);
  });

  it("usage as tuple", () => {
    const v = new Vec3(1, 2, 3);
    expect([...v]).toEqual([1, 2, 3]);
    expect(Array.isArray(v.xyz)).toBe(true);
    expect(v.xyz).toEqual([1, 2, 3]);
  });

  it("get item positive index", () => {
    const v = new Vec3(1, 2, 3);
    expect(v.at(0)).toBe(1);
    expect(v.at(1)).toBe(2);
    expect(v.at(2)).toBe(3);
    expect(() => v.at(3)).toThrow(RangeError);
  });

  it.each([-1, -2, -3])("get item negative index %i", (index) => {
    expect(() => new Vec3().at(index)).toThrow(RangeError);
  });

  it.skip("get item does not support slicing (no slicing in TS)", () => {});

  it("vec2", () => {
    const v2 = new Vec3(1, 2, 3).vec2;
    expect(v2.length).toBe(2);
    expect(v2.isEqual([1, 2])).toBe(true);
  });

  it("round", () => {
    const v = new Vec3(1.123, 2.123, 3.123);
    const v2 = v.round(1);
    expect(v2.isEqual([1.1, 2.1, 3.1])).toBe(true);
  });

  it("iter", () => {
    expect([...new Vec3(1, 2, 3)].reduce((a, b) => a + b, 0)).toBe(6);
  });

  it.skip("deep copy (CPython copy module semantics)", () => {});

  it("get angle", () => {
    const v = new Vec3(3, 3);
    expectApprox(v.angleDeg, 45);
    expectApprox(v.angle, (45 * Math.PI) / 180);
  });

  it("spatial angle", () => {
    const v = new Vec3(3, 3, 0);
    expectApprox(v.spatialAngleDeg, 45);
    expectApprox(v.spatialAngle, (45 * Math.PI) / 180);
  });

  it("compare vectors", () => {
    const v1 = new Vec3(1, 2, 3);
    expect(v1.isEqual([1, 2, 3])).toBe(true);

    const v2 = new Vec3(2, 3, 4);
    expect(v2.lt(v1)).toBe(false);
    expect(v1.lt(v2)).toBe(true);
  });

  it("xy", () => {
    expect(new Vec3(1, 2, 3).xy.isEqual(new Vec3(1, 2))).toBe(true);
  });

  it("is null", () => {
    const v = new Vec3();
    expect(v.isNull).toBe(true);

    const v1 = new Vec3(23.56678, 56678.56778, 2.56677).mul(1.0 / 14.5667);
    const v2 = new Vec3(23.56678, 56678.56778, 2.56677).div(14.5667);
    expect(v2.sub(v1).isNull).toBe(true);

    expect(new Vec3(0, 0, 0).isNull).toBe(true);
  });

  it("is not null default abs tol", () => {
    expect(new Vec3(1e-11, 0, 0).isNull).toBe(false);
  });

  it("is null default abs tol", () => {
    expect(new Vec3(1e-12, 0, 0).isNull).toBe(true);
  });

  it("bool", () => {
    const v = new Vec3();
    expect(v.toBool()).toBe(false);

    const v1 = new Vec3(23.56678, 56678.56778, 2.56677).mul(1.0 / 14.5667);
    const v2 = new Vec3(23.56678, 56678.56778, 2.56677).div(14.5667);
    const result = v2.sub(v1);
    expect(result.toBool()).toBe(false);
    // current rel_tol=1e-9
    expect(new Vec3(1e-8, 0, 0).isNull).toBe(false);
  });

  it("magnitude", () => {
    const v = new Vec3(3, 4, 5);
    expectApprox(v.magnitude, 7.0710678118654755);
    expectApprox(v.magnitude, 7.0710678118654755);
    expect(new Vec3().magnitude).toBe(0);
  });

  it("magnitude square", () => {
    const v = new Vec3(3, 4, 5);
    expectApprox(v.magnitudeSquare, 50);
    expect(new Vec3().magnitudeSquare).toBe(0);
  });

  it("normalize", () => {
    const v = new Vec3(2, 0, 0);
    expect(v.normalize().isEqual([1, 0, 0])).toBe(true);
  });

  it("normalize to length", () => {
    const v = new Vec3(2, 0, 0);
    expect(v.normalize(4).isEqual([4, 0, 0])).toBe(true);
  });

  it("normalize error", () => {
    expect(() => new Vec3().normalize()).toThrow(ZeroDivisionError);
  });

  it("orthogonal ccw", () => {
    const v = new Vec3(3, 4);
    expect(v.orthogonal().isEqual([-4, 3])).toBe(true);
  });

  it("orthogonal cw", () => {
    const v = new Vec3(3, 4);
    expect(v.orthogonal(false).isEqual([4, -3])).toBe(true);
  });

  it("negative", () => {
    const v = new Vec3(2, 3, 4);
    expect(v.negate().isEqual([-2, -3, -4])).toBe(true);
    expect(new Vec3().negate().isNull).toBe(true);
  });

  it("add vector", () => {
    expect(new Vec3(2, 3, 4).add([7, 7, 7]).isEqual([9, 10, 11])).toBe(true);
  });

  it("iadd vector", () => {
    let v = new Vec3(2, 3, 4);
    v = v.add([7, 7, 7]);
    expect(v.isEqual([9, 10, 11])).toBe(true);
  });

  it("radd vector", () => {
    expect(new Vec3(2, 3, 4).radd([7, 7, 7]).isEqual([9, 10, 11])).toBe(true);
  });

  it("add scalar type error", () => {
    expect(() => new Vec3(2, 3, 4).add(3 as unknown as number[])).toThrow(
      TypeError,
    );
  });

  it("radd scalar type error", () => {
    expect(() => new Vec3(2, 3, 4).radd(3 as unknown as number[])).toThrow(
      TypeError,
    );
  });

  it("iadd scalar type error", () => {
    const v = new Vec3(2, 3, 4);
    expect(() => v.add(3 as unknown as number[])).toThrow(TypeError);
  });

  it("sub vector", () => {
    expect(new Vec3(2, 3, 4).sub([7, 7, 7]).isEqual([-5, -4, -3])).toBe(true);
  });

  it("isub vector", () => {
    let v = new Vec3(2, 3, 4);
    v = v.sub([7, 7, 7]);
    expect(v.isEqual([-5, -4, -3])).toBe(true);
  });

  it("rsub vector", () => {
    expect(new Vec3(2, 3, 4).rsub([7, 7, 7]).isEqual([5, 4, 3])).toBe(true);
  });

  it("sub scalar type error", () => {
    expect(() => new Vec3(2, 3, 4).sub(3 as unknown as number[])).toThrow(
      TypeError,
    );
  });

  it("rsub scalar vector type error", () => {
    expect(() => new Vec3(2, 3, 4).rsub(7 as unknown as number[])).toThrow(
      TypeError,
    );
  });

  it("isub scalar type error", () => {
    const v = new Vec3(2, 3, 4);
    expect(() => v.sub(3 as unknown as number[])).toThrow(TypeError);
  });

  it("mul scalar", () => {
    expect(new Vec3(2, 3, 4).mul(2).isEqual([4, 6, 8])).toBe(true);
  });

  it("mul tuple type error", () => {
    expect(() => new Vec3(1, 0).mul([1, 9] as unknown as number)).toThrow(
      TypeError,
    );
  });

  it("imul scalar", () => {
    let v = new Vec3(2, 3, 4);
    v = v.mul(2);
    expect(v.isEqual([4, 6, 8])).toBe(true);
  });

  it("imul tuple type error", () => {
    const v = new Vec3(2, 3, 4);
    expect(() => v.mul([1, 0] as unknown as number)).toThrow(TypeError);
  });

  it("rmul scalar", () => {
    expect(new Vec3(2, 3, 4).rmul(2).isEqual([4, 6, 8])).toBe(true);
  });

  it("rmul tuple type error", () => {
    expect(() => new Vec3(1, 0).rmul([1, 9] as unknown as number)).toThrow(
      TypeError,
    );
  });

  it("div scalar", () => {
    expect(new Vec3(2, 3, 4).div(2).isEqual([1, 1.5, 2])).toBe(true);
    expect(() => new Vec3(1, 0).div(0)).toThrow(ZeroDivisionError);
  });

  it("idiv scalar", () => {
    let v = new Vec3(2, 3, 4);
    v = v.div(2);
    expect(v.isEqual([1, 1.5, 2])).toBe(true);
  });

  it("div tuple type error", () => {
    expect(() => new Vec3(1, 0).div([1, 0] as unknown as number)).toThrow(
      TypeError,
    );
  });

  it("rdiv scalar type error", () => {
    // PORT: `1 / Vec3` has no method form; Vec3 defines no __rtruediv__, so the
    // reversed division is simply unsupported — asserted structurally here.
    expect(
      (Vec3.prototype as unknown as { rdiv?: unknown }).rdiv,
    ).toBeUndefined();
  });

  it("rdiv tuple type error", () => {
    // PORT: same as above — no reversed true-division on Vec3.
    expect(
      (Vec3.prototype as unknown as { rdiv?: unknown }).rdiv,
    ).toBeUndefined();
  });

  it("inplace operations do not mutate vec3 inplace", () => {
    let v = new Vec3(2, 3);
    let vCheck = v;
    v = v.add(new Vec3(7, 7));
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.sub(new Vec3(7, 7));
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.mul(1);
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.div(1);
    expect(vCheck).not.toBe(v);
  });

  it("dot product", () => {
    const v1 = new Vec3(2, 7, 1);
    const v2 = new Vec3(3, 9, 8);
    expectApprox(v1.dot(v2), 77);
  });

  it("angle deg", () => {
    expectApprox(new Vec3(0, 1).angleDeg, 90);
    expectApprox(new Vec3(0, -1).angleDeg, -90);
    expectApprox(new Vec3(1, 1).angleDeg, 45);
    expectApprox(new Vec3(-1, 1).angleDeg, 135);
  });

  it("angle between", () => {
    const v1 = new Vec3(0, 1);
    const v2 = new Vec3(1, 1);
    expectApprox(v1.angleBetween(v2), Math.PI / 4);
    // reverse order, same result
    expectApprox(v2.angleBetween(v1), Math.PI / 4);
    expectApprox(v1.angleBetween(new Vec3(0, -1)), Math.PI);
  });

  it.each([
    [
      [1, 0],
      [0, 0],
    ],
    [
      [0, 0],
      [1, 0],
    ],
    [
      [0, 0],
      [0, 0],
    ],
  ])("angle between null vector %j %j", (v1, v2) => {
    expect(() => new Vec3(v1).angleBetween(new Vec3(v2))).toThrow(
      ZeroDivisionError,
    );
  });

  it("angle about", () => {
    let extrusion = new Vec3(0, 0, 1);
    let a = new Vec3(1, 0, 0);
    let b = new Vec3(1, 1, 0);
    expectApprox(a.angleBetween(b), Math.PI / 4);
    expectApprox(extrusion.angleAbout(a, b), Math.PI / 4);

    extrusion = new Vec3(0, 0, -1);
    expectApprox(a.angleBetween(b), Math.PI / 4);
    expectApprox(extrusion.angleAbout(a, b), pyMod(-Math.PI / 4, TAU));

    extrusion = new Vec3(0, 0, 1);
    a = new Vec3(1, 1, 0);
    b = new Vec3(1, 1, 0);
    expectApprox(a.angleBetween(b), 0, 1e-6, 1e-5);
    expectApprox(extrusion.angleAbout(a, b), 0, 1e-6, 1e-5);

    extrusion = new Vec3(0, 1, 0);
    a = new Vec3(1, 1, 0);
    b = new Vec3(0, 1, -1);
    expectApprox(a.angleBetween(b), Math.PI / 3, 1e-6, 1e-5);
    const c = a.cross(b);
    expectApprox(a.angleBetween(b), c.angleAbout(a, b), 1e-6, 1e-5);
    expectApprox(extrusion.angleAbout(a, b), Math.PI / 2);
  });

  it("cross product", () => {
    const v1 = new Vec3(2, 7, 9);
    const v2 = new Vec3(3, 9, 1);
    expect(v1.cross(v2).isEqual([-74, 25, -3])).toBe(true);
  });

  it("rot z", () => {
    expect(new Vec3(2, 2, 7).rotateDeg(90).isclose([-2, 2, 7])).toBe(true);
  });

  it("lerp", () => {
    const v1 = new Vec3(1, 1, 1);
    const v2 = new Vec3(4, 4, 4);
    expect(v1.lerp(v2, 0.5).isEqual([2.5, 2.5, 2.5])).toBe(true);
    expect(v1.lerp(v2, 0).isEqual([1, 1, 1])).toBe(true);
    expect(v1.lerp(v2, 1).isEqual([4, 4, 4])).toBe(true);
  });

  it("replace", () => {
    const v = new Vec3(1, 2, 3);
    expect(v.replace(7.0).isEqual([7, 2, 3])).toBe(true);
    expect(v.replace(undefined, 7.0).isEqual([1, 7, 3])).toBe(true);
    expect(v.replace(undefined, undefined, 7.0).isEqual([1, 2, 7])).toBe(true);
    expect(v.replace(7.0, undefined, 7.0).isEqual([7, 2, 7])).toBe(true);
  });

  it("project", () => {
    let v = new Vec3(10, 0, 0);
    expect(v.project([5, 0, 0]).isEqual([5, 0, 0])).toBe(true);
    expect(v.project([5, 5, 0]).isEqual([5, 0, 0])).toBe(true);
    expect(v.project([5, 5, 5]).isEqual([5, 0, 0])).toBe(true);

    v = new Vec3(10, 10, 0);
    expect(v.project([10, 0, 0]).isclose([5, 5, 0])).toBe(true);
  });

  it("vec3 sum", () => {
    expect(Vec3.sum([]).isNull).toBe(true);
    expect(Vec3.sum([new Vec3(1, 1, 1)]).isEqual([1, 1, 1])).toBe(true);
    expect(Vec3.sum([new Vec3(1, 1, 1), [2, 2, 2]]).isEqual([3, 3, 3])).toBe(
      true,
    );
  });

  it.skip("picklable (pickle is CPython-only)", () => {});

  it("is equal", () => {
    const v1 = 1.23456789;
    expect(new Vec3(v1, v1, v1).isEqual(new Vec3(v1, v1, v1))).toBe(true);
    expect(new Vec3(v1, v1, v1).isEqual([v1, v1, v1])).toBe(true);
    expect(new Vec3(v1, v1, 0).isEqual(new Vec3(v1, v1))).toBe(true);
    expect(new Vec3(v1, v1, 0).isEqual([v1, v1])).toBe(true);
  });

  it("is not equal", () => {
    const v1 = 1.23456789;
    const v2 = 1.234567891;
    expect(new Vec3(v1, v1, v1).isEqual(new Vec3(v2, v2, v2))).toBe(false);
    expect(new Vec3(v1, v1, v1).isEqual([v2, v2, v2])).toBe(false);
    expect(new Vec3(v1, v1, 0).isEqual(new Vec3(v2, v2))).toBe(false);
    expect(new Vec3(v1, v1, 0).isEqual([v2, v2])).toBe(false);
    expect(new Vec3(v1, v1, 1).isEqual(new Vec3(v1, v1))).toBe(false);
    expect(new Vec3(v1, v1, 1).isEqual([v1, v1])).toBe(false);
  });

  it.each([
    [1.000001, 1.0000019, 1e-6],
    [10.000001, 10.0000019, 1e-7],
    [100.000001, 100.0000019, 1e-8],
    [1000.000001, 1000.0000019, 1e-9],
    [10000.000001, 10000.0000019, 1e-10],
    [100000.000001, 100000.0000019, 1e-11],
    [1000000.000001, 1000000.0000019, 1e-12],
  ])("is close relative tolerance %f %f %e", (a, b, relTol) => {
    const va = new Vec3(a, a, a);
    const vb = new Vec3(b, b, b);
    expect(va.isclose(vb, relTol)).toBe(true);
  });

  it.each([
    [1.000001, 1.0000019, 1e-7],
    [10.000001, 10.0000019, 1e-8],
    [100.000001, 100.0000019, 1e-9],
    [1000.000001, 1000.0000019, 1e-10],
    [10000.000001, 10000.0000019, 1e-11],
    [100000.000001, 100000.0000019, 1e-12],
    [1000000.000001, 1000000.0000019, 1e-13],
  ])("is not close relative tolerance %f %f %e", (a, b, relTol) => {
    const va = new Vec3(a, a, a);
    const vb = new Vec3(b, b, b);
    expect(va.isclose(vb, relTol)).toBe(false);
  });

  it.each([
    [10.00000001, 10.000000019],
    [100.0000001, 100.00000019],
    [1000.000001, 1000.0000019],
    [10000.00001, 10000.000019],
    [100000.0001, 100000.00019],
  ])("is close for fixed relative tolerance %f %f", (a, b) => {
    const va = new Vec3(a, a, a);
    const vb = new Vec3(b, b, b);
    expect(va.isclose(vb, 1e-9)).toBe(true);
  });

  const VALUES: [number, number][] = [
    [10.000001, 10.0000019],
    [100.000001, 100.0000019],
    [1000.000001, 1000.0000019],
    [10000.000001, 10000.0000019],
    [100000.000001, 100000.0000019],
    [1000000.000001, 1000000.0000019],
  ];

  it.each(VALUES)("is close absolute tolerance %f %f", (a, b) => {
    const va = new Vec3(a, a, a);
    const vb = new Vec3(b, b, b);
    expect(va.isclose(vb, 0, 1e-6)).toBe(true);
  });

  it.each(VALUES)("is not close absolute tolerance %f %f", (a, b) => {
    const va = new Vec3(a, a, a);
    const vb = new Vec3(b, b, b);
    expect(va.isclose(vb, 0, 1e-7)).toBe(false);
  });

  it("loosing floating point precision for big values", () => {
    // This value can be represented by a double without loss of precision
    expect(isCloseAbs(1_000_000_000.000001, 1_000_000_000.0000019, 1e-7)).toBe(
      false,
    );
    // multiply by 10 and loose precision in the fractional part:
    expect(isCloseAbs(10_000_000_000.000001, 10_000_000_000.0000019, 1e-7)).toBe(
      true,
    );
  });
});

// math.isclose(a, b, rel_tol=0, abs_tol=...) equivalent for the precision test.
function isCloseAbs(a: number, b: number, absTol: number): boolean {
  if (a === b) return true;
  return Math.abs(a - b) <= absTol;
}
