// Copyright (c) 2014-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/types.py — DXF Types. See CONVENTIONS.md.
//
// Required DXF tag interface:
//   - property `code`: group code as int
//   - property `value`: tag value of unspecific type
//   - method `dxfstr()`: returns the DXF string
//   - method `clone()`: returns a deep copy of tag

import { Vec3, type UVec } from "../math/index.js";

export const TAG_STRING_FORMAT = "%3d\n%s\n";

// PORT: Python `set(...)` literals → JS Set<number>. Range unions replicated
// exactly from the source via the local `range()` / `unionRanges()` helpers.

/** Python range(start, stop) as a number[] (stop exclusive). */
function range(start: number, stop: number): number[] {
  const out: number[] = [];
  for (let i = start; i < stop; i++) out.push(i);
  return out;
}

/** Builds a Set<number> from range tuples and extra explicit codes. */
function numberSet(
  ranges: ReadonlyArray<readonly [number, number]>,
  extra: readonly number[] = [],
): Set<number> {
  const s = new Set<number>();
  for (const [start, stop] of ranges) {
    for (let i = start; i < stop; i++) s.add(i);
  }
  for (const code of extra) s.add(code);
  return s;
}

export const POINT_CODES: ReadonlySet<number> = new Set([
  10, 11, 12, 13, 14, 15, 16, 17, 18, 110, 111, 112, 210, 211, 212, 213, 1010,
  1011, 1012, 1013,
]);

export const MAX_GROUP_CODE = 1071;
export const GENERAL_MARKER = 0;
export const SUBCLASS_MARKER = 100;
export const XDATA_MARKER = 1001;
export const EMBEDDED_OBJ_MARKER = 101;
export const APP_DATA_MARKER = 102;
export const EXT_DATA_MARKER = 1001;
export const GROUP_MARKERS: ReadonlySet<number> = new Set([
  GENERAL_MARKER,
  SUBCLASS_MARKER,
  EMBEDDED_OBJ_MARKER,
  APP_DATA_MARKER,
  EXT_DATA_MARKER,
]);
export const BINARY_FLAGS: ReadonlySet<number> = new Set([70, 90]);
export const HANDLE_CODES: ReadonlySet<number> = new Set([5, 105]);
export const POINTER_CODES: ReadonlySet<number> = numberSet(
  [
    [320, 370],
    [390, 400],
  ],
  [480, 481, 1005],
);

// pointer group codes 320-329 are not translated during INSERT and XREF operations
export const TRANSLATABLE_POINTER_CODES: ReadonlySet<number> = numberSet(
  [
    [330, 370],
    [390, 400],
  ],
  [480, 481, 1005],
);
export const HEX_HANDLE_CODES: ReadonlySet<number> = new Set([
  ...HANDLE_CODES,
  ...POINTER_CODES,
]);
export const BINARY_DATA: ReadonlySet<number> = new Set([
  310, 311, 312, 313, 314, 315, 316, 317, 318, 319, 1004,
]);
export const EMBEDDED_OBJ_STR = "Embedded Object";

export const BYTES: ReadonlySet<number> = new Set(range(290, 300)); // bool

export const INT16: ReadonlySet<number> = numberSet([
  [60, 80],
  [170, 180],
  [270, 290],
  [370, 390],
  [400, 410],
  [1060, 1071],
]);

export const INT32: ReadonlySet<number> = numberSet(
  [
    [90, 100],
    [420, 430],
    [440, 450],
    [450, 460], // Long in DXF reference, ->signed<- or unsigned?
  ],
  [1071],
);

export const INT64: ReadonlySet<number> = new Set(range(160, 170));

export const DOUBLE: ReadonlySet<number> = numberSet([
  [10, 60],
  [110, 150],
  [210, 240],
  [460, 470],
  [1010, 1060],
]);

export const VALID_XDATA_GROUP_CODES: ReadonlySet<number> = new Set([
  1000, 1001, 1002, 1003, 1004, 1005, 1010, 1011, 1012, 1013, 1040, 1041, 1042,
  1070, 1071,
]);

// PORT: Python uses the built-in types `int`/`float`/`str` as "casters" stored in
// TYPE_TABLE. TypeScript has no such first-class type objects, so casters are
// represented by the string tags "int" | "float" | "str".
export type TagType = "int" | "float" | "str";

