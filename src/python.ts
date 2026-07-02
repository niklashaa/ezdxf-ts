/**
 * Small runtime helpers replicating Python built-in semantics where they
 * differ from JavaScript. See CONVENTIONS.md ("Python built-ins & stdlib").
 */

/**
 * Python's round(): banker's rounding (round half to even), with optional
 * ndigits. Math.round() rounds half away from zero for positives — not the same.
 */
export function pyRound(value: number, ndigits = 0): number {
  const factor = 10 ** ndigits;
  const x = value * factor;
  const floor = Math.floor(x);
  const diff = x - floor;
  let rounded: number;
  if (diff > 0.5) {
    rounded = floor + 1;
  } else if (diff < 0.5) {
    rounded = floor;
  } else {
    // exactly halfway: round to even
    rounded = floor % 2 === 0 ? floor : floor + 1;
  }
  return rounded / factor;
}

/** Python's math.isclose(). Defaults: relTol=1e-9, absTol=0.0. */
export function isClose(
  a: number,
  b: number,
  relTol = 1e-9,
  absTol = 0.0,
): boolean {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const diff = Math.abs(a - b);
  return (
    diff <= Math.abs(relTol * b) ||
    diff <= Math.abs(relTol * a) ||
    diff <= absTol
  );
}

/** Python's % operator: result has the sign of the divisor. */
export function pyMod(a: number, b: number): number {
  return ((a % b) + b) % b;
}

/** Python's // operator: floor division. */
export function pyFloorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}
