// Ported from ezdxf/tests/test_05_tools/test_542_itertools.py
//
// Covers take2 and pairwise generators in src/tools/utils.ts.
import { describe, it, expect } from "vitest";
import { take2, pairwise } from "../../src/tools/utils";

describe("take2", () => {
  it("empty list", () => {
    expect([...take2([])].length).toBe(0);
  });

  it("1 item", () => {
    expect([...take2([1])].length).toBe(0);
  });

  it("2 items", () => {
    expect([...take2([1, 2])]).toEqual([[1, 2]]);
  });

  it("3 items", () => {
    expect([...take2([1, 2, 3])]).toEqual([[1, 2]]);
  });

  it("4 items", () => {
    expect([...take2([1, 2, 3, 4])]).toEqual([
      [1, 2],
      [3, 4],
    ]);
  });
});

describe("pairwise open", () => {
  it("empty list", () => {
    expect([...pairwise([])].length).toBe(0);
  });

  it("1 item", () => {
    expect([...pairwise([1])].length).toBe(0);
  });

  it("2 items", () => {
    expect([...pairwise([1, 2])]).toEqual([[1, 2]]);
  });

  it("3 items", () => {
    expect([...pairwise([1, 2, 3])]).toEqual([
      [1, 2],
      [2, 3],
    ]);
  });
});

describe("pairwise close", () => {
  it("empty list", () => {
    expect([...pairwise([], true)].length).toBe(0);
  });

  it("1 item", () => {
    expect([...pairwise([1], true)].length).toBe(0);
  });

  it("2 items", () => {
    expect([...pairwise([1, 2], true)]).toEqual([
      [1, 2],
      [2, 1],
    ]);
  });

  it("3 items", () => {
    expect([...pairwise([1, 2, 3], true)]).toEqual([
      [1, 2],
      [2, 3],
      [3, 1],
    ]);
  });
});