function buildTypeTable(
  types: ReadonlyArray<readonly [TagType, ReadonlySet<number>]>,
): Map<number, TagType> {
  const table = new Map<number, TagType>();
  for (const [caster, codes] of types) {
    for (const code of codes) table.set(code, caster);
  }
  return table;
}

export const TYPE_TABLE: ReadonlyMap<number, TagType> = buildTypeTable([
  // all group code < 0 are special tags for internal use
  ["float", DOUBLE],
  ["int", BYTES],
  ["int", INT16],
  ["int", INT32],
  ["int", INT64],
]);

// --- Python built-in coercions (local, unexported) ---------------------------

/**
 * PORT: Python `int(value)`. Truncates floats toward zero; parses base-10
 * integer strings (with optional sign and underscore separators) and raises on
 * invalid input like Python's ValueError. Booleans map to 0/1.
 */
function pyInt(value: unknown): number {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`cannot convert ${value} to integer`);
    }
    return Math.trunc(value);
  }
  if (typeof value === "string") {
    const t = value.trim();
    if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) {
      throw new Error(`invalid literal for int() with base 10: '${value}'`);
    }
    return parseInt(t.replace(/_/g, ""), 10);
  }
  throw new TypeError(`int() argument must be a string or a number`);
}

/**
 * PORT: Python `float(value)`. Parses float strings (incl. "inf"/"nan"), raising
 * on invalid input like Python's ValueError. Booleans map to 0.0/1.0.
 */
function pyFloat(value: unknown): number {
  if (typeof value === "boolean") return value ? 1.0 : 0.0;
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const t = value.trim();
    if (t === "") {
      throw new Error(`could not convert string to float: '${value}'`);
    }
    if (/^[+-]?(inf|infinity)$/i.test(t)) {
      return t.startsWith("-") ? -Infinity : Infinity;
    }
    if (/^[+-]?nan$/i.test(t)) return NaN;
    const n = Number(t.replace(/_/g, ""));
    if (Number.isNaN(n)) {
      throw new Error(`could not convert string to float: '${value}'`);
    }
    return n;
  }
  throw new TypeError(`float() argument must be a string or a number`);
}

/** PORT: Python `str(value)`, used by the `%s` field of TAG_STRING_FORMAT. */
function pyStr(value: unknown): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && value.every((v) => typeof v === "number")) {
    // A DXFVertex value is a tuple of floats; Python renders it "(1.0, 2.0)".
    const items = (value as number[]).map(pyFloatStr);
    return value.length === 1 ? `(${items[0]},)` : `(${items.join(", ")})`;
  }
  return String(value);
}

/**
 * PORT: Python `str(float)` — an integral float renders with a trailing ".0"
 * ("1" -> "1.0"), which JS `String()` drops. This best-effort implementation
 * covers the finite, non-exponential range exercised by the tests.
 */
function pyFloatStr(x: number): string {
  if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
    return `${x}.0`;
  }
  return String(x);
}

function applyCaster(caster: TagType, value: unknown): unknown {
  switch (caster) {
    case "int":
      return pyInt(value);
    case "float":
      return pyFloat(value);
    case "str":
      return pyStr(value);
  }
}

// --- hex helpers (local, unexported) -----------------------------------------

/** PORT: `binascii.hexlify(bytes).upper().decode()` — uppercase hex string. */
function bytesToHex(data: Uint8Array): string {
  let out = "";
  for (const byte of data) out += byte.toString(16).padStart(2, "0");
  return out.toUpperCase();
}

/**
 * PORT: `binascii.unhexlify(value)` — hex string (or bytes already) → Uint8Array.
 * Raises on odd length or non-hex characters like Python.
 */
function hexToBytes(value: string | Uint8Array): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value.length % 2 !== 0) {
    throw new Error("Odd-length string");
  }
  const out = new Uint8Array(value.length / 2);
  for (let i = 0; i < out.length; i++) {
    const byte = value.slice(i * 2, i * 2 + 2);
    if (!/^[0-9a-fA-F]{2}$/.test(byte)) {
      throw new Error("Non-hexadecimal digit found");
    }
    out[i] = parseInt(byte, 16);
  }
  return out;
}

// --- tag string formatting ---------------------------------------------------

/** PORT: `"%3d" % code` — right-justify to width 3 (sign counts toward width). */
function pad3(code: number): string {
  return String(code).padStart(3, " ");
}

