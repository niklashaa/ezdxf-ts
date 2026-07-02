// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/linalg.py — dense matrix type and the linear
// algebra solvers (Gauss, LU, banded, tridiagonal) used throughout ezdxf.
// Ported per CONVENTIONS.md — behavior matched exactly, including quirks.
//
// PORT: upstream stores matrix data in a `numpy.ndarray` (row major). Here the
// data lives in a plain row-major `number[][]` (a list of rows, each a list of
// floats). JS `number` is an IEEE-754 double, identical to numpy's float64, so
// the hand-ported elimination routines reproduce upstream's results bit-for-bit
// (the reason `test_gauss_vector_solver` can assert exact equality).
//
// PORT: numpy replacement. Wherever upstream delegated to numpy
// (`np.linalg.solve/inv/det`, `np.matmul`) this module uses a self-contained
// dense LU with partial pivoting (`denseSolve`/`denseDeterminant`). numpy's
// `LinAlgError` (singular matrix) has no TS twin; it surfaces here as the same
// `ZeroDivisionError` that upstream's `Matrix.inverse` already mapped it to.
import { ZeroDivisionError } from "./vector.js";

export type Shape = readonly [number, number];
export type MatrixData = number[][];
// PORT: numpy `NDArray[float64]` — in TS just a row-major `number[][]`.
export type NDArray = number[][];

/** Anything accepted where upstream typed `MatrixData | NDArray` (or a Matrix). */
type MatrixInput = Matrix | number[][];

interface MatrixInit {
  items?: Iterable<Iterable<number>> | Iterable<number> | Matrix | null;
  shape?: Shape | null;
  matrix?: MatrixData | null;
}

function isIterable(x: unknown): x is Iterable<unknown> {
  return (
    x != null &&
    typeof x !== "number" &&
    typeof (x as { [Symbol.iterator]?: unknown })[Symbol.iterator] ===
      "function"
  );
}

function isMatrixInit(x: unknown): x is MatrixInit {
  return (
    x != null &&
    typeof x === "object" &&
    !Array.isArray(x) &&
    !(x instanceof Matrix) &&
    !(Symbol.iterator in (x as object))
  );
}

function zeros(shape: Shape): number[][] {
  const [r, c] = shape;
  const m: number[][] = [];
  for (let i = 0; i < r; i++) {
    m.push(new Array<number>(c).fill(0.0));
  }
  return m;
}

function flatten(m: number[][]): number[] {
  const out: number[] = [];
  for (const row of m) {
    for (const v of row) out.push(v);
  }
  return out;
}

function reshapeFlat(flat: number[], shape: Shape): number[][] {
  const [r, c] = shape;
  const m: number[][] = [];
  let k = 0;
  for (let i = 0; i < r; i++) {
    const row: number[] = [];
    for (let j = 0; j < c; j++) {
      row.push(flat[k++]!);
    }
    m.push(row);
  }
  return m;
}

function copyData(m: number[][]): number[][] {
  return m.map((row) => row.map((v) => Number(v)));
}

/** Python `index` semantics: negative counts from the end; out of range throws. */
function normIndex(index: number, n: number): number {
  const i = index < 0 ? index + n : index;
  if (i < 0 || i >= n) {
    // PORT: numpy raises IndexError -> native RangeError per CONVENTIONS.
    throw new RangeError(
      `index ${index} is out of bounds for axis with size ${n}`,
    );
  }
  return i;
}

// ---------------------------------------------------------------------------
// binomial_coefficient
// ---------------------------------------------------------------------------

function factorialBig(n: number): bigint {
  let r = 1n;
  const nn = BigInt(n);
  for (let i = 2n; i <= nn; i++) r *= i;
  return r;
}

// PORT: upstream memoizes with `functools.lru_cache(maxsize=128)`. This Map is
// unbounded (no eviction); results are identical, only memory management differs.
const _binomCache = new Map<string, number>();

/**
 * Computes the binomial coefficient (`k choose i`).
 *
 * PORT: upstream returns `float(k_fact / (k_i_fact * i_fact))` using CPython's
 * big-int factorials. Replicated with `bigint` factorials and one exact integer
 * division, then `Number(...)` for the closest double — matching Python's
 * `int / int` rounding even when the factorials exceed 2**53.
 */
