// Ported from ezdxf/tests/test_06_math/test_666_wgs84_transform.py
// PORT: upstream also parametrizes a Cython variant
// (test_common_WGS84_projection_cython); dropped — only the pure-Python path
// exists here.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import {
  gpsToWorldMercator,
  worldMercatorToGps,
} from "../../src/math/construct.js";

const DATA: [Vec2, Vec2][] = [
  [new Vec2(15, 47), new Vec2(1669792.36, 5910809.62)],
  [new Vec2(-15, 47), new Vec2(-1669792.36, 5910809.62)],
  [new Vec2(15, -47), new Vec2(1669792.36, -5910809.62)],
  [new Vec2(-15, -47), new Vec2(-1669792.36, -5910809.62)],
  [new Vec2(0, 0), new Vec2(0, 0)],
];

describe("WGS84 projection", () => {
  it.each(DATA)("common WGS84 projection (%o)", (deg, coords) => {
    const projected = new Vec2(gpsToWorldMercator(deg.x, deg.y));
    expect(projected.round(2).isclose(coords)).toBe(true);
    // inverse projection
    expect(new Vec2(worldMercatorToGps(projected.x, projected.y)).isclose(deg)).toBe(
      true,
    );
  });
});
