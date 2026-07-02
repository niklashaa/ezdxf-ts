// Port of upstream/src/ezdxf/tools/__init__.py
// Copyright (c) 2015-2024, Manfred Moitzi
// License: MIT License
//
// The upstream module also re-exports `juliandate`, `calendardate`,
// `hex_strings_to_bytes` and `bytes_to_hexstr` for the `ezdxf.tools` namespace.
// Those live in their own TS modules (`juliandate.ts`, `binarydata.ts`) and are
// surfaced through the `src/tools/index.ts` barrel, so they are not re-exported
// here to avoid duplicate-export ambiguity in the barrel.

import { pyMod } from "../python.js";

/**
 * HTML-escape `s`, mirroring `functools.partial(html.escape, quote=True)`.
 * Replaces `&`, `<`, `>` and (because quote=True) `"` and `'`.
 */
export function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/**
 * Returns DXF transparency value as integer in the range from 0 to 255, where
 * 0 is 100% transparent and 255 is opaque.
 *
 * @param value transparency value as float in the range from 0 to 1, where 0
 *   is opaque and 1 is 100% transparency.
 */
export function float2transparency(value: number): number {
  return (Math.trunc((1.0 - value) * 255) | 0x02000000) >>> 0;
}

/**
 * Returns transparency value as float from 0 to 1, 0 for no transparency
 * (opaque) and 1 for 100% transparency.
 *
 * @param value DXF integer transparency value, 0 for 100% transparency and 255
 *   for opaque.
 */
export function transparency2float(value: number): number {
  // 255 -> 0.
  // 0 -> 1.
  return 1.0 - (Math.trunc(value) & 0xff) / 255.0;
}

/**
 * Set/clear binary `flag` in data `flags`.
 *
 * @param flags data value
 * @param flag flag to set/clear
 * @param state true for setting, false for clearing
 */
export function setFlagState(flags: number, flag: number, state = true): number {
  if (state) {
    flags = flags | flag;
  } else {
    flags = flags & ~flag;
  }
  return flags;
}

/**
 * Returns a general unique ID, based on `uuid4`, matching the AutoCAD pattern
 * `{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}` for $VERSIONGUID and $FINGERPRINTGUID.
 */
export function guid(): string {
  return "{" + crypto.randomUUID().toUpperCase() + "}";
}

/**
 * Iterate `iterable` as non-overlapping pairs.
 *
 * `take2('ABCDEFGH') -> AB CD EF GH`
 */
export function* take2<T>(iterable: Iterable<T>): IterableIterator<[T, T]> {
  const sentinel = Symbol("sentinel");
  let store: T | typeof sentinel = sentinel;
  for (const item of iterable) {
    if (store === sentinel) {
      store = item;
    } else {
      yield [store as T, item];
      store = sentinel;
    }
  }
}

/**
 * Iterate `iterable` as consecutive overlapping pairs. Similar to
 * `itertools.pairwise()` but with a `close` option.
 *
 * `pairwise('ABCDEFG') -> AB BC CD DE EF FG`
 * `pairwise('ABCDEFG', true) -> AB BC CD DE EF FG GA`
 */
export function* pairwise<T>(
  iterable: Iterable<T>,
  close = false,
): IterableIterator<[T, T]> {
  const sentinel = Symbol("sentinel");
  let first: T | typeof sentinel = sentinel;
  let store: T | typeof sentinel = sentinel;
  let item: T | typeof sentinel = sentinel;
  for (item of iterable) {
    if (store === sentinel) {
      store = item;
      first = item;
    } else {
      yield [store as T, item];
      store = item;
    }
  }
  if (close && first !== sentinel && item !== first) {
    yield [item as T, first as T];
  }
}

/**
 * Suppress trailing and/or leading `0` of string `s`.
 *
 * @param s data string
 * @param leading suppress leading `0`
 * @param trailing suppress trailing `0`
 */
export function suppressZeros(s: string, leading = false, trailing = true): string {
  // is anything to do?
  if (!leading && !trailing) {
    return s;
  }

  // if `s` represents zero
  if (Number(s) === 0.0) {
    return "0";
  }

  // preserve sign
  let sign = "";
  if (s[0] === "-" || s[0] === "+") {
    sign = s[0];
    s = s.slice(1);
  }

  // strip zeros
  if (leading) {
    s = s.replace(/^0+/, "");
  }
  if (trailing && s.includes(".")) {
    s = s.replace(/0+$/, "");
  }

  // remove comma if no decimals follow
  const last = s[s.length - 1];
  if (last === "." || last === ",") {
    s = s.slice(0, -1);
  }

  return sign + s;
}

/**
 * Normalizes text `angle` to the range from 0 to 360 degrees and fixes upside
 * down text angles.
 *
 * @param angle text angle in degrees
 * @param fixUpsideDown rotate upside down text angle about 180 degrees
 */
export function normalizeTextAngle(angle: number, fixUpsideDown = true): number {
  angle = pyMod(angle, 360.0); // normalize angle (0 .. 360)
  if (fixUpsideDown && 90 < angle && angle <= 270) {
    // flip text orientation
    angle -= 180;
    angle = pyMod(angle, 360.0); // normalize again
  }
  return angle;
}
