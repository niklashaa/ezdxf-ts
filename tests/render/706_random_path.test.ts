// Ported from ezdxf/tests/test_07_render/test_706_random_path.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
//
// PORT note: Python `set(points)` dedups by Vec value (Vec.__hash__/__eq__);
// JS Set of Vec objects would dedup by reference. To mirror the value-based
// distinctness the test checks, points are keyed by their coordinates.
import { describe, it, expect } from "vitest";
import { random2dPath, random3dPath } from "../../src/render/curves.js";
import type { Vec2, Vec3 } from "../../src/math/index.js";

function distinctCount(points: Array<Vec2 | Vec3>): number {
  return new Set(points.map((p) => [...p].join(","))).size;
}

describe("random path", () => {
  it("random 2d path", () => {
    const points = [...random2dPath(100)];
    expect(points.length).toBe(100);
    expect(distinctCount(points)).toBeGreaterThan(97);
  });

  it("random 3d path", () => {
    const points = [...random3dPath(100)];
    expect(points.length).toBe(100);
    expect(distinctCount(points)).toBeGreaterThan(97);
  });
});
