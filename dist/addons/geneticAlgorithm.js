//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Faithful port of ezdxf/addons/genetic_algorithm.py.
//
// PORT: Python reads the global `random` module for every stochastic
// operation. Here every class/function that consumes randomness threads an
// injectable `Random` (see ./rng.ts): components take an optional trailing
// `rng` constructor argument, static factories take a trailing `rng` function
// argument. Default is `defaultRandom` (Math.random). The LCG in rng.ts does
// NOT reproduce CPython's exact integer/permutation sequences, so tests assert
// structural invariants under a seeded generator rather than byte-for-byte
// equality (documented in the test file).
import { writeFileSync, readFileSync } from "node:fs";
import { defaultRandom } from "./rng.js";
/** Range helper mirroring Python's `range(start, stop)` (step 1). */
function range(start, stop) {
    let lo = start;
    let hi = stop;
    if (hi === undefined) {
        hi = start;
        lo = 0;
    }
    const out = [];
    for (let i = lo; i < hi; i++)
        out.push(i);
    return out;
}
/** Abstract DNA class. */
export class DNA {
    fitness = null;
    _data = [];
    /** deepcopy of the DNA (independent `_data`, same fitness). */
    copy() {
        const c = Object.create(Object.getPrototypeOf(this));
        c._data = [...this._data];
        c.fitness = this.fitness;
        // carry the `_max` field of IntegerDNA (undefined for other subclasses).
        c._max = this._max;
        return c;
    }
    taint() {
        this.fitness = null;
    }
    toString() {
        return `${this.constructor.name}(${JSON.stringify(this._data)})`;
    }
    /** Mirrors `__eq__` (compares `_data`). */
    isEqual(other) {
        if (this._data.length !== other._data.length)
            return false;
        for (let i = 0; i < this._data.length; i++) {
            if (this._data[i] !== other._data[i])
                return false;
        }
        return true;
    }
    get length() {
        return this._data.length;
    }
    /** Direct access to the underlying list (mirrors `dna._data`). */
    get data() {
        return this._data;
    }
    /** Single-index get (mirrors `dna[i]`, supports negative indices). */
    at(index) {
        const len = this._data.length;
        const i = index < 0 ? index + len : index;
        return this._data[i];
    }
    /** Slice get (mirrors `dna[start:stop]`). */
    slice(start, stop) {
        const [s, e] = this._sliceBounds(start, stop);
        return this._data.slice(s, e);
    }
    /** Single-index set (mirrors `dna[i] = value`, taints fitness). */
    setAt(index, value) {
        const len = this._data.length;
        const i = index < 0 ? index + len : index;
        this._data[i] = value;
        this.taint();
    }
    /** Slice set (mirrors `dna[start:stop] = values`, taints fitness). */
    setSlice(start, stop, values) {
        const [s, e] = this._sliceBounds(start, stop);
        this._data.splice(s, e - s, ...values);
        this.taint();
    }
    _sliceBounds(start, stop) {
        const len = this._data.length;
        let s = start === undefined
            ? 0
            : start < 0
                ? Math.max(len + start, 0)
                : Math.min(start, len);
        let e = stop === undefined
            ? len
            : stop < 0
                ? Math.max(len + stop, 0)
                : Math.min(stop, len);
        if (e < s)
            e = s;
        return [s, e];
    }
    [Symbol.iterator]() {
        return this._data[Symbol.iterator]();
    }
}
export function dnaFitness(dna) {
    return dna.fitness;
}
/** Abstract mutation. */
export class Mutate {
}
/** Flip one bit mutation. */
export class FlipMutate extends Mutate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    mutate(dna, rate) {
        for (let index = 0; index < dna.length; index++) {
            if (this.rng.random() < rate)
                dna.flipMutateAt(index);
        }
    }
}
/** Swap two neighbors mutation. */
export class NeighborSwapMutate extends Mutate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    mutate(dna, rate) {
        for (let index = 0; index < dna.length; index++) {
            if (this.rng.random() < rate) {
                const i2 = index - 1;
                const tmp = dna.at(i2);
                dna.setAt(i2, dna.at(index));
                dna.setAt(index, tmp);
            }
        }
    }
}
/** Swap two random places mutation. */
export class RandomSwapMutate extends Mutate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    mutate(dna, rate) {
        const length = dna.length;
        for (let index = 0; index < length; index++) {
            if (this.rng.random() < rate) {
                let i2 = this.rng.randrange(0, length);
                if (i2 === index)
                    i2 -= 1;
                const tmp = dna.at(i2);
                dna.setAt(i2, dna.at(index));
                dna.setAt(index, tmp);
            }
        }
    }
}
/** Reverse some consecutive bits mutation. */
export class ReverseMutate extends Mutate {
    rng;
    _bits;
    constructor(bits = 3, rng = defaultRandom) {
        super();
        this.rng = rng;
        this._bits = Math.trunc(Math.max(bits, 1));
    }
    mutate(dna, rate) {
        const length = dna.length;
        // applied to all bits at ones
        if (this.rng.random() < rate * (length / this._bits)) {
            const i1 = this.rng.randrange(length - this._bits);
            const i2 = i1 + this._bits;
            const bits = dna.slice(i1, i2);
            dna.setSlice(i1, i2, [...bits].reverse());
        }
    }
}
/** Scramble some consecutive bits mutation. */
export class ScrambleMutate extends Mutate {
    rng;
    _bits;
    constructor(bits = 3, rng = defaultRandom) {
        super();
        this.rng = rng;
        this._bits = Math.trunc(Math.max(bits, 1));
    }
    mutate(dna, rate) {
        const length = dna.length;
        // applied to all bits at ones
        if (this.rng.random() < rate * (length / this._bits)) {
            const i1 = this.rng.randrange(length - this._bits);
            const i2 = i1 + this._bits;
            const bits = dna.slice(i1, i2);
            this.rng.shuffle(bits);
            dna.setSlice(i1, i2, bits);
        }
    }
}
/** Abstract recombination. */
export class Mate {
}
/** One point crossover recombination. */
export class Mate1pCX extends Mate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    recombine(dna1, dna2) {
        const length = dna1.length;
        const index = this.rng.randrange(0, length);
        recombineDna2pcx(dna1, dna2, index, length);
    }
}
/** Two point crossover recombination. */
export class Mate2pCX extends Mate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    recombine(dna1, dna2) {
        const length = dna1.length;
        let i1 = this.rng.randrange(0, length);
        let i2 = this.rng.randrange(0, length);
        if (i1 > i2)
            [i1, i2] = [i2, i1];
        recombineDna2pcx(dna1, dna2, i1, i2);
    }
}
/** Uniform recombination. */
export class MateUniformCX extends Mate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    recombine(dna1, dna2) {
        for (let index = 0; index < dna1.length; index++) {
            if (this.rng.random() > 0.5) {
                const tmp = dna1.at(index);
                dna1.setAt(index, dna2.at(index));
                dna2.setAt(index, tmp);
            }
        }
    }
}
/** Recombination class for ordered DNA like UniqueIntDNA(). */
export class MateOrderedCX extends Mate {
    rng;
    constructor(rng = defaultRandom) {
        super();
        this.rng = rng;
    }
    recombine(dna1, dna2) {
        const length = dna1.length;
        let i1 = this.rng.randrange(0, length);
        let i2 = this.rng.randrange(0, length);
        if (i1 > i2)
            [i1, i2] = [i2, i1];
        recombineDnaOcx1(dna1, dna2, i1, i2);
    }
}
/** Two point crossover. */
export function recombineDna2pcx(dna1, dna2, i1, i2) {
    const part1 = dna1.slice(i1, i2);
    const part2 = dna2.slice(i1, i2);
    dna1.setSlice(i1, i2, part2);
    dna2.setSlice(i1, i2, part1);
}
/** Ordered crossover. */
export function recombineDnaOcx1(dna1, dna2, i1, i2) {
    const copy1 = dna1.copy();
    replaceDnaOcx1(dna1, dna2, i1, i2);
    replaceDnaOcx1(dna2, copy1, i1, i2);
}
/** Replace a part in dna1 by dna2 and preserve order of remaining values. */
export function replaceDnaOcx1(dna1, dna2, i1, i2) {
    const old = dna1.copy();
    const newPart = dna2.slice(i1, i2);
    dna1.setSlice(i1, i2, newPart);
    let index = 0;
    const newSet = new Set(newPart);
    for (const value of old) {
        if (newSet.has(value))
            continue;
        if (index === i1)
            index = i2;
        dna1.setAt(index, value);
        index += 1;
    }
}
/** Arbitrary float numbers in the range [0, 1]. */
export class FloatDNA extends DNA {
    constructor(values) {
        super();
        this._data = [...values];
        this._checkValidData();
        this.fitness = null;
    }
    static random(length, rng = defaultRandom) {
        const values = [];
        for (let i = 0; i < length; i++)
            values.push(rng.random());
        return new FloatDNA(values);
    }
    static nRandom(n, length, rng = defaultRandom) {
        const out = [];
        for (let i = 0; i < n; i++)
            out.push(FloatDNA.random(length, rng));
        return out;
    }
    get isValid() {
        return this._data.every((v) => 0.0 <= v && v <= 1.0);
    }
    _checkValidData() {
        if (!this.isValid)
            throw new Error("data value out of range");
    }
    toString() {
        const fitness = this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
        return `${JSON.stringify(this._data.map((v) => pyRound4(v)))}${fitness}`;
    }
    reset(values) {
        this._data = [...values];
        this._checkValidData();
        this.taint();
    }
    flipMutateAt(index) {
        this._data[index] = 1.0 - this._data[index]; // flip pick location
    }
}
/** One bit DNA. */
export class BitDNA extends DNA {
    constructor(values) {
        super();
        this._data = [...values].map((v) => Boolean(v));
        this.fitness = null;
    }
    get isValid() {
        return true; // everything can be evaluated to True/False
    }
    static random(length, rng = defaultRandom) {
        const values = [];
        for (let i = 0; i < length; i++)
            values.push(Boolean(rng.randint(0, 1)));
        return new BitDNA(values);
    }
    static nRandom(n, length, rng = defaultRandom) {
        const out = [];
        for (let i = 0; i < n; i++)
            out.push(BitDNA.random(length, rng));
        return out;
    }
    toString() {
        const fitness = this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
        return `${JSON.stringify(this._data.map((v) => (v ? 1 : 0)))}${fitness}`;
    }
    reset(values) {
        this._data = [...values].map((v) => Boolean(v));
        this.taint();
    }
    flipMutateAt(index) {
        this._data[index] = !this._data[index];
    }
}
/**
 * Unique integer values in the range from 0 to length-1.
 * E.g. UniqueIntDNA(10) = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
 */
