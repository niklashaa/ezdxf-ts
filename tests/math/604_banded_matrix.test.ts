// Ported from ezdxf/tests/test_06_math/test_604_banded_matrix.py
// PORT: upstream uses no `random` here, so no seeded LCG is needed.
import { describe, it, expect } from "vitest";
import {
  Matrix,
  detectBandedMatrix,
  compactBandedMatrix,
  BandedMatrixLU,
  bandedMatrix,
} from "../../src/math/linalg.js";
import { gaussVectorSolver } from "../../src/math/legacy.js";
import { isClose } from "../../src/python.js";

const BANDED_MATRIX = new Matrix({
  matrix: [
    [3, 1, 0, 0, 0, 0, 0],
    [4, 1, 5, 0, 0, 0, 0],
    [9, 2, 6, 5, 0, 0, 0],
    [0, 3, 5, 8, 9, 0, 0],
    [0, 0, 7, 9, 3, 2, 0],
    [0, 0, 0, 3, 8, 4, 6],
    [0, 0, 0, 0, 2, 4, 4],
  ],
});

const TRICKY = new Matrix({
  matrix: [
    [3, 1, 0, 0, 0, 0, 1],
    [4, 1, 5, 0, 0, 0, 0],
    [9, 2, 6, 5, 0, 0, 0],
    [0, 3, 5, 8, 9, 0, 0],
    [0, 0, 7, 9, 3, 2, 0],
    [0, 0, 0, 3, 8, 4, 6],
    [0, 1, 0, 0, 2, 4, 4],
  ],
});

// PORT: test-helper `are_close_vectors` — math.isclose with abs_tol (rel 1e-9).
function expectCloseVectors(
  v1: Iterable<number>,
  v2: Iterable<number>,
  absTol = 1e-12,
): void {
  const a = [...v1];
  const b = [...v2];
  for (let i = 0; i < a.length; i++) {
    expect(isClose(a[i]!, b[i]!, 1e-9, absTol)).toBe(true);
  }
}

it("detect banded matrix", () => {
  expect(detectBandedMatrix(BANDED_MATRIX)).toEqual([2, 1]);
  expect(detectBandedMatrix(TRICKY, false)).toEqual([2, 1]);
  expect(detectBandedMatrix(TRICKY, true)).toEqual([5, 6]);
  expect(detectBandedMatrix(new Matrix({ shape: [10, 10] }))).toEqual([0, 0]);
  const identity = Matrix.identity([10, 10]);
  expect(detectBandedMatrix(identity)).toEqual([0, 0]);
});

it("compact banded matrix", () => {
  const [m1, m2] = detectBandedMatrix(BANDED_MATRIX);
  const m = compactBandedMatrix(BANDED_MATRIX, m1, m2);
  expect(m.ncols).toBe(4);
  expect(m.nrows).toBe(7);
  expect(m.col(0)).toEqual([0, 0, 9, 3, 7, 3, 2]);
  expect(m.col(1)).toEqual([0, 4, 2, 5, 9, 8, 4]);
  expect(m.col(2)).toEqual([3, 1, 6, 8, 3, 4, 4]);
  expect(m.col(3)).toEqual([1, 5, 5, 9, 2, 6, 0]);
});

const B1 = [5, 3, 2, 6, 8, 2, 1];
const B2 = [9, 1, 7, 6, 4, 5, 0];
const B3 = [0, 9, 3, 7, 1, 9, 9];

const CHK1 = gaussVectorSolver(BANDED_MATRIX.matrix, B1);
const CHK2 = gaussVectorSolver(BANDED_MATRIX.matrix, B2);
const CHK3 = gaussVectorSolver(BANDED_MATRIX.matrix, B3);

function zip3(a: number[], b: number[], c: number[]): number[][] {
  const n = Math.min(a.length, b.length, c.length);
  const out: number[][] = [];
  for (let i = 0; i < n; i++) out.push([a[i]!, b[i]!, c[i]!]);
  return out;
}

it("solve banded matrix vector", () => {
  const [m, m1, m2] = bandedMatrix(BANDED_MATRIX);
  const lu = new BandedMatrixLU(m, m1, m2);
  expectCloseVectors(lu.solveVector(B1), CHK1);
  expectCloseVectors(lu.solveVector(B2), CHK2);
  expectCloseVectors(lu.solveVector(B3), CHK3);
});

it("solve banded matrix matrix", () => {
  const [m, m1, m2] = bandedMatrix(BANDED_MATRIX);
  const lu = new BandedMatrixLU(m, m1, m2);
  const matB = zip3(B1, B2, B3);
  const r = lu.solveMatrix(matB);
  expectCloseVectors(r.col(0), CHK1);
  expectCloseVectors(r.col(1), CHK2);
  expectCloseVectors(r.col(2), CHK3);
});
