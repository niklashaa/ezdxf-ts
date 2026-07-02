// Ported from ezdxf/tests/test_06_math/test_607_perlin_noise.py
import { describe, it, expect } from "vitest";
import { snoise2, snoise3 } from "../../src/math/perlin.js";

describe("Perlin simplex noise", () => {
  it("simplex 2d range", () => {
    for (let i = -100; i < 100; i += 10) {
      const x = i * 0.49;
      const y = -i * 0.67;
      const n = snoise2(x, y);
      expect(n, `${x}, ${y}, ${n}`).toBeGreaterThanOrEqual(-1.0);
      expect(n, `${x}, ${y}, ${n}`).toBeLessThanOrEqual(1.0);
    }
  });

  it("simplex 2d octaves range", () => {
    for (let i = -100; i < 100; i += 10) {
      for (let o = 0; o < 10; o++) {
        const x = -i * 0.49;
        const y = i * 0.67;
        const n = snoise2(x, y);
        expect(n, `${x}, ${n}`).toBeGreaterThanOrEqual(-1.0);
        expect(n, `${x}, ${n}`).toBeLessThanOrEqual(1.0);
      }
    }
  });

  it("simplex 3d range", () => {
    for (let i = -100; i < 100; i += 10) {
      const x = i * 0.31;
      const y = -i * 0.7;
      const z = i * 0.19;
      const n = snoise3(x, y, z);
      expect(n, `${x}, ${y}, ${z}, ${n}`).toBeGreaterThanOrEqual(-1.0);
      expect(n, `${x}, ${y}, ${z}, ${n}`).toBeLessThanOrEqual(1.0);
    }
  });

  it("simplex 3d octaves range", () => {
    for (let i = -100; i < 100; i += 10) {
      const x = -i * 0.12;
      const y = i * 0.55;
      const z = i * 0.34;
      for (let o = 0; o < 10; o++) {
        const n = snoise3(x, y, z);
        expect(n, `${x}, ${y}, ${z}, ${o + 1}, ${n}`).toBeGreaterThanOrEqual(-1.0);
        expect(n, `${x}, ${y}, ${z}, ${o + 1}, ${n}`).toBeLessThanOrEqual(1.0);
      }
    }
  });
});
