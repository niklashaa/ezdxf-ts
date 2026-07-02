// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_vector.py (Vec3, Vec2 and module helpers).
// Ported per CONVENTIONS.md — behavior matched exactly, including quirks.
import { pyRound, pyMod } from "../python.js";

const ABS_TOL = 1e-12;
const TAU = Math.PI * 2;

/**
 * Universal vector input: anything accepted where ezdxf takes a "vertex".
 * Mirrors ezdxf's `UVec` type.
 */
export type UVec = Vec2 | Vec3 | readonly number[];

/**
 * Python raises `ZeroDivisionError` on `x / 0.0`; JavaScript yields `Infinity`
 * instead, so the vector code throws this explicitly to stay faithful.
 */
export class ZeroDivisionError extends Error {
  constructor(message = "float division by zero") {
    super(message);
    this.name = "ZeroDivisionError";
  }
}

// PORT: CPython computes deg * (pi/180) — the factor is a compile-time
// constant, so multiply by it rather than (deg*pi)/180, which differs by
// ~1 ULP and can flip boundary comparisons downstream (see tests/math/643).
function radians(deg: number): number {
  return deg * (Math.PI / 180);
}

function degrees(rad: number): number {
  return rad * (180 / Math.PI);
}

/**
 * Converts an iterable (Vec2, Vec3, array, ...) to a plain number array.
 * Non-iterables (e.g. a bare number) raise TypeError — matching Python's
 * `len(x)` / unpacking failure on such inputs.
 */
function toNumberSeq(data: unknown): number[] {
  if (
    data != null &&
    typeof (data as { [Symbol.iterator]?: unknown })[Symbol.iterator] ===
      "function"
  ) {
    return Array.from(data as Iterable<number>, (v) => Number(v));
  }
  throw new TypeError("invalid argument");
}

export class Vec3 {
  private readonly _x: number;
  private readonly _y: number;
  private readonly _z: number;

  constructor();
  constructor(v: UVec);
  constructor(x: number, y: number);
  constructor(x: number, y: number, z: number);
  constructor(...args: unknown[]) {
    const [x, y, z] = Vec3.decompose(...args);
    this._x = x;
    this._y = y;
    this._z = z;
  }

  /** x-axis value */
  get x(): number {
    return this._x;
  }

  /** y-axis value */
  get y(): number {
    return this._y;
  }

  /** z-axis value */
  get z(): number {
    return this._z;
  }

  /** Vec3 as `(x, y, 0)`, projected on the xy-plane. */
  get xy(): Vec3 {
    return new Vec3(this._x, this._y);
  }

  /** Vec3 as `(x, y, z)` tuple. */
  get xyz(): readonly [number, number, number] {
    return [this._x, this._y, this._z];
  }

  /** Real 2D vector as `Vec2` object. */
  get vec2(): Vec2 {
    return new Vec2([this._x, this._y]);
  }

  /** Returns a copy of vector with replaced x-, y- and/or z-axis. */
  replace(x?: number, y?: number, z?: number): Vec3 {
    return new Vec3(
      x === undefined ? this._x : x,
      y === undefined ? this._y : y,
      z === undefined ? this._z : z,
    );
  }

  /** Returns a new vector where all components are rounded to `ndigits`. */
  round(ndigits?: number): Vec3 {
    return new Vec3(
      pyRound(this._x, ndigits ?? 0),
      pyRound(this._y, ndigits ?? 0),
      pyRound(this._z, ndigits ?? 0),
    );
  }

  /** Returns a list of `Vec3` objects. */
  static list(items: Iterable<UVec>): Vec3[] {
    return [...Vec3.generate(items)];
  }

  /** Returns a tuple of `Vec3` objects. */
  static tuple(items: Iterable<UVec>): readonly Vec3[] {
    return [...Vec3.generate(items)];
  }

