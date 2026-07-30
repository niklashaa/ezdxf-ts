import { Matrix, Solver, type MatrixData } from "./linalg.js";
type MatrixInput = Matrix | number[][];
/**
 * Solves A·x = B for a square matrix A and right-hand side vector B via
 * Gauss elimination. Reference implementation for error checking.
 */
export declare function gaussVectorSolver(A: MatrixInput, B: Iterable<number>): number[];
/**
 * Solves A·x = B for a square matrix A and right-hand side matrix B via
 * Gauss elimination. Reference implementation for error checking.
 */
export declare function gaussMatrixSolver(A: MatrixInput, B: MatrixInput): Matrix;
/**
 * Solves A·x = B via the Gauss-Jordan algorithm. Returns a copy of the modified
 * input matrix A and the result matrix x. Internally used for matrix inverse.
 */
export declare function gaussJordanSolver(A: MatrixInput, B: MatrixInput): [Matrix, Matrix];
/** Returns the inverse of matrix A as a Matrix object. */
export declare function gaussJordanInverse(A: MatrixInput): Matrix;
/**
 * Represents an LU decomposition of A. Raises ZeroDivisionError for a singular
 * matrix. `matrix` gives access to the LU data (list of rows), `index` to the
 * swapped row indices.
 */
export declare class LUDecomposition extends Solver {
    index: number[];
    matrix: MatrixData;
    private _det;
    constructor(A: MatrixInput);
    toString(): string;
    /** Count of matrix rows (and cols). */
    get nrows(): number;
    /** Solves A·x = B, right-hand side vector B with n elements. */
    solveVector(B: Iterable<number>): number[];
    /** Solves A·x = B, right-hand side n×m matrix B. */
    solveMatrix(B: MatrixInput): Matrix;
    /** Returns the inverse of matrix as a Matrix object. */
    inverse(): Matrix;
    /** Returns the determinant of matrix (raises ZeroDivisionError if singular). */
    determinant(): number;
}
export {};
