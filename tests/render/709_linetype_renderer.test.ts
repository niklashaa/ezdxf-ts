// Ported from ezdxf/tests/test_07_render/test_709_linetype_renderer.py
import { it, expect } from "vitest";
import { Vec3 } from "../../src/math/index.js";
import { LineTypeRenderer } from "../../src/render/linetypes.js";

function segEqual(
  seg: readonly [Vec3, Vec3],
  a: readonly number[],
  b: readonly number[],
): boolean {
  return seg[0].isclose(a) && seg[1].isclose(b);
}

it("line type solid", () => {
  const ltr = new LineTypeRenderer([]);
  expect(ltr.isSolid).toBe(true);
  const result = [...ltr.lineSegment([0, 0], [5, 0])];
  expect(result.length).toBe(1);
  expect(segEqual(result[0]!, [0, 0], [5, 0])).toBe(true);
});

it("line start is end", () => {
  const ltr = new LineTypeRenderer([]);
  const result = [...ltr.lineSegment([0, 0], [0, 0])];
  expect(result.length).toBe(1);
  expect(segEqual(result[0]!, [0, 0], [0, 0])).toBe(true);
});

it("dashed line 2", () => {
  const ltr = new LineTypeRenderer([1, 1]);
  const result = [...ltr.lineSegment([0, 0], [2, 0])];
  expect(result.length).toBe(1);
  expect(segEqual(result[0]!, [0, 0], [1, 0])).toBe(true);
});

it("dashed line 4", () => {
  const ltr = new LineTypeRenderer([1, 1]);
  const result = [...ltr.lineSegment([0, 0], [4, 0])];
  expect(result.length).toBe(2);
  expect(segEqual(result[0]!, [0, 0], [1, 0])).toBe(true);
  // 1,0 -> 2,0 is a gap
  expect(segEqual(result[1]!, [2, 0], [3, 0])).toBe(true);
});

it("dash dot 2x render issue", () => {
  // DASHDOTX2 (0, 0) -> (20, 0)
  const ltr = new LineTypeRenderer([2.0, 0.2, 0.1, 0.2]);
  const result = [...ltr.lineSegment([0, 0], [20, 0])];
  const lastSegment = result[result.length - 1]!;
  // Last segment is very, very short:
  expect(lastSegment[0].isclose(lastSegment[1])).toBe(true);
});
