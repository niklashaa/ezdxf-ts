// Ported from ezdxf/tests/test_08_addons/test_817_genetic_algorithm.py
//
// PORT notes:
// - Python reads the global `random` module; here randomness is threaded via an
//   injectable `Random` (rng.ts). Tests that need determinism construct a
//   seeded `LCGRandom` and inject it. The LCG does NOT reproduce CPython's exact
//   integer/permutation sequences, so RNG-dependent tests assert the same
//   STRUCTURAL invariants upstream cares about (valid ranges, lengths, set
//   sizes, "max weighted heavier than min", generation count, fitness > x),
//   never hard-coded random-derived values.
import { describe, it, expect } from "vitest";
import { expectApprox, expectVecApprox } from "../helpers.js";
import { LCGRandom } from "../../src/addons/rng.js";
import * as ga from "../../src/addons/geneticAlgorithm.js";
import { Packer, AbstractPacker } from "../../src/addons/binpacking.js";

const MEDIUM_BOX: [string, number, number, number, number] = [
  "medium-box",
  11.0,
  8.5,
  5.5,
  70.0,
];

function makePacker(): Packer {
  const packer = new Packer();
  packer.addItem("50g [powder 1]", 3.937, 1.9685, 1.9685, 1);
  packer.addItem("50g [powder 2]", 3.937, 1.9685, 1.9685, 2);
  packer.addItem("50g [powder 3]", 3.937, 1.9685, 1.9685, 3);
  packer.addItem("250g [powder 4]", 7.874, 3.937, 1.9685, 4);
  packer.addItem("250g [powder 5]", 7.874, 3.937, 1.9685, 5);
  packer.addItem("250g [powder 6]", 7.874, 3.937, 1.9685, 6);
  packer.addItem("250g [powder 7]", 7.874, 3.937, 1.9685, 7);
  packer.addItem("250g [powder 8]", 7.874, 3.937, 1.9685, 8);
  packer.addItem("250g [powder 9]", 7.874, 3.937, 1.9685, 9);
  return packer;
}

describe("TestFloatDNAZeroOne", () => {
  it("init value", () => {
    const dna = new ga.FloatDNA(Array(20).fill(1.0));
    expect([...dna].every((v) => v === 1.0)).toBe(true);
  });

  it.each([-0.1, 1.1])("init value is valid (%f)", (value) => {
    expect(() => new ga.FloatDNA(Array(20).fill(value))).toThrow();
  });

  it("flip mutate at", () => {
    const dna = new ga.FloatDNA([0, 0.1, 0.2, 0.3, 0.4]);
    for (let index = 0; index < 5; index++) dna.flipMutateAt(index);
    expectVecApprox([...dna] as number[], [1.0, 0.9, 0.8, 0.7, 0.6]);
  });

  it("iter", () => {
    const dna = new ga.FloatDNA(Array(20).fill(1.0));
    expect([...dna].length).toBe(20);
  });

  it("reset data", () => {
    const dna = new ga.FloatDNA(Array(20).fill(0.0));
    dna.reset(Array(20).fill(0.5));
    expect(dna.length).toBe(20);
    expect(dna.at(7)).toBe(0.5);
  });

  it.each([
    [[0, 0, -1]],
    [[2, 2, 2, 2, 2]],
  ])("reset data checks validity (%j)", (values) => {
    const dna = new ga.FloatDNA([]);
    expect(() => dna.reset(values)).toThrow();
  });

  it("new random dna", () => {
    const dna = ga.FloatDNA.random(20, new LCGRandom(1));
    expect(dna.length).toBe(20);
    expect(new Set([...dna]).size).toBeGreaterThan(10);
  });

  it("subscription setter", () => {
    const dna = new ga.FloatDNA(Array(20).fill(0.0));
    dna.setSlice(-3, undefined, [0.1, 0.2, 0.3]);
    expect(dna.length).toBe(20);
    expectVecApprox(dna.slice(-3) as number[], [0.1, 0.2, 0.3]);
    expectApprox(
      ([...dna] as number[]).reduce((a, b) => a + b, 0),
      0.6,
    );
  });
});