export function binomialCoefficient(k: number, i: number): number {
  if (i > k) return 0.0;
  const key = `${k},${i}`;
  const cached = _binomCache.get(key);
  if (cached !== undefined) return cached;
  const kFact = factorialBig(k);
  const iFact = factorialBig(i);
  const kiFact = factorialBig(k - i);
  const result = Number(kFact / (kiFact * iFact));
  _binomCache.set(key, result);
  return result;
}

// ---------------------------------------------------------------------------
// Matrix
// ---------------------------------------------------------------------------

/**
 * Basic dense matrix. Data is stored in row major order: a list of rows, each
 * row a list of floats (`number[][]`).
 */
export class Matrix {
  matrix: MatrixData;
  absTol: number;
  private frozen: boolean;

  /**
   * Initialization mirrors upstream's overloaded `__init__`:
   *
   *   - `new Matrix()` — empty matrix.
   *   - `new Matrix([[r0], [r1], ...])` — from rows.
   *   - `new Matrix([a1, ..., an], [rows, cols])` — from flat items + shape.
   *   - `new Matrix(other)` / `new Matrix(other, shape)` — copy/reshape a Matrix.
   *   - `new Matrix({ shape })` — zeros of `shape`.
   *   - `new Matrix({ matrix })` — from a copy of matrix data.
   *   - `new Matrix({ items, shape })` — keyword form of items + shape.
   */
  constructor(
    items?:
      | Iterable<Iterable<number>>
      | Iterable<number>
      | Matrix
      | MatrixInit
      | null,
    shape?: Shape | null,
  ) {
    this.absTol = 1e-12;
    this.frozen = false;
    this.matrix = [];

    let itemsArg: MatrixInit["items"] = null;
    let shapeArg: Shape | null | undefined = shape;
    let matrixArg: MatrixData | null | undefined;

    if (isMatrixInit(items)) {
      itemsArg = items.items ?? null;
      shapeArg = items.shape ?? null;
      matrixArg = items.matrix ?? null;
    } else {
      itemsArg = (items as MatrixInit["items"]) ?? null;
    }

    if (matrixArg != null) {
      this.matrix = copyData(matrixArg);
      return;
    }

    if (itemsArg == null) {
      if (shapeArg != null) {
        this.matrix = zeros(shapeArg);
      }
      // else: stays empty
      return;
    }

    if (itemsArg instanceof Matrix) {
      const sh = shapeArg ?? itemsArg.shape;
      this.matrix = reshapeFlat(flatten(itemsArg.matrix), sh);
      return;
    }

    const arr = [...(itemsArg as Iterable<unknown>)];
    if (arr.length > 0 && isIterable(arr[0])) {
      this.matrix = arr.map((row) =>
        [...(row as Iterable<number>)].map((v) => Number(v)),
      );
    } else if (shapeArg != null) {
      this.matrix = reshapeFlat(
        arr.map((v) => Number(v)),
        shapeArg,
      );
    }
    // PORT: upstream's `np.array([list(row) for row in items])` raises TypeError
    // for a flat iterable; with no shape given the matrix is left empty.
    // (arr.length === 0 also lands here, staying empty.)
  }

  /** Returns a new matrix for iterable `items` in the configuration `shape`. */
  static reshape(items: Iterable<number>, shape: Shape): Matrix {
    return new Matrix({ matrix: reshapeFlat([...items].map(Number), shape) });
  }

  /** Returns the identity matrix for configuration `shape`. */
  static identity(shape: Shape): Matrix {
    const m = new Matrix({ shape });
    m.setDiag(0, 1.0);
    return m;
  }

  *[Symbol.iterator](): Iterator<number> {
    for (const row of this.matrix) {
      for (const v of row) yield v;
    }
  }

  private copy(): Matrix {
    const m = new Matrix({ matrix: this.matrix });
    m.absTol = this.absTol;
    return m;
  }

  toString(): string {
    return `Matrix(${JSON.stringify(this.matrix)})`;
  }

  /** Count of matrix rows. */
  get nrows(): number {
    return this.matrix.length;
  }

  /** Count of matrix columns. */
  get ncols(): number {
    return this.matrix.length ? this.matrix[0]!.length : 0;
  }

