// Injectable pseudo-random number generator for addons that mirror Python's
// `random` module (binpacking, genetic_algorithm).
//
// PORT: CPython's `random.Random` is a Mersenne-Twister and its `randrange`,
// `randint`, `shuffle` and `choice` draw from `getrandbits`, which cannot be
// reproduced from a plain `random()` float stream. We therefore re-derive those
// methods from `random()` using the simplest in-range formulas. This means the
// exact integer/permutation *sequences* differ from CPython for a given seed,
// but every result lies in the same range and obeys the same distribution
// shape. `choices()` is reproduced faithfully because CPython implements it in
// terms of `random()` + bisect. Callers pass a `Random` instance; the default
// `MathRandom` wraps `Math.random`, and `LCGRandom` gives a seedable stream for
// deterministic tests.
/**
 * Shared implementation of the derived methods on top of a `random()` primitive.
 * Concrete generators only need to supply `random()`.
 */
class BaseRandom {
    randrange(start, stop) {
        let lo;
        let width;
        if (stop === undefined) {
            lo = 0;
            width = start;
        }
        else {
            lo = start;
            width = stop - start;
        }
        if (width <= 0) {
            throw new Error(`empty range for randrange(${start}, ${stop})`);
        }
        return lo + Math.floor(this.random() * width);
    }
    randint(a, b) {
        return this.randrange(a, b + 1);
    }
    shuffle(x) {
        // Matches CPython's loop shape: for i in reversed(range(1, len(x))).
        for (let i = x.length - 1; i > 0; i--) {
            const j = Math.floor(this.random() * (i + 1));
            const tmp = x[i];
            x[i] = x[j];
            x[j] = tmp;
        }
    }
    choice(seq) {
        if (seq.length === 0) {
            throw new Error("cannot choose from an empty sequence");
        }
        return seq[Math.floor(this.random() * seq.length)];
    }
    choices(population, weights, k) {
        const n = population.length;
        // Build cumulative weights (like itertools.accumulate).
        const cumWeights = new Array(weights.length);
        let acc = 0;
        for (let i = 0; i < weights.length; i++) {
            acc += weights[i];
            cumWeights[i] = acc;
        }
        if (cumWeights.length !== n) {
            throw new Error("The number of weights does not match the population");
        }
        const total = cumWeights[n - 1] + 0.0;
        if (total <= 0.0) {
            throw new Error("Total of weights must be greater than zero");
        }
        const hi = n - 1;
        const result = new Array(k);
        for (let i = 0; i < k; i++) {
            result[i] = population[bisect(cumWeights, this.random() * total, 0, hi)];
        }
        return result;
    }
}
/** `bisect.bisect_right(a, x, lo, hi)` restricted to the slice used by choices. */
function bisect(a, x, lo, hi) {
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (x < a[mid]) {
            hi = mid;
        }
        else {
            lo = mid + 1;
        }
    }
    return lo;
}
/** Default generator backed by `Math.random`. */
export class MathRandom extends BaseRandom {
    random() {
        return Math.random();
    }
}
/**
 * Seedable generator (numerical-recipes LCG) for deterministic test runs.
 * Not for cryptographic use.
 */
export class LCGRandom extends BaseRandom {
    state;
    constructor(seed = 0) {
        super();
        // Keep state in the unsigned 32-bit range.
        this.state = seed >>> 0;
    }
    seed(seed) {
        this.state = seed >>> 0;
    }
    random() {
        // LCG: state = (1664525 * state + 1013904223) mod 2^32.
        this.state = (Math.imul(1664525, this.state) + 1013904223) >>> 0;
        return this.state / 0x100000000;
    }
}
/** Module-level default instance, mirroring the global `random` module. */
export const defaultRandom = new MathRandom();
