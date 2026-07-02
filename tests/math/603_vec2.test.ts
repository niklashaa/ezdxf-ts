// Ported from ezdxf/tests/test_06_math/test_603_vec2.py
// PORT: upstream parametrizes `vcls` over [Vec2, Vec3] (+ C variants) and
// `vec2` over [Vec2]. Here the fixtures collapse to the two TS classes.
import { describe, it, expect } from "vitest";
import { Vec2, Vec3, ZeroDivisionError } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyCls = any;

// Vec2 is a subset of Vec3: Vec3 can do everything Vec2 can, but not every
// operation has the same result for 2D and 3D.
const classes: { name: string; cls: AnyCls }[] = [
  { name: "Vec2", cls: Vec2 },
  { name: "Vec3", cls: Vec3 },
];

describe.each(classes)("$name (vcls)", ({ cls }) => {
  const make = (...a: any[]): any => new cls(...a);

  it("init tuple", () => {
    const v = make([2, 3]);
    expect(v.x).toBe(2);
    expect(v.y).toBe(3);
  });

  it("empty init", () => {
    const v = make();
    expect(v.x).toBe(0);
    expect(v.y).toBe(0);
  });

  it("init vec2", () => {
    const v = new Vec2(make(2, 3));
    expect(v.x).toBe(2);
    expect(v.y).toBe(3);
  });

  it("from angle", () => {
    const angle = (50 * Math.PI) / 180;
    const length = 3.0;
    expect(
      cls
        .fromAngle(angle, length)
        .isEqual(make([Math.cos(angle) * length, Math.sin(angle) * length])),
    ).toBe(true);
  });

  it("iter", () => {
    expect([...make(1, 2)].reduce((a: number, b: number) => a + b, 0)).toBe(3);
  });

  it("get angle", () => {
    const v = make(3, 3);
    expectApprox(v.angleDeg, 45);
    expectApprox(v.angle, (45 * Math.PI) / 180);
  });

  it("compare vectors", () => {
    const v1 = make(1, 2);
    expect(v1.isEqual(v1)).toBe(true);

    const v2 = make(2, 3);
    expect(v1.lt(v2)).toBe(true);
    expect(v2.lt(v1)).toBe(false);
  });

  it("is close", () => {
    const v1 = make(421846.9857097387, -36908.41493252139);
    const v2 = make(421846.9857097387, -36908.41493252141);
    expect(v1.isclose(v2)).toBe(true);
  });

  it("is null", () => {
    const v = make(0, 0);
    expect(v.isNull).toBe(true);

    const v1 = make(23.56678, 56678.56778).mul(1.0 / 14.5667);
    const v2 = make(23.56678, 56678.56778).div(14.5667);
    expect(v2.sub(v1).isNull).toBe(true);
  });

  it("is not null default abs tol", () => {
    expect(make(1e-11, 0).isNull).toBe(false);
  });

  it("is null default abs tol", () => {
    expect(make(1e-12, 0).isNull).toBe(true);
  });

  it("bool", () => {
    const v = make([0, 0]);
    expect(v.toBool()).toBe(false);

    const v1 = make(23.56678, 56678.56778).mul(1.0 / 14.5667);
    const v2 = make(23.56678, 56678.56778).div(14.5667);
    expect(v2.sub(v1).toBool()).toBe(false);
    // current rel_tol=1e-9
    expect(make(1e-8, 0).isNull).toBe(false);
  });

  it("magnitude", () => {
    const v = make(3, 4);
    expectApprox(v.magnitude, 5);
    expectApprox(v.magnitude, 5);
  });

  it("normalize", () => {
    const v = make(2, 0);
    expect(v.normalize().isEqual([1, 0])).toBe(true);
  });

  it("normalize to length", () => {
    const v = make(2, 0);
    expect(v.normalize(4).isEqual([4, 0])).toBe(true);
  });

  it("orthogonal ccw", () => {
    const v = make(3, 4);
    expect(v.orthogonal().isEqual([-4, 3])).toBe(true);
  });

  it("orthogonal cw", () => {
    const v = make(3, 4);
    expect(v.orthogonal(false).isEqual([4, -3])).toBe(true);
  });

  it("negative", () => {
    const v = make(2, 3);
    expect(v.negate().isEqual([-2, -3])).toBe(true);
  });

  it("add vector", () => {
    expect(make(2, 3).add(make(7, 7)).isEqual([9, 10])).toBe(true);
  });

  it("add scalar type error", () => {
    expect(() => make(1, 1).add(1)).toThrow(TypeError);
  });

  it("iadd scalar type error", () => {
    const v = make(2, 3);
    expect(() => v.add(1)).toThrow(TypeError);
  });

  it("radd scalar type error", () => {
    // PORT: Vec3 has a reversed add (radd); Vec2 (like Python, no __radd__)
    // does not — right-add is simply unsupported for it.
    const v = make(1, 1);
    if (typeof v.radd === "function") {
      expect(() => v.radd(1)).toThrow(TypeError);
    } else {
      expect(v.radd).toBeUndefined();
    }
  });

  it("sub vector", () => {
    expect(make(2, 3).sub(make(7, 7)).isEqual([-5, -4])).toBe(true);
  });

  it("sub scalar type error", () => {
    expect(() => make(1, 1).sub(1)).toThrow(TypeError);
  });

  it("isub scalar type error", () => {
    const v = make(2, 3);
    expect(() => v.sub(1)).toThrow(TypeError);
  });

  it("rsub scalar type error", () => {
    expect(() => make(1, 1).rsub(1)).toThrow(TypeError);
  });

  it("mul scalar", () => {
    const v = make(2, 3);
    expect(v.mul(2).isEqual([4, 6])).toBe(true);
  });

  it("imul scalar", () => {
    let v = make(2, 3);
    v = v.mul(2);
    expect(v.isEqual([4, 6])).toBe(true);
  });

  it("rmul scalar", () => {
    expect(make(2, 3).rmul(2).isEqual([4, 6])).toBe(true);
  });

  it("mul tuple type error", () => {
    expect(() => make(2, 3).mul([2, 2])).toThrow(TypeError);
  });

  it("rmul tuple type error", () => {
    expect(() => make(2, 3).rmul([2, 2])).toThrow(TypeError);
  });

  it("imul tuple type error", () => {
    const v = make(2, 3);
    expect(() => v.mul([2, 2])).toThrow(TypeError);
  });

  it("div scalar", () => {
    const v = make(2, 3);
    expect(v.div(2).isEqual([1, 1.5])).toBe(true);
  });

  it("idiv scalar", () => {
    let v = make(2, 3);
    v = v.div(2);
    expect(v.isEqual([1, 1.5])).toBe(true);
  });

  it("dot product", () => {
    const v1 = make(2, 7);
    const v2 = make(3, 9);
    expectApprox(v1.dot(v2), 69);
  });

  it("angle deg", () => {
    expectApprox(make([0, 1]).angleDeg, 90);
    expectApprox(make([0, -1]).angleDeg, -90);
    expectApprox(make([1, 1]).angleDeg, 45);
    expectApprox(make([-1, 1]).angleDeg, 135);
  });

  it("angle between", () => {
    const v1 = make(0, 1);
    const v2 = make(1, 1);
    expectApprox(v1.angleBetween(v2), Math.PI / 4);
    // reverse order, same result
    expectApprox(v2.angleBetween(v1), Math.PI / 4);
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
    expect(() => make(v1).angleBetween(make(v2))).toThrow(ZeroDivisionError);
  });

  it("rotate", () => {
    expect(make(2, 2).rotateDeg(90).isclose(make(-2, 2))).toBe(true);
  });

  it("lerp", () => {
    const v1 = make(1, 1);
    const v2 = make(4, 4);
    expect(v1.lerp(v2, 0.5).isEqual([2.5, 2.5])).toBe(true);
    expect(v1.lerp(v2, 0).isEqual([1, 1])).toBe(true);
    expect(v1.lerp(v2, 1).isEqual([4, 4])).toBe(true);
  });

  it("project", () => {
    let v = make(10, 0);
    expect(v.project(make(5, 0)).isEqual([5, 0])).toBe(true);
    expect(v.project(make(5, 5)).isEqual([5, 0])).toBe(true);
    expect(v.project(make(5, 5)).isEqual([5, 0])).toBe(true);

    v = make(10, 10);
    expect(v.project(make(10, 0)).isclose(make(5, 5))).toBe(true);
  });

  it("sum", () => {
    expect(cls.sum([]).isNull).toBe(true);
    expect(cls.sum([make(1, 1)]).isEqual([1, 1])).toBe(true);
    expect(cls.sum([make(1, 1), make(2, 2)]).isEqual([3, 3])).toBe(true);
  });
});