  /** Shape of matrix as [n, m] for n rows and m columns. */
  get shape(): Shape {
    return [this.nrows, this.ncols];
  }

  private assertWritable(): void {
    if (this.frozen) {
      // PORT: numpy raises ValueError on a read-only array assignment
      // -> native Error per CONVENTIONS.
      throw new Error("assignment destination is read-only");
    }
  }

  /** Returns row `index` as list of floats. */
  row(index: number): number[] {
    return this.matrix[normIndex(index, this.nrows)]!.slice();
  }

  /** Returns column `index` as list of floats. */
  col(index: number): number[] {
    const c = normIndex(index, this.ncols);
    return this.matrix.map((row) => row[c]!);
  }

  /**
   * Returns diagonal `index` as list of floats. `index` 0 is the main diagonal,
   * negative indices are below, positive above.
   */
  diag(index: number): number[] {
    const out: number[] = [];
    const nr = this.nrows;
    const nc = this.ncols;
    if (index >= 0) {
      for (let i = 0; i + index < nc && i < nr; i++) {
        out.push(this.matrix[i]![i + index]!);
      }
    } else {
      const off = -index;
      for (let j = 0; j + off < nr && j < nc; j++) {
        out.push(this.matrix[j + off]![j]!);
      }
    }
    return out;
  }

  /** Return a list of all rows. */
  rows(): number[][] {
    return this.matrix.map((row) => row.slice());
  }

  /** Return a list of all columns. */
  cols(): number[][] {
    const out: number[][] = [];
    for (let i = 0; i < this.ncols; i++) out.push(this.col(i));
    return out;
  }

  /** Set row values to a fixed value or from an iterable of floats. */
  setRow(index: number, items: number | Iterable<number> = 1.0): void {
    this.assertWritable();
    let values: number[];
    if (typeof items === "number") {
      values = new Array<number>(this.ncols).fill(items);
    } else {
      values = [...items].map((v) => Number(v));
    }
    if (values.length !== this.ncols) {
      throw new Error("Invalid item count");
    }
    this.matrix[normIndex(index, this.nrows)] = values;
  }

  /** Set column values to a fixed value or from an iterable of floats. */
  setCol(index: number, items: number | Iterable<number> = 1.0): void {
    this.assertWritable();
    const c = normIndex(index, this.ncols);
    let values: number[];
    if (typeof items === "number") {
      values = new Array<number>(this.nrows).fill(items);
    } else {
      values = [...items].map((v) => Number(v));
    }
    for (let i = 0; i < this.nrows; i++) {
      this.matrix[i]![c] = values[i]!;
    }
  }

  /**
   * Set diagonal values to a fixed value or from an iterable of floats. `index`
   * 0 is the main diagonal, negative below, positive above.
   */
  setDiag(index = 0, items: number | Iterable<number> = 1.0): void {
    this.assertWritable();
    const colOffset = Math.max(index, 0);
    const rowOffset = Math.abs(Math.min(index, 0));
    const limit = Math.max(this.nrows, this.ncols);

    let iter: Iterator<number> | null = null;
    let fixed = 0;
    if (typeof items === "number") {
      fixed = items;
    } else {
      iter = items[Symbol.iterator]();
    }

    for (let i = 0; i < limit; i++) {
      let value: number;
      if (iter) {
        const next = iter.next();
        if (next.done) return;
        value = Number(next.value);
      } else {
        value = fixed;
      }
      const r = i + rowOffset;
      const c = i + colOffset;
      // PORT: upstream catches the numpy IndexError and returns.
      if (r < 0 || r >= this.nrows || c < 0 || c >= this.ncols) return;
      this.matrix[r]![c] = value;
    }
  }

  /** Append a row to the matrix. */
  appendRow(items: readonly number[]): void {
    this.assertWritable();
    if (this.matrix.length === 0) {
      this.matrix = [items.map((v) => Number(v))];
    } else if (items.length === this.ncols) {
      this.matrix.push(items.map((v) => Number(v)));
    } else {
      throw new Error("Invalid item count.");
    }
  }

