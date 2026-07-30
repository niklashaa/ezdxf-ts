/**
 * Universal vector input: anything accepted where ezdxf takes a "vertex".
 * Mirrors ezdxf's `UVec` type.
 */
export type UVec = Vec2 | Vec3 | readonly number[];
/**
 * Python raises `ZeroDivisionError` on `x / 0.0`; JavaScript yields `Infinity`
 * instead, so the vector code throws this explicitly to stay faithful.
 */
export declare class ZeroDivisionError extends Error {
    constructor(message?: string);
}
export declare class Vec3 {
    private readonly _x;
    private readonly _y;
    private readonly _z;
    constructor();
    constructor(v: UVec);
    constructor(x: number, y: number);
    constructor(x: number, y: number, z: number);
    /** x-axis value */
    get x(): number;
    /** y-axis value */
    get y(): number;
    /** z-axis value */
    get z(): number;
    /** Vec3 as `(x, y, 0)`, projected on the xy-plane. */
    get xy(): Vec3;
    /** Vec3 as `(x, y, z)` tuple. */
    get xyz(): readonly [number, number, number];
    /** Real 2D vector as `Vec2` object. */
    get vec2(): Vec2;
    /** Returns a copy of vector with replaced x-, y- and/or z-axis. */
    replace(x?: number, y?: number, z?: number): Vec3;
    /** Returns a new vector where all components are rounded to `ndigits`. */
    round(ndigits?: number): Vec3;
    /** Returns a list of `Vec3` objects. */
    static list(items: Iterable<UVec>): Vec3[];
    /** Returns a tuple of `Vec3` objects. */
    static tuple(items: Iterable<UVec>): readonly Vec3[];
    /** Returns an iterable of `Vec3` objects. */
    static generate(items: Iterable<UVec>): IterableIterator<Vec3>;
    /** Returns a `Vec3` from `angle` in radians in the xy-plane, z-axis = 0. */
    static fromAngle(angle: number, length?: number): Vec3;
    /** Returns a `Vec3` from `angle` in degrees in the xy-plane, z-axis = 0. */
    static fromDegAngle(angle: number, length?: number): Vec3;
    /** Converts input into a [x, y, z] tuple. (internal API) */
    static decompose(...args: unknown[]): [number, number, number];
    /** Returns a random vector. */
    static random(length?: number): Vec3;
    /** Return `'(x, y, z)'` as string. */
    toString(): string;
    /** Returns always 3. */
    get length(): number;
    /** Returns a copy of vector as `Vec3` object (self — immutable). */
    copy(): Vec3;
    /** Support for indexing: at(0)=x, at(1)=y, at(2)=z. */
    at(index: number): number;
    /** Returns iterable of x-, y- and z-axis. */
    [Symbol.iterator](): IterableIterator<number>;
    /** Length (magnitude) of vector. */
    get magnitude(): number;
    /** Length of vector in the xy-plane. */
    get magnitudeXy(): number;
    /** Square length of vector. */
    get magnitudeSquare(): number;
    /**
     * `true` if all components are close to zero. Fixed absolute tolerance 1e-12.
     */
    get isNull(): boolean;
    /** Returns `true` if `self` and `other` are parallel to vectors. */
    isParallel(other: Vec3, relTol?: number, absTol?: number): boolean;
    /** Spatial angle between vector and x-axis in radians. */
    get spatialAngle(): number;
    /** Spatial angle between vector and x-axis in degrees. */
    get spatialAngleDeg(): number;
    /** Angle between vector and x-axis in the xy-plane in radians. */
    get angle(): number;
    /** Angle of vector and x-axis in the xy-plane in degrees. */
    get angleDeg(): number;
    /** Returns orthogonal 2D vector, z-axis is unchanged. */
    orthogonal(ccw?: boolean): Vec3;
    /** Returns linear interpolation between `self` and `other`. */
    lerp(other: UVec, factor?: number): Vec3;
    /** Returns projected vector of `other` onto `self`. */
    project(other: UVec): Vec3;
    /** Returns normalized vector, optionally scaled by `length`. */
    normalize(length?: number): Vec3;
    /** Returns negated vector (-`self`). */
    reversed(): Vec3;
    /** Alias for reversed(): unary minus. */
    negate(): Vec3;
    /** Returns `true` if vector is not (0, 0, 0). */
    toBool(): boolean;
    /** Returns `true` if `self` is close to `other` (component-wise isclose). */
    isclose(other: UVec, relTol?: number, absTol?: number): boolean;
    /** Equal operator: exact component equality after decomposing `other`. */
    isEqual(other: UVec): boolean;
    /** Lower than operator (lexicographic on x, y, z). */
    lt(other: UVec): boolean;
    /** Add operator: `self` + `other`. */
    add(other: UVec): Vec3;
    /** RAdd operator: `other` + `self`. */
    radd(other: UVec): Vec3;
    /** Sub operator: `self` - `other`. */
    sub(other: UVec): Vec3;
    /** RSub operator: `other` - `self`. */
    rsub(other: UVec): Vec3;
    /** Scalar Mul operator: `self` * `other`. */
    mul(other: number): Vec3;
    /** Scalar RMul operator: `other` * `self`. */
    rmul(other: number): Vec3;
    /** Scalar Div operator: `self` / `other`. */
    div(other: number): Vec3;
    /** Add all vectors in `items`. */
    static sum(items: Iterable<UVec>): Vec3;
    /** Dot operator: `self` . `other`. */
    dot(other: UVec): number;
    /** Cross operator: `self` x `other`. */
    cross(other: UVec): Vec3;
    /** Returns distance between `self` and `other` vector. */
    distance(other: UVec): number;
    /**
     * Returns angle between `self` and `other` in radians. +angle is
     * counter clockwise orientation.
     */
    angleBetween(other: UVec): number;
    /**
     * Returns counter-clockwise angle in radians about `self` from `base` to
     * `target` when projected onto the plane defined by `self` as the normal.
     */
    angleAbout(base: UVec, target: UVec): number;
    /** Returns vector rotated about `angle` (radians) around the z-axis. */
    rotate(angle: number): Vec3;
    /** Returns vector rotated about `angle` (degrees) around the z-axis. */
    rotateDeg(angle: number): Vec3;
}
export declare const X_AXIS: Vec3;
export declare const Y_AXIS: Vec3;
export declare const Z_AXIS: Vec3;
export declare const NULLVEC: Vec3;
/** Returns distance between points `p1` and `p2`. */
export declare function distance(p1: UVec, p2: UVec): number;
/** Returns linear interpolation between points `p1` and `p2` as `Vec3`. */
export declare function lerp(p1: UVec, p2: UVec, factor?: number): Vec3;
export declare class Vec2 {
    private readonly _x;
    private readonly _y;
    constructor(v?: UVec | number, y?: number);
    /** x-axis value */
    get x(): number;
    /** y-axis value */
    get y(): number;
    /** Returns a 3D vector. */
    get vec3(): Vec3;
    /** Returns a new vector where all components are rounded to `ndigits`. */
    round(ndigits?: number): Vec2;
    static list(items: Iterable<UVec>): Vec2[];
    static tuple(items: Iterable<UVec>): readonly Vec2[];
    static generate(items: Iterable<UVec>): IterableIterator<Vec2>;
    static fromAngle(angle: number, length?: number): Vec2;
    static fromDegAngle(angle: number, length?: number): Vec2;
    toString(): string;
    get length(): number;
    copy(): Vec2;
    at(index: number): number;
    [Symbol.iterator](): IterableIterator<number>;
    /** Returns length of vector. */
    get magnitude(): number;
    get isNull(): boolean;
    /** Angle of vector in radians. */
    get angle(): number;
    /** Angle of vector in degrees. */
    get angleDeg(): number;
    /** Orthogonal vector. */
    orthogonal(ccw?: boolean): Vec2;
    /** Linear interpolation between `self` and `other`. */
    lerp(other: Vec2 | Vec3, factor?: number): Vec2;
    /** Project vector `other` onto `self`. */
    project(other: Vec2 | Vec3): Vec2;
    normalize(length?: number): Vec2;
    reversed(): Vec2;
    negate(): Vec2;
    toBool(): boolean;
    isclose(other: Vec2 | Vec3 | UVec, relTol?: number, absTol?: number): boolean;
    isEqual(other: UVec): boolean;
    lt(other: UVec): boolean;
    add(other: Vec2 | Vec3): Vec2;
    sub(other: Vec2 | Vec3): Vec2;
    rsub(other: Vec2 | Vec3): Vec2;
    mul(other: number): Vec2;
    rmul(other: number): Vec2;
    div(other: number): Vec2;
    dot(other: Vec2 | Vec3): number;
    det(other: Vec2 | Vec3): number;
    distance(other: Vec2 | Vec3): number;
    /**
     * Calculate angle between `self` and `other` in radians. +angle is
     * counter-clockwise orientation.
     */
    angleBetween(other: Vec2 | Vec3): number;
    /** Rotate vector around origin by `angle` in radians. */
    rotate(angle: number): Vec2;
    /** Rotate vector around origin by `angle` in degrees. */
    rotateDeg(angle: number): Vec2;
    /** Add all vectors in `items`. */
    static sum(items: Iterable<Vec2>): Vec2;
}