describe("Vec2 only", () => {
  it("compatible to vector", () => {
    const v = new Vec3(new Vec2(1, 2));
    expect(v.isEqual([1, 2, 0])).toBe(true);

    const v2 = new Vec2(new Vec3(1, 2, 3));
    expect(v2.x).toBe(1);
    expect(v2.y).toBe(2);
  });

  it("vec3", () => {
    const v = new Vec2(1, 2);
    expect(v.length).toBe(2);
    const v3 = v.vec3;
    expect(v3.length).toBe(3);
    expect(v3.isEqual([1, 2, 0])).toBe(true);
  });

  it("round", () => {
    const v = new Vec2(1.123, 2.123);
    const v2 = v.round(1);
    expect(v2.isEqual([1.1, 2.1])).toBe(true);
  });

  it("vec2 as tuple", () => {
    const v = new Vec2(1, 2);
    expect(v.at(0)).toBe(1);
    expect(v.at(1)).toBe(2);
    expect(() => v.at(2)).toThrow(RangeError);
    // negative indices not supported
    expect(() => v.at(-1)).toThrow(RangeError);
  });

  it.skip("deep copy (CPython copy module semantics)", () => {});

  it("add vec3", () => {
    expect(new Vec2(2, 3).add(new Vec3(7, 7)).isEqual([9, 10])).toBe(true);
  });

  it("iadd vector", () => {
    let v = new Vec2(2, 3);
    v = v.add(new Vec2(7, 7));
    expect(v.isEqual([9, 10])).toBe(true);
  });

  it("inplace operations do not mutate vec2 inplace", () => {
    let v = new Vec2(2, 3);
    let vCheck = v;
    v = v.add(new Vec2(7, 7));
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.sub(new Vec2(7, 7));
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.mul(1);
    expect(vCheck).not.toBe(v);

    vCheck = v;
    v = v.div(1);
    expect(vCheck).not.toBe(v);
  });

  it("radd tuple type error", () => {
    // PORT: `(1, 1) + Vec2` — Vec2 has no reversed add (Python: no __radd__),
    // so right-adding a tuple is unsupported.
    expect(
      (Vec2.prototype as unknown as { radd?: unknown }).radd,
    ).toBeUndefined();
  });

  it("isub vector", () => {
    let v = new Vec2(2, 3);
    v = v.sub(new Vec2(7, 7));
    expect(v.isEqual([-5, -4])).toBe(true);
  });

  it("sub vec3", () => {
    expect(new Vec2(2, 3).sub(new Vec3(7, 7)).isEqual([-5, -4])).toBe(true);
  });

  it("rsub tuple", () => {
    expect(() => new Vec2(7, 7).rsub([2, 3] as unknown as Vec2)).toThrow(
      TypeError,
    );
  });

  it("det", () => {
    expect(new Vec2(1, 0).det(new Vec2(0, 1))).toBe(1);
    expect(new Vec2(0, 1).det(new Vec2(1, 0))).toBe(-1);
  });

  it.skip("picklable (pickle is CPython-only)", () => {});
});

describe("Vec3 only (from test_603)", () => {
  it("angle between outside domain", () => {
    const v1 = new Vec3(721.046967113573, 721.0469671135688, 0.0);
    const v2 = new Vec3(-721.0469671135725, -721.0469671135688, 0.0);
    expectApprox(v1.angleBetween(v2), Math.PI);
    // reverse order, same result
    expectApprox(v2.angleBetween(v1), Math.PI);
  });
});
