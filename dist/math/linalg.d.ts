export type Shape = readonly [number, number];
export type MatrixData = number[][];
export type NDArray = number[][];
/** Anything accepted where upstream typed `MatrixData | NDArray` (or a Matrix). */
type MatrixInput = Matrix | number[][];
interface MatrixInit {
    items?: Iterable<Iterable<number>> | Iterable<number> | Matrix | null;
    shape?: Shape | null;
    matrix?: MatrixData | null;
}
/**
 * Computes the binomial coefficient (`k choose i`).
 *
 * PORT: upstream returns `float(k_fact / (k_i_fact * i_fact))` using CPython's
 * big-int factorials. Replicated with `bigint` factorials and one exact integer
 * division, then `Number(...)` for the closest double — matching Python's
 * `int / int` rounding even when the factorials exceed 2**53.
 */
export declare function binomialCoefficient(k: number, i: number): number;
/**
 * Basic dense matrix. Data is stored in row major order: a list of rows, each
 * row a list of floats (`number[][]`).
 */
export declare class Matrix {
    matrix: MatrixData;
    absTol: number;
    private frozen;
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
    constructor(items?: Iterable<Iterable<number>> | Iterable<number> | Matrix | MatrixInit | null, shape?: Shape | null);
    /** Returns a new matrix for iterable `items` in the configuration `shape`. */
    static reshape(items: Iterable<number>, shape: Shape): Matrix;
    /** Returns the identity matrix for configuration `shape`. */
    static identity(shape: Shape): Matrix;
    [Symbol.iterator](): Iterator<number>;
    private copy;
    toString(): string;
    /** Count of matrix rows. */
    get nrows(): number;
    /** Count of matrix columns. */
    get ncols(): number;
    /** Shape of matrix as [n, m] for n rows and m columns. */
    get shape(): Shape;
    private assertWritable;
    /** Returns row `index` as list of floats. */
    row(index: number): number[];
    /** Returns column `index` as list of floats. */
    col(index: number): number[];
    /**
     * Returns diagonal `index` as list of floats. `index` 0 is the main diagonal,
     * negative indices are below, positive above.
     */
    diag(index: number): number[];
    /** Return a list of all rows. */
    rows(): number[][];
    /** Return a list of all columns. */
    cols(): number[][];
    /** Set row values to a fixed value or from an iterable of floats. */
    setRow(index: number, items?: number | Iterable<number>): void;
    /** Set column values to a fixed value or from an iterable of floats. */
    setCol(index: number, items?: number | Iterable<number>): void;
    /**
     * Set diagonal values to a fixed value or from an iterable of floats. `index`
     * 0 is the main diagonal, negative below, positive above.
     */
    setDiag(index?: number, items?: number | Iterable<number>): void;
    /** Append a row to the matrix. */
    appendRow(items: readonly number[]): void;
    /** Append a column to the matrix. */
    appendCol(items: readonly number[]): void;
    /** Returns a frozen (read-only) copy of the matrix. */
    freeze(): Matrix;
    /** Get value by (row, col). */
    get(r: number, c: number): number;
    /** Set value by (row, col). */
    set(r: number, c: number, value: number): void;
    private assertSameShapeMatrix;
    /** Returns true if matrices are exactly equal. */
    equals(other: unknown): boolean;
    /**
     * Returns true if matrices are close to equal. Tolerance follows numpy's
     * `np.isclose`: `|a - b| <= absTol + 1e-5 * |b|` with `absTol = this.absTol`.
     */
    isclose(other: unknown): boolean;
    /** Matrix multiplication by another matrix or a float; returns a new matrix. */
    mul(other: Matrix | number): Matrix;
    /** Matrix addition by another matrix or a float; returns a new matrix. */
    add(other: Matrix | number): Matrix;
    /** Matrix subtraction by another matrix or a float; returns a new matrix. */
    sub(other: Matrix | number): Matrix;
    /** Returns a new transposed matrix. */
    transpose(): Matrix;
    /** Returns inverse of matrix as new object. */
    inverse(): Matrix;
    /** Returns determinant of matrix (0 for a singular matrix). */
    determinant(): number;
}
export declare abstract class Solver {
    abstract solveMatrix(B: MatrixInput): Matrix;
    abstract solveVector(B: Iterable<number>): number[];
}
/**
 * Returns the solution for the quadratic equation `a*x^2 + b*x + c = 0`
 * (0-2 solutions).
 */
export declare function quadraticEquation(a: number, b: number, c: number, absTol?: number): number[];
/**
 * Returns the solution for the cubic equation `a*x^3 + b*x^2 + c*x + d = 0`
 * (0-3 solutions).
 */
export declare function cubicEquation(a: number, b: number, c: number, d: number): number[];
/** Solves A·X = B for a square matrix A, right-hand side matrix B. */
export declare function numpyMatrixSolver(A: MatrixInput, B: MatrixInput): Matrix;
/** Solves A·x = B for a square matrix A, right-hand side vector B. */
export declare function numpyVectorSolver(A: MatrixInput, B: Iterable<number>): number[];
/** Replaces (in ezdxf v1.2) the `LUDecomposition` solver. */
export declare class NumpySolver extends Solver {
    private matA;
    constructor(A: MatrixInput);
    solveMatrix(B: MatrixInput): Matrix;
    solveVector(B: Iterable<number>): number[];
}
/**
 * Solves a tri-diagonal system A·x = B. Matrix A is given by 3 diagonals
 * `[a (lower), b (central), c (upper)]`. `a[0]` is unused but must be present;
 * `c[n-1]` is unused and must not be present.
 */
export declare function tridiagonalVectorSolver(A: MatrixData, B: Iterable<number>): number[];
/** Solves a tri-diagonal system A·x = B with B an n×m matrix. */
export declare function tridiagonalMatrixSolver(A: MatrixData, B: MatrixInput): Matrix;
/**
 * Transform matrix A into a compact banded representation. Returns the compact
 * matrix plus the lower/upper band counts m1 and m2.
 */
export declare function bandedMatrix(A: Matrix, checkAll?: boolean): [Matrix, number, number];
/** Returns lower- and upper band count m1 and m2. */
export declare function detectBandedMatrix(A: Matrix, checkAll?: boolean): [number, number];
/** Returns compact banded matrix representation as a Matrix object. */
export declare function compactBandedMatrix(A: Matrix, m1: number, m2: number): Matrix;
/** Represents an LU decomposition of a compact banded matrix. */
export declare class BandedMatrixLU extends Solver {
    readonly m1: number;
    readonly m2: number;
    upper: MatrixData;
    lower: MatrixData;
    index: number[];
    constructor(A: Matrix, m1: number, m2: number);
    /** Count of matrix rows. */
    get nrows(): number;
    /** Solves the banded system A·x = B, B a vector of n elements. */
    solveVector(B: Iterable<number>): number[];
    /** Solves the banded system A·x = B, B an n×m matrix. */
    solveMatrix(B: MatrixInput): Matrix;
}
export {};