  /** Returns an iterable of `Vec3` objects. */
  static *generate(items: Iterable<UVec>): IterableIterator<Vec3> {
    for (const item of items) {
      yield new Vec3(item);
    }
  }

  /** Returns a `Vec3` from `angle` in radians in the xy-plane, z-axis = 0. */
  static fromAngle(angle: number, length = 1.0): Vec3 {
    return new Vec3(Math.cos(angle) * length, Math.sin(angle) * length, 0.0);
  }

  /** Returns a `Vec3` from `angle` in degrees in the xy-plane, z-axis = 0. */
  static fromDegAngle(angle: number, length = 1.0): Vec3 {
    return Vec3.fromAngle(radians(angle), length);
  }

  /** Converts input into a [x, y, z] tuple. (internal API) */
  static decompose(...args: unknown[]): [number, number, number] {
    const length = args.length;
    if (length === 0) {
      return [0.0, 0.0, 0.0];
    } else if (length === 1) {
      const data = args[0];
      if (data instanceof Vec3) {
        return [data._x, data._y, data._z];
      } else {
        const seq = toNumberSeq(data);
        if (seq.length === 2) {
          return [seq[0]!, seq[1]!, 0.0];
        } else if (seq.length === 3) {
          return [seq[0]!, seq[1]!, seq[2]!];
        } else {
          throw new TypeError("invalid argument count");
        }
      }
    } else if (length === 2) {
      return [Number(args[0]), Number(args[1]), 0.0];
    } else if (length === 3) {
      return [Number(args[0]), Number(args[1]), Number(args[2])];
    }
    throw new TypeError("invalid argument count");
  }

  /** Returns a random vector. */
  static random(length = 1): Vec3 {
    // PORT: Python uses random.uniform(-1, 1); replicated with Math.random().
    const uniform = () => -1 + Math.random() * 2;
    return new Vec3(uniform(), uniform(), uniform()).normalize(length);
  }

  /** Return `'(x, y, z)'` as string. */
  toString(): string {
    return `(${this._x}, ${this._y}, ${this._z})`;
  }

  /** Returns always 3. */
  get length(): number {
    return 3;
  }

  /** Returns a copy of vector as `Vec3` object (self — immutable). */
  copy(): Vec3 {
    return this; // immutable!
  }

  /** Support for indexing: at(0)=x, at(1)=y, at(2)=z. */
  at(index: number): number {
    if (index === 0) {
      return this._x;
    } else if (index === 1) {
      return this._y;
    } else if (index === 2) {
      return this._z;
    } else {
      throw new RangeError(`invalid index ${index}`);
    }
  }

  /** Returns iterable of x-, y- and z-axis. */
  *[Symbol.iterator](): IterableIterator<number> {
    yield this._x;
    yield this._y;
    yield this._z;
  }

  /** Length (magnitude) of vector. */
  get magnitude(): number {
    return this.magnitudeSquare ** 0.5;
  }

  /** Length of vector in the xy-plane. */
  get magnitudeXy(): number {
    return Math.hypot(this._x, this._y);
  }

  /** Square length of vector. */
  get magnitudeSquare(): number {
    const { _x: x, _y: y, _z: z } = this;
    return x * x + y * y + z * z;
  }

  /**
   * `true` if all components are close to zero. Fixed absolute tolerance 1e-12.
   */
  get isNull(): boolean {
    return (
      Math.abs(this._x) <= ABS_TOL &&
      Math.abs(this._y) <= ABS_TOL &&
      Math.abs(this._z) <= ABS_TOL
    );
  }

  /** Returns `true` if `self` and `other` are parallel to vectors. */
  isParallel(other: Vec3, relTol = 1e-9, absTol = 1e-12): boolean {
    const v1 = this.normalize();
    const v2 = other.normalize();
    return (
      v1.isclose(v2, relTol, absTol) || v1.isclose(v2.negate(), relTol, absTol)
    );
  }

