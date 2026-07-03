//  Copyright (c) 2021-2022, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/tools/difftags.py — diff two `Tags` sequences and report the
// insert/delete/replace/equal operations. See CONVENTIONS.md.
//
// PORT: upstream relies on the CPython stdlib `difflib.SequenceMatcher`. There
// is no JS equivalent, so the parts used here (`get_opcodes` via
// `get_matching_blocks` / `find_longest_match`) are ported verbatim as a small
// internal `SequenceMatcher` further below.

import { Tags } from "../lldxf/tags.js";
import { DXFTag, DXFVertex } from "../lldxf/types.js";
import { pyRound } from "../python.js";

// PORT: `enum.Enum` with `enum.auto()` — plain (non-int) members compared by
// identity. A numeric enum starting at 1 mirrors `auto()`'s 1..n values; the
// values themselves are never inspected, only compared.
export enum OpCode {
  replace = 1,
  delete,
  insert,
  equal,
}

// PORT: upstream `Operation(NamedTuple)` with fields (opcode, i1, i2, j1, j2).
// Represented as a readonly tuple; upstream tests compare against plain
// `(opcode, i1, i2, j1, j2)` tuples, which a NamedTuple equals.
export type Operation = readonly [OpCode, number, number, number, number];

const CONVERT: Record<RawOpcodeTag, OpCode> = {
  replace: OpCode.replace,
  delete: OpCode.delete,
  insert: OpCode.insert,
  equal: OpCode.equal,
};

function* convertOpcodes(opcodes: Iterable<RawOpcode>): IterableIterator<Operation> {
  for (const [tag, i1, i2, j1, j2] of opcodes) {
    yield [CONVERT[tag], i1, i2, j1, j2];
  }
}

/** PORT: `round(d, ndigits)` uses banker's rounding, hence `pyRound`. */
export function* roundTags(tags: Tags, ndigits: number): IterableIterator<DXFTag> {
  for (const tag of tags) {
    if (tag instanceof DXFVertex) {
      yield new DXFVertex(
        tag.code,
        (tag.value as readonly number[]).map((d) => pyRound(d, ndigits)),
      );
    } else if (typeof tag.value === "number") {
      // PORT: upstream guards on `isinstance(tag.value, float)`. JS has no
      // int/float split, but rounding an integer to `ndigits` is a no-op, so
      // rounding every numeric value is behaviourally identical.
      yield new DXFTag(tag.code, pyRound(tag.value, ndigits));
    } else {
      yield tag;
    }
  }
}

export function* diffTags(
  a: Tags,
  b: Tags,
  ndigits?: number,
): IterableIterator<Operation> {
  if (ndigits !== undefined) {
    a = new Tags([...roundTags(a, ndigits)]);
    b = new Tags([...roundTags(b, ndigits)]);
  }
  const sequencer = new SequenceMatcher(a, b);
  yield* convertOpcodes(sequencer.getOpcodes());
}

/**
 * PORT: upstream `print_diff` writes to stdout. This returns the rendered lines
 * so callers can print or assert on them.
 */
export function diffReport(
  a: Tags,
  b: Tags,
  operations: Iterable<Operation>,
): string[] {
  const out: string[] = [];
  for (const [opcode, i1, i2, j1, j2] of operations) {
    if (opcode === OpCode.insert) {
      for (const t1 of b.slice(j1, j2)) {
        out.push(`insert a[${i1}:${i2}]: ${t1.toString()}`);
      }
    } else if (opcode === OpCode.replace) {
      a.slice(i1, i2).forEach((t1, offset) => {
        out.push(`replace a[${i1 + offset}]: ${t1.toString()}`);
      });
      b.slice(j1, j2).forEach((t2, offset) => {
        out.push(`     by b[${j1 + offset}]: ${t2.toString()}`);
      });
    } else if (opcode === OpCode.delete) {
      a.slice(i1, i2).forEach((t1, offset) => {
        out.push(`delete a[${i1 + offset}]: ${t1.toString()}`);
      });
    }
  }
  return out;
}

/** Prints the tag diff of `a` and `b` to the console. */
export function printDiff(a: Tags, b: Tags, operations: Iterable<Operation>): void {
  console.log();
  console.log(diffReport(a, b, operations).join("\n"));
}

// ---------------------------------------------------------------------------
// Faithful port of the subset of CPython's `difflib.SequenceMatcher` used here
// (Python 3, https://docs.python.org/3/library/difflib.html). `isjunk` is never
// supplied by difftags, so the junk-handling branches are elided but the
// `autojunk` popularity heuristic is kept for large sequences.
// ---------------------------------------------------------------------------

type RawOpcodeTag = "replace" | "delete" | "insert" | "equal";
type RawOpcode = readonly [RawOpcodeTag, number, number, number, number];
type MatchBlock = readonly [number, number, number]; // [i, j, size]

