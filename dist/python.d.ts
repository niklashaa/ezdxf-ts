/**
 * Small runtime helpers replicating Python built-in semantics where they
 * differ from JavaScript. See CONVENTIONS.md ("Python built-ins & stdlib").
 */
/**
 * Python's round(): banker's rounding (round half to even), with optional
 * ndigits. Math.round() rounds half away from zero for positives — not the same.
 */
export declare function pyRound(value: number, ndigits?: number): number;
/** Python's math.isclose(). Defaults: relTol=1e-9, absTol=0.0. */
export declare function isClose(a: number, b: number, relTol?: number, absTol?: number): boolean;
/** Python's % operator: result has the sign of the divisor. */
export declare function pyMod(a: number, b: number): number;
/** Python's // operator: floor division. */
export declare function pyFloorDiv(a: number, b: number): number;
/**
 * Python's divmod(a, b) for floats: returns [a // b, a % b]. Replicates
 * CPython's `float_divmod` exactly (remainder via `fmod` with a sign
 * correction, quotient snapped to the nearest integer) — a plain
 * `floor(a / b)` can differ from CPython by one ULP in the remainder, which
 * flips boundary comparisons in pattern rendering.
 */
export declare function divmod(a: number, b: number): [number, number];
/**
 * Python's math.fsum(): full-precision (correctly rounded) summation using
 * Shewchuk's algorithm — the same approach CPython uses. Avoids the rounding
 * error accumulation of a naive left-to-right sum.
 */
export declare function fsum(iterable: Iterable<number>): number;
