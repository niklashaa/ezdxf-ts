// Port of upstream/src/ezdxf/tools/handle.py
// Copyright (c) 2011-2023, Manfred Moitzi
// License: MIT License

import { isValidHandle } from "../lldxf/types.js";

export const START_HANDLE = "1";

// PORT: DXF handles are 64-bit hex values that can exceed Number.MAX_SAFE_INTEGER,
// so the internal counter is a `bigint`. `HandleGenerator.toString()` renders it
// with `%X` (upper-case hex, no leading zeros), matching upstream.

/**
 * Parse a hex string like Python's `int(value, 16)`: optional sign, optional
 * `0x`/`0X` prefix, hex digits. Rejects anything else (e.g. "XXXX") by throwing,
 * mirroring Python's `ValueError`.
 */
function parseHexInt(value: string): bigint {
  const trimmed = value.trim();
  if (!/^[+-]?(?:0[xX])?[0-9a-fA-F]+$/.test(trimmed)) {
    throw new Error(`invalid literal for int() with base 16: '${value}'`);
  }
  let sign = 1n;
  let body = trimmed;
  if (body[0] === "+" || body[0] === "-") {
    if (body[0] === "-") sign = -1n;
    body = body.slice(1);
  }
  if (body.startsWith("0x") || body.startsWith("0X")) {
    body = body.slice(2);
  }
  return sign * BigInt("0x" + body);
}

export class HandleGenerator {
  protected _handle!: bigint;

  constructor(startValue: string = START_HANDLE) {
    this.reset(startValue);
  }

  /** Alias for the constructor body (`reset = __init__` upstream). */
  reset(startValue: string = START_HANDLE): void {
    const value = parseHexInt(startValue);
    this._handle = value > 1n ? value : 1n;
  }

  toString(): string {
    return this._handle.toString(16).toUpperCase();
  }

  next(): string {
    const nextHandle = this.toString();
    this._handle += 1n;
    return nextHandle;
  }

  copy(): HandleGenerator {
    return new HandleGenerator(this.toString());
  }
}

export class UnderlayKeyGenerator extends HandleGenerator {
  override toString(): string {
    // "Underlay%05d" % self._handle
    return "Underlay" + this._handle.toString().padStart(5, "0");
  }
}

// PORT: `safe_handle`'s optional `doc` parameter is the not-yet-ported `Drawing`.
// It is modelled structurally by the fields actually touched here: an `entitydb`
// supporting membership tests. Replace with the real `Drawing` type once ported.
interface SafeHandleDoc {
  entitydb: { has(handle: string): boolean };
}

export function safeHandle(
  handle: string | null | undefined,
  doc?: SafeHandleDoc | null,
): string {
  if (handle === null || handle === undefined) {
    return "0";
  }
  if (doc != null) {
    if (!doc.entitydb.has(handle)) {
      return "0";
    }
    return handle;
  }
  if (!isValidHandle(handle)) {
    return "0";
  }
  return handle.toUpperCase();
}