/** PORT: `TAG_STRING_FORMAT % (code, value)`. */
function formatTagString(code: number, value: string): string {
  return `${pad3(code)}\n${value}\n`;
}

// --- equality helper ---------------------------------------------------------

/**
 * PORT: replicates Python's `==` between a DXFTag's `(code, value)` and another
 * tag/tuple, including deep comparison of bytes (Uint8Array) and vertex value
 * sequences (number[]).
 */
function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Uint8Array && b instanceof Uint8Array) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!valuesEqual(a[i], b[i])) return false;
    }
    return true;
  }
  return false;
}

/** A (code, value) pair — the tuple form a DXFTag compares against. */
export type TagTuple = readonly [number, unknown];

/**
 * Immutable DXFTag class.
 *
 * @param code group code as int
 * @param value tag value, type depends on group code
 */
export class DXFTag {
  protected readonly _code: number;
  // Do not use _value directly, always use the `value` getter — overwritten in
  // subclasses.
  protected readonly _value: unknown;

  constructor(code: number, value: unknown) {
    this._code = pyInt(code);
    this._value = value;
  }

  get code(): number {
    return this._code;
  }

  get value(): unknown {
    return this._value;
  }

  /** Returns content string `'(code, value)'`. */
  toString(): string {
    // PORT: Python `str((code, value))` renders a repr'd tuple, e.g.
    // "(1, 'text')". This mirrors that with single-quoted string values.
    return `(${this._code}, ${reprValue(this.value)})`;
  }

  /**
   * PORT: `__getitem__` — returns `code` for index 0 and `value` for index 1,
   * emulating a tuple. Negative indices work like Python's.
   */
  at(index: number): number | unknown {
    const tuple: [number, unknown] = [this._code, this.value];
    const i = index < 0 ? index + 2 : index;
    if (i < 0 || i > 1) throw new RangeError("tuple index out of range");
    return tuple[i];
  }

  /** PORT: `__iter__` — yields `code` then `value`. */
  *[Symbol.iterator](): IterableIterator<number | unknown> {
    yield this._code;
    yield this.value;
  }

  /**
   * PORT: `__eq__` — `true` if `other` has the same `code` and `value`. Accepts
   * another DXFTag or a `[code, value]` tuple.
   */
  isEqual(other: DXFTag | TagTuple): boolean {
    let ocode: number;
    let ovalue: unknown;
    if (other instanceof DXFTag) {
      ocode = other.code;
      ovalue = other.value;
    } else {
      ocode = other[0];
      ovalue = other[1];
    }
    return this._code === ocode && valuesEqual(this.value, ovalue);
  }

  /** Returns the DXF string e.g. `'  0\nLINE\n'`. */
  dxfstr(): string {
    return formatTagString(this.code, pyStr(this._value));
  }

  /**
   * Returns a clone of itself. This method is necessary for the more complex
   * (and not immutable) DXF tag types.
   */
  clone(): DXFTag {
    return this; // immutable tags
  }
}

/** PORT: Python `repr(value)` for the small set of tag value types. */
function reprValue(value: unknown): string {
  if (typeof value === "string") return `'${value}'`;
  return String(value);
}

// Special marker tag
export const NONE_TAG = new DXFTag(0, 0);

export function uniformAppid(appid: string): string {
  if (appid[0] === "{") {
    return appid;
  }
  return "{" + appid;
}

export function isAppDataMarker(tag: DXFTag): boolean {
  return (
    tag.code === APP_DATA_MARKER &&
    typeof tag.value === "string" &&
    tag.value.startsWith("{")
  );
}

export function isEmbeddedObjectMarker(tag: DXFTag): boolean {
  return tag.code === EMBEDDED_OBJ_MARKER && tag.value === EMBEDDED_OBJ_STR;
}

/**
 * Arbitrary object handles; handle values that are taken "as is". They are not
 * translated during INSERT and XREF operations.
 */
export function isArbitraryPointer(tag: DXFTag): boolean {
  return 319 < tag.code && tag.code < 330;
}

/**
 * Soft-pointer handle; arbitrary soft pointers to other objects within same DXF
 * file or drawing. Translated during INSERT and XREF operations.
 */
export function isSoftPointer(tag: DXFTag): boolean {
  return (329 < tag.code && tag.code < 340) || tag.code === 1005;
}