  /** Append a column to the matrix. */
  appendCol(items: readonly number[]): void {
    this.assertWritable();
    if (this.matrix.length === 0) {
      this.matrix = items.map((v) => [Number(v)]);
    } else if (items.length === this.nrows) {
      for (let i = 0; i < this.nrows; i++) {
        this.matrix[i]!.push(Number(items[i]));
      }
    } else {
      throw new Error("Invalid item count.");
    }
  }

  /** Returns a frozen (read-only) copy of the matrix. */
  freeze(): Matrix {
    const m = this.copy();
    m.frozen = true;
    return m;
  }

  /** Get value by (row, col). */
  get(r: number, c: number): number {
    return this.matrix[normIndex(r, this.nrows)]![normIndex(c, this.ncols)]!;
  }

  /** Set value by (row, col). */
  set(r: number, c: number, value: number): void {
    this.assertWritable();
    this.matrix[normIndex(r, this.nrows)]![normIndex(c, this.ncols)] = value;
  }

  private assertSameShapeMatrix(other: unknown): asserts other is Matrix {
    if (!(other instanceof Matrix)) {
      throw new TypeError("Matrix class required.");
    }
    if (this.nrows !== other.nrows || this.ncols !== other.ncols) {
      throw new TypeError("Matrices have different shapes.");
    }
  }

  /** Returns true if matrices are exactly equal. */
  equals(other: unknown): boolean {
    this.assertSameShapeMatrix(other);
    for (let i = 0; i < this.nrows; i++) {
      for (let j = 0; j < this.ncols; j++) {
        if (this.matrix[i]![j] !== other.matrix[i]![j]) return false;
      }
    }
    return true;
  }

  /**
   * Returns true if matrices are close to equal. Tolerance follows numpy's
   * `np.isclose`: `|a - b| <= absTol + 1e-5 * |b|` with `absTol = this.absTol`.
   */
  isclose(other: unknown): boolean {
    this.assertSameShapeMatrix(other);
    const rtol = 1e-5;
    for (let i = 0; i < this.nrows; i++) {
      for (let j = 0; j < this.ncols; j++) {
        const a = this.matrix[i]![j]!;
        const b = other.matrix[i]![j]!;
        if (Math.abs(a - b) > this.absTol + rtol * Math.abs(b)) return false;
      }
    }
    return true;
  }

  /** Matrix multiplication by another matrix or a float; returns a new matrix. */
  mul(other: Matrix | number): Matrix {
    if (other instanceof Matrix) {
      const a = this.matrix;
      const b = other.matrix;
      const n = a.length;
      const inner = b.length;
      const m = inner ? b[0]!.length : 0;
      const result = zeros([n, m]);
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < inner; k++) {
          const aik = a[i]![k]!;
          for (let j = 0; j < m; j++) {
            result[i]![j]! += aik * b[k]![j]!;
          }
        }
      }
      return new Matrix({ matrix: result });
    }
    const f = Number(other);
    return new Matrix({ matrix: this.matrix.map((row) => row.map((v) => v * f)) });
  }

  /** Matrix addition by another matrix or a float; returns a new matrix. */
  add(other: Matrix | number): Matrix {
    if (other instanceof Matrix) {
      return new Matrix({
        matrix: this.matrix.map((row, i) =>
          row.map((v, j) => v + other.matrix[i]![j]!),
        ),
      });
    }
    const f = Number(other);
    return new Matrix({ matrix: this.matrix.map((row) => row.map((v) => v + f)) });
  }

  /** Matrix subtraction by another matrix or a float; returns a new matrix. */
  sub(other: Matrix | number): Matrix {
    if (other instanceof Matrix) {
      return new Matrix({
        matrix: this.matrix.map((row, i) =>
          row.map((v, j) => v - other.matrix[i]![j]!),
        ),
      });
    }
    const f = Number(other);
    return new Matrix({ matrix: this.matrix.map((row) => row.map((v) => v - f)) });
  }

  /** Returns a new transposed matrix. */
  transpose(): Matrix {
    const result = zeros([this.ncols, this.nrows]);
    for (let i = 0; i < this.nrows; i++) {
      for (let j = 0; j < this.ncols; j++) {
        result[j]![i] = this.matrix[i]![j]!;
      }
    }
    return new Matrix({ matrix: result });
  }

  /** Returns inverse of matrix as new object. */
  inverse(): Matrix {
    if (this.nrows !== this.ncols) {
      throw new TypeError("Inverse of non-square matrix not supported.");
    }
    const n = this.nrows;
    const identity = zeros([n, n]);
    for (let i = 0; i < n; i++) identity[i]![i] = 1.0;
    // denseSolve throws ZeroDivisionError for a singular matrix, matching
    // upstream's `LinAlgError -> ZeroDivisionError` mapping.
    return new Matrix({ matrix: denseSolve(this.matrix, identity) });
  }

  /** Returns determinant of matrix (0 for a singular matrix). */
  determinant(): number {
    return denseDeterminant(this.matrix);
  }
}