/** Stable key mapping equal `DXFTag`s to equal strings (mirrors `__hash__`). */
function tagKey(tag: DXFTag): string {
  const value = tag.value;
  if (Array.isArray(value)) {
    return `${tag.code}:[${value.join(",")}]`;
  }
  return `${tag.code}:${typeof value}:${String(value)}`;
}

class SequenceMatcher {
  private readonly a: readonly DXFTag[];
  private readonly b: readonly DXFTag[];
  private readonly aKeys: string[];
  private readonly bKeys: string[];
  private readonly b2j = new Map<string, number[]>();
  private matchingBlocks: MatchBlock[] | null = null;

  constructor(a: readonly DXFTag[], b: readonly DXFTag[], autojunk = true) {
    this.a = a;
    this.b = b;
    this.aKeys = a.map(tagKey);
    this.bKeys = b.map(tagKey);
    // __chain_b
    this.bKeys.forEach((key, i) => {
      let indices = this.b2j.get(key);
      if (indices === undefined) {
        indices = [];
        this.b2j.set(key, indices);
      }
      indices.push(i);
    });
    const n = b.length;
    if (autojunk && n >= 200) {
      const ntest = Math.floor(n / 100) + 1;
      const popular: string[] = [];
      for (const [key, idxs] of this.b2j) {
        if (idxs.length > ntest) popular.push(key);
      }
      for (const key of popular) this.b2j.delete(key);
    }
  }

  private findLongestMatch(
    alo: number,
    ahi: number,
    blo: number,
    bhi: number,
  ): MatchBlock {
    const { aKeys, bKeys, b2j } = this;
    let besti = alo;
    let bestj = blo;
    let bestsize = 0;
    let j2len = new Map<number, number>();
    for (let i = alo; i < ahi; i++) {
      const newj2len = new Map<number, number>();
      const indices = b2j.get(aKeys[i]!) ?? [];
      for (const j of indices) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (j2len.get(j - 1) ?? 0) + 1;
        newj2len.set(j, k);
        if (k > bestsize) {
          besti = i - k + 1;
          bestj = j - k + 1;
          bestsize = k;
        }
      }
      j2len = newj2len;
    }
    // No junk in difftags, so only the plain (non-junk) extension loops apply.
    while (
      besti > alo &&
      bestj > blo &&
      aKeys[besti - 1] === bKeys[bestj - 1]
    ) {
      besti -= 1;
      bestj -= 1;
      bestsize += 1;
    }
    while (
      besti + bestsize < ahi &&
      bestj + bestsize < bhi &&
      aKeys[besti + bestsize] === bKeys[bestj + bestsize]
    ) {
      bestsize += 1;
    }
    return [besti, bestj, bestsize];
  }

  getMatchingBlocks(): MatchBlock[] {
    if (this.matchingBlocks !== null) return this.matchingBlocks;
    const la = this.a.length;
    const lb = this.b.length;
    const queue: Array<[number, number, number, number]> = [[0, la, 0, lb]];
    const matchingBlocks: MatchBlock[] = [];
    while (queue.length) {
      const [alo, ahi, blo, bhi] = queue.pop()!;
      const x = this.findLongestMatch(alo, ahi, blo, bhi);
      const [i, j, k] = x;
      if (k) {
        matchingBlocks.push(x);
        if (alo < i && blo < j) queue.push([alo, i, blo, j]);
        if (i + k < ahi && j + k < bhi) queue.push([i + k, ahi, j + k, bhi]);
      }
    }
    // matching_blocks.sort() — lexicographic on (i, j, k)
    matchingBlocks.sort(
      (m, o) => m[0] - o[0] || m[1] - o[1] || m[2] - o[2],
    );

    let i1 = 0;
    let j1 = 0;
    let k1 = 0;
    const nonAdjacent: MatchBlock[] = [];
    for (const [i2, j2, k2] of matchingBlocks) {
      if (i1 + k1 === i2 && j1 + k1 === j2) {
        k1 += k2;
      } else {
        if (k1) nonAdjacent.push([i1, j1, k1]);
        i1 = i2;
        j1 = j2;
        k1 = k2;
      }
    }
    if (k1) nonAdjacent.push([i1, j1, k1]);
    nonAdjacent.push([la, lb, 0]);
    this.matchingBlocks = nonAdjacent;
    return nonAdjacent;
  }

  getOpcodes(): RawOpcode[] {
    let i = 0;
    let j = 0;
    const answer: RawOpcode[] = [];
    for (const [ai, bj, size] of this.getMatchingBlocks()) {
      let tag: RawOpcodeTag | "" = "";
      if (i < ai && j < bj) tag = "replace";
      else if (i < ai) tag = "delete";
      else if (j < bj) tag = "insert";
      if (tag) answer.push([tag, i, ai, j, bj]);
      i = ai + size;
      j = bj + size;
      if (size) answer.push(["equal", ai, ai + size, bj, bj + size]);
    }
    return answer;
  }
}
