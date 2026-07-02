// Ported from ezdxf/tests/test_06_math/test_604_linalg.py
// Exercises both linalg.ts (Matrix, tridiagonal solvers) and legacy.ts
// (Gauss / Gauss-Jordan / LU solvers).
//
// PORT: upstream uses no `random` here, so no seeded LCG is needed.
import { describe, it, expect } from "vitest";
import {
  Matrix,
  tridiagonalVectorSolver,
  tridiagonalMatrixSolver,
} from "../../src/math/linalg.js";
import {
  gaussMatrixSolver,
  gaussVectorSolver,
  gaussJordanSolver,
  gaussJordanInverse,
  LUDecomposition,
} from "../../src/math/legacy.js";
import { Matrix44 } from "../../src/math/matrix44.js";
import { isClose } from "../../src/python.js";

// PORT: pytest fixture `X` -> plain builder (fresh matrix per test).
function makeX(): Matrix {
  return new Matrix([
    [12, 7],
    [4, 5],
    [3, 8],
  ]);
}

// zip(B1, B2, B3) -> rows [[B1[i], B2[i], B3[i]], ...]
function zip3(a: number[], b: number[], c: number[]): number[][] {
  const n = Math.min(a.length, b.length, c.length);
  const out: number[][] = [];
  for (let i = 0; i < n; i++) out.push([a[i]!, b[i]!, c[i]!]);
  return out;
}

// PORT: test-helper `is_close_vectors` — math.isclose defaults (rel 1e-9).
function isCloseVectors(v0: Iterable<number>, v1: Iterable<number>): boolean {
  const a = [...v0];
  const b = [...v1];
  return a.every((c0, i) => isClose(c0, b[i]!));
}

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

// PORT: `matrix_init` in upstream is NOT collected by pytest (missing `test_`
// prefix) and contains a broken assertion `X.shape == X.nrows`. Skipped as-is;
// the valid constructor behaviors it exercised are covered below.
it.skip("matrix_init (upstream helper: not collected, broken assertion)", () => {});

describe("Matrix construction (PORT: covers matrix_init constructor behaviors)", () => {
  it("builds from flat items + shape, equal to row form", () => {
    const X = makeX();
    const Y = new Matrix([12, 7, 4, 5, 3, 8], [3, 2]);
    expect(Y.shape).toEqual([3, 2]);
    expect(X.equals(Y)).toBe(true);
  });

  it("builds a zero matrix from shape", () => {
    const Y = new Matrix({ shape: [3, 3] });
    expect(
      Y.equals(
        new Matrix([
          [0, 0, 0],
          [0, 0, 0],
          [0, 0, 0],
        ]),
      ),
    ).toBe(true);
  });

  it("copies a Matrix without sharing storage", () => {
    const X = makeX();
    const Y = new Matrix(X);
    expect(Y.equals(X)).toBe(true);
    Y.set(0, 0, -1);
    expect(Y.equals(X)).toBe(false);
  });

  it("reshapes a Matrix", () => {
    const X = makeX();
    const Y = new Matrix(X, [2, 3]);
    expect(Y.rows()).toEqual([
      [12, 7, 4],
      [5, 3, 8],
    ]);
  });
});

