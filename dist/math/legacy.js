// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/legacy.py — the pre-numpy Gauss / Gauss-Jordan
// / LU solvers. Upstream keeps these "for benchmarking, testing and nostalgia";
// the ezdxf test-suite (test_604_*) still imports them, and they double as the
// exact-arithmetic reference (see `denseSolve` note in linalg.ts).
// Ported per CONVENTIONS.md — behavior matched exactly, including quirks.
import { Matrix, Solver } from "./linalg.js";
import { ZeroDivisionError } from "./vector.js";
function copyFloatMatrix(A) {
    const data = A instanceof Matrix ? A.matrix : A;
    return data.map((row) => [...row].map((v) => Number(v)));
}
/**
 * Solves A·x = B for a square matrix A and right-hand side vector B via
 * Gauss elimination. Reference implementation for error checking.
 */
export function gaussVectorSolver(A, B) {
    const a = copyFloatMatrix(A);
    const b = [...B].map((v) => Number(v));
    const num = a.length;
    if (a[0].length !== num) {
        throw new Error("A square nxn matrix A is required.");
    }
    if (b.length !== num) {
        throw new Error("Item count of vector B has to be equal to matrix A row count.");
    }
    buildUpperTriangle(a, b);
    return backsubstitution(a, b);
}
/**
 * Solves A·x = B for a square matrix A and right-hand side matrix B via
 * Gauss elimination. Reference implementation for error checking.
 */
export function gaussMatrixSolver(A, B) {
    const matrixA = copyFloatMatrix(A);
    const matrixB = copyFloatMatrix(B);
    const num = matrixA.length;
    if (matrixA[0].length !== num) {
        throw new Error("A square nxn matrix A is required.");
    }
    if (matrixB.length !== num) {
        throw new Error("Row count of matrices A and B has to match.");
    }
    buildUpperTriangle(matrixA, matrixB);
    const columns = new Matrix({ matrix: matrixB }).cols();
    const result = new Matrix();
    for (const col of columns) {
        result.appendCol(backsubstitution(matrixA, col));
    }
    return result;
}
/** Build upper triangle for backsubstitution. Modifies A and B in place. */
function buildUpperTriangle(A, B) {
    const num = A.length;
    const bColCount = typeof B[0] === "number" ? 1 : B[0].length;
    for (let i = 0; i < num; i++) {
        // Search for maximum in this column
        let maxElement = Math.abs(A[i][i]);
        let maxRow = i;
        for (let row = i + 1; row < num; row++) {
            const value = Math.abs(A[row][i]);
            if (value > maxElement) {
                maxElement = value;
                maxRow = row;
            }
        }
        // Swap maximum row with current row
        [A[maxRow], A[i]] = [A[i], A[maxRow]];
        [B[maxRow], B[i]] = [B[i], B[maxRow]];
        // PORT: `-A[row][i] / A[i][i]` raises ZeroDivisionError for a singular
        // matrix in Python; JS would yield ±Infinity, so guard the pivot.
        if (A[i][i] === 0)
            throw new ZeroDivisionError();
        // Make all rows below this one 0 in the current column
        for (let row = i + 1; row < num; row++) {
            const c = -A[row][i] / A[i][i];
            for (let col = i; col < num; col++) {
                if (i === col) {
                    A[row][col] = 0;
                }
                else {
                    A[row][col] += c * A[i][col];
                }
            }
            if (bColCount === 1) {
                B[row] += c * B[i];
            }
            else {
                for (let col = 0; col < bColCount; col++) {
                    B[row][col] += c * B[i][col];
                }
            }
        }
    }
}
/** Solve A·x = B for an upper triangular A by backsubstitution. */
function backsubstitution(A, B) {
    const num = A.length;
    const x = new Array(num).fill(0.0);
    for (let i = num - 1; i >= 0; i--) {
        if (A[i][i] === 0)
            throw new ZeroDivisionError();
        x[i] = B[i] / A[i][i];
        for (let row = i - 1; row >= 0; row--) {
            B[row] -= A[row][i] * x[i];
        }
    }
    return x;
}
/**
 * Solves A·x = B via the Gauss-Jordan algorithm. Returns a copy of the modified
 * input matrix A and the result matrix x. Internally used for matrix inverse.
 */