  /** Spatial angle between vector and x-axis in radians. */
  get spatialAngle(): number {
    return Math.acos(X_AXIS.dot(this.normalize()));
  }

  /** Spatial angle between vector and x-axis in degrees. */
  get spatialAngleDeg(): number {
    return degrees(this.spatialAngle);
  }

  /** Angle between vector and x-axis in the xy-plane in radians. */
  get angle(): number {
    return Math.atan2(this._y, this._x);
  }

  /** Angle of vector and x-axis in the xy-plane in degrees. */
  get angleDeg(): number {
    return degrees(this.angle);
  }

  /** Returns orthogonal 2D vector, z-axis is unchanged. */
  orthogonal(ccw = true): Vec3 {
    return ccw
      ? new Vec3(-this._y, this._x, this._z)
      : new Vec3(this._y, -this._x, this._z);
  }

  /** Returns linear interpolation between `self` and `other`. */
  lerp(other: UVec, factor = 0.5): Vec3 {
    const d = new Vec3(other).sub(this).mul(factor);
    return this.add(d);
  }

  /** Returns projected vector of `other` onto `self`. */
  project(other: UVec): Vec3 {
    const uv = this.normalize();
    return uv.mul(uv.dot(other));
  }

  /** Returns normalized vector, optionally scaled by `length`. */
  normalize(length = 1.0): Vec3 {
    const m = this.magnitude;
    if (m === 0) {
      throw new ZeroDivisionError();
    }
    return this.mul(length / m);
  }

  /** Returns negated vector (-`self`). */
  reversed(): Vec3 {
    return new Vec3(-this._x, -this._y, -this._z);
  }

  /** Alias for reversed(): unary minus. */
  negate(): Vec3 {
    return this.reversed();
  }

  /** Returns `true` if vector is not (0, 0, 0). */
  toBool(): boolean {
    return !this.isNull;
  }

  /** Returns `true` if `self` is close to `other` (component-wise isclose). */
  isclose(other: UVec, relTol = 1e-9, absTol = 1e-12): boolean {
    const [x, y, z] = Vec3.decompose(other);
    return (
      isCloseTol(this._x, x, relTol, absTol) &&
      isCloseTol(this._y, y, relTol, absTol) &&
      isCloseTol(this._z, z, relTol, absTol)
    );
  }

  /** Equal operator: exact component equality after decomposing `other`. */
  isEqual(other: UVec): boolean {
    const o = other instanceof Vec3 ? other : new Vec3(other);
    return this._x === o._x && this._y === o._y && this._z === o._z;
  }

  /** Lower than operator (lexicographic on x, y, z). */
  lt(other: UVec): boolean {
    const [x, y, z] = Vec3.decompose(other);
    if (this._x === x) {
      if (this._y === y) {
        return this._z < z;
      } else {
        return this._y < y;
      }
    } else {
      return this._x < x;
    }
  }

  /** Add operator: `self` + `other`. */
  add(other: UVec): Vec3 {
    const [x, y, z] = Vec3.decompose(other);
    return new Vec3(this._x + x, this._y + y, this._z + z);
  }

  /** RAdd operator: `other` + `self`. */
  radd(other: UVec): Vec3 {
    return this.add(other);
  }

  /** Sub operator: `self` - `other`. */
  sub(other: UVec): Vec3 {
    const [x, y, z] = Vec3.decompose(other);
    return new Vec3(this._x - x, this._y - y, this._z - z);
  }

  /** RSub operator: `other` - `self`. */
  rsub(other: UVec): Vec3 {
    const [x, y, z] = Vec3.decompose(other);
    return new Vec3(x - this._x, y - this._y, z - this._z);
  }

  /** Scalar Mul operator: `self` * `other`. */
  mul(other: number): Vec3 {
    if (typeof other !== "number") {
      throw new TypeError("scalar multiplication requires a number");
    }
    return new Vec3(this._x * other, this._y * other, this._z * other);
  }