describe("Matrix", () => {
  it("getter", () => {
    const X = makeX();
    expect(X.get(0, 0)).toBe(12);
    expect(X.get(2, 1)).toBe(8);
  });

  it("setter", () => {
    const X = makeX();
    X.set(0, 0, -7);
    X.set(2, 1, 1.5);
    expect(X.get(0, 0)).toBe(-7);
    expect(X.get(2, 1)).toBe(1.5);
  });

  it("row", () => {
    const X = makeX();
    expect(X.row(0)).toEqual([12, 7]);
    expect(X.row(1)).toEqual([4, 5]);
    expect(X.row(2)).toEqual([3, 8]);
    expect(X.rows()).toEqual([
      [12, 7],
      [4, 5],
      [3, 8],
    ]);
  });

  it("set_row", () => {
    const X = makeX();
    X.setRow(0, [1, 1]);
    X.setRow(2, [2, 2]);
    expect(X.row(0)).toEqual([1, 1]);
    expect(X.row(2)).toEqual([2, 2]);
    expect(X.rows()).toEqual([
      [1, 1],
      [4, 5],
      [2, 2],
    ]);

    X.setRow(-1, [7, 7]);
    expect(X.row(2)).toEqual([7, 7]);
  });

  it("set_row error", () => {
    const X = makeX();
    expect(() => X.setRow(5, [1, 1])).toThrow(RangeError);
  });

  it("col", () => {
    const X = makeX();
    expect(X.col(0)).toEqual([12, 4, 3]);
    expect(X.col(1)).toEqual([7, 5, 8]);
    expect(X.cols()).toEqual([
      [12, 4, 3],
      [7, 5, 8],
    ]);
  });

  it("set_col", () => {
    const X = makeX();
    X.setCol(0, [1, 1, 1]);
    X.setCol(1, [2, 2, 2]);
    expect(X.col(0)).toEqual([1, 1, 1]);
    expect(X.col(1)).toEqual([2, 2, 2]);
    expect(X.cols()).toEqual([
      [1, 1, 1],
      [2, 2, 2],
    ]);

    X.setCol(-1, [3, 3, 3]);
    expect(X.col(1)).toEqual([3, 3, 3]);
  });

  it("set_col error", () => {
    const X = makeX();
    expect(() => X.setCol(2, [1, 1, 1])).toThrow(RangeError);
  });

  it("freeze matrix", () => {
    const X = makeX();
    const m = X.freeze();
    expect(m.equals(X)).toBe(true);
    expect(m.get(0, 0)).toBe(12);
    expect(m.get(2, 1)).toBe(8);
    expect(() => m.set(0, 0, 1.0)).toThrow();
  });

  it("mul", () => {
    const X = new Matrix([
      [12, 7, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
    const Y = new Matrix([
      [5, 8, 1, 2],
      [6, 7, 3, 0],
      [4, 5, 9, 1],
    ]);
    const R = new Matrix([
      [114, 160, 60, 27],
      [74, 97, 73, 14],
      [119, 157, 112, 23],
    ]);
    expect(X.mul(Y).equals(R)).toBe(true);
  });

  it("imul", () => {
    const X = new Matrix([
      [12, 7, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
    const Y = X.mul(10);
    expect(
      Y.equals(
        new Matrix([
          [120, 70, 30],
          [40, 50, 60],
          [70, 80, 90],
        ]),
      ),
    ).toBe(true);
    expect(X.get(0, 0)).not.toBe(Y.get(0, 0));
  });

  it("transpose", () => {
    const X = makeX();
    const R = new Matrix([
      [12, 4, 3],
      [7, 5, 8],
    ]);
    const T = X.transpose();
    expect(T.equals(R)).toBe(true);
    T.set(0, 0, 99);
    expect(T.get(0, 0)).toBe(99);
  });

  it("add", () => {
    const X = makeX();
    let R = X.add(X);
    expect(
      R.equals(
        new Matrix([
          [24, 14],
          [8, 10],
          [6, 16],
        ]),
      ),
    ).toBe(true);
    R = R.add(10);
    expect(
      R.equals(
        new Matrix([
          [34, 24],
          [18, 20],
          [16, 26],
        ]),
      ),
    ).toBe(true);
  });

  it("iadd", () => {
    const X = makeX();
    let Y = X.add(X);
    expect(
      Y.equals(
        new Matrix([
          [24, 14],
          [8, 10],
          [6, 16],
        ]),
      ),
    ).toBe(true);
    expect(Y.get(0, 0)).not.toBe(X.get(0, 0));
    let Z = Y.add(10);
    expect(
      Z.equals(
        new Matrix([
          [34, 24],
          [18, 20],
          [16, 26],
        ]),
      ),
    ).toBe(true);
    expect(Y.get(0, 0)).not.toBe(Z.get(0, 0));
  });

  it("sub", () => {
    const X = makeX();
    let R = X.sub(X);
    expect(
      R.equals(
        new Matrix([
          [0, 0],
          [0, 0],
          [0, 0],
        ]),
      ),
    ).toBe(true);
    R = X.sub(10);
    expect(
      R.equals(
        new Matrix([
          [2, -3],
          [-6, -5],
          [-7, -2],
        ]),
      ),
    ).toBe(true);
  });

  it("build matrix by rows", () => {
    const m = new Matrix();
    m.appendRow([1, 2, 3]);
    expect(m.nrows).toBe(1);
    expect(m.ncols).toBe(3);
  });

  it("build matrix by cols", () => {
    const m = new Matrix();
    m.appendCol([1, 2, 3]);
    expect(m.nrows).toBe(3);
    expect(m.ncols).toBe(1);
  });
});

const DIAG = [
  [1, 2, 5, 7],
  [5, 2, 3, 6],
  [7, 4, 3, 4],
  [8, 6, 3, 4],
];

describe("Matrix diagonals", () => {
  it("diag", () => {
    const m = new Matrix(DIAG);
    expect(m.diag(0)).toEqual([1, 2, 3, 4]);
    expect(m.diag(1)).toEqual([2, 3, 4]);
    expect(m.diag(2)).toEqual([5, 6]);
    expect(m.diag(3)).toEqual([7]);
    expect(m.diag(4)).toEqual([]);
    expect(m.diag(-1)).toEqual([5, 4, 3]);
    expect(m.diag(-2)).toEqual([7, 6]);
    expect(m.diag(-3)).toEqual([8]);
    expect(m.diag(-4)).toEqual([]);
  });

  it("set_diag float", () => {
    const m = new Matrix({ shape: [4, 4] });
    m.setDiag(0, 2);
    for (let i = 0; i < 4; i++) expect(m.get(i, i)).toBe(2.0);
  });

  it("set_diag above", () => {
    const m = new Matrix({ shape: [4, 4] });
    m.setDiag(1, 2);
    for (let i = 0; i < 3; i++) expect(m.get(i, i + 1)).toBe(2.0);
  });

  it("set_diag below", () => {
    const m = new Matrix({ shape: [4, 4] });
    m.setDiag(-1, 2);
    for (let i = 0; i < 3; i++) expect(m.get(i + 1, i)).toBe(2.0);
  });

  it("set_diag iterable", () => {
    const m = new Matrix({ shape: [4, 4] });
    // PORT: Python range(5) -> [0, 1, 2, 3, 4].
    m.setDiag(0, [0, 1, 2, 3, 4]);
    for (let i = 0; i < 4; i++) expect(m.get(i, i)).toBe(i);
  });

  it("identity", () => {
    const m = Matrix.identity([3, 4]);
    for (let i = 0; i < 3; i++) expect(m.get(i, i)).toBe(1.0);
  });
});

const A = [
  [2, 3, 2, 5, 6],
  [5, 1, 4, 5, 3],
  [1, 12, 3, 1, 12],
  [7, 3, 2, 2, 6],
  [9, 4, 2, 13, 6],
];
const B1 = [6, 9, 5, 4, 8];
const B2 = [5, 10, 6, 3, 2];
const B3 = [1, 7, 3, 9, 12];

const SOLUTION_B1 = [
  -0.14854771784232382, -0.3128630705394192, 1.7966804979253113,
  0.41908713692946065, 0.2578146611341633,
];

const EXPECTED_INVERSE = [
  [
    -0.16390041493775933617, -0.002489626556016597522, -0.007468879668049792526,
    0.13651452282157676342, 0.043568464730290456478,
  ],
  [
    -0.33402489626556016593, 0.05062240663900414948, 0.15186721991701244817,
    -0.10912863070539419082, 0.11410788381742738587,
  ],
  [
    -0.05394190871369294633, 0.34854771784232365142, 0.04564315352697095431,
    -0.11203319502074688787, -0.099585062240663900493,
  ],
  [
    0.06016597510373443986, -0.00414937759336099577, -0.012448132780082987519,
    -0.10580912863070539416, 0.072614107883817427371,
  ],
  [
    0.35615491009681881048, -0.13720608575380359624, -0.078284923928077455093,
    0.13457814661134163205, -0.098893499308437067754,
  ],
];

describe("solvers", () => {
  it("gauss vector solver (exact)", () => {
    const result = gaussVectorSolver(A, B1);
    expect(result).toEqual(SOLUTION_B1);
  });

  it("gauss matrix solver", () => {
    const result = gaussMatrixSolver(A, zip3(B1, B2, B3));
    expect(isCloseVectors(result.col(0), gaussVectorSolver(A, B1))).toBe(true);
    expect(isCloseVectors(result.col(1), gaussVectorSolver(A, B2))).toBe(true);
    expect(isCloseVectors(result.col(2), gaussVectorSolver(A, B3))).toBe(true);
  });

  it("gauss jordan vector solver", () => {
    const B = new Matrix(B1, [5, 1]);
    const [, resultB] = gaussJordanSolver(A, B);
    expectCloseVectors(resultB.col(0), SOLUTION_B1);
  });

  it("gauss jordan matrix solver", () => {
    const [, resultB] = gaussJordanSolver(A, zip3(B1, B2, B3));
    expectCloseVectors(resultB.col(0), gaussVectorSolver(A, B1));
    expectCloseVectors(resultB.col(1), gaussVectorSolver(A, B2));
    expectCloseVectors(resultB.col(2), gaussVectorSolver(A, B3));
  });

  it("gauss jordan inverse", () => {
    const result = gaussJordanInverse(A);
    expect(result.nrows).toBe(A.length);
    expect(result.ncols).toBe(A[0]!.length);
    const m = new Matrix({ matrix: EXPECTED_INVERSE });
    expect(result.isclose(m)).toBe(true);
  });

  it("LU decomposition solve vector", () => {
    const R = new LUDecomposition(A).solveVector(B1);
    expectCloseVectors(R, SOLUTION_B1);
  });

  it("LU decomposition solve matrix", () => {
    const lu = new LUDecomposition(A);
    const result = lu.solveMatrix(zip3(B1, B2, B3));
    expectCloseVectors(result.col(0), gaussVectorSolver(A, B1));
    expectCloseVectors(result.col(1), gaussVectorSolver(A, B2));
    expectCloseVectors(result.col(2), gaussVectorSolver(A, B3));
  });

  it("LU decomposition inverse", () => {
    const m = new Matrix({ matrix: EXPECTED_INVERSE });
    expect(m.isclose(new LUDecomposition(A).inverse())).toBe(true);
  });

  it("determinant", () => {
    const A4 = [
      [2, 3, 2, 5],
      [5, 1, 4, 5],
      [1, 12, 3, 1],
      [7, 3, 2, 2],
    ];
    const det = new LUDecomposition(A4).determinant();
    const chk = new Matrix44(A4[0]!, A4[1]!, A4[2]!, A4[3]!);
    expect(isClose(chk.determinant(), det)).toBe(true);
  });
});

const TRI_DIAGONAL = [
  [2, 3, 0, 0, 0],
  [5, 1, 4, 0, 0],
  [0, 9, 3, 1, 0],
  [0, 0, 2, 2, 6],
  [0, 0, 0, 4, 6],
];

function triSolution(): Matrix {
  return gaussMatrixSolver(TRI_DIAGONAL, zip3(B1, B2, B3));
}

// PORT: pytest fixture `tridiag` -> builder returning [a, b, c] diagonals.
function makeTridiag(): number[][] {
  const m = new Matrix(TRI_DIAGONAL);
  const a = [0]; // a0 is not used but must be present
  a.push(...m.diag(-1));
  const b = m.diag(0);
  const c = m.diag(1);
  return [a, b, c];
}

describe("tridiagonal solvers", () => {
  it("tridiagonal vector solver", () => {
    const result = tridiagonalVectorSolver(makeTridiag(), B1);
    expectCloseVectors(result, triSolution().col(0));
  });

  it("tridiagonal matrix solver", () => {
    const result = tridiagonalMatrixSolver(makeTridiag(), zip3(B1, B2, B3));
    expect(result.isclose(triSolution())).toBe(true);
  });
});