// ---------------------------------------------------------------------------
// Solver base + dense LU engine (numpy replacement)
// ---------------------------------------------------------------------------

export abstract class Solver {
  abstract solveMatrix(B: MatrixInput): Matrix;
  abstract solveVector(B: Iterable<number>): number[];
}

function copyFloatMatrix(A: MatrixInput): MatrixData {
  const data = A instanceof Matrix ? A.matrix : A;
  return data.map((row) => [...row].map((v) => Number(v)));
}

/**
 * Solves A·X = B for a square matrix A and right-hand side matrix B (n×m) via
 * Gaussian elimination with partial pivoting. Replaces `np.linalg.solve`.
 */
function denseSolve(A: MatrixData, B: MatrixData): MatrixData {
  const n = A.length;
  const a = A.map((row) => row.slice());
  const b = B.map((row) => row.slice());
  const m = n ? b[0]!.length : 0;

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(a[col]![col]!);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(a[r]![col]!);
      if (v > maxVal) {
        maxVal = v;
        maxRow = r;
      }
    }
    if (a[maxRow]![col] === 0) {
      throw new ZeroDivisionError();
    }
    if (maxRow !== col) {
      [a[col], a[maxRow]] = [a[maxRow]!, a[col]!];
      [b[col], b[maxRow]] = [b[maxRow]!, b[col]!];
    }
    const pivot = a[col]![col]!;
    for (let r = col + 1; r < n; r++) {
      const f = a[r]![col]! / pivot;
      for (let k = col; k < n; k++) a[r]![k]! -= f * a[col]![k]!;
      for (let k = 0; k < m; k++) b[r]![k]! -= f * b[col]![k]!;
    }
  }

  const x = zeros([n, m]);
  for (let col = 0; col < m; col++) {
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i]![col]!;
      for (let k = i + 1; k < n; k++) s -= a[i]![k]! * x[k]![col]!;
      x[i]![col] = s / a[i]![i]!;
    }
  }
  return x;
}

/** Determinant via LU with partial pivoting. Replaces `np.linalg.det`. */
function denseDeterminant(A: MatrixData): number {
  const n = A.length;
  const a = A.map((row) => row.slice());
  let det = 1.0;
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    let maxVal = Math.abs(a[col]![col]!);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(a[r]![col]!);
      if (v > maxVal) {
        maxVal = v;
        maxRow = r;
      }
    }
    if (maxRow !== col) {
      [a[col], a[maxRow]] = [a[maxRow]!, a[col]!];
      det = -det;
    }
    const pivot = a[col]![col]!;
    if (pivot === 0) return 0.0;
    det *= pivot;
    for (let r = col + 1; r < n; r++) {
      const f = a[r]![col]! / pivot;
      for (let k = col; k < n; k++) a[r]![k]! -= f * a[col]![k]!;
    }
  }
  return det;
}

// ---------------------------------------------------------------------------
// quadratic / cubic equation solvers
// ---------------------------------------------------------------------------

function copysign(magnitude: number, sign: number): number {
  const s = sign < 0 || Object.is(sign, -0) ? -1 : 1;
  return s * Math.abs(magnitude);
}

/**
 * Returns the solution for the quadratic equation `a*x^2 + b*x + c = 0`
 * (0-2 solutions).
 */