export class UniqueIntDNA extends DNA {
    constructor(values) {
        super();
        if (typeof values === "number") {
            this._data = range(values);
        }
        else {
            this._data = [...values].map((v) => Math.trunc(v));
            if (!this.isValid)
                throw new TypeError(String(this._data));
        }
        this.fitness = null;
    }
    static random(length, rng = defaultRandom) {
        const dna = new UniqueIntDNA(length);
        rng.shuffle(dna._data);
        return dna;
    }
    static nRandom(n, length, rng = defaultRandom) {
        const out = [];
        for (let i = 0; i < n; i++)
            out.push(UniqueIntDNA.random(length, rng));
        return out;
    }
    get isValid() {
        return new Set(this._data).size === this._data.length;
    }
    toString() {
        const fitness = this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
        return `${JSON.stringify(this._data)}${fitness}`;
    }
    reset(values) {
        this._data = [...values].map((v) => Math.trunc(v));
        this.taint();
    }
    flipMutateAt(_index) {
        throw new TypeError("flip mutation not supported");
    }
}
/**
 * Integer values in the range from 0 to max_ - 1.
 * E.g. IntegerDNA([0, 1, 2, 3, 4, 0, 1, 2, 3, 4], 5)
 */
export class IntegerDNA extends DNA {
    _max;
    constructor(values, max_) {
        super();
        this._max = Math.trunc(max_);
        this._data = [...values];
        if (!this.isValid)
            throw new TypeError(String(this._data));
        this.fitness = null;
    }
    static random(length, max_, rng = defaultRandom) {
        const imax = Math.trunc(max_);
        const values = [];
        for (let i = 0; i < length; i++)
            values.push(rng.randrange(0, imax));
        return new IntegerDNA(values, imax);
    }
    static nRandom(n, length, max_, rng = defaultRandom) {
        const out = [];
        for (let i = 0; i < n; i++)
            out.push(IntegerDNA.random(length, max_, rng));
        return out;
    }
    get max() {
        return this._max;
    }
    get isValid() {
        return this._data.every((v) => 0 <= v && v < this._max);
    }
    toString() {
        const fitness = this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
        return `${JSON.stringify(this._data)}${fitness}`;
    }
    reset(values) {
        this._data = [...values].map((v) => Math.trunc(v));
        this.taint();
    }
    flipMutateAt(index) {
        this._data[index] = this._max - this._data[index] - 1;
    }
}
/** Abstract selection class. */
export class Selection {
}
/** Abstract evaluation class. */
export class Evaluator {
}
export class Log {
    entries = [];
    add(runtime, fitness, avgFitness) {
        this.entries.push({ runtime, fitness, avgFitness });
    }
    // PORT: `json.dump`/`json.load` over the filesystem via node:fs.
    dump(filename) {
        const data = this.entries.map((e) => [e.runtime, e.fitness, e.avgFitness]);
        writeFileSync(filename, JSON.stringify(data, null, 4), "utf-8");
    }
    static load(filename) {
        const data = JSON.parse(readFileSync(filename, "utf-8"));
        const log = new Log();
        for (const [runtime, fitness, avgFitness] of data) {
            log.add(runtime, fitness, avgFitness);
        }
        return log;
    }
}
export class HallOfFame {
    count;
    _uniqueEntries = new Map();
    constructor(count) {
        this.count = count;
    }
    *[Symbol.iterator]() {
        for (const k of this._sortedKeys().slice(0, this.count)) {
            yield this._uniqueEntries.get(k);
        }
    }
    _sortedKeys() {
        return [...this._uniqueEntries.keys()].sort((a, b) => b - a);
    }
    add(dna) {
        if (dna.fitness === null)
            throw new Error("dna.fitness is None");
        this._uniqueEntries.set(dna.fitness, dna);
    }
    get(count) {
        const keys = this._sortedKeys();
        return keys
            .slice(0, Math.min(count, this.count))
            .map((k) => this._uniqueEntries.get(k));
    }
    purge() {
        if (this._uniqueEntries.size <= this.count)
            return;
        const keys = this._sortedKeys();
        const kept = new Map();
        for (const k of keys.slice(0, this.count)) {
            kept.set(k, this._uniqueEntries.get(k));
        }
        this._uniqueEntries = kept;
    }
}
export function thresholdFilter(candidates, bestFitness, threshold) {
    let minValue;
    if (bestFitness <= 0.0) {
        let minimum = candidates[0];
        for (const c of candidates) {
            if (c.fitness < minimum.fitness)
                minimum = c;
        }
        minValue = (1.0 - threshold) * minimum.fitness;
    }
    else {
        minValue = bestFitness * threshold;
    }
    return candidates.filter((c) => c.fitness > minValue);
}
/**
 * A genetic algorithm (GA) meta-heuristic. Always searches for the maximum
 * fitness ("greater than" comparison). Supports negative values (e.g. TSP) by
 * resetting the start fitness via `resetFitness(-1e99)`.
 */