  /** Scalar RMul operator: `other` * `self`. */
  rmul(other: number): Vec3 {
    return this.mul(other);
  }

  /** Scalar Div operator: `self` / `other`. */
  div(other: number): Vec3 {
    if (typeof other !== "number") {
      throw new TypeError("scalar division requires a number");
    }
    if (other === 0) {
      throw new ZeroDivisionError();
    }
    return new Vec3(this._x / other, this._y / other, this._z / other);
  }

  /** Add all vectors in `items`. */
  static sum(items: Iterable<UVec>): Vec3 {
    let s: Vec3 = NULLVEC;
    for (const v of items) {
      s = s.add(v);
    }
    return s;
  }

  /** Dot operator: `self` . `other`. */
  dot(other: UVec): number {
    const [x, y, z] = Vec3.decompose(other);
    return this._x * x + this._y * y + this._z * z;
  }

  /** Cross operator: `self` x `other`. */
  cross(other: UVec): Vec3 {
    const [x, y, z] = Vec3.decompose(other);
    return new Vec3(
      this._y * z - this._z * y,
      this._z * x - this._x * z,
      this._x * y - this._y * x,
    );
  }

  /** Returns distance between `self` and `other` vector. */
  distance(other: UVec): number {
    const v = new Vec3(other);
    return v.sub(this).magnitude;
  }

  /**
   * Returns angle between `self` and `other` in radians. +angle is
   * counter clockwise orientation.
   */
  angleBetween(other: UVec): number {
    let cosTheta = this.normalize().dot(new Vec3(other).normalize());
    // avoid domain errors caused by floating point imprecision:
    if (cosTheta < -1.0) {
      cosTheta = -1.0;
    } else if (cosTheta > 1.0) {
      cosTheta = 1.0;
    }
    return Math.acos(cosTheta);
  }

  /**
   * Returns counter-clockwise angle in radians about `self` from `base` to
   * `target` when projected onto the plane defined by `self` as the normal.
   */
  angleAbout(base: UVec, target: UVec): number {
    // (c) 2020 by Matt Broadway, MIT License
    const b = new Vec3(base);
    const t = new Vec3(target);
    const xAxis = b.sub(this.project(b)).normalize();
    const yAxis = this.cross(xAxis).normalize();
    const targetProjectedX = xAxis.dot(t);
    const targetProjectedY = yAxis.dot(t);
    return pyMod(Math.atan2(targetProjectedY, targetProjectedX), TAU);
  }

  /** Returns vector rotated about `angle` (radians) around the z-axis. */
  rotate(angle: number): Vec3 {
    let v = new Vec3(this.x, this.y, 0.0);
    v = Vec3.fromAngle(v.angle + angle, v.magnitude);
    return new Vec3(v.x, v.y, this.z);
  }

  /** Returns vector rotated about `angle` (degrees) around the z-axis. */
  rotateDeg(angle: number): Vec3 {
    return this.rotate(radians(angle));
  }
}

export const X_AXIS = new Vec3(1, 0, 0);
export const Y_AXIS = new Vec3(0, 1, 0);
export const Z_AXIS = new Vec3(0, 0, 1);
export const NULLVEC = new Vec3(0, 0, 0);

/** Returns distance between points `p1` and `p2`. */
export function distance(p1: UVec, p2: UVec): number {
  return new Vec3(p1).distance(p2);
}

/** Returns linear interpolation between points `p1` and `p2` as `Vec3`. */
export function lerp(p1: UVec, p2: UVec, factor = 0.5): Vec3 {
  return new Vec3(p1).lerp(p2, factor);
}

/** math.isclose with ezdxf's default abs_tol baked into the caller. */
function isCloseTol(a: number, b: number, relTol: number, absTol: number): boolean {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(a - b);
  return (
    diff <= Math.abs(relTol * b) ||
    diff <= Math.abs(relTol * a) ||
    diff <= absTol
  );
}

