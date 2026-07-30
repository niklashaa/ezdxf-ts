// original code from package: gameobjects
// Home-page: http://code.google.com/p/gameobjects/
// Author: Will McGugan
// Copyright (c) 2011-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_matrix44.py (Matrix44).
// Ported per CONVENTIONS.md — behavior matched exactly, including quirks.
import { Vec3, Vec2, X_AXIS, Y_AXIS, Z_AXIS, NULLVEC, ZeroDivisionError, } from "./vector.js";
// PORT: upstream stores the 16 components in a numpy array('d') / np.float64
// array in row-major order. We use a Float64Array(16) — same storage layout.
const IDENTITY = [
    1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0,
];
/** Determinant of a 3x3 matrix given row-major. */
function det3(a, b, c, d, e, f, g, h, i) {
    return a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
}
/**
 * Minor of the 4x4 matrix `m` (row-major) obtained by deleting `row` and `col`.
 * (internal helper for determinant / inverse)
 */
function minor3(m, row, col) {
    const rows = [0, 1, 2, 3].filter((r) => r !== row);
    const cols = [0, 1, 2, 3].filter((c) => c !== col);
    const g = (i, j) => m[rows[i] * 4 + cols[j]];
    return det3(g(0, 0), g(0, 1), g(0, 2), g(1, 0), g(1, 1), g(1, 2), g(2, 0), g(2, 1), g(2, 2));
}
/**
 * An optimized 4x4 transformation matrix.
 *
 * The utility functions for constructing transformations and transforming
 * vectors and points assume that vectors are stored as row vectors, meaning
 * when multiplied, transformations are applied left to right (e.g. vAB
 * transforms v by A then by B).
 *
 * Matrix44 initialization:
 *
 *   - `new Matrix44()` returns the identity matrix.
 *   - `new Matrix44(values)` values is an iterable with the 16 components.
 *   - `new Matrix44(row1, row2, row3, row4)` four rows, each with four values.
 */
