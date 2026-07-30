import { Vec3, Vec2, type UVec } from "./vector.js";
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
export declare class Matrix44 {
    private _matrix;
    constructor();
    constructor(values: Iterable<number>);
    constructor(row1: Iterable<number>, row2: Iterable<number>, row3: Iterable<number>, row4: Iterable<number>);
    /**
     * Returns the representation string of the matrix in row-major order:
     * `Matrix44((col0, col1, col2, col3), (...), (...), (...))`
     */
    toString(): string;
    /**
     * Returns a 2D transformation as a row-major matrix in a linear array
     * (tuple of 9 values).
     */
    get2dTransformation(): readonly number[];
    /**
     * Returns the Matrix44 for an affine 2D (3x3) transformation matrix defined
     * by 6 float values: m11, m12, m21, m22, m31, m32.
     */
    static from2dTransformation(components: readonly number[]): Matrix44;
    /**
     * Get row as tuple of four float values.
     *
     * @param row row index [0 .. 3]
     */
    getRow(row: number): readonly number[];
    /**
     * Sets the values in a row.
     *
     * @param row row index [0 .. 3]
     * @param values iterable of four row values
     */
    setRow(row: number, values: readonly number[]): void;
    /**
     * Returns a column as a tuple of four floats.
     *
     * @param col column index [0 .. 3]
     */
    getCol(col: number): readonly number[];
    /**
     * Sets the values in a column.
     *
     * @param col column index [0 .. 3]
     * @param values iterable of four column values
     */
    setCol(col: number, values: readonly number[]): void;
    /** Returns a copy of same type. */
    copy(): Matrix44;
    get origin(): Vec3;
    set origin(v: UVec);
    get ux(): Vec3;
    get uy(): Vec3;
    get uz(): Vec3;
    /**
     * Returns `true` if target coordinate system is a right handed orthogonal
     * coordinate system.
     */
    get isCartesian(): boolean;
    /**
     * Returns `true` if target coordinate system has orthogonal axis.
     *
     * Does not check for left- or right handed orientation, any orientation of
     * the axis valid.
     */
    get isOrthogonal(): boolean;
    /**
     * Returns a scaling transformation matrix. If `sy` is undefined, `sy` = `sx`,
     * and if `sz` is undefined `sz` = `sx`.
     */
    static scale(sx: number, sy?: number, sz?: number): Matrix44;
    /** Returns a translation matrix for translation vector (dx, dy, dz). */
    static translate(dx: number, dy: number, dz: number): Matrix44;
    /**
     * Returns a rotation matrix about the x-axis.
     *
     * @param angle rotation angle in radians
     */
    static xRotate(angle: number): Matrix44;
    /**
     * Returns a rotation matrix about the y-axis.
     *
     * @param angle rotation angle in radians
     */
    static yRotate(angle: number): Matrix44;
    /**
     * Returns a rotation matrix about the z-axis.
     *
     * @param angle rotation angle in radians
     */
    static zRotate(angle: number): Matrix44;
    /**
     * Returns a rotation matrix about an arbitrary `axis`.
     *
     * @param axis rotation axis as (x, y, z) tuple or Vec3 object
     * @param angle rotation angle in radians
     */
    static axisRotate(axis: UVec, angle: number): Matrix44;
    /**
     * Returns a rotation matrix for rotation about each axis.
     *
     * @param angleX rotation angle about x-axis in radians
     * @param angleY rotation angle about y-axis in radians
     * @param angleZ rotation angle about z-axis in radians
     */
    static xyzRotate(angleX: number, angleY: number, angleZ: number): Matrix44;
    /**
     * Returns a translation matrix for shear mapping (visually similar to
     * slanting) in the xy-plane.
     *
     * @param angleX slanting angle in x direction in radians
     * @param angleY slanting angle in y direction in radians
     */
    static shearXy(angleX?: number, angleY?: number): Matrix44;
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
    static perspectiveProjection(left: number, right: number, top: number, bottom: number, near: number, far: number): Matrix44;
    /**
     * Returns a matrix for a 2D projection.
     *
     * @param fov The field of view (in radians)
     * @param aspect The aspect ratio of the screen (width / height)
     * @param near Coordinate of the near clipping plane
     * @param far Coordinate of the far clipping plane
     */
    static perspectiveProjectionFov(fov: number, aspect: number, near: number, far: number): Matrix44;
    /** Compose a transformation matrix from one or more `matrices`. */
    static chain(...matrices: Matrix44[]): Matrix44;
    /**
     * Returns a matrix for coordinate transformation from WCS to UCS. For
     * transformation from UCS to WCS, transpose the returned matrix.
     *
     * @param ux x-axis for UCS as unit vector
     * @param uy y-axis for UCS as unit vector
     * @param uz z-axis for UCS as unit vector
     * @param origin UCS origin as location vector
     */
    static ucs(ux?: Vec3, uy?: Vec3, uz?: Vec3, origin?: Vec3): Matrix44;
    /** Set (row, column) element. */
    setItem(row: number, col: number, value: number): void;
    /** Get (row, column) element. */
    at(row: number, col: number): number;
    /** Iterates over all matrix values. */
    [Symbol.iterator](): IterableIterator<number>;
    /**
     * Returns a new matrix as result of the matrix multiplication with another
     * matrix.
     */
    mul(other: Matrix44): Matrix44;
    /**
     * Returns a new matrix as result of the matrix multiplication with another
     * matrix. (alias of {@link mul}, mirrors Python's `__matmul__`)
     */
    matmul(other: Matrix44): Matrix44;
    /** Inplace multiplication with another matrix. */
    imul(other: Matrix44): this;
    private static _matmul;
    /** Iterate over rows as 4-tuples. */
    rows(): IterableIterator<readonly number[]>;
    /** Iterate over columns as 4-tuples. */
    columns(): IterableIterator<readonly number[]>;
    /** Returns a transformed vertex. */
    transform(vector: UVec): Vec3;
    /** Returns a transformed direction vector without translation. */
    transformDirection(vector: UVec, normalize?: boolean): Vec3;
    /** Alias of {@link transformDirection}. */
    ocsToWcs(vector: UVec, normalize?: boolean): Vec3;
    /** Returns an iterable of transformed vertices. */
    transformVertices(vectors: Iterable<UVec>): IterableIterator<Vec3>;
    /**
     * Fast transformation of 2D points. For 3D input points the z-axis will be
     * ignored. This only works reliable if only 2D transformations have been
     * applied to the 4x4 matrix!
     */
    fast2dTransform(points: Iterable<UVec>): IterableIterator<Vec2>;
    /**
     * Transforms an array of points inplace, the argument `ndim` defines the
     * dimensions to transform, this allows 2D/3D transformation on arrays with
     * more columns e.g. a polyline array which stores points as
     * (x, y, start_width, end_width, bulge) values.
     *
     * PORT: upstream operates on a numpy ndarray; here it mutates an array of
     * point rows (`number[][]`) in place, only touching the first `ndim` columns.
     */
    transformArrayInplace(array: number[][], ndim: number): void;
    /**
     * Returns an iterable of transformed direction vectors without translation.
     */
    transformDirections(vectors: Iterable<UVec>, normalize?: boolean): IterableIterator<Vec3>;
    /**
     * Returns an UCS vector from WCS vertex.
     *
     * Works only if matrix is used as cartesian UCS without scaling.
     * (internal API)
     */
    ucsVertexFromWcs(wcs: Vec3): Vec3;
    /**
     * Returns UCS direction vector from WCS direction.
     *
     * Works only if matrix is used as cartesian UCS without scaling.
     * (internal API)
     */
    ucsDirectionFromWcs(wcs: Vec3): Vec3;
    /** Alias of {@link ucsDirectionFromWcs}. */
    ocsFromWcs(wcs: Vec3): Vec3;
    /** Swaps the rows for columns inplace. */
    transpose(): void;
    /** Returns determinant. */
    determinant(): number;
    /**
     * Calculates the inverse of the matrix.
     *
     * @throws ZeroDivisionError if matrix has no inverse.
     */
    inverse(): void;
}
