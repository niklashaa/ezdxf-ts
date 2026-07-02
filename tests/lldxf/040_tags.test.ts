// Port of upstream/tests/test_00_dxf_low_level_structs/test_040_tags.py
// Created: 10.03.2011
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFTag } from "../../src/lldxf/types.js";
import { DXFValueError } from "../../src/lldxf/const.js";

/** Element-wise equality of two DXFTag lists — models Python `list == list`. */
function tagsEqual(a: readonly DXFTag[], b: readonly DXFTag[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!a[i]!.isEqual(b[i]!)) return false;
  }
  return true;
}

const TEST_TAGREADER = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1018
  9
$DWGCODEPAGE
  3
ANSI_1252
  0
ENDSEC
  0
EOF
`;

const TESTHANDLE5 = ` 0
TEST
  5
F5
`;

const TESTHANDLE105 = ` 0
TEST
105
F105
`;

const TESTFINDALL = `  0
TEST0
  0
TEST1
  0
TEST2
`;

const TAGS_WITH_VERTEX = `  0
TEST
 10
1.0
 20
2.0
 30
3.0
`;

describe("TestTags", () => {
  const makeTags = () => Tags.fromText(TEST_TAGREADER);

  it("from text", () => {
    // PORT: upstream `assert 8, len(tags)` is a no-op (a truthy int with a
    // message); the intended check is the length.
    expect(makeTags().length).toBe(8);
  });

  // PORT: `test_write` depends on TagWriter (not part of this port scope).
  it.skip("write (depends on TagWriter, not yet ported)", () => {});

  it("update", () => {
    const tags = makeTags();
    tags.update(new DXFTag(2, "XHEADER"));
    expect(tags[1]!.value).toBe("XHEADER");
  });

  it("update error", () => {
    const tags = makeTags();
    expect(() => tags.update(new DXFTag(999, "DOESNOTEXIST"))).toThrow(
      DXFValueError,
    );
  });

  it("set first", () => {
    const tags = makeTags();
    tags.setFirst(new DXFTag(999, "NEWTAG"));
    expect(tags.at(-1)!.value).toBe("NEWTAG");
  });

  it("find first", () => {
    const value = makeTags().getFirstValue(9);
    expect(value).toBe("$ACADVER");
  });

  it("find first default", () => {
    const value = makeTags().getFirstValue(1234, 999);
    expect(value).toBe(999);
  });

  it("find first error", () => {
    expect(() => makeTags().getFirstValue(1234)).toThrow(DXFValueError);
  });

  it("get handle 5", () => {
    const tags = Tags.fromText(TESTHANDLE5);
    expect(tags.getHandle()).toBe("F5");
  });

  it("get handle 105", () => {
    const tags = Tags.fromText(TESTHANDLE105);
    expect(tags.getHandle()).toBe("F105");
  });

  it("get handle create new", () => {
    expect(() => makeTags().getHandle()).toThrow(DXFValueError);
  });

  it("find all", () => {
    const tags = Tags.fromText(TESTFINDALL);
    expect(tags.findAll(0).length).toBe(3);
  });

  it("tag index", () => {
    const tags = Tags.fromText(TESTFINDALL);
    let index = tags.tagIndex(0);
    expect(index).toBe(0);
    index = tags.tagIndex(0, index + 1);
    expect(index).toBe(1);
  });

  it("find first value error", () => {
    const tags = Tags.fromText(TESTFINDALL);
    expect(() => tags.tagIndex(1)).toThrow(DXFValueError);
  });

  it("clone is equal", () => {
    const tags = makeTags();
    const clone = tags.clone();
    expect(tags).not.toBe(clone);
    expect(tagsEqual(tags, clone)).toBe(true);
  });

  it("clone is independent", () => {
    const tags = makeTags();
    const clone = tags.clone();
    clone.pop();
    // PORT: upstream compares `self.tags` (an attribute that is never set on the
    // test class — a latent bug); the intent is that the popped clone differs
    // from the original.
    expect(tagsEqual(tags, clone)).toBe(false);
  });

  // PORT: `test_deepcopy` relies on copy.deepcopy and id() identity semantics.
  it.skip("deepcopy (relies on copy.deepcopy / id identity)", () => {
    // Non-copy portion kept for reference:
    const tags = Tags.fromText(TAGS_WITH_VERTEX);
    expect(tags.length).toBe(2);
    expect(tags[1]!.value).toEqual([1.0, 2.0, 3.0]);
  });

  it("replace handle 5", () => {
    const tags = Tags.fromText(TESTHANDLE5);
    tags.replaceHandle("AA");
    expect(tags.getHandle()).toBe("AA");
  });

  it("replace handle 105", () => {
    const tags = Tags.fromText(TESTHANDLE105);
    tags.replaceHandle("AA");
    expect(tags.getHandle()).toBe("AA");
  });

  it("replace no handle without error", () => {
    const tags = makeTags();
    tags.replaceHandle("AA");
    expect(() => tags.getHandle()).toThrow(DXFValueError); // handle still doesn't exist
  });

  it("remove tags", () => {
    const tags = makeTags();
    tags.removeTags([0]);
    expect(tags.length).toBe(5);
  });

  it("strip tags", () => {
    const tags = makeTags();
    tags.removeTags([0]);
    const result = Tags.strip(tags, [0]);
    expect(result.length).toBe(5);
    expect(result).toBeInstanceOf(Tags);
  });

  it("has tag", () => {
    expect(makeTags().hasTag(2)).toBe(true);
  });

  it("has not tag", () => {
    expect(makeTags().hasTag(7)).toBe(false);
  });

  it("pop tags", () => {
    const tags = new Tags([
      new DXFTag(1, "name1"),
      new DXFTag(40, 1),
      new DXFTag(40, 2),
      new DXFTag(1, "name2"),
      new DXFTag(40, 3),
      new DXFTag(1, "name3"),
      new DXFTag(40, 4),
      new DXFTag(1, "name4"),
    ]);
    const result = [...tags.popTags([40])];
    expect(result.length).toBe(4);
    expect(result[0]!.isEqual([40, 1])).toBe(true);
    expect(result.at(-1)!.isEqual([40, 4])).toBe(true);

    expect(tags.length).toBe(4);
    expect(tags[0]!.isEqual([1, "name1"])).toBe(true);
    expect(tags.at(-1)!.isEqual([1, "name4"])).toBe(true);
  });
});

describe("TestGetPointers", () => {
  const makeTags = () =>
    Tags.fromTuples([
      [0, "Entity"],
      // entity handle
      [5, "1"],
      // DIMSTYLE entity handle
      [105, "2"],
      // soft pointers - Translated during INSERT and XREF operations
      [330, "100"],
      [339, "101"],
      // soft owners - Translated during INSERT and XREF operations
      [350, "102"],
      [359, "103"],
      // hard pointers - Translated during INSERT and XREF operations
      [340, "200"],
      [349, "202"],
      // hard owners - Translated during INSERT and XREF operations
      [360, "203"],
      [369, "205"],
      // plotstylename (hard pointer) Translated during INSERT and XREF operations
      [390, "206"],
      [399, "207"],
      // hard pointers - Translated during INSERT and XREF operations
      [480, "208"],
      [481, "209"],
      // Arbitrary object handles; taken "as is". Not translated.
      [320, "300"],
      [329, "301"],
      // XDATA soft-pointer
      [1005, "400"],
    ]);

  it("get handle", () => {
    expect(makeTags().getHandle()).toBe("1");
  });

  it("get soft pointers", () => {
    expect(
      tagsEqual(
        makeTags().getSoftPointers(),
        Tags.fromTuples([
          [330, "100"],
          [339, "101"],
          [1005, "400"],
        ]),
      ),
    ).toBe(true);
  });

  it("get soft owners", () => {
    expect(
      tagsEqual(
        makeTags().getSoftOwnerHandles(),
        Tags.fromTuples([
          [350, "102"],
          [359, "103"],
        ]),
      ),
    ).toBe(true);
  });

  it("get hard pointers", () => {
    expect(
      tagsEqual(
        makeTags().getHardPointers(),
        Tags.fromTuples([
          [340, "200"],
          [349, "202"],
          [390, "206"],
          [399, "207"],
          [480, "208"],
          [481, "209"],
        ]),
      ),
    ).toBe(true);
  });

  it("get hard owners", () => {
    expect(
      tagsEqual(
        makeTags().getHardOwnerHandles(),
        Tags.fromTuples([
          [360, "203"],
          [369, "205"],
        ]),
      ),
    ).toBe(true);
  });

  it("get translatable pointers", () => {
    // PORT: upstream asserts on `get_hard_owner_handles()` here (copy/paste from
    // the previous test); preserved faithfully.
    expect(
      tagsEqual(
        makeTags().getHardOwnerHandles(),
        Tags.fromTuples([
          [360, "203"],
          [369, "205"],
        ]),
      ),
    ).toBe(true);
  });

  it("is translatable pointer", () => {
    expect(
      tagsEqual(
        makeTags().getTranslatablePointers(),
        Tags.fromTuples([
          [330, "100"],
          [339, "101"],
          [350, "102"],
          [359, "103"],
          [340, "200"],
          [349, "202"],
          [360, "203"],
          [369, "205"],
          [390, "206"],
          [399, "207"],
          [480, "208"],
          [481, "209"],
          [1005, "400"],
        ]),
      ),
    ).toBe(true);
  });

  it("has translatable pointer", () => {
    expect(Tags.fromTuples([[5, "100"]]).hasTranslatablePointers()).toBe(false);
    expect(Tags.fromTuples([[330, "100"]]).hasTranslatablePointers()).toBe(true);
    expect(Tags.fromTuples([[320, "100"]]).hasTranslatablePointers()).toBe(false);
  });
});

const COLLECT_1 = `  0
ZERO
  1
