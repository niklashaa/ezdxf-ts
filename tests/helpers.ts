import { expect } from "vitest";

/**
 * pytest.approx() equivalent: relative tolerance 1e-6, absolute tolerance 1e-12
 * (pytest defaults).
 */
export function approxEqual(
  actual: number,
  expected: number,
  relTol = 1e-6,
  absTol = 1e-12,
): boolean {
  if (actual === expected) return true;
  const diff = Math.abs(actual - expected);
  return diff <= Math.max(relTol * Math.abs(expected), absTol);
}

export function expectApprox(
  actual: number,
  expected: number,
  relTol = 1e-6,
  absTol = 1e-12,
): void {
  if (!approxEqual(actual, expected, relTol, absTol)) {
    expect.fail(
      `expected ${actual} to approximately equal ${expected} ` +
        `(relTol=${relTol}, absTol=${absTol})`,
    );
  }
}

/** Compare vector-likes (anything iterable over numbers) component-wise. */
export function expectVecApprox(
  actual: Iterable<number>,
  expected: Iterable<number>,
  relTol = 1e-6,
  absTol = 1e-12,
): void {
  const a = [...actual];
  const e = [...expected];
  expect(a.length, "vector length mismatch").toBe(e.length);
  for (let i = 0; i < a.length; i++) {
    if (!approxEqual(a[i]!, e[i]!, relTol, absTol)) {
      expect.fail(
        `component ${i}: expected ${a[i]} to approximately equal ${e[i]} ` +
          `(actual=[${a}], expected=[${e}])`,
      );
    }
  }
}