export function gaussJordanSolver(A, B) {
    const matrixA = copyFloatMatrix(A);
    const matrixB = copyFloatMatrix(B);
    const n = matrixA.length;
    const m = matrixB[0].length;
    if (matrixA[0].length !== n) {
        throw new Error("A square nxn matrix A is required.");
    }
    if (matrixB.length !== n) {
        throw new Error("Row count of matrices A and B has to match.");
    }
    let icol = 0;
    let irow = 0;
    const colIndices = new Array(n).fill(0);
    const rowIndices = new Array(n).fill(0);
    const ipiv = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
        let big = 0.0;
        for (let j = 0; j < n; j++) {
            if (ipiv[j] !== 1) {
                for (let k = 0; k < n; k++) {
                    if (ipiv[k] === 0) {
                        if (Math.abs(matrixA[j][k]) >= big) {
                            big = Math.abs(matrixA[j][k]);
                            irow = j;
                            icol = k;
                        }
                    }
                }
            }
        }
        ipiv[icol] += 1;
        if (irow !== icol) {
            [matrixA[irow], matrixA[icol]] = [matrixA[icol], matrixA[irow]];
            [matrixB[irow], matrixB[icol]] = [matrixB[icol], matrixB[irow]];
        }
        rowIndices[i] = irow;
        colIndices[i] = icol;
        // PORT: `1.0 / matrix_a[icol][icol]` raises ZeroDivisionError for a
        // singular matrix in Python; guard the pivot.
        if (matrixA[icol][icol] === 0)
            throw new ZeroDivisionError();
        const pivinv = 1.0 / matrixA[icol][icol];
        matrixA[icol][icol] = 1.0;
        matrixA[icol] = matrixA[icol].map((v) => v * pivinv);
        matrixB[icol] = matrixB[icol].map((v) => v * pivinv);
        for (let row = 0; row < n; row++) {
            if (row === icol)
                continue;
            const dum = matrixA[row][icol];
            matrixA[row][icol] = 0.0;
            for (let col = 0; col < n; col++) {
                matrixA[row][col] -= matrixA[icol][col] * dum;
            }
            for (let col = 0; col < m; col++) {
                matrixB[row][col] -= matrixB[icol][col] * dum;
            }
        }
    }
    for (let i = n - 1; i >= 0; i--) {
        const ir = rowIndices[i];
        const ic = colIndices[i];
        if (ir !== ic) {
            for (const row of matrixA) {
                [row[ir], row[ic]] = [row[ic], row[ir]];
            }
        }
    }
    return [new Matrix({ matrix: matrixA }), new Matrix({ matrix: matrixB })];
}
/** Returns the inverse of matrix A as a Matrix object. */
export function gaussJordanInverse(A) {
    const matrixA = A instanceof Matrix ? A.matrix : A;
    const nrows = matrixA.length;
    const zeroCols = [];
    for (let i = 0; i < nrows; i++)
        zeroCols.push([0.0]);
    return gaussJordanSolver(matrixA, zeroCols)[0];
}
/**
 * Represents an LU decomposition of A. Raises ZeroDivisionError for a singular
 * matrix. `matrix` gives access to the LU data (list of rows), `index` to the
 * swapped row indices.
 */
export class LUDecomposition extends Solver {
    index;
    matrix;
    _det;
    constructor(A) {
        super();
        const lu = copyFloatMatrix(A);
        const n = lu.length;
        let det = 1.0;
        const index = [];
        // find max value for each row, raises ZeroDivisionError for a singular matrix!
        const scaling = lu.map((row) => {
            const maxAbs = Math.max(...row.map((v) => Math.abs(v)));
            if (maxAbs === 0)
                throw new ZeroDivisionError();
            return 1.0 / maxAbs;
        });
        for (let k = 0; k < n; k++) {
            let big = 0.0;
            let imax = k;
            for (let i = k; i < n; i++) {
                const temp = scaling[i] * Math.abs(lu[i][k]);
                if (temp > big) {
                    big = temp;
                    imax = i;
                }
            }
            if (k !== imax) {
                for (let col = 0; col < n; col++) {
                    const temp = lu[imax][col];
                    lu[imax][col] = lu[k][col];
                    lu[k][col] = temp;
                }
                det = -det;
                scaling[imax] = scaling[k];
            }
            index.push(imax);
            for (let i = k + 1; i < n; i++) {
                const temp = lu[i][k] / lu[k][k];
                lu[i][k] = temp;
                for (let j = k + 1; j < n; j++) {
                    lu[i][j] -= temp * lu[k][j];
                }
            }
        }
        this.index = index;
        this.matrix = lu;
        this._det = det;
    }
    toString() {
        return JSON.stringify(this.matrix);
    }
    /** Count of matrix rows (and cols). */
    get nrows() {
        return this.matrix.length;
    }
    /** Solves A·x = B, right-hand side vector B with n elements. */
    solveVector(B) {
        const X = [...B].map((v) => Number(v));
        const lu = this.matrix;
        const index = this.index;
        const n = this.nrows;
        let ii = 0;
        if (X.length !== n) {
            throw new Error("Item count of vector B has to be equal to matrix row count.");
        }
        for (let i = 0; i < n; i++) {
            const ip = index[i];
            let sum = X[ip];
            X[ip] = X[i];
            if (ii !== 0) {
                for (let j = ii - 1; j < i; j++) {
                    sum -= lu[i][j] * X[j];
                }
            }
            else if (sum !== 0.0) {
                ii = i + 1;
            }
            X[i] = sum;
        }
        for (let row = n - 1; row >= 0; row--) {
            let sum = X[row];
            for (let col = row + 1; col < n; col++) {
                sum -= lu[row][col] * X[col];
            }
            X[row] = sum / lu[row][row];
        }
        return X;
    }
    /** Solves A·x = B, right-hand side n×m matrix B. */
    solveMatrix(B) {
        const matrixB = B instanceof Matrix ? B : new Matrix({ matrix: copyFloatMatrix(B) });
        if (matrixB.nrows !== this.nrows) {
            throw new Error("Row count of self and matrix B has to match.");
        }
        return new Matrix({
            matrix: matrixB.cols().map((col) => this.solveVector(col)),
        }).transpose();
    }
    /** Returns the inverse of matrix as a Matrix object. */
    inverse() {
        return this.solveMatrix(Matrix.identity([this.nrows, this.nrows]).matrix);
    }
    /** Returns the determinant of matrix (raises ZeroDivisionError if singular). */
    determinant() {
        let det = this._det;
        const lu = this.matrix;
        for (let i = 0; i < this.nrows; i++) {
            det *= lu[i][i];
        }
        return det;
    }
}