export function quadraticEquation(
  a: number,
  b: number,
  c: number,
  absTol = 1e-12,
): number[] {
  if (Math.abs(a) < absTol) {
    if (Math.abs(b) < absTol) {
      return [-c];
    }
    return [-c / b];
  }
  const radicand = b ** 2 - 4 * a * c;
  // PORT: `math.sqrt` of a negative raises ValueError -> upstream returns ().
  if (radicand < 0) {
    return [];
  }
  const discriminant = Math.sqrt(radicand);
  return [(-b + discriminant) / (2.0 * a), (-b - discriminant) / (2.0 * a)];
}

/**
 * Returns the solution for the cubic equation `a*x^3 + b*x^2 + c*x + d = 0`
 * (0-3 solutions).
 */
export function cubicEquation(
  a: number,
  b: number,
  c: number,
  d: number,
): number[] {
  if (Math.abs(a) < 1e-12) {
    // PORT: upstream wraps this in `except ArithmeticError: return ()`, but
    // quadraticEquation never raises (it returns [] on a domain error), so the
    // handler is dead code — the result is passed through directly.
    return quadraticEquation(b, c, d);
  }
  const A = b / a;
  const B = c / a;
  const C = d / a;
  const AA = A * A;
  const A3 = A / 3.0;

  const Q = (3.0 * B - AA) / 9.0;
  const R = (9.0 * A * B - 27.0 * C - 2.0 * (AA * A)) / 54.0;
  const QQQ = Q * Q * Q;
  const D = QQQ + R * R; // polynomial discriminant

  if (D >= 0.0) {
    // complex or duplicate roots
    const sqrtD = Math.sqrt(D);
    const exp = 1.0 / 3.0;
    const S = copysign(1.0, R + sqrtD) * Math.pow(Math.abs(R + sqrtD), exp);
    const T = copysign(1.0, R - sqrtD) * Math.pow(Math.abs(R - sqrtD), exp);
    const ST = S + T;
    if (S - T !== 0) {
      // is complex
      return [-A3 + ST]; // real root
    }
    const ST_2 = ST / 2.0;
    return [
      -A3 + ST, // real root
      -A3 - ST_2, // real part of complex root
      -A3 - ST_2, // real part of complex root
    ];
  }

  const th = Math.acos(R / Math.sqrt(-QQQ));
  const sqrtQ2 = Math.sqrt(-Q) * 2.0;
  return [
    sqrtQ2 * Math.cos(th / 3.0) - A3,
    sqrtQ2 * Math.cos((th + 2.0 * Math.PI) / 3.0) - A3,
    sqrtQ2 * Math.cos((th + 4.0 * Math.PI) / 3.0) - A3,
  ];
}

// ---------------------------------------------------------------------------
// numpy solvers (dense LU backed)
// ---------------------------------------------------------------------------

/** Solves A·X = B for a square matrix A, right-hand side matrix B. */
export function numpyMatrixSolver(A: MatrixInput, B: MatrixInput): Matrix {
  return new Matrix({ matrix: denseSolve(copyFloatMatrix(A), copyFloatMatrix(B)) });
}

/** Solves A·x = B for a square matrix A, right-hand side vector B. */
export function numpyVectorSolver(A: MatrixInput, B: Iterable<number>): number[] {
  const col = [...B].map((v) => [Number(v)]);
  const x = denseSolve(copyFloatMatrix(A), col);
  return x.map((row) => row[0]!);
}

/** Replaces (in ezdxf v1.2) the `LUDecomposition` solver. */
export class NumpySolver extends Solver {
  private matA: MatrixData;

  constructor(A: MatrixInput) {
    super();
    this.matA = copyFloatMatrix(A);
  }

  solveMatrix(B: MatrixInput): Matrix {
    return new Matrix({ matrix: denseSolve(this.matA, copyFloatMatrix(B)) });
  }

  solveVector(B: Iterable<number>): number[] {
    const col = [...B].map((v) => [Number(v)]);
    return denseSolve(this.matA, col).map((row) => row[0]!);
  }
}

// ---------------------------------------------------------------------------
// tridiagonal solvers
// ---------------------------------------------------------------------------