/** Anything with numeric x and y (Vec2 or Vec3). */
type HasXY = { readonly x: number; readonly y: number };

function requireXY(other: unknown): HasXY {
  const o = other as Partial<HasXY> | null | undefined;
  if (o == null || typeof o.x !== "number" || typeof o.y !== "number") {
    throw new TypeError("invalid argument");
  }
  return o as HasXY;
}

export class Vec2 {
  private readonly _x: number;
  private readonly _y: number;

  constructor(v?: UVec | number, y?: number) {
    const anyV = v as { x?: unknown; y?: unknown } | null | undefined;
    if (
      anyV != null &&
      typeof anyV.x === "number" &&
      typeof anyV.y === "number"
    ) {
      // fast path: Vec2, Vec3 or any object providing x and y attributes
      this._x = anyV.x;
      this._y = anyV.y;
    } else if (y === undefined) {
      // given one sequence (defaults to (0, 0))
      const seq = (v ?? [0.0, 0.0]) as ArrayLike<number>;
      this._x = Number(seq[0]);
      this._y = Number(seq[1]);
    } else {
      // two floats given
      this._x = Number(v);
      this._y = Number(y);
    }
  }

  /** x-axis value */
  get x(): number {
    return this._x;
  }

  /** y-axis value */
  get y(): number {
    return this._y;
  }

  /** Returns a 3D vector. */
  get vec3(): Vec3 {
    return new Vec3(this._x, this._y, 0);
  }

  /** Returns a new vector where all components are rounded to `ndigits`. */
  round(ndigits?: number): Vec2 {
    return new Vec2(pyRound(this._x, ndigits ?? 0), pyRound(this._y, ndigits ?? 0));
  }

  static list(items: Iterable<UVec>): Vec2[] {
    return [...Vec2.generate(items)];
  }

  static tuple(items: Iterable<UVec>): readonly Vec2[] {
    return [...Vec2.generate(items)];
  }

  static *generate(items: Iterable<UVec>): IterableIterator<Vec2> {
    for (const item of items) {
      yield new Vec2(item);
    }
  }

  static fromAngle(angle: number, length = 1.0): Vec2 {
    return new Vec2(Math.cos(angle) * length, Math.sin(angle) * length);
  }

  static fromDegAngle(angle: number, length = 1.0): Vec2 {
    return Vec2.fromAngle(radians(angle), length);
  }

  toString(): string {
    return `(${this._x}, ${this._y})`;
  }

  get length(): number {
    return 2;
  }

  copy(): Vec2 {
    return new Vec2([this._x, this._y]);
  }

  at(index: number): number {
    if (index === 0) {
      return this._x;
    } else if (index === 1) {
      return this._y;
    } else {
      throw new RangeError(`invalid index ${index}`);
    }
  }

  *[Symbol.iterator](): IterableIterator<number> {
    yield this._x;
    yield this._y;
  }

  /** Returns length of vector. */
  get magnitude(): number {
    return Math.hypot(this._x, this._y);
  }

  get isNull(): boolean {
    return Math.abs(this._x) <= ABS_TOL && Math.abs(this._y) <= ABS_TOL;
  }

  /** Angle of vector in radians. */
  get angle(): number {
    return Math.atan2(this._y, this._x);
  }

  /** Angle of vector in degrees. */
  get angleDeg(): number {
    return degrees(this.angle);
  }

  /** Orthogonal vector. */
  orthogonal(ccw = true): Vec2 {
    if (ccw) {
      return new Vec2(-this._y, this._x);
    } else {
      return new Vec2(this._y, -this._x);
    }
  }

  /** Linear interpolation between `self` and `other`. */
  lerp(other: Vec2 | Vec3, factor = 0.5): Vec2 {
    const x = this._x + (other.x - this._x) * factor;
    const y = this._y + (other.y - this._y) * factor;
    return new Vec2(x, y);
  }