describe("TestBitDNA", () => {
  it("init value", () => {
    const dna = new ga.BitDNA(Array(20).fill(1));
    expect([...dna].every((v) => v === true)).toBe(true);
  });

  it("reset data", () => {
    const dna = new ga.BitDNA(Array(20).fill(1));
    dna.reset(Array(20).fill(false));
    expect(dna.length).toBe(20);
    expect(dna.at(7)).toBe(false);
  });

  it("new random dna", () => {
    const dna = ga.BitDNA.random(20, new LCGRandom(1));
    expect(dna.length).toBe(20);
    expect(new Set([...dna]).size).toBe(2);
  });

  it("subscription setter", () => {
    const dna = new ga.BitDNA(Array(20).fill(1));
    dna.setSlice(-3, undefined, [false, false, false]);
    expect(dna.length).toBe(20);
    expect(dna.slice(-4)).toEqual([true, false, false, false]);
  });
});

describe("TestUniqueIntDNA", () => {
  it("init value", () => {
    const dna = new ga.UniqueIntDNA(10);
    expect(dna.isValid).toBe(true);
    expect([...dna]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("init values", () => {
    const dna = new ga.UniqueIntDNA([0, 1, 2, 3]);
    expect(dna.isValid).toBe(true);
    expect([...dna]).toEqual([0, 1, 2, 3]);
  });

  it("init invalid values", () => {
    expect(() => new ga.UniqueIntDNA([0, 1, 2, 2])).toThrow(TypeError);
  });

  it("reset data", () => {
    const dna = new ga.UniqueIntDNA(10);
    dna.reset([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
    expect(dna.length).toBe(10);
    expect(dna.isValid).toBe(true);
    expect(dna.at(0)).toBe(9);
    expect(dna.at(9)).toBe(0);
  });

  it("new random dna", () => {
    const dna = ga.UniqueIntDNA.random(10, new LCGRandom(1));
    expect(dna.length).toBe(10);
    expect(dna.isValid).toBe(true);
  });

  it("subscription setter", () => {
    const dna = new ga.UniqueIntDNA(10);
    dna.setSlice(-3, undefined, [1, 2, 3]);
    expect(dna.length).toBe(10);
    expect(dna.slice(-4)).toEqual([6, 1, 2, 3]);
    expect(dna.isValid).toBe(false);
  });

  it("recombine dna ocx1 preserves order", () => {
    const dna1 = new ga.UniqueIntDNA(10); // 0, 1, 2, 3, ...
    const dna2 = new ga.UniqueIntDNA(10);
    dna2.data.reverse(); // 9, 8, 7, 6, ...
    ga.recombineDnaOcx1(dna1, dna2, 0, 3);
    expect([...dna1]).toEqual([9, 8, 7, 0, 1, 2, 3, 4, 5, 6]);
    expect([...dna2]).toEqual([0, 1, 2, 9, 8, 7, 6, 5, 4, 3]);
  });

  it.each([
    [0, 3],
    [3, 7],
    [7, 9],
    [0, 9],
  ])("random recombine dna ocx1 (%i, %i)", (i1, i2) => {
    // PORT: seed chosen so every ordered-crossover range mutates both DNAs
    // (upstream relies on unseeded CPython randomness for the same invariant).
    const rng = new LCGRandom(1);
    const dna1 = ga.UniqueIntDNA.random(10, rng);
    const dna2 = ga.UniqueIntDNA.random(10, rng);
    const copy1 = dna1.copy();
    const copy2 = dna2.copy();
    ga.recombineDnaOcx1(dna1, dna2, i1, i2);
    expect(dna1.isValid).toBe(true);
    expect(dna2.isValid).toBe(true);
    expect(copy1.isEqual(dna1)).toBe(false);
    expect(copy2.isEqual(dna2)).toBe(false);
  });

  it.each([
    [0, 0],
    [8, 8],
    [9, 9],
    [10, 11],
  ])("recombine dna ocx1 without change (%i, %i)", (i1, i2) => {
    const rng = new LCGRandom(7);
    const dna1 = ga.UniqueIntDNA.random(10, rng);
    const dna2 = ga.UniqueIntDNA.random(10, rng);
    const copy1 = dna1.copy();
    const copy2 = dna2.copy();
    ga.recombineDnaOcx1(dna1, dna2, i1, i2);
    expect(copy1.isEqual(dna1)).toBe(true);
    expect(copy2.isEqual(dna2)).toBe(true);
  });
});

describe("TestIntegerDNA", () => {
  it("init value", () => {
    const dna = new ga.IntegerDNA([0, 1, 2, 3, 4], 5);
    expect(dna.isValid).toBe(true);
    expect(Math.max(...([...dna] as number[]))).toBeLessThan(5);
  });

  it("init invalid data", () => {
    expect(() => new ga.IntegerDNA([0, 1, 2, 3, 5], 5)).toThrow(TypeError);
  });

  it("flip mutate at", () => {
    const dna = new ga.IntegerDNA([0, 1, 2, 3, 4], 5);
    for (let index = 0; index < 5; index++) dna.flipMutateAt(index);
    expect([...dna]).toEqual([4, 3, 2, 1, 0]);
  });

  it("reset data", () => {
    const dna = new ga.IntegerDNA([0, 1, 2, 3, 4, 0, 1, 2, 3, 4], 5);
    dna.reset([4, 3, 2, 1, 0, 1, 2, 3, 2, 1]);
    expect(dna.length).toBe(10);
    expect(dna.isValid).toBe(true);
    expect(dna.at(0)).toBe(4);
    expect(dna.at(9)).toBe(1);
  });

  it("new random dna", () => {
    const dna = ga.IntegerDNA.random(10, 5, new LCGRandom(1));
    expect(dna.length).toBe(10);
    expect(dna.isValid).toBe(true);
  });
});

describe("TestHallOfFame", () => {
  const makeCandidates = (): ga.BitDNA[] => {
    const s: ga.BitDNA[] = [];
    for (let fitness = 1; fitness < 10; fitness++) {
      const dna = ga.BitDNA.random(5, new LCGRandom(fitness));
      dna.fitness = 0.1 * fitness;
      s.push(dna);
    }
    return s;
  };

  it("build", () => {
    const hof = new ga.HallOfFame(3);
    for (const dna of makeCandidates()) hof.add(dna);
    expectVecApprox(
      [...hof].map((dna) => dna.fitness as number),
      [0.9, 0.8, 0.7],
    );
  });

  it("get n best", () => {
    const hof = new ga.HallOfFame(3);
    for (const dna of makeCandidates()) hof.add(dna);
    const result = hof.get(2);
    expectApprox(result[0]!.fitness as number, 0.9);
    expectApprox(result[1]!.fitness as number, 0.8);
  });

  it("get n best negative values", () => {
    const candidates = makeCandidates();
    for (const dna of candidates) dna.fitness = -(dna.fitness as number);
    const hof = new ga.HallOfFame(3);
    for (const dna of candidates) hof.add(dna);
    const result = hof.get(2);
    expectApprox(result[0]!.fitness as number, -0.1);
    expectApprox(result[1]!.fitness as number, -0.2);
  });

  it("purge", () => {
    const hof = new ga.HallOfFame(3);
    for (const dna of makeCandidates()) hof.add(dna);
    hof.purge();
    expect(
      (hof as unknown as { _uniqueEntries: Map<number, unknown> })
        ._uniqueEntries.size,
    ).toBe(3);
  });
});

it("reverse mutate", () => {
  const dna = new ga.UniqueIntDNA(10);
  const mutate = new ga.ReverseMutate(3, new LCGRandom(3));
  mutate.mutate(dna, 1.0);
  expect([...dna]).not.toEqual([...new ga.UniqueIntDNA(10)]);
  expect(new Set([...dna]).size).toBe(10);
});

it("scramble mutate", () => {
  const dna = new ga.UniqueIntDNA(10);
  const mutate = new ga.ScrambleMutate(5, new LCGRandom(5));
  mutate.mutate(dna, 1.0);
  expect([...dna]).not.toEqual([...new ga.UniqueIntDNA(10)]);
  expect(new Set([...dna]).size).toBe(10);
});

it("tournament selection", () => {
  const candidates: ga.UniqueIntDNA[] = [];
  for (let i = 0; i < 10; i++) candidates.push(new ga.UniqueIntDNA(10));
  candidates.forEach((dna, index) => (dna.fitness = index));
  const selection = new ga.TournamentSelection(2, new LCGRandom(1));
  selection.reset(candidates);

  let result = selection.pick(2);
  expect(result.length).toBe(2);

  result = selection.pick(3);
  expect(result.length).toBe(3);
});

// PORT: TestRouletteSelection + TestRankBasedSelection(TestRouletteSelection).
// Seeded LCGRandom(42) mirrors Python's `random.seed(42)`; the assertion stays
// structural (dna_max picked more than dna_min in more than one of 4 rounds),
// exactly as upstream.
describe.each([
  ["RouletteSelection", ga.RouletteSelection],
  ["RankBasedSelection", ga.RankBasedSelection],
])("%s", (_name, SELECTOR) => {
  it.each([
    [1, 10000],
    [-10000, -1],
  ])("weights (low=%i, high=%i)", (low, high) => {
    // PORT: seed this too so the whole test consumes zero Math.random — the two
    // DNAs are just placeholders whose fitness is overwritten below, but keeping
    // every draw seeded makes the suite fully deterministic under parallel runs.
    const [dnaMax, dnaMin] = ga.BitDNA.nRandom(2, 10, new LCGRandom(0));
    dnaMax!.fitness = high;
    dnaMin!.fitness = low;
    const selector = new SELECTOR(high < 0, new LCGRandom(42));
    selector.reset([dnaMax!, dnaMin!]);
    let count = 0;
    for (let r = 0; r < 4; r++) {
      const values = selector.pick(20);
      const cMax = values.filter((v) => v === dnaMax).length;
      const cMin = values.filter((v) => v === dnaMin).length;
      if (cMax > cMin) count += 1;
    }
    expect(count).toBeGreaterThan(1);
  });
});

it("two point crossover", () => {
  const dna1 = new ga.BitDNA(Array(20).fill(false));
  const dna2 = new ga.BitDNA(Array(20).fill(true));
  ga.recombineDna2pcx(dna1, dna2, 7, 11);
  expect(dna1.slice(0, 7)).toEqual(Array(7).fill(false));
  expect(dna1.slice(7, 11)).toEqual(Array(4).fill(true));
  expect(dna1.slice(11)).toEqual(Array(9).fill(false));
  expect(dna2.slice(0, 7)).toEqual(Array(7).fill(true));
  expect(dna2.slice(7, 11)).toEqual(Array(4).fill(false));
  expect(dna2.slice(11)).toEqual(Array(9).fill(true));
});

describe("TestThresholdFilter", () => {
  const makeCandidates = (): ga.BitDNA[] =>
    Array.from({ length: 100 }, () => new ga.BitDNA([]));

  it("positive values", () => {
    const candidates = makeCandidates();
    candidates.forEach((c, fitness) => (c.fitness = fitness));
    const filtered = ga.thresholdFilter(candidates, 99, 0.1);
    expect(filtered.length).toBe(90);
  });

  it("negative values", () => {
    const candidates = makeCandidates();
    candidates.forEach((c, fitness) => (c.fitness = -fitness));
    const filtered = ga.thresholdFilter(candidates, 0.0, 0.1);
    expect(filtered.length).toBe(90);
  });
});

class DummyEvaluator extends ga.Evaluator {
  packer: AbstractPacker;
  constructor(packer: AbstractPacker) {
    super();
    this.packer = packer;
  }
  evaluate(_dna: ga.DNA): number {
    return 0.5;
  }
  runPacker(_dna: ga.DNA): AbstractPacker {
    const packer = this.packer.copy();
    packer.pack();
    return packer;
  }
}

describe("TestGeneticOptimizer", () => {
  it("init", () => {
    const packer = makePacker();
    const driver = new ga.GeneticOptimizer(
      packer as unknown as ga.Evaluator,
      100,
    );
    expect(driver.isExecuted).toBe(false);
  });

  it("init invalid max runs", () => {
    const packer = makePacker();
    expect(
      () => new ga.GeneticOptimizer(packer as unknown as ga.Evaluator, 0),
    ).toThrow();
  });

  it("can only run once", () => {
    const packer = makePacker();
    const evaluator = new DummyEvaluator(packer);
    const optimizer = new ga.GeneticOptimizer(evaluator, 100);
    optimizer.execute();
    expect(optimizer.isExecuted).toBe(true);
    expect(() => optimizer.execute()).toThrow(TypeError);
  });

  it("execution", () => {
    const packer = makePacker();
    packer.addBin(...MEDIUM_BOX);
    const evaluator = new DummyEvaluator(packer);
    const optimizer = new ga.GeneticOptimizer(evaluator, 10, 1.0, new LCGRandom(1));
    optimizer.addCandidates(
      ga.BitDNA.nRandom(20, packer.items.length, new LCGRandom(2)),
    );
    optimizer.execute();
    expect(optimizer.generation).toBe(10);
    expect(optimizer.bestFitness).toBeGreaterThan(0.1);

    // Get best packer of SubSetEvaluator:
    const bestPacker = evaluator.runPacker(optimizer.bestDna);
    expect(bestPacker.bins[0]!.items.length).toBeGreaterThan(1);
  });
});