export class Matrix44 {
    _matrix;
    constructor(...args) {
        const nargs = args.length;
        let values;
        if (nargs === 0) {
            values = IDENTITY.slice();
        }
        else if (nargs === 1) {
            values = Array.from(args[0], (v) => Number(v));
        }
        else if (nargs === 4) {
            values = [];
            for (const row of args) {
                for (const v of row) {
                    values.push(Number(v));
                }
            }
        }
        else {
            throw new Error("Invalid count of arguments (4 row vectors or one list with 16 values).");
        }
        if (values.length !== 16) {
            throw new Error("Invalid matrix count");
        }
        this._matrix = Float64Array.from(values);
    }
    /**
     * Returns the representation string of the matrix in row-major order:
     * `Matrix44((col0, col1, col2, col3), (...), (...), (...))`
     */
    toString() {
        const formatRow = (row) => `(${row.map((value) => String(value)).join(", ")})`;
        return `Matrix44(${[...this.rows()].map(formatRow).join(", ")})`;
    }
    /**
     * Returns a 2D transformation as a row-major matrix in a linear array
     * (tuple of 9 values).
     */
    get2dTransformation() {
        const m = this._matrix;
        return [m[0], m[1], 0.0, m[4], m[5], 0.0, m[12], m[13], 1.0];
    }
    /**
     * Returns the Matrix44 for an affine 2D (3x3) transformation matrix defined
     * by 6 float values: m11, m12, m21, m22, m31, m32.
     */
    static from2dTransformation(components) {
        if (components.length !== 6) {
            throw new Error("First 2 columns of a 3x3 matrix required: m11, m12, m21, m22, m31, m32");
        }
        const m44 = new Matrix44();
        const m = m44._matrix;
        m[0] = components[0];
        m[1] = components[1];
        m[4] = components[2];
        m[5] = components[3];
        m[12] = components[4];
        m[13] = components[5];
        return m44;
    }
    /**
     * Get row as tuple of four float values.
     *
     * @param row row index [0 .. 3]
     */
    getRow(row) {
        if (row >= 0 && row < 4) {
            const index = row * 4;
            return Array.from(this._matrix.subarray(index, index + 4));
        }
        throw new RangeError(`invalid row index: ${row}`);
    }
    /**
     * Sets the values in a row.
     *
     * @param row row index [0 .. 3]
     * @param values iterable of four row values
     */
    setRow(row, values) {
        if (row >= 0 && row < 4) {
            const index = row * 4;
            for (let i = 0; i < values.length; i++) {
                this._matrix[index + i] = Number(values[i]);
            }
        }
        else {
            throw new RangeError(`invalid row index: ${row}`);
        }
    }
    /**
     * Returns a column as a tuple of four floats.
     *
     * @param col column index [0 .. 3]
     */
    getCol(col) {
        if (col >= 0 && col < 4) {
            const m = this._matrix;
            return [m[col], m[col + 4], m[col + 8], m[col + 12]];
        }
        throw new RangeError(`invalid row index: ${col}`);
    }
    /**
     * Sets the values in a column.
     *
     * @param col column index [0 .. 3]
     * @param values iterable of four column values
     */
    setCol(col, values) {
        if (col >= 0 && col < 4) {
            const m = this._matrix;
            const [a, b, c, d] = values;
            m[col] = Number(a);
            m[col + 4] = Number(b);
            m[col + 8] = Number(c);
            m[col + 12] = Number(d);
        }
        else {
            throw new RangeError(`invalid row index: ${col}`);
        }
    }
    /** Returns a copy of same type. */
    copy() {
        return new Matrix44(this._matrix);
    }
    get origin() {
        const m = this._matrix;
        return new Vec3(m[12], m[13], m[14]);
    }
    set origin(v) {
        const m = this._matrix;
        const o = new Vec3(v);
        m[12] = o.x;
        m[13] = o.y;
        m[14] = o.z;
    }
    get ux() {
        const m = this._matrix;
        return new Vec3([m[0], m[1], m[2]]);
    }
    get uy() {
        const m = this._matrix;
        return new Vec3([m[4], m[5], m[6]]);
    }
    get uz() {
        const m = this._matrix;
        return new Vec3([m[8], m[9], m[10]]);
    }
    /**
     * Returns `true` if target coordinate system is a right handed orthogonal
     * coordinate system.
     */
    get isCartesian() {
        return this.uy.cross(this.uz).normalize().isclose(this.ux.normalize());
    }
    /**
     * Returns `true` if target coordinate system has orthogonal axis.
     *
     * Does not check for left- or right handed orientation, any orientation of
     * the axis valid.
     */
    get isOrthogonal() {
        const ux = this.ux.normalize();
        const uy = this.uy.normalize();
        const uz = this.uz.normalize();
        return (Math.abs(ux.dot(uy)) <= 1e-9 &&
            Math.abs(ux.dot(uz)) <= 1e-9 &&
            Math.abs(uy.dot(uz)) <= 1e-9);
    }
    /**
     * Returns a scaling transformation matrix. If `sy` is undefined, `sy` = `sx`,
     * and if `sz` is undefined `sz` = `sx`.
     */
    static scale(sx, sy, sz) {
        if (sy === undefined) {
            sy = sx;
        }
        if (sz === undefined) {
            sz = sx;
        }
        // prettier-ignore
        return new Matrix44([
            sx, 0., 0., 0.,
            0., sy, 0., 0.,
            0., 0., sz, 0.,
            0., 0., 0., 1.,
        ]);
    }
    /** Returns a translation matrix for translation vector (dx, dy, dz). */
    static translate(dx, dy, dz) {
        // prettier-ignore
        return new Matrix44([
            1., 0., 0., 0.,
            0., 1., 0., 0.,
            0., 0., 1., 0.,
            dx, dy, dz, 1.,
        ]);
    }
    /**
     * Returns a rotation matrix about the x-axis.
     *
     * @param angle rotation angle in radians
     */
    static xRotate(angle) {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        // prettier-ignore
        return new Matrix44([
            1., 0., 0., 0.,
            0., cosA, sinA, 0.,
            0., -sinA, cosA, 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a rotation matrix about the y-axis.
     *
     * @param angle rotation angle in radians
     */
    static yRotate(angle) {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        // prettier-ignore
        return new Matrix44([
            cosA, 0., -sinA, 0.,
            0., 1., 0., 0.,
            sinA, 0., cosA, 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a rotation matrix about the z-axis.
     *
     * @param angle rotation angle in radians
     */
    static zRotate(angle) {
        const cosA = Math.cos(angle);
        const sinA = Math.sin(angle);
        // prettier-ignore
        return new Matrix44([
            cosA, sinA, 0., 0.,
            -sinA, cosA, 0., 0.,
            0., 0., 1., 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a rotation matrix about an arbitrary `axis`.
     *
     * @param axis rotation axis as (x, y, z) tuple or Vec3 object
     * @param angle rotation angle in radians
     */
    static axisRotate(axis, angle) {
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const omc = 1.0 - c;
        const n = new Vec3(axis).normalize();
        const x = n.x;
        const y = n.y;
        const z = n.z;
        // prettier-ignore
        return new Matrix44([
            x * x * omc + c, y * x * omc + z * s, x * z * omc - y * s, 0.,
            x * y * omc - z * s, y * y * omc + c, y * z * omc + x * s, 0.,
            x * z * omc + y * s, y * z * omc - x * s, z * z * omc + c, 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a rotation matrix for rotation about each axis.
     *
     * @param angleX rotation angle about x-axis in radians
     * @param angleY rotation angle about y-axis in radians
     * @param angleZ rotation angle about z-axis in radians
     */
    static xyzRotate(angleX, angleY, angleZ) {
        const cx = Math.cos(angleX);
        const sx = Math.sin(angleX);
        const cy = Math.cos(angleY);
        const sy = Math.sin(angleY);
        const cz = Math.cos(angleZ);
        const sz = Math.sin(angleZ);
        const sxsy = sx * sy;
        const cxsy = cx * sy;
        // prettier-ignore
        return new Matrix44([
            cy * cz, sxsy * cz + cx * sz, -cxsy * cz + sx * sz, 0.,
            -cy * sz, -sxsy * sz + cx * cz, cxsy * sz + sx * cz, 0.,
            sy, -sx * cy, cx * cy, 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a translation matrix for shear mapping (visually similar to
     * slanting) in the xy-plane.
     *
     * @param angleX slanting angle in x direction in radians
     * @param angleY slanting angle in y direction in radians
     */
    static shearXy(angleX = 0, angleY = 0) {
        const tx = Math.tan(angleX);
        const ty = Math.tan(angleY);
        // prettier-ignore
        return new Matrix44([
            1., ty, 0., 0.,
            tx, 1., 0., 0.,
            0., 0., 1., 0.,
            0., 0., 0., 1.,
        ]);
    }
    /**
     * Returns a matrix for a 2D projection.
     *
     * @param left Coordinate of left of screen
     * @param right Coordinate of right of screen
     * @param top Coordinate of the top of the screen
     * @param bottom Coordinate of the bottom of the screen
     * @param near Coordinate of the near clipping plane
     * @param far Coordinate of the far clipping plane
     */
    static perspectiveProjection(left, right, top, bottom, near, far) {
        // prettier-ignore
        return new Matrix44([
            (2. * near) / (right - left), 0., 0., 0.,
            0., (2. * near) / (top - bottom), 0., 0.,
            (right + left) / (right - left), (top + bottom) / (top - bottom),
            -((far + near) / (far - near)), -1.,
            0., 0., -((2. * far * near) / (far - near)), 0.,
        ]);
    }
    /**
     * Returns a matrix for a 2D projection.
     *
     * @param fov The field of view (in radians)
     * @param aspect The aspect ratio of the screen (width / height)
     * @param near Coordinate of the near clipping plane
     * @param far Coordinate of the far clipping plane
     */
    static perspectiveProjectionFov(fov, aspect, near, far) {
        const vrange = near * Math.tan(fov / 2.0);
        const left = -vrange * aspect;
        const right = vrange * aspect;
        const bottom = -vrange;
        const top = vrange;
        // PORT: replicates upstream's argument order bug — it passes
        // (left, right, bottom, top, ...) to perspectiveProjection whose signature
        // is (left, right, top, bottom, ...), swapping top/bottom.
        return Matrix44.perspectiveProjection(left, right, bottom, top, near, far);
    }
    /** Compose a transformation matrix from one or more `matrices`. */
    static chain(...matrices) {
        const transformation = new Matrix44();
        for (const matrix of matrices) {
            transformation.imul(matrix);
        }
        return transformation;
    }
    /**
     * Returns a matrix for coordinate transformation from WCS to UCS. For
     * transformation from UCS to WCS, transpose the returned matrix.
     *
     * @param ux x-axis for UCS as unit vector
     * @param uy y-axis for UCS as unit vector
     * @param uz z-axis for UCS as unit vector
     * @param origin UCS origin as location vector
     */
    static ucs(ux = X_AXIS, uy = Y_AXIS, uz = Z_AXIS, origin = NULLVEC) {
        // prettier-ignore
        return new Matrix44([
            ux.x, ux.y, ux.z, 0,
            uy.x, uy.y, uy.z, 0,
            uz.x, uz.y, uz.z, 0,
            origin.x, origin.y, origin.z, 1,
        ]);
    }
    /** Set (row, column) element. */
    setItem(row, col, value) {
        if (row >= 0 && row < 4 && col >= 0 && col < 4) {
            this._matrix[row * 4 + col] = Number(value);
        }
        else {
            throw new RangeError(`index out of range: (${row}, ${col})`);
        }
    }
    /** Get (row, column) element. */
    at(row, col) {
        if (row >= 0 && row < 4 && col >= 0 && col < 4) {
            return this._matrix[row * 4 + col];
        }
        throw new RangeError(`index out of range: (${row}, ${col})`);
    }
    /** Iterates over all matrix values. */
    *[Symbol.iterator]() {
        yield* this._matrix;
    }
    /**
     * Returns a new matrix as result of the matrix multiplication with another
     * matrix.
     */
    mul(other) {
        return new Matrix44(Matrix44._matmul(this._matrix, other._matrix));
    }
    /**
     * Returns a new matrix as result of the matrix multiplication with another
     * matrix. (alias of {@link mul}, mirrors Python's `__matmul__`)
     */
    matmul(other) {
        return new Matrix44(Matrix44._matmul(this._matrix, other._matrix));
    }
    /** Inplace multiplication with another matrix. */
    imul(other) {
        this._matrix = Matrix44._matmul(this._matrix, other._matrix);
        return this;
    }
    static _matmul(a, b) {
        const result = new Float64Array(16);
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                let s = 0;
                for (let k = 0; k < 4; k++) {
                    s += a[i * 4 + k] * b[k * 4 + j];
                }
                result[i * 4 + j] = s;
            }
        }
        return result;
    }
    /** Iterate over rows as 4-tuples. */
    *rows() {
        for (const index of [0, 1, 2, 3]) {
            yield this.getRow(index);
        }
    }
    /** Iterate over columns as 4-tuples. */
    *columns() {
        for (const index of [0, 1, 2, 3]) {
            yield this.getCol(index);
        }
    }
    /** Returns a transformed vertex. */
    transform(vector) {
        const m = this._matrix;
        const v = new Vec3(vector);
        const x = v.x;
        const y = v.y;
        const z = v.z;
        return new Vec3(x * m[0] + y * m[4] + z * m[8] + m[12], x * m[1] + y * m[5] + z * m[9] + m[13], x * m[2] + y * m[6] + z * m[10] + m[14]);
    }
    /** Returns a transformed direction vector without translation. */
    transformDirection(vector, normalize = false) {
        const m = this._matrix;
        const src = new Vec3(vector);
        const x = src.x;
        const y = src.y;
        const z = src.z;
        const v = new Vec3(x * m[0] + y * m[4] + z * m[8], x * m[1] + y * m[5] + z * m[9], x * m[2] + y * m[6] + z * m[10]);
        return normalize ? v.normalize() : v;
    }
    /** Alias of {@link transformDirection}. */
    ocsToWcs(vector, normalize = false) {
        return this.transformDirection(vector, normalize);
    }
    /** Returns an iterable of transformed vertices. */
    *transformVertices(vectors) {
        const m = this._matrix;
        const m0 = m[0];
        const m1 = m[1];
        const m2 = m[2];
        const m4 = m[4];
        const m5 = m[5];
        const m6 = m[6];
        const m8 = m[8];
        const m9 = m[9];
        const m10 = m[10];
        const m12 = m[12];
        const m13 = m[13];
        const m14 = m[14];
        for (const vector of vectors) {
            const v = new Vec3(vector);
            const x = v.x;
            const y = v.y;
            const z = v.z;
            yield new Vec3(x * m0 + y * m4 + z * m8 + m12, x * m1 + y * m5 + z * m9 + m13, x * m2 + y * m6 + z * m10 + m14);
        }
    }
    /**
     * Fast transformation of 2D points. For 3D input points the z-axis will be
     * ignored. This only works reliable if only 2D transformations have been
     * applied to the 4x4 matrix!
     */
    *fast2dTransform(points) {
        const m = this._matrix;
        const m0 = m[0];
        const m1 = m[1];
        const m4 = m[4];
        const m5 = m[5];
        const m12 = m[12];
        const m13 = m[13];
        for (const pnt of points) {
            const v = new Vec2(pnt);
            const x = v.x;
            const y = v.y;
            yield new Vec2(x * m0 + y * m4 + m12, x * m1 + y * m5 + m13);
        }
    }
    /**
     * Transforms an array of points inplace, the argument `ndim` defines the
     * dimensions to transform, this allows 2D/3D transformation on arrays with
     * more columns e.g. a polyline array which stores points as
     * (x, y, start_width, end_width, bulge) values.
     *
     * PORT: upstream operates on a numpy ndarray; here it mutates an array of
     * point rows (`number[][]`) in place, only touching the first `ndim` columns.
     */
    transformArrayInplace(array, ndim) {
        if (ndim === 2) {
            const t = this.get2dTransformation();
            for (const row of array) {
                const x = row[0];
                const y = row[1];
                row[0] = x * t[0] + y * t[3] + t[6];
                row[1] = x * t[1] + y * t[4] + t[7];
            }
        }
        else if (ndim === 3) {
            const m = this._matrix;
            for (const row of array) {
                const x = row[0];
                const y = row[1];
                const z = row[2];
                row[0] = x * m[0] + y * m[4] + z * m[8] + m[12];
                row[1] = x * m[1] + y * m[5] + z * m[9] + m[13];
                row[2] = x * m[2] + y * m[6] + z * m[10] + m[14];
            }
        }
        else {
            throw new Error("ndim has to be 2 or 3");
        }
    }
    /**
     * Returns an iterable of transformed direction vectors without translation.
     */
    *transformDirections(vectors, normalize = false) {
        const m = this._matrix;
        const m0 = m[0];
        const m1 = m[1];
        const m2 = m[2];
        const m4 = m[4];
        const m5 = m[5];
        const m6 = m[6];
        const m8 = m[8];
        const m9 = m[9];
        const m10 = m[10];
        for (const vector of vectors) {
            const src = new Vec3(vector);
            const x = src.x;
            const y = src.y;
            const z = src.z;
            const v = new Vec3(x * m0 + y * m4 + z * m8, x * m1 + y * m5 + z * m9, x * m2 + y * m6 + z * m10);
            yield normalize ? v.normalize() : v;
        }
    }
    /**
     * Returns an UCS vector from WCS vertex.
     *
     * Works only if matrix is used as cartesian UCS without scaling.
     * (internal API)
     */
    ucsVertexFromWcs(wcs) {
        return this.ucsDirectionFromWcs(wcs.sub(this.origin));
    }
    /**
     * Returns UCS direction vector from WCS direction.
     *
     * Works only if matrix is used as cartesian UCS without scaling.
     * (internal API)
     */
    ucsDirectionFromWcs(wcs) {
        const m = this._matrix;
        const x = wcs.x;
        const y = wcs.y;
        const z = wcs.z;
        return new Vec3(x * m[0] + y * m[1] + z * m[2], x * m[4] + y * m[5] + z * m[6], x * m[8] + y * m[9] + z * m[10]);
    }
    /** Alias of {@link ucsDirectionFromWcs}. */
    ocsFromWcs(wcs) {
        return this.ucsDirectionFromWcs(wcs);
    }
    /** Swaps the rows for columns inplace. */
    transpose() {
        const m = this._matrix;
        const t = new Float64Array(16);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                t[c * 4 + r] = m[r * 4 + c];
            }
        }
        this._matrix = t;
    }
    /** Returns determinant. */
    determinant() {
        const m = this._matrix;
        let det = 0;
        for (let c = 0; c < 4; c++) {
            const sign = c % 2 === 0 ? 1 : -1;
            det += sign * m[c] * minor3(m, 0, c);
        }
        return det;
    }
    /**
     * Calculates the inverse of the matrix.
     *
     * @throws ZeroDivisionError if matrix has no inverse.
     */
    inverse() {
        const m = this._matrix;
        const det = this.determinant();
        if (det === 0) {
            throw new ZeroDivisionError();
        }
        const inv = new Float64Array(16);
        for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
                const sign = (r + c) % 2 === 0 ? 1 : -1;
                const cof = sign * minor3(m, r, c);
                // adjugate = transpose of cofactor matrix
                inv[c * 4 + r] = cof / det;
            }
        }
        this._matrix = inv;
    }
}
