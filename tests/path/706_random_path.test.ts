// Port of upstream/tests/test_07_render/test_706_random_path.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
//
// PORT: upstream imports `random_2d_path` / `random_3d_path` from
// `ezdxf.render` (render/curves.py). That render module is not part of this
// bundle, and — more importantly — it draws from Python's global `random`
// module, which cannot be reproduced bit-for-bit in TypeScript. Per the port
// plan, the two generators are reimplemented here as local helpers backed by a
// *seeded* deterministic PRNG (a mulberry32 LCG) in place of `random.random()`,
// so the statistical assertions (distinct points) are reproducible.
import { it, expect } from "vitest";
import { Vec2, Vec3, Matrix44, snoise2 } from "../../src/math/index.js";

/** Seeded mulberry32 PRNG standing in for Python's random.random(). */
function makeRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rnd(random: () => number, maxValue: number): number {
  return maxValue / 2.0 - random() * maxValue;
}

function rndPerlin(maxValue: number, walker: Vec2 | Vec3): number {
  const r = snoise2(walker.x, walker.y);
  return maxValue / 2.0 - r * maxValue;
}

function* random2dPath(
  random: () => number,
  steps = 100,
  maxStepSize = 1.0,
  maxHeading = Math.PI / 2,
  retarget = 20,
): IterableIterator<Vec2> {
  const max = maxStepSize * steps;
  const nextGlobalTarget = (): Vec2 => new Vec2(rnd(random, max), rnd(random, max));
  let walker = new Vec2(0, 0);
  let target = nextGlobalTarget();
  for (let i = 0; i < steps; i++) {
    if (i % retarget === 0) {
      target = target.add(nextGlobalTarget());
    }
    const angle = target.sub(walker).angle;
    const heading = angle + rndPerlin(maxHeading, walker);
    const length = maxStepSize * random();
    walker = walker.add(Vec2.fromAngle(heading, length));
    yield walker;
  }
}

function* random3dPath(
  random: () => number,
  steps = 100,
  maxStepSize = 1.0,
  maxHeading = Math.PI / 2.0,
  maxPitch = Math.PI / 8.0,
  retarget = 20,
): IterableIterator<Vec3> {
  const max = maxStepSize * steps;
  const nextGlobalTarget = (): Vec3 =>
    new Vec3(rnd(random, max), rnd(random, max), rnd(random, max));
  let walker = new Vec3();
  let target = nextGlobalTarget();
  for (let i = 0; i < steps; i++) {
    if (i % retarget === 0) {
      target = target.add(nextGlobalTarget());
    }
    const angle = target.sub(walker).angle;
    const length = maxStepSize * random();
    const headingAngle = angle + rndPerlin(maxHeading, walker);
    const nextStep = Vec3.fromAngle(headingAngle, length);
    const pitchAngle = rndPerlin(maxPitch, walker);
    walker = walker.add(Matrix44.xRotate(pitchAngle).transform(nextStep));
    yield walker;
  }
}

it("test random_2d_path", () => {
  const points = [...random2dPath(makeRandom(0xc0ffee), 100)];
  expect(points.length).toBe(100);
  const unique = new Set(points.map((p) => `${p.x},${p.y}`));
  expect(unique.size).toBeGreaterThan(97);
});

it("test random_3d_path", () => {
  const points = [...random3dPath(makeRandom(0x1234abcd), 100)];
  expect(points.length).toBe(100);
  const unique = new Set(points.map((p) => `${p.x},${p.y},${p.z}`));
  expect(unique.size).toBeGreaterThan(97);
});
