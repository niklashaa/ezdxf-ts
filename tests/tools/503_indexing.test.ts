// Ported from ezdxf/tests/test_05_tools/test_503_indexing.py
//
// Covers src/tools/indexing.ts (Index). Python slice notation `list[a:b:c]` has
// no TS literal, so expected slices are computed with a small pySlice helper
// that mirrors CPython slice.indices semantics via the same Slice class.
import { describe, it, expect } from "vitest";
import { Index, Slice } from "../../src/tools/indexing";

// Helper replicating Python `list[start:stop:step]` on a number[].
function pySlice(
  list: number[],
  start: number | null,
  stop: number | null = null,
  step: number | null = null,
): number[] {
  const [s, e, st] = new Slice(start, stop, step).indices(list.length);
  const out: number[] = [];
  if (st > 0) {
    for (let i = s; i < e; i += st) out.push(list[i]!);
  } else {
    for (let i = s; i > e; i += st) out.push(list[i]!);
  }
  return out;
}

const checkList = () => Array.from({ length: 100 }, (_, i) => i);

it("item index", () => {
  const index = new Index(5);
  expect(index.index(2)).toBe(2);
  expect(index.index(7)).toBe(7); // IndexError if used in sequences
  expect(index.index(0)).toBe(0);
  expect(index.index(-1)).toBe(4);
  expect(index.index(-5)).toBe(0);
  expect(index.index(-6)).toBe(-1); // IndexError if used in sequences
});

it("slicing ascending order", () => {
  const list = checkList();
  const i = new Index(list);
  expect(i.slicing(1000)).toEqual(pySlice(list, null, 1000)); // list[:1000]
  expect(i.slicing(10, 50)).toEqual(pySlice(list, 10, 50));
  expect(i.slicing(10, 50, 3)).toEqual(pySlice(list, 10, 50, 3));
  expect(i.slicing(10, 50, -3)).toEqual(pySlice(list, 10, 50, -3));
  expect(i.slicing(10, -30)).toEqual(pySlice(list, 10, -30));
  expect(i.slicing(-70, -30, 7)).toEqual(pySlice(list, -70, -30, 7));
  expect(i.slicing(-70, -30, -7)).toEqual(pySlice(list, -70, -30, -7));
});

it("errors", () => {
  const i = new Index(100);
  expect(() => i.slicing(10, 50, 0)).toThrow(); // ValueError -> native Error
  // PORT: Python IndexError -> RangeError.
  expect(() => i.index(100, RangeError)).toThrow(RangeError);
  expect(() => i.index(-101, RangeError)).toThrow(RangeError);
});

it("slicing descending order", () => {
  const list = checkList();
  const i = new Index(list);
  expect(i.slicing(50, 10, -1)).toEqual(pySlice(list, 50, 10, -1));
  expect(i.slicing(50, 10, -7)).toEqual(pySlice(list, 50, 10, -7));
  expect(i.slicing(50, 10, 1)).toEqual(pySlice(list, 50, 10, 1));
  expect(i.slicing(-1, -10, -1)).toEqual(pySlice(list, -1, -10, -1));
  expect(i.slicing(-1, -10, -3)).toEqual(pySlice(list, -1, -10, -3));
});