export class GeneticOptimizer {
    name = "GeneticOptimizer";
    log;
    candidates = [];
    evaluator;
    selection;
    mate;
    mutation;
    maxGenerations;
    maxFitness;
    maxRuntime = 1e99;
    maxStagnation = 100;
    crossoverRate = 0.7;
    mutationRate = 0.01;
    elitism = 2;
    // percentage (0.1 = 10%) of candidates with least fitness to ignore in the
    // next generation
    threshold = 0.0;
    generation = 0;
    startTime = 0.0;
    runtime = 0.0;
    bestDna;
    bestFitness = 0.0;
    stagnation = 0; // generations without improvement
    hallOfFame;
    rng;
    constructor(evaluator, maxGenerations, maxFitness = 1.0, rng = defaultRandom) {
        if (maxGenerations < 1)
            throw new Error("requires max_generations > 0");
        this.rng = rng;
        this.log = new Log();
        this.evaluator = evaluator;
        this.selection = new RouletteSelection(false, rng);
        this.mate = new Mate2pCX(rng);
        this.mutation = new FlipMutate(rng);
        this.maxGenerations = Math.trunc(maxGenerations);
        this.maxFitness = maxFitness;
        this.bestDna = new BitDNA([]);
        this.hallOfFame = new HallOfFame(10);
    }
    resetFitness(value) {
        this.bestFitness = value;
    }
    get isExecuted() {
        return Boolean(this.generation);
    }
    get count() {
        return this.candidates.length;
    }
    addCandidates(dna) {
        if (!this.isExecuted) {
            this.candidates.push(...dna);
        }
        else {
            throw new TypeError("already executed");
        }
    }
    execute(feedback, interval = 1.0) {
        if (this.isExecuted)
            throw new TypeError("can only run once");
        if (this.candidates.length === 0)
            console.log("no DNA defined!");
        let t0 = performance.now() / 1000;
        this.startTime = t0;
        // PORT: mirrors `for self.generation in range(1, max+1)` — `generation`
        // holds the last executed value (== maxGenerations on normal completion),
        // NOT max+1.
        for (let gen = 1; gen <= this.maxGenerations; gen++) {
            this.generation = gen;
            this.measureFitness();
            const t1 = performance.now() / 1000;
            this.runtime = t1 - this.startTime;
            if (this.bestFitness >= this.maxFitness ||
                this.runtime >= this.maxRuntime ||
                this.stagnation >= this.maxStagnation) {
                break;
            }
            if (feedback && t1 - t0 > interval) {
                if (feedback(this))
                    break; // stop if feedback() returns true
                t0 = t1;
            }
            this.nextGeneration();
        }
    }
    measureFitness() {
        this.stagnation += 1;
        let fitnessSum = 0.0;
        for (const dna of this.candidates) {
            if (dna.fitness !== null) {
                fitnessSum += dna.fitness;
                continue;
            }
            const fitness = this.evaluator.evaluate(dna);
            dna.fitness = fitness;
            fitnessSum += fitness;
            this.hallOfFame.add(dna);
            if (fitness > this.bestFitness) {
                this.bestFitness = fitness;
                this.bestDna = dna;
                this.stagnation = 0;
            }
        }
        this.hallOfFame.purge();
        const n = this.candidates.length;
        const avgFitness = n ? fitnessSum / n : 0.0;
        this.log.add(performance.now() / 1000 - this.startTime, this.bestFitness, avgFitness);
    }
    nextGeneration() {
        const count = this.candidates.length;
        const candidates = [];
        const selector = this.selection;
        selector.reset(this.filterThreshold(this.candidates));
        if (this.elitism > 0) {
            candidates.push(...this.hallOfFame.get(this.elitism));
        }
        while (candidates.length < count) {
            const picked = selector.pick(2);
            let dna1 = picked[0];
            let dna2 = picked[1];
            dna1 = dna1.copy();
            dna2 = dna2.copy();
            this.recombine(dna1, dna2);
            this.mutateBoth(dna1, dna2);
            candidates.push(dna1);
            candidates.push(dna2);
        }
        this.candidates = candidates;
    }
    filterThreshold(candidates) {
        if (this.threshold > 0.0) {
            return thresholdFilter(candidates, this.bestFitness, this.threshold);
        }
        return candidates;
    }
    recombine(dna1, dna2) {
        if (this.rng.random() < this.crossoverRate) {
            this.mate.recombine(dna1, dna2);
        }
    }
    // PORT: named `mutateBoth` to avoid clashing with the `Mutate.mutate` shape;
    // mirrors GeneticOptimizer.mutate(dna1, dna2).
    mutateBoth(dna1, dna2) {
        this.mutation.mutate(dna1, this.mutationRate);
        this.mutation.mutate(dna2, this.mutationRate);
    }
}
export function convNegativeWeights(weights) {
    // random.choices does not accept negative values: -100 -> 1/100, -10 -> 1/10
    const out = [];
    for (const w of weights)
        out.push(w === 0.0 ? 0.0 : 1.0 / Math.abs(w));
    return out;
}
/** Selection by fitness values. */
export class RouletteSelection extends Selection {
    rng;
    _candidates = [];
    _weights = [];
    _negativeValues;
    constructor(negativeValues = false, rng = defaultRandom) {
        super();
        this.rng = rng;
        this._negativeValues = Boolean(negativeValues);
    }
    reset(candidates) {
        // dna.fitness is not None here!
        this._candidates = [...candidates];
        if (this._negativeValues) {
            this._weights = convNegativeWeights(this._candidates.map((dna) => dna.fitness));
        }
        else {
            this._weights = this._candidates.map((dna) => dna.fitness);
        }
    }
    pick(count) {
        return this.rng.choices(this._candidates, this._weights, count);
    }
}
/** Selection by rank of fitness. */
export class RankBasedSelection extends RouletteSelection {
    reset(candidates) {
        // dna.fitness is not None here!
        this._candidates = [...candidates];
        this._candidates.sort((a, b) => a.fitness - b.fitness);
        // weight of best_fitness == len(strands) and decreases until 1 for the
        // least fitness
        this._weights = range(1, this._candidates.length + 1);
    }
}
/** Selection by choosing the best of a certain count of candidates. */
export class TournamentSelection extends Selection {
    rng;
    _candidates = [];
    candidatesCount;
    constructor(candidates, rng = defaultRandom) {
        super();
        this.rng = rng;
        this.candidatesCount = candidates;
    }
    reset(candidates) {
        this._candidates = [...candidates];
    }
    pick(count) {
        const result = [];
        for (let i = 0; i < count; i++) {
            const values = [];
            for (let j = 0; j < this.candidatesCount; j++) {
                values.push(this.rng.choice(this._candidates));
            }
            values.sort((a, b) => a.fitness - b.fitness);
            result.push(values[values.length - 1]);
        }
        return result;
    }
}
/** Mirrors `round(v, 4)` for the FloatDNA string representation. */
function pyRound4(v) {
    return Math.round(v * 1e4) / 1e4;
}
