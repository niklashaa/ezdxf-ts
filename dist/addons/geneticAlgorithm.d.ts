import { Random } from "./rng.js";
type Gene = number | boolean;
/** Abstract DNA class. */
export declare abstract class DNA {
    fitness: number | null;
    protected _data: Gene[];
    abstract reset(values: Iterable<Gene>): void;
    abstract get isValid(): boolean;
    abstract flipMutateAt(index: number): void;
    /** deepcopy of the DNA (independent `_data`, same fitness). */
    copy(): this;
    protected taint(): void;
    toString(): string;
    /** Mirrors `__eq__` (compares `_data`). */
    isEqual(other: DNA): boolean;
    get length(): number;
    /** Direct access to the underlying list (mirrors `dna._data`). */
    get data(): Gene[];
    /** Single-index get (mirrors `dna[i]`, supports negative indices). */
    at(index: number): Gene;
    /** Slice get (mirrors `dna[start:stop]`). */
    slice(start?: number, stop?: number): Gene[];
    /** Single-index set (mirrors `dna[i] = value`, taints fitness). */
    setAt(index: number, value: Gene): void;
    /** Slice set (mirrors `dna[start:stop] = values`, taints fitness). */
    setSlice(start: number | undefined, stop: number | undefined, values: Iterable<Gene>): void;
    private _sliceBounds;
    [Symbol.iterator](): Iterator<Gene>;
}
export declare function dnaFitness(dna: DNA): number;
/** Abstract mutation. */
export declare abstract class Mutate {
    abstract mutate(dna: DNA, rate: number): void;
}
/** Flip one bit mutation. */
export declare class FlipMutate extends Mutate {
    private rng;
    constructor(rng?: Random);
    mutate(dna: DNA, rate: number): void;
}
/** Swap two neighbors mutation. */
export declare class NeighborSwapMutate extends Mutate {
    private rng;
    constructor(rng?: Random);
    mutate(dna: DNA, rate: number): void;
}
/** Swap two random places mutation. */
export declare class RandomSwapMutate extends Mutate {
    private rng;
    constructor(rng?: Random);
    mutate(dna: DNA, rate: number): void;
}
/** Reverse some consecutive bits mutation. */
export declare class ReverseMutate extends Mutate {
    private rng;
    private _bits;
    constructor(bits?: number, rng?: Random);
    mutate(dna: DNA, rate: number): void;
}
/** Scramble some consecutive bits mutation. */
export declare class ScrambleMutate extends Mutate {
    private rng;
    private _bits;
    constructor(bits?: number, rng?: Random);
    mutate(dna: DNA, rate: number): void;
}
/** Abstract recombination. */
export declare abstract class Mate {
    abstract recombine(dna1: DNA, dna2: DNA): void;
}
/** One point crossover recombination. */
export declare class Mate1pCX extends Mate {
    private rng;
    constructor(rng?: Random);
    recombine(dna1: DNA, dna2: DNA): void;
}
/** Two point crossover recombination. */
export declare class Mate2pCX extends Mate {
    private rng;
    constructor(rng?: Random);
    recombine(dna1: DNA, dna2: DNA): void;
}
/** Uniform recombination. */
export declare class MateUniformCX extends Mate {
    private rng;
    constructor(rng?: Random);
    recombine(dna1: DNA, dna2: DNA): void;
}
/** Recombination class for ordered DNA like UniqueIntDNA(). */
export declare class MateOrderedCX extends Mate {
    private rng;
    constructor(rng?: Random);
    recombine(dna1: DNA, dna2: DNA): void;
}
/** Two point crossover. */
export declare function recombineDna2pcx(dna1: DNA, dna2: DNA, i1: number, i2: number): void;
/** Ordered crossover. */
export declare function recombineDnaOcx1(dna1: DNA, dna2: DNA, i1: number, i2: number): void;
/** Replace a part in dna1 by dna2 and preserve order of remaining values. */
export declare function replaceDnaOcx1(dna1: DNA, dna2: DNA, i1: number, i2: number): void;
/** Arbitrary float numbers in the range [0, 1]. */
export declare class FloatDNA extends DNA {
    constructor(values: Iterable<number>);
    static random(length: number, rng?: Random): FloatDNA;
    static nRandom(n: number, length: number, rng?: Random): FloatDNA[];
    get isValid(): boolean;
    private _checkValidData;
    toString(): string;
    reset(values: Iterable<number>): void;
    flipMutateAt(index: number): void;
}
/** One bit DNA. */
export declare class BitDNA extends DNA {
    constructor(values: Iterable<unknown>);
    get isValid(): boolean;
    static random(length: number, rng?: Random): BitDNA;
    static nRandom(n: number, length: number, rng?: Random): BitDNA[];
    toString(): string;
    reset(values: Iterable<unknown>): void;
    flipMutateAt(index: number): void;
}
/**
 * Unique integer values in the range from 0 to length-1.
 * E.g. UniqueIntDNA(10) = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
 */
