// Ported from ezdxf/tests/test_06_math/test_627_bspline_basis.py
//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { Basis } from "../../src/math/bsplineCore.js";
import { isClose } from "../../src/python.js";
import { expectApprox } from "../helpers.js";

// The upstream test imports open_uniform_knot_vector() and
// bspline_basis_vector() from ezdxf.math.bspline (the high-level module, ported
// in wave 4). They are pure knot/basis helpers living in bspline.py, replicated
// here as local fixtures so this test faithfully exercises Basis against the
// reference recursive Cox-de-Boor implementation.

/** Local fixture: ezdxf.math.bspline.open_uniform_knot_vector. */
function openUniformKnotVector(
  count: number,
  order: number,
  normalize = false,
): number[] {
  const k = count - order;
  let maxValue: number;
  let tail: number[];
  if (normalize) {
    maxValue = count - order + 1;
    tail = new Array<number>(order).fill(1.0);
  } else {
    maxValue = 1.0;
    tail = new Array<number>(order).fill(1.0 + k);
  }
  const knots = new Array<number>(order).fill(0.0);
  for (let v = 0; v < k; v++) knots.push((1.0 + v) / maxValue);
  knots.push(...tail);
  return knots;
}

/** Local fixture: ezdxf.math.bspline.bspline_basis (reference recursion). */
function bsplineBasis(
  u: number,
  index: number,
  degree: number,
  knots: readonly number[],
): number {
  const cache = new Map<string, number>();
  u = Number(u);

  function N(i: number, p: number): number {
    const key = `${i},${p}`;
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    let retval: number;
    if (p === 0) {
      retval = knots[i]! <= u && u < knots[i + 1]! ? 1 : 0.0;
    } else {
      let dominator = knots[i + p]! - knots[i]!;
      const f1 = dominator
        ? ((u - knots[i]!) / dominator) * N(i, p - 1)
        : 0.0;

      dominator = knots[i + p + 1]! - knots[i + 1]!;
      const f2 = dominator
        ? ((knots[i + p + 1]! - u) / dominator) * N(i + 1, p - 1)
        : 0.0;

      retval = f1 + f2;
    }
    cache.set(key, retval);
    return retval;
  }

  return N(Math.trunc(index), Math.trunc(degree));
}

/** Local fixture: ezdxf.math.bspline.bspline_basis_vector. */
function bsplineBasisVector(
  u: number,
  count: number,
  degree: number,
  knots: readonly number[],
): number[] {
  if (knots.length !== count + degree + 1) {
    throw new Error("invalid knot count");
  }
  const basis: number[] = [];
  for (let index = 0; index < count; index++) {
    basis.push(bsplineBasis(u, index, degree, knots));
  }
  // pick up last point ??? why is this necessary ???
  if (isClose(u, knots[knots.length - 1]!)) {
    basis[basis.length - 1] = 1.0;
  }
  return basis;
}

function makeKnots(count: number, degree: number): number[] {
  return openUniformKnotVector(count, degree + 1);
}

function makeBasicFunc(count: number, degree: number): Basis {
  const knots = makeKnots(count, degree);
  return new Basis(knots, degree + 1, count);
}

describe("Basis", () => {
  it("property exists", () => {
    const degree = 3;
    const count = 10;
    const knots = makeKnots(count, degree);
    const basisFunc = new Basis(knots, degree + 1, count);
    expect(basisFunc.degree).toBe(degree);
    expect(basisFunc.order).toBe(degree + 1);
    expect(basisFunc.maxT).toBe(Math.max(...knots));
    expect(basisFunc.knots).toEqual(knots);
    expect(basisFunc.weights).toEqual([]);
    expect(basisFunc.isRational).toBe(false);
  });

  it("bspline basis vector", () => {
    const degree = 3;
    const count = 10;
    const knots = makeKnots(count, degree);
    const maxT = Math.max(...knots);
    const basisFunc = new Basis(knots, degree + 1, count);
    for (const u of [0, 2, 2.5, 3.5, 4, maxT]) {
      const basis = bsplineBasisVector(u, count, degree, knots);
      const basis2 = basisFunc.basisVector(u);
      expect(basis.length).toBe(basis2.length);
      for (let i = 0; i < basis.length; i++) {
        expectApprox(basis[i]!, basis2[i]!);
      }
    }
  });

  it("find span", () => {
    const degree = 3;
    const basisFunc = makeBasicFunc(10, degree);
    for (const u of [0, 2, 2.5, 3.5, 4]) {
      const result = basisFunc.findSpan(u);
      const span = Math.floor(u) + degree;
      expect(result).toBe(span);
    }
    expect(basisFunc.findSpan(basisFunc.maxT)).toBe(9);
  });
});
