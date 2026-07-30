/**
 * Small runtime helpers replicating Python built-in semantics where they
 * differ from JavaScript. See CONVENTIONS.md ("Python built-ins & stdlib").
 */
/**
 * Python's round(): banker's rounding (round half to even), with optional
 * ndigits. Math.round() rounds half away from zero for positives — not the same.
 */
export function pyRound(value, ndigits = 0) {
    const factor = 10 ** ndigits;
    const x = value * factor;
    const floor = Math.floor(x);
    const diff = x - floor;
    let rounded;
    if (diff > 0.5) {
        rounded = floor + 1;
    }
    else if (diff < 0.5) {
        rounded = floor;
    }
    else {
        // exactly halfway: round to even
        rounded = floor % 2 === 0 ? floor : floor + 1;
    }
    return rounded / factor;
}
/** Python's math.isclose(). Defaults: relTol=1e-9, absTol=0.0. */
export function isClose(a, b, relTol = 1e-9, absTol = 0.0) {
    if (a === b)
        return true;
    if (!Number.isFinite(a) || !Number.isFinite(b))
        return false;
    const diff = Math.abs(a - b);
    return (diff <= Math.abs(relTol * b) ||
        diff <= Math.abs(relTol * a) ||
        diff <= absTol);
}
/** Python's % operator: result has the sign of the divisor. */
export function pyMod(a, b) {
    return ((a % b) + b) % b;
}
/** Python's // operator: floor division. */
export function pyFloorDiv(a, b) {
    return Math.floor(a / b);
}
/**
 * Python's divmod(a, b) for floats: returns [a // b, a % b]. Replicates
 * CPython's `float_divmod` exactly (remainder via `fmod` with a sign
 * correction, quotient snapped to the nearest integer) — a plain
 * `floor(a / b)` can differ from CPython by one ULP in the remainder, which
 * flips boundary comparisons in pattern rendering.
 */
export function divmod(a, b) {
    let mod = a % b; // JS `%` == C `fmod`: remainder takes the sign of `a`
    let div = (a - mod) / b;
    if (mod !== 0) {
        if (b < 0 !== mod < 0) {
            mod += b;
            div -= 1.0;
        }
    }
    else {
        mod = b < 0 ? -0 : 0; // copysign(0, b)
    }
    let floordiv;
    if (div !== 0) {
        floordiv = Math.floor(div);
        if (div - floordiv > 0.5) {
            floordiv += 1.0;
        }
    }
    else {
        // copysign(0, a / b)
        floordiv = a / b < 0 || Object.is(a / b, -0) ? -0 : 0;
    }
    return [floordiv, mod];
}
/**
 * Python's math.fsum(): full-precision (correctly rounded) summation using
 * Shewchuk's algorithm — the same approach CPython uses. Avoids the rounding
 * error accumulation of a naive left-to-right sum.
 */
export function fsum(iterable) {
    const partials = [];
    for (let x of iterable) {
        let i = 0;
        for (let j = 0; j < partials.length; j++) {
            let y = partials[j];
            if (Math.abs(x) < Math.abs(y)) {
                const t = x;
                x = y;
                y = t;
            }
            const hi = x + y;
            const lo = y - (hi - x);
            if (lo !== 0.0) {
                partials[i++] = lo;
            }
            x = hi;
        }
        partials.length = i;
        partials.push(x);
    }
    let total = 0.0;
    for (const p of partials) {
        total += p;
    }
    return total;
}