function solveTridiagonalMatrix(
  a: number[],
  b: number[],
  c: number[],
  r: number[],
): number[] {
  const n = a.length;
  const u = new Array<number>(n).fill(0.0);
  const gam = new Array<number>(n).fill(0.0);
  let bet = b[0]!;
  if (bet === 0) throw new ZeroDivisionError();
  u[0] = r[0]! / bet;
  for (let j = 1; j < n; j++) {
    gam[j] = c[j - 1]! / bet;
    bet = b[j]! - a[j]! * gam[j]!;
    if (bet === 0) throw new ZeroDivisionError();
    u[j] = (r[j]! - a[j]! * u[j - 1]!) / bet;
  }
  for (let j = n - 2; j >= 0; j--) {
    u[j]! -= gam[j + 1]! * u[j + 1]!;
  }
  return u;
}

/**
 * Solves a tri-diagonal system A·x = B. Matrix A is given by 3 diagonals
 * `[a (lower), b (central), c (upper)]`. `a[0]` is unused but must be present;
 * `c[n-1]` is unused and must not be present.
 */
export function tridiagonalVectorSolver(
  A: MatrixData,
  B: Iterable<number>,
): number[] {
  const [a, b, c] = A.map((v) => [...v]);
  return solveTridiagonalMatrix(a!, b!, c!, [...B].map((v) => Number(v)));
}

/** Solves a tri-diagonal system A·x = B with B an n×m matrix. */
export function tridiagonalMatrixSolver(
  A: MatrixData,
  B: MatrixInput,
): Matrix {
  const [a, b, c] = A.map((v) => [...v]);
  const matrixB = B instanceof Matrix ? B : new Matrix({ matrix: copyFloatMatrix(B) });
  if (matrixB.nrows !== b!.length) {
    throw new Error("Row count of matrices A and B has to match.");
  }
  return new Matrix({
    matrix: matrixB.cols().map((col) => solveTridiagonalMatrix(a!, b!, c!, col)),
  }).transpose();
}

// ---------------------------------------------------------------------------
// banded matrix
// ---------------------------------------------------------------------------

/**
 * Transform matrix A into a compact banded representation. Returns the compact
 * matrix plus the lower/upper band counts m1 and m2.
 */
export function bandedMatrix(
  A: Matrix,
  checkAll = true,
): [Matrix, number, number] {
  const [m1, m2] = detectBandedMatrix(A, checkAll);
  const m = compactBandedMatrix(A, m1, m2);
  return [m, m1, m2];
}

/** Returns lower- and upper band count m1 and m2. */
export function detectBandedMatrix(
  A: Matrix,
  checkAll = true,
): [number, number] {
  const detectM2 = (): number => {
    let m2 = 0;
    for (let d = 1; d < A.ncols; d++) {
      if (A.diag(d).some((v) => v !== 0)) {
        m2 = d;
      } else if (!checkAll) {
        break;
      }
    }
    return m2;
  };
  const detectM1 = (): number => {
    let m1 = 0;
    for (let d = 1; d < A.nrows; d++) {
      if (A.diag(-d).some((v) => v !== 0)) {
        m1 = d;
      } else if (!checkAll) {
        break;
      }
    }
    return m1;
  };
  return [detectM1(), detectM2()];
}

/** Returns compact banded matrix representation as a Matrix object. */
export function compactBandedMatrix(A: Matrix, m1: number, m2: number): Matrix {
  if (A.nrows !== A.ncols) {
    throw new TypeError("Square matrix required.");
  }
  const m = new Matrix();
  for (let d = m1; d > 0; d--) {
    const col = new Array<number>(d).fill(0.0);
    col.push(...A.diag(-d));
    m.appendCol(col);
  }
  m.appendCol(A.diag(0));
  for (let d = 1; d <= m2; d++) {
    const col = A.diag(d);
    col.push(...new Array<number>(d).fill(0.0));
    m.appendCol(col);
  }
  return m;
}

/** Represents an LU decomposition of a compact banded matrix. */
export class BandedMatrixLU extends Solver {
  readonly m1: number;
  readonly m2: number;
  upper: MatrixData;
  lower: MatrixData;
  index: number[];

  constructor(A: Matrix, m1: number, m2: number) {
    super();
    this.m1 = Math.trunc(m1);
    this.m2 = Math.trunc(m2);
    // PORT: only the pure-Python `_lu_decompose` path is kept (drop USE_C_EXT).
    const [upper, lower, index] = luDecompose(A.matrix, this.m1, this.m2);
    this.upper = upper;
    this.lower = lower;
    this.index = index;
  }