  /** Project vector `other` onto `self`. */
  project(other: Vec2 | Vec3): Vec2 {
    const uv = this.normalize();
    return uv.mul(uv.dot(other));
  }

  normalize(length = 1.0): Vec2 {
    const m = this.magnitude;
    if (m === 0) {
      throw new ZeroDivisionError();
    }
    return this.mul(length / m);
  }

  reversed(): Vec2 {
    return new Vec2(-this._x, -this._y);
  }

  negate(): Vec2 {
    return this.reversed();
  }

  toBool(): boolean {
    return !this.isNull;
  }

  isclose(other: Vec2 | Vec3 | UVec, relTol = 1e-9, absTol = 1e-12): boolean {
    const o = other instanceof Vec2 ? other : new Vec2(other as UVec);
    return (
      isCloseTol(this._x, o._x, relTol, absTol) &&
      isCloseTol(this._y, o._y, relTol, absTol)
    );
  }

  isEqual(other: UVec): boolean {
    const o = other instanceof Vec2 ? other : new Vec2(other);
    return this._x === o._x && this._y === o._y;
  }

  lt(other: UVec): boolean {
    // accepts also tuples, for more convenience at testing
    const [x, y] = toNumberSeq(other);
    if (this._x === x) {
      return this._y < y!;
    } else {
      return this._x < x!;
    }
  }

  add(other: Vec2 | Vec3): Vec2 {
    const o = requireXY(other);
    return new Vec2(this._x + o.x, this._y + o.y);
  }

  sub(other: Vec2 | Vec3): Vec2 {
    const o = requireXY(other);
    return new Vec2(this._x - o.x, this._y - o.y);
  }

  rsub(other: Vec2 | Vec3): Vec2 {
    const o = requireXY(other);
    return new Vec2(o.x - this._x, o.y - this._y);
  }

  mul(other: number): Vec2 {
    if (typeof other !== "number") {
      throw new TypeError("scalar multiplication requires a number");
    }
    return new Vec2(this._x * other, this._y * other);
  }

  rmul(other: number): Vec2 {
    return this.mul(other);
  }

  div(other: number): Vec2 {
    if (typeof other !== "number") {
      throw new TypeError("scalar division requires a number");
    }
    if (other === 0) {
      throw new ZeroDivisionError();
    }
    return new Vec2(this._x / other, this._y / other);
  }

  dot(other: Vec2 | Vec3): number {
    return this._x * other.x + this._y * other.y;
  }

  det(other: Vec2 | Vec3): number {
    return this._x * other.y - this._y * other.x;
  }

  distance(other: Vec2 | Vec3): number {
    return Math.hypot(this._x - other.x, this._y - other.y);
  }

  /**
   * Calculate angle between `self` and `other` in radians. +angle is
   * counter-clockwise orientation.
   */
  angleBetween(other: Vec2 | Vec3): number {
    let cosTheta = this.normalize().dot(other.normalize());
    // avoid domain errors caused by floating point imprecision:
    if (cosTheta < -1.0) {
      cosTheta = -1.0;
    } else if (cosTheta > 1.0) {
      cosTheta = 1.0;
    }
    return Math.acos(cosTheta);
  }

  /** Rotate vector around origin by `angle` in radians. */
  rotate(angle: number): Vec2 {
    return Vec2.fromAngle(this.angle + angle, this.magnitude);
  }

  /** Rotate vector around origin by `angle` in degrees. */
  rotateDeg(angle: number): Vec2 {
    return Vec2.fromAngle(this.angle + radians(angle), this.magnitude);
  }

  /** Add all vectors in `items`. */
  static sum(items: Iterable<Vec2>): Vec2 {
    let s = new Vec2(0, 0);
    for (const v of items) {
      s = s.add(v);
    }
    return s;
  }
}
