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
import { Random, defaultRandom } from "./rng.js";

// PORT: `_data` mirrors Python's dynamically typed `list` — it holds floats,
// booleans or ints depending on the concrete DNA subclass.
type Gene = number | boolean;

/** Range helper mirroring Python's `range(start, stop)` (step 1). */
function range(start: number, stop?: number): number[] {
  let lo = start;
  let hi = stop;
  if (hi === undefined) {
    hi = start;
    lo = 0;
  }
  const out: number[] = [];
  for (let i = lo; i < hi; i++) out.push(i);
  return out;
}

/** Abstract DNA class. */
export abstract class DNA {
  fitness: number | null = null;
  protected _data: Gene[] = [];

  abstract reset(values: Iterable<Gene>): void;
  abstract get isValid(): boolean;
  abstract flipMutateAt(index: number): void;

  /** deepcopy of the DNA (independent `_data`, same fitness). */
  copy(): this {
    const c: this = Object.create(Object.getPrototypeOf(this));
    c._data = [...this._data];
    c.fitness = this.fitness;
    // carry the `_max` field of IntegerDNA (undefined for other subclasses).
    (c as unknown as { _max?: number })._max = (
      this as unknown as { _max?: number }
    )._max;
    return c;
  }

  protected taint(): void {
    this.fitness = null;
  }

  toString(): string {
    return `${this.constructor.name}(${JSON.stringify(this._data)})`;
  }

  /** Mirrors `__eq__` (compares `_data`). */
  isEqual(other: DNA): boolean {
    if (this._data.length !== other._data.length) return false;
    for (let i = 0; i < this._data.length; i++) {
      if (this._data[i] !== other._data[i]) return false;
    }
    return true;
  }

  get length(): number {
    return this._data.length;
  }

  /** Direct access to the underlying list (mirrors `dna._data`). */
  get data(): Gene[] {
    return this._data;
  }

  /** Single-index get (mirrors `dna[i]`, supports negative indices). */
  at(index: number): Gene {
    const len = this._data.length;
    const i = index < 0 ? index + len : index;
    return this._data[i]!;
  }

  /** Slice get (mirrors `dna[start:stop]`). */
  slice(start?: number, stop?: number): Gene[] {
    const [s, e] = this._sliceBounds(start, stop);
    return this._data.slice(s, e);
  }

  /** Single-index set (mirrors `dna[i] = value`, taints fitness). */
  setAt(index: number, value: Gene): void {
    const len = this._data.length;
    const i = index < 0 ? index + len : index;
    this._data[i] = value;
    this.taint();
  }

  /** Slice set (mirrors `dna[start:stop] = values`, taints fitness). */
  setSlice(
    start: number | undefined,
    stop: number | undefined,
    values: Iterable<Gene>,
  ): void {
    const [s, e] = this._sliceBounds(start, stop);
    this._data.splice(s, e - s, ...values);
    this.taint();
  }

  private _sliceBounds(
    start: number | undefined,
    stop: number | undefined,
  ): [number, number] {
    const len = this._data.length;
    let s =
      start === undefined
        ? 0
        : start < 0
          ? Math.max(len + start, 0)
          : Math.min(start, len);
    let e =
      stop === undefined
        ? len
        : stop < 0
          ? Math.max(len + stop, 0)
          : Math.min(stop, len);
    if (e < s) e = s;
    return [s, e];
  }

  [Symbol.iterator](): Iterator<Gene> {
    return this._data[Symbol.iterator]();
  }
}

export function dnaFitness(dna: DNA): number {
  return dna.fitness as number;
}

/** Abstract mutation. */
export abstract class Mutate {
  abstract mutate(dna: DNA, rate: number): void;
}

/** Flip one bit mutation. */
export class FlipMutate extends Mutate {
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  mutate(dna: DNA, rate: number): void {
    for (let index = 0; index < dna.length; index++) {
      if (this.rng.random() < rate) dna.flipMutateAt(index);
    }
  }
}

/** Swap two neighbors mutation. */
export class NeighborSwapMutate extends Mutate {
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  mutate(dna: DNA, rate: number): void {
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
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  mutate(dna: DNA, rate: number): void {
    const length = dna.length;
    for (let index = 0; index < length; index++) {
      if (this.rng.random() < rate) {
        let i2 = this.rng.randrange(0, length);
        if (i2 === index) i2 -= 1;
        const tmp = dna.at(i2);
        dna.setAt(i2, dna.at(index));
        dna.setAt(index, tmp);
      }
    }
  }
}

/** Reverse some consecutive bits mutation. */
export class ReverseMutate extends Mutate {
  private _bits: number;