  /** Count of matrix rows. */
  get nrows(): number {
    return this.upper.length;
  }

  /** Solves the banded system A·x = B, B a vector of n elements. */
  solveVector(B: Iterable<number>): number[] {
    const x = [...B].map((v) => Number(v));
    if (x.length !== this.nrows) {
      throw new Error(
        "Item count of vector B has to be equal to matrix row count.",
      );
    }
    // PORT: only the pure-Python `_solve_vector_banded_matrix` path is kept.
    return solveVectorBandedMatrix(
      x,
      this.upper,
      this.lower,
      this.index,
      this.m1,
      this.m2,
    );
  }

  /** Solves the banded system A·x = B, B an n×m matrix. */
  solveMatrix(B: MatrixInput): Matrix {
    const matrixB = new Matrix({ matrix: copyFloatMatrix(B) });
    if (matrixB.nrows !== this.nrows) {
      throw new Error("Row count of self and matrix B has to match.");
    }
    return new Matrix({
      matrix: matrixB.cols().map((col) => this.solveVector(col)),
    }).transpose();
  }
}

function luDecompose(
  A: MatrixData,
  m1: number,
  m2: number,
): [MatrixData, MatrixData, number[]] {
  const upper = A.map((row) => row.slice());
  const n = upper.length;
  const lower = zeros([n, m1]);
  const index = new Array<number>(n).fill(0);

  const mm = m1 + m2 + 1;
  let l = m1;
  for (let i = 0; i < m1; i++) {
    for (let j = m1 - i; j < mm; j++) {
      upper[i]![j - l] = upper[i]![j]!;
    }
    l -= 1;
    for (let j = mm - l - 1; j < mm; j++) {
      upper[i]![j] = 0.0;
    }
  }

  l = m1;
  for (let k = 0; k < n; k++) {
    let dum = upper[k]![0]!;
    let i = k;
    if (l < n) l += 1;
    for (let j = k + 1; j < l; j++) {
      if (Math.abs(upper[j]![0]!) > Math.abs(dum)) {
        dum = upper[j]![0]!;
        i = j;
      }
    }
    index[k] = i + 1;
    if (i !== k) {
      for (let j = 0; j < mm; j++) {
        const tmp = upper[k]![j]!;
        upper[k]![j] = upper[i]![j]!;
        upper[i]![j] = tmp;
      }
    }
    if (upper[k]![0] === 0) throw new ZeroDivisionError();
    for (let ii = k + 1; ii < l; ii++) {
      const d = upper[ii]![0]! / upper[k]![0]!;
      lower[k]![ii - k - 1] = d;
      for (let j = 1; j < mm; j++) {
        upper[ii]![j - 1] = upper[ii]![j]! - d * upper[k]![j]!;
      }
      upper[ii]![mm - 1] = 0.0;
    }
  }
  return [upper, lower, index];
}

function solveVectorBandedMatrix(
  x: number[],
  upper: MatrixData,
  lower: MatrixData,
  index: number[],
  m1: number,
  m2: number,
): number[] {
  const n = upper.length;
  if (x.length !== n) {
    throw new Error(
      "Item count of vector B has to be equal to matrix row count.",
    );
  }
  const al = lower;
  const au = upper;
  const mm = m1 + m2 + 1;
  let l = m1;
  for (let k = 0; k < n; k++) {
    const j = index[k]! - 1;
    if (j !== k) {
      const tmp = x[k]!;
      x[k] = x[j]!;
      x[j] = tmp;
    }
    if (l < n) l += 1;
    for (let jj = k + 1; jj < l; jj++) {
      x[jj]! -= al[k]![jj - k - 1]! * x[k]!;
    }
  }

  l = 1;
  for (let i = n - 1; i >= 0; i--) {
    let dum = x[i]!;
    for (let k = 1; k < l; k++) {
      dum -= au[i]![k]! * x[k + i]!;
    }
    if (au[i]![0] === 0) throw new ZeroDivisionError();
    x[i] = dum / au[i]![0]!;
    if (l < mm) l += 1;
  }
  return x;
}