/**
 * Hard-pointer handle; arbitrary hard pointers to other objects within same DXF
 * file or drawing. Translated during INSERT and XREF operations. Hard pointers
 * protect an object from being purged.
 */
export function isHardPointer(tag: DXFTag): boolean {
  const code = tag.code;
  return (
    (339 < code && code < 350) ||
    (389 < code && code < 400) ||
    (479 < code && code < 482)
  );
}

/**
 * Soft-owner handle; arbitrary soft ownership links to other objects within same
 * DXF file or drawing. Translated during INSERT and XREF operations.
 */
export function isSoftOwner(tag: DXFTag): boolean {
  return 349 < tag.code && tag.code < 360;
}

/**
 * Hard-owner handle; arbitrary hard ownership links to other objects within same
 * DXF file or drawing. Translated during INSERT and XREF operations. Hard owner
 * handle protect an object from being purged.
 */
export function isHardOwner(tag: DXFTag): boolean {
  return 359 < tag.code && tag.code < 370;
}

export function isTranslatablePointer(tag: DXFTag): boolean {
  // pointer group codes 320-329 are not translated during INSERT and XREF operations
  return TRANSLATABLE_POINTER_CODES.has(tag.code);
}

/**
 * Represents a 2D or 3D vertex, stores only the group code of the x-component of
 * the vertex, because the y-group-code is x-group-code + 10 and z-group-code is
 * x-group-code + 20, this is a rule that ALWAYS applies. This tag is `immutable`
 * by design, not by implementation.
 *
 * @param code group code of x-component
 * @param value sequence of x, y and optional z values
 */
export class DXFVertex extends DXFTag {
  // PORT: upstream stores `array("d", value)` (a C double array). JS has no
  // int/float distinction, so a plain number[] of coerced floats is used.
  constructor(code: number, value: Iterable<number>) {
    super(code, Array.from(value, (v) => Number(v)));
  }

  override toString(): string {
    // PORT: Python `str(self.value)` — the value tuple of floats.
    return `(${(this.value as readonly number[]).map(pyFloatStr).join(", ")})`;
  }

  // PORT: upstream `value` returns `tuple(self._value)` — a fresh tuple of
  // floats. The team-lead brief mentioned a Vec3 return, but the source (and the
  // upstream tests, e.g. `v.value == (1.0, 2.0, 3.0)`) return a sequence of
  // floats; Vec3 is only produced by `castValue`, not by `DXFVertex.value`.
  override get value(): readonly number[] {
    return [...(this._value as number[])];
  }

  /** Returns all vertex components as single DXFTag objects. */
  *dxftags(): IterableIterator<DXFTag> {
    const c = this.code;
    const codes = [c, c + 10, c + 20];
    const vals = this.value;
    const n = Math.min(codes.length, vals.length);
    for (let i = 0; i < n; i++) {
      yield new DXFTag(codes[i]!, vals[i]!);
    }
  }

  /** Returns the DXF string for all vertex components. */
  override dxfstr(): string {
    // PORT: upstream joins each component tag's dxfstr. The component values are
    // always floats (from array("d")), so they render via pyFloatStr to preserve
    // the trailing ".0" that Python's `%s` on a float produces.
    const c = this.code;
    const codes = [c, c + 10, c + 20];
    const vals = this.value;
    const n = Math.min(codes.length, vals.length);
    let out = "";
    for (let i = 0; i < n; i++) {
      out += formatTagString(codes[i]!, pyFloatStr(vals[i]!));
    }
    return out;
  }
}

/** Immutable BinaryTags class - immutable by design, not by implementation. */
export class DXFBinaryTag extends DXFTag {
  override get value(): Uint8Array {
    return this._value as Uint8Array;
  }

  override toString(): string {
    return `(${this.code}, ${this.tostring()})`;
  }

  /** Returns binary value as single hex-string. */
  tostring(): string {
    return bytesToHex(this.value);
  }

  /** Returns the DXF string for all vertex components. */
  override dxfstr(): string {
    return formatTagString(this.code, this.tostring());
  }

  static fromString(code: number, value: string | Uint8Array): DXFBinaryTag {
    return new DXFBinaryTag(code, hexToBytes(value));
  }
}

/**
 * DXF tag factory function.
 *
 * @param code group code
 * @param value tag value
 */