ONE
  2
TWO
  3
THREE
  4
FOUR
  0
ZERO
  1
ONE
  2
TWO
  3
THREE
  4
FOUR
`;

describe("TestTagsCollect", () => {
  const makeTags = () => Tags.fromText(COLLECT_1);

  it("with start param", () => {
    const collected = makeTags().collectConsecutiveTags([1, 2, 3], 1);
    expect(collected.length).toBe(3);
    expect(collected[2]!.value).toBe("THREE");
  });

  it("with end param", () => {
    const collected = makeTags().collectConsecutiveTags([0, 1, 2, 3], 0, 3);
    expect(collected.length).toBe(3);
    expect(collected[2]!.value).toBe("TWO");
  });

  it("with start and end param", () => {
    const collected = makeTags().collectConsecutiveTags([1, 2, 3], 6, 9);
    expect(collected.length).toBe(3);
    expect(collected[2]!.value).toBe("THREE");
  });

  it("none existing codes", () => {
    const collected = makeTags().collectConsecutiveTags([7, 8, 9]);
    expect(collected.length).toBe(0);
  });

  it("all codes", () => {
    const collected = makeTags().collectConsecutiveTags([0, 1, 2, 3, 4]);
    expect(collected.length).toBe(10);
  });

  it("empty tags", () => {
    const tags = new Tags();
    const collected = tags.collectConsecutiveTags([0, 1, 2, 3, 4]);
    expect(collected.length).toBe(0);
  });
});
