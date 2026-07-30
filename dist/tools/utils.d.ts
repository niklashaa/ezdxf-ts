/**
 * HTML-escape `s`, mirroring `functools.partial(html.escape, quote=True)`.
 * Replaces `&`, `<`, `>` and (because quote=True) `"` and `'`.
 */
export declare function escape(s: string): string;
/**
 * Returns DXF transparency value as integer in the range from 0 to 255, where
 * 0 is 100% transparent and 255 is opaque.
 *
 * @param value transparency value as float in the range from 0 to 1, where 0
 *   is opaque and 1 is 100% transparency.
 */
export declare function float2transparency(value: number): number;
/**
 * Returns transparency value as float from 0 to 1, 0 for no transparency
 * (opaque) and 1 for 100% transparency.
 *
 * @param value DXF integer transparency value, 0 for 100% transparency and 255
 *   for opaque.
 */
export declare function transparency2float(value: number): number;
/**
 * Set/clear binary `flag` in data `flags`.
 *
 * @param flags data value
 * @param flag flag to set/clear
 * @param state true for setting, false for clearing
 */
export declare function setFlagState(flags: number, flag: number, state?: boolean): number;
/**
 * Returns a general unique ID, based on `uuid4`, matching the AutoCAD pattern
 * `{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}` for $VERSIONGUID and $FINGERPRINTGUID.
 */
export declare function guid(): string;
/**
 * Iterate `iterable` as non-overlapping pairs.
 *
 * `take2('ABCDEFGH') -> AB CD EF GH`
 */
export declare function take2<T>(iterable: Iterable<T>): IterableIterator<[T, T]>;
/**
 * Iterate `iterable` as consecutive overlapping pairs. Similar to
 * `itertools.pairwise()` but with a `close` option.
 *
 * `pairwise('ABCDEFG') -> AB BC CD DE EF FG`
 * `pairwise('ABCDEFG', true) -> AB BC CD DE EF FG GA`
 */
export declare function pairwise<T>(iterable: Iterable<T>, close?: boolean): IterableIterator<[T, T]>;
/**
 * Suppress trailing and/or leading `0` of string `s`.
 *
 * @param s data string
 * @param leading suppress leading `0`
 * @param trailing suppress trailing `0`
 */
export declare function suppressZeros(s: string, leading?: boolean, trailing?: boolean): string;
/**
 * Normalizes text `angle` to the range from 0 to 360 degrees and fixes upside
 * down text angles.
 *
 * @param angle text angle in degrees
 * @param fixUpsideDown rotate upside down text angle about 180 degrees
 */
export declare function normalizeTextAngle(angle: number, fixUpsideDown?: boolean): number;