  constructor(
    bits = 3,
    private rng: Random = defaultRandom,
  ) {
    super();
    this._bits = Math.trunc(Math.max(bits, 1));
  }

  mutate(dna: DNA, rate: number): void {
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
  private _bits: number;

  constructor(
    bits = 3,
    private rng: Random = defaultRandom,
  ) {
    super();
    this._bits = Math.trunc(Math.max(bits, 1));
  }

  mutate(dna: DNA, rate: number): void {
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
export abstract class Mate {
  abstract recombine(dna1: DNA, dna2: DNA): void;
}

/** One point crossover recombination. */
export class Mate1pCX extends Mate {
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  recombine(dna1: DNA, dna2: DNA): void {
    const length = dna1.length;
    const index = this.rng.randrange(0, length);
    recombineDna2pcx(dna1, dna2, index, length);
  }
}

/** Two point crossover recombination. */
export class Mate2pCX extends Mate {
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  recombine(dna1: DNA, dna2: DNA): void {
    const length = dna1.length;
    let i1 = this.rng.randrange(0, length);
    let i2 = this.rng.randrange(0, length);
    if (i1 > i2) [i1, i2] = [i2, i1];
    recombineDna2pcx(dna1, dna2, i1, i2);
  }
}

/** Uniform recombination. */
export class MateUniformCX extends Mate {
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  recombine(dna1: DNA, dna2: DNA): void {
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
  constructor(private rng: Random = defaultRandom) {
    super();
  }

  recombine(dna1: DNA, dna2: DNA): void {
    const length = dna1.length;
    let i1 = this.rng.randrange(0, length);
    let i2 = this.rng.randrange(0, length);
    if (i1 > i2) [i1, i2] = [i2, i1];
    recombineDnaOcx1(dna1, dna2, i1, i2);
  }
}

/** Two point crossover. */
export function recombineDna2pcx(
  dna1: DNA,
  dna2: DNA,
  i1: number,
  i2: number,
): void {
  const part1 = dna1.slice(i1, i2);
  const part2 = dna2.slice(i1, i2);
  dna1.setSlice(i1, i2, part2);
  dna2.setSlice(i1, i2, part1);
}

/** Ordered crossover. */
export function recombineDnaOcx1(
  dna1: DNA,
  dna2: DNA,
  i1: number,
  i2: number,
): void {
  const copy1 = dna1.copy();
  replaceDnaOcx1(dna1, dna2, i1, i2);
  replaceDnaOcx1(dna2, copy1, i1, i2);
}

/** Replace a part in dna1 by dna2 and preserve order of remaining values. */
export function replaceDnaOcx1(
  dna1: DNA,
  dna2: DNA,
  i1: number,
  i2: number,
): void {
  const old = dna1.copy();
  const newPart = dna2.slice(i1, i2);
  dna1.setSlice(i1, i2, newPart);
  let index = 0;
  const newSet = new Set<Gene>(newPart);
  for (const value of old) {
    if (newSet.has(value)) continue;
    if (index === i1) index = i2;
    dna1.setAt(index, value);
    index += 1;
  }
}

/** Arbitrary float numbers in the range [0, 1]. */
export class FloatDNA extends DNA {
  constructor(values: Iterable<number>) {
    super();
    this._data = [...values];
    this._checkValidData();
    this.fitness = null;
  }

  static random(length: number, rng: Random = defaultRandom): FloatDNA {
    const values: number[] = [];
    for (let i = 0; i < length; i++) values.push(rng.random());
    return new FloatDNA(values);
  }

  static nRandom(
    n: number,
    length: number,
    rng: Random = defaultRandom,
  ): FloatDNA[] {
    const out: FloatDNA[] = [];
    for (let i = 0; i < n; i++) out.push(FloatDNA.random(length, rng));
    return out;
  }

  get isValid(): boolean {
    return this._data.every((v) => 0.0 <= (v as number) && (v as number) <= 1.0);
  }

  private _checkValidData(): void {
    if (!this.isValid) throw new Error("data value out of range");
  }

  override toString(): string {
    const fitness =
      this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
    return `${JSON.stringify(this._data.map((v) => pyRound4(v as number)))}${fitness}`;
  }

  reset(values: Iterable<number>): void {
    this._data = [...values];
    this._checkValidData();
    this.taint();
  }

  flipMutateAt(index: number): void {
    this._data[index] = 1.0 - (this._data[index] as number); // flip pick location
  }
}

/** One bit DNA. */
export class BitDNA extends DNA {
  constructor(values: Iterable<unknown>) {
    super();
    this._data = [...values].map((v) => Boolean(v));
    this.fitness = null;
  }

  get isValid(): boolean {
    return true; // everything can be evaluated to True/False
  }

  static random(length: number, rng: Random = defaultRandom): BitDNA {
    const values: boolean[] = [];
    for (let i = 0; i < length; i++) values.push(Boolean(rng.randint(0, 1)));
    return new BitDNA(values);
  }

  static nRandom(
    n: number,
    length: number,
    rng: Random = defaultRandom,
  ): BitDNA[] {
    const out: BitDNA[] = [];
    for (let i = 0; i < n; i++) out.push(BitDNA.random(length, rng));
    return out;
  }

  override toString(): string {
    const fitness =
      this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
    return `${JSON.stringify(this._data.map((v) => (v ? 1 : 0)))}${fitness}`;
  }

  reset(values: Iterable<unknown>): void {
    this._data = [...values].map((v) => Boolean(v));
    this.taint();
  }

  flipMutateAt(index: number): void {
    this._data[index] = !this._data[index];
  }
}

/**
 * Unique integer values in the range from 0 to length-1.
 * E.g. UniqueIntDNA(10) = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
 */
export class UniqueIntDNA extends DNA {
  constructor(values: number | Iterable<number>) {
    super();
    if (typeof values === "number") {
      this._data = range(values);
    } else {
      this._data = [...values].map((v) => Math.trunc(v));
      if (!this.isValid) throw new TypeError(String(this._data));
    }
    this.fitness = null;
  }

  static random(length: number, rng: Random = defaultRandom): UniqueIntDNA {
    const dna = new UniqueIntDNA(length);
    rng.shuffle(dna._data);
    return dna;
  }

  static nRandom(
    n: number,
    length: number,
    rng: Random = defaultRandom,
  ): UniqueIntDNA[] {
    const out: UniqueIntDNA[] = [];
    for (let i = 0; i < n; i++) out.push(UniqueIntDNA.random(length, rng));
    return out;
  }

  get isValid(): boolean {
    return new Set(this._data).size === this._data.length;
  }

  override toString(): string {
    const fitness =
      this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
    return `${JSON.stringify(this._data)}${fitness}`;
  }

  reset(values: Iterable<number>): void {
    this._data = [...values].map((v) => Math.trunc(v));
    this.taint();
  }

  flipMutateAt(_index: number): void {
    throw new TypeError("flip mutation not supported");
  }
}

/**
 * Integer values in the range from 0 to max_ - 1.
 * E.g. IntegerDNA([0, 1, 2, 3, 4, 0, 1, 2, 3, 4], 5)
 */
export class IntegerDNA extends DNA {
  private _max: number;

  constructor(values: Iterable<number>, max_: number) {
    super();
    this._max = Math.trunc(max_);
    this._data = [...values];
    if (!this.isValid) throw new TypeError(String(this._data));
    this.fitness = null;
  }

  static random(
    length: number,
    max_: number,
    rng: Random = defaultRandom,
  ): IntegerDNA {
    const imax = Math.trunc(max_);
    const values: number[] = [];
    for (let i = 0; i < length; i++) values.push(rng.randrange(0, imax));
    return new IntegerDNA(values, imax);
  }

  static nRandom(
    n: number,
    length: number,
    max_: number,
    rng: Random = defaultRandom,
  ): IntegerDNA[] {
    const out: IntegerDNA[] = [];
    for (let i = 0; i < n; i++) out.push(IntegerDNA.random(length, max_, rng));
    return out;
  }

  get max(): number {
    return this._max;
  }

  get isValid(): boolean {
    return this._data.every((v) => 0 <= (v as number) && (v as number) < this._max);
  }

  override toString(): string {
    const fitness =
      this.fitness === null ? ", fitness=None" : `, fitness=${this.fitness.toFixed(4)}`;
    return `${JSON.stringify(this._data)}${fitness}`;
  }

  reset(values: Iterable<number>): void {
    this._data = [...values].map((v) => Math.trunc(v));
    this.taint();
  }

  flipMutateAt(index: number): void {
    this._data[index] = this._max - (this._data[index] as number) - 1;
  }
}

/** Abstract selection class. */
export abstract class Selection {
  abstract pick(count: number): DNA[];
  abstract reset(candidates: Iterable<DNA>): void;
}

/** Abstract evaluation class. */
export abstract class Evaluator {
  abstract evaluate(dna: DNA): number;
}

export interface LogEntry {
  runtime: number;
  fitness: number;
  avgFitness: number;
}

export class Log {
  entries: LogEntry[] = [];

  add(runtime: number, fitness: number, avgFitness: number): void {
    this.entries.push({ runtime, fitness, avgFitness });
  }

  // PORT: `json.dump`/`json.load` over the filesystem via node:fs.
  dump(filename: string): void {
    const data = this.entries.map((e) => [e.runtime, e.fitness, e.avgFitness]);
    writeFileSync(filename, JSON.stringify(data, null, 4), "utf-8");
  }

  static load(filename: string): Log {
    const data = JSON.parse(readFileSync(filename, "utf-8")) as number[][];
    const log = new Log();
    for (const [runtime, fitness, avgFitness] of data) {
      log.add(runtime!, fitness!, avgFitness!);
    }
    return log;
  }
}

export class HallOfFame {
  count: number;
  private _uniqueEntries: Map<number, DNA> = new Map();

  constructor(count: number) {
    this.count = count;
  }

  *[Symbol.iterator](): Iterator<DNA> {
    for (const k of this._sortedKeys().slice(0, this.count)) {
      yield this._uniqueEntries.get(k)!;
    }
  }

  private _sortedKeys(): number[] {
    return [...this._uniqueEntries.keys()].sort((a, b) => b - a);
  }

  add(dna: DNA): void {
    if (dna.fitness === null) throw new Error("dna.fitness is None");
    this._uniqueEntries.set(dna.fitness, dna);
  }

  get(count: number): DNA[] {
    const keys = this._sortedKeys();
    return keys
      .slice(0, Math.min(count, this.count))
      .map((k) => this._uniqueEntries.get(k)!);
  }

  purge(): void {
    if (this._uniqueEntries.size <= this.count) return;
    const keys = this._sortedKeys();
    const kept = new Map<number, DNA>();
    for (const k of keys.slice(0, this.count)) {
      kept.set(k, this._uniqueEntries.get(k)!);
    }
    this._uniqueEntries = kept;
  }
}

export function thresholdFilter(
  candidates: DNA[],
  bestFitness: number,
  threshold: number,
): DNA[] {
  let minValue: number;
  if (bestFitness <= 0.0) {
    let minimum = candidates[0]!;
    for (const c of candidates) {
      if ((c.fitness as number) < (minimum.fitness as number)) minimum = c;
    }
    minValue = (1.0 - threshold) * (minimum.fitness as number);
  } else {
    minValue = bestFitness * threshold;
  }
  return candidates.filter((c) => (c.fitness as number) > minValue);
}

/**
 * A genetic algorithm (GA) meta-heuristic. Always searches for the maximum
 * fitness ("greater than" comparison). Supports negative values (e.g. TSP) by
 * resetting the start fitness via `resetFitness(-1e99)`.
 */
export class GeneticOptimizer {
  name = "GeneticOptimizer";
  log: Log;
  candidates: DNA[] = [];

  evaluator: Evaluator;
  selection: Selection;
  mate: Mate;
  mutation: Mutate;

  maxGenerations: number;
  maxFitness: number;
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
  bestDna: DNA;
  bestFitness = 0.0;
  stagnation = 0; // generations without improvement
  hallOfFame: HallOfFame;

  private rng: Random;

  constructor(
    evaluator: Evaluator,
    maxGenerations: number,
    maxFitness = 1.0,
    rng: Random = defaultRandom,
  ) {
    if (maxGenerations < 1) throw new Error("requires max_generations > 0");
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

  resetFitness(value: number): void {
    this.bestFitness = value;
  }

  get isExecuted(): boolean {
    return Boolean(this.generation);
  }

  get count(): number {
    return this.candidates.length;
  }

  addCandidates(dna: Iterable<DNA>): void {
    if (!this.isExecuted) {
      this.candidates.push(...dna);
    } else {
      throw new TypeError("already executed");
    }
  }

  execute(
    feedback?: (optimizer: GeneticOptimizer) => boolean,
    interval = 1.0,
  ): void {
    if (this.isExecuted) throw new TypeError("can only run once");
    if (this.candidates.length === 0) console.log("no DNA defined!");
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
      if (
        this.bestFitness >= this.maxFitness ||
        this.runtime >= this.maxRuntime ||
        this.stagnation >= this.maxStagnation
      ) {
        break;
      }
      if (feedback && t1 - t0 > interval) {
        if (feedback(this)) break; // stop if feedback() returns true
        t0 = t1;
      }
      this.nextGeneration();
    }
  }

  measureFitness(): void {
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
    this.log.add(
      performance.now() / 1000 - this.startTime,
      this.bestFitness,
      avgFitness,
    );
  }

  nextGeneration(): void {
    const count = this.candidates.length;
    const candidates: DNA[] = [];
    const selector = this.selection;
    selector.reset(this.filterThreshold(this.candidates));

    if (this.elitism > 0) {
      candidates.push(...this.hallOfFame.get(this.elitism));
    }

    while (candidates.length < count) {
      const picked = selector.pick(2);
      let dna1 = picked[0]!;
      let dna2 = picked[1]!;
      dna1 = dna1.copy();
      dna2 = dna2.copy();
      this.recombine(dna1, dna2);
      this.mutateBoth(dna1, dna2);
      candidates.push(dna1);
      candidates.push(dna2);
    }
    this.candidates = candidates;
  }

  filterThreshold(candidates: DNA[]): DNA[] {
    if (this.threshold > 0.0) {
      return thresholdFilter(candidates, this.bestFitness, this.threshold);
    }
    return candidates;
  }

  recombine(dna1: DNA, dna2: DNA): void {
    if (this.rng.random() < this.crossoverRate) {
      this.mate.recombine(dna1, dna2);
    }
  }

  // PORT: named `mutateBoth` to avoid clashing with the `Mutate.mutate` shape;
  // mirrors GeneticOptimizer.mutate(dna1, dna2).
  mutateBoth(dna1: DNA, dna2: DNA): void {
    this.mutation.mutate(dna1, this.mutationRate);
    this.mutation.mutate(dna2, this.mutationRate);
  }
}

export function convNegativeWeights(weights: Iterable<number>): number[] {
  // random.choices does not accept negative values: -100 -> 1/100, -10 -> 1/10
  const out: number[] = [];
  for (const w of weights) out.push(w === 0.0 ? 0.0 : 1.0 / Math.abs(w));
  return out;
}

/** Selection by fitness values. */
export class RouletteSelection extends Selection {
  protected _candidates: DNA[] = [];
  protected _weights: number[] = [];
  protected _negativeValues: boolean;

  constructor(
    negativeValues = false,
    protected rng: Random = defaultRandom,
  ) {
    super();
    this._negativeValues = Boolean(negativeValues);
  }

  reset(candidates: Iterable<DNA>): void {
    // dna.fitness is not None here!
    this._candidates = [...candidates];
    if (this._negativeValues) {
      this._weights = convNegativeWeights(
        this._candidates.map((dna) => dna.fitness as number),
      );
    } else {
      this._weights = this._candidates.map((dna) => dna.fitness as number);
    }
  }

  pick(count: number): DNA[] {
    return this.rng.choices(this._candidates, this._weights, count);
  }
}

/** Selection by rank of fitness. */
export class RankBasedSelection extends RouletteSelection {
  override reset(candidates: Iterable<DNA>): void {
    // dna.fitness is not None here!
    this._candidates = [...candidates];
    this._candidates.sort(
      (a, b) => (a.fitness as number) - (b.fitness as number),
    );
    // weight of best_fitness == len(strands) and decreases until 1 for the
    // least fitness
    this._weights = range(1, this._candidates.length + 1);
  }
}

/** Selection by choosing the best of a certain count of candidates. */
export class TournamentSelection extends Selection {
  private _candidates: DNA[] = [];
  private candidatesCount: number;

  constructor(
    candidates: number,
    private rng: Random = defaultRandom,
  ) {
    super();
    this.candidatesCount = candidates;
  }

  reset(candidates: Iterable<DNA>): void {
    this._candidates = [...candidates];
  }

  pick(count: number): DNA[] {
    const result: DNA[] = [];
    for (let i = 0; i < count; i++) {
      const values: DNA[] = [];
      for (let j = 0; j < this.candidatesCount; j++) {
        values.push(this.rng.choice(this._candidates));
      }
      values.sort((a, b) => (a.fitness as number) - (b.fitness as number));
      result.push(values[values.length - 1]!);
    }
    return result;
  }
}

/** Mirrors `round(v, 4)` for the FloatDNA string representation. */
function pyRound4(v: number): number {
  return Math.round(v * 1e4) / 1e4;
}