export declare class UniqueIntDNA extends DNA {
    constructor(values: number | Iterable<number>);
    static random(length: number, rng?: Random): UniqueIntDNA;
    static nRandom(n: number, length: number, rng?: Random): UniqueIntDNA[];
    get isValid(): boolean;
    toString(): string;
    reset(values: Iterable<number>): void;
    flipMutateAt(_index: number): void;
}
/**
 * Integer values in the range from 0 to max_ - 1.
 * E.g. IntegerDNA([0, 1, 2, 3, 4, 0, 1, 2, 3, 4], 5)
 */
export declare class IntegerDNA extends DNA {
    private _max;
    constructor(values: Iterable<number>, max_: number);
    static random(length: number, max_: number, rng?: Random): IntegerDNA;
    static nRandom(n: number, length: number, max_: number, rng?: Random): IntegerDNA[];
    get max(): number;
    get isValid(): boolean;
    toString(): string;
    reset(values: Iterable<number>): void;
    flipMutateAt(index: number): void;
}
/** Abstract selection class. */
export declare abstract class Selection {
    abstract pick(count: number): DNA[];
    abstract reset(candidates: Iterable<DNA>): void;
}
/** Abstract evaluation class. */
export declare abstract class Evaluator {
    abstract evaluate(dna: DNA): number;
}
export interface LogEntry {
    runtime: number;
    fitness: number;
    avgFitness: number;
}
export declare class Log {
    entries: LogEntry[];
    add(runtime: number, fitness: number, avgFitness: number): void;
    dump(filename: string): void;
    static load(filename: string): Log;
}
export declare class HallOfFame {
    count: number;
    private _uniqueEntries;
    constructor(count: number);
    [Symbol.iterator](): Iterator<DNA>;
    private _sortedKeys;
    add(dna: DNA): void;
    get(count: number): DNA[];
    purge(): void;
}
export declare function thresholdFilter(candidates: DNA[], bestFitness: number, threshold: number): DNA[];
/**
 * A genetic algorithm (GA) meta-heuristic. Always searches for the maximum
 * fitness ("greater than" comparison). Supports negative values (e.g. TSP) by
 * resetting the start fitness via `resetFitness(-1e99)`.
 */
export declare class GeneticOptimizer {
    name: string;
    log: Log;
    candidates: DNA[];
    evaluator: Evaluator;
    selection: Selection;
    mate: Mate;
    mutation: Mutate;
    maxGenerations: number;
    maxFitness: number;
    maxRuntime: number;
    maxStagnation: number;
    crossoverRate: number;
    mutationRate: number;
    elitism: number;
    threshold: number;
    generation: number;
    startTime: number;
    runtime: number;
    bestDna: DNA;
    bestFitness: number;
    stagnation: number;
    hallOfFame: HallOfFame;
    private rng;
    constructor(evaluator: Evaluator, maxGenerations: number, maxFitness?: number, rng?: Random);
    resetFitness(value: number): void;
    get isExecuted(): boolean;
    get count(): number;
    addCandidates(dna: Iterable<DNA>): void;
    execute(feedback?: (optimizer: GeneticOptimizer) => boolean, interval?: number): void;
    measureFitness(): void;
    nextGeneration(): void;
    filterThreshold(candidates: DNA[]): DNA[];
    recombine(dna1: DNA, dna2: DNA): void;
    mutateBoth(dna1: DNA, dna2: DNA): void;
}
export declare function convNegativeWeights(weights: Iterable<number>): number[];
/** Selection by fitness values. */
export declare class RouletteSelection extends Selection {
    protected rng: Random;
    protected _candidates: DNA[];
    protected _weights: number[];
    protected _negativeValues: boolean;
    constructor(negativeValues?: boolean, rng?: Random);
    reset(candidates: Iterable<DNA>): void;
    pick(count: number): DNA[];
}
/** Selection by rank of fitness. */
export declare class RankBasedSelection extends RouletteSelection {
    reset(candidates: Iterable<DNA>): void;
}
/** Selection by choosing the best of a certain count of candidates. */
export declare class TournamentSelection extends Selection {
    private rng;
    private _candidates;
    private candidatesCount;
    constructor(candidates: number, rng?: Random);
    reset(candidates: Iterable<DNA>): void;
    pick(count: number): DNA[];
}
export {};
