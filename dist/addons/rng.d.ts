export interface Random {
    /** Uniform float in [0, 1). Mirrors `random.random()`. */
    random(): number;
    /**
     * Random int. `randrange(stop)` -> [0, stop); `randrange(start, stop)` ->
     * [start, stop). Mirrors `random.randrange()`.
     */
    randrange(start: number, stop?: number): number;
    /** Random int in [a, b] inclusive. Mirrors `random.randint()`. */
    randint(a: number, b: number): number;
    /** In-place Fisher-Yates shuffle. Mirrors `random.shuffle()`. */
    shuffle<T>(x: T[]): void;
    /** Random element of a non-empty sequence. Mirrors `random.choice()`. */
    choice<T>(seq: readonly T[]): T;
    /**
     * `k` weighted picks with replacement. Mirrors `random.choices()` (cumulative
     * weights + bisect over `random()*total`).
     */
    choices<T>(population: readonly T[], weights: readonly number[], k: number): T[];
}
/**
 * Shared implementation of the derived methods on top of a `random()` primitive.
 * Concrete generators only need to supply `random()`.
 */
declare abstract class BaseRandom implements Random {
    abstract random(): number;
    randrange(start: number, stop?: number): number;
    randint(a: number, b: number): number;
    shuffle<T>(x: T[]): void;
    choice<T>(seq: readonly T[]): T;
    choices<T>(population: readonly T[], weights: readonly number[], k: number): T[];
}
/** Default generator backed by `Math.random`. */
export declare class MathRandom extends BaseRandom {
    random(): number;
}
/**
 * Seedable generator (numerical-recipes LCG) for deterministic test runs.
 * Not for cryptographic use.
 */
export declare class LCGRandom extends BaseRandom {
    private state;
    constructor(seed?: number);
    seed(seed: number): void;
    random(): number;
}
/** Module-level default instance, mirroring the global `random` module. */
export declare const defaultRandom: Random;
export {};