export function dxftag(code: number, value: unknown): DXFTag {
  if (BINARY_DATA.has(code)) {
    return new DXFBinaryTag(code, value);
  } else if (POINT_CODES.has(code)) {
    return new DXFVertex(code, value as Iterable<number>);
  } else {
    return new DXFTag(code, castTagValue(code, value));
  }
}

/**
 * Returns an iterable of DXFTag (or inherited), accepts an iterable of
 * (code, value) tuples as input.
 */
export function* tuplesToTags(
  // PORT: Python unpacks `for code, value in iterable`, which accepts DXFTag
  // instances as well (they iterate as (code, value)) — mirror that here.
  iterable: Iterable<TagTuple | DXFTag>,
): IterableIterator<DXFTag> {
  for (const item of iterable) {
    const [code, value] =
      item instanceof DXFTag ? ([item.code, item.value] as const) : item;
    if (POINT_CODES.has(code)) {
      yield new DXFVertex(code, value as Iterable<number>);
    } else if (BINARY_DATA.has(code)) {
      yield DXFBinaryTag.fromString(code, value as string | Uint8Array);
    } else {
      yield new DXFTag(code, value);
    }
  }
}

export function isValidHandle(handle: unknown): boolean {
  if (typeof handle === "string") {
    // PORT: `int(handle, 16)` — valid iff the string is a base-16 integer
    // literal (optional sign, optional 0x prefix, underscore separators).
    const t = handle.trim();
    if (/^[+-]?(0x|0X)?[0-9a-fA-F](_?[0-9a-fA-F])*$/.test(t)) {
      return true;
    }
  }
  return false;
}

export function isBinaryData(code: number): boolean {
  return BINARY_DATA.has(code);
}

export function isPointerCode(code: number): boolean {
  return POINTER_CODES.has(code);
}

export function isPointCode(code: number): boolean {
  return POINT_CODES.has(code);
}

export function isPointTag(tag: TagTuple | DXFTag): boolean {
  const code = tag instanceof DXFTag ? tag.code : tag[0];
  return POINT_CODES.has(code);
}

export function castTagValue(code: number, value: unknown): unknown {
  return applyCaster(TYPE_TABLE.get(code) ?? "str", value);
}

export function tagType(code: number): TagType {
  return TYPE_TABLE.get(code) ?? "str";
}

export function strtag(tag: DXFTag | TagTuple): string {
  const code = tag instanceof DXFTag ? tag.code : tag[0];
  const value = tag instanceof DXFTag ? tag.value : tag[1];
  return formatTagString(code, pyStr(value));
}

export function getXcodeFor(code: number): number {
  if (HEX_HANDLE_CODES.has(code)) {
    return 1005;
  }
  if (BINARY_DATA.has(code)) {
    return 1004;
  }
  const type = TYPE_TABLE.get(code) ?? "str";
  if (type === "int") {
    return 1070;
  }
  if (type === "float") {
    return 1040;
  }
  return 1000;
}

export function castValue(code: number, value: unknown): unknown {
  if (value !== null && value !== undefined) {
    if (POINT_CODES.has(code)) {
      return new Vec3(value as UVec);
    }
    return applyCaster(TYPE_TABLE.get(code) ?? "str", value);
  }
  return null;
}

export const TAG_TYPES: Record<TagType, string> = {
  int: "<int>",
  float: "<float>",
  str: "<str>",
};

export function tagTypeStr(code: number): string {
  if (GROUP_MARKERS.has(code)) {
    return "<ctrl>";
  } else if (HANDLE_CODES.has(code)) {
    return "<handle>";
  } else if (POINTER_CODES.has(code)) {
    return "<ref>";
  } else if (isPointCode(code)) {
    return "<point>";
  } else if (isBinaryData(code)) {
    return "<bin>";
  } else {
    return TAG_TYPES[tagType(code)];
  }
}

export function renderTag(tag: DXFTag | TagTuple, col: number): string {
  const code = tag instanceof DXFTag ? tag.code : tag[0];
  const value = tag instanceof DXFTag ? tag.value : tag[1];
  if (col === 0) {
    return String(code);
  } else if (col === 1) {
    return tagTypeStr(code);
  } else if (col === 2) {
    return pyStr(value);
  } else {
    // PORT: Python `raise IndexError(col)` → native RangeError.
    throw new RangeError(String(col));
  }
}
