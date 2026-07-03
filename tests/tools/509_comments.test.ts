// Port of upstream/tests/test_05_tools/test_509_comments.py
// Copyright (c) 2019, Manfred Moitzi
// License: MIT License
//
// PORT: upstream feeds a `StringIO` to `comments.from_stream`; per the port I/O
// convention `fromStream` accepts the DXF text directly.
import { describe, it, expect } from "vitest";
import { fromStream } from "../../src/comments.js";
import type { DXFTag } from "../../src/lldxf/types.js";

const DXF = `999
preceding comment
0
SECTION
5
ABBA
999
comment before LINE
0
LINE
5
FEFE
999
comment after LINE
0
EOF
`;

function pair(tag: DXFTag): [number, unknown] {
  return [tag.code, tag.value];
}

describe("comments", () => {
  it("load only comments", () => {
    const tags = [...fromStream(DXF)];
    expect(tags.length).toBe(3);
    expect(pair(tags[0]!)).toEqual([999, "preceding comment"]);
    expect(pair(tags[1]!)).toEqual([999, "comment before LINE"]);
    expect(pair(tags[2]!)).toEqual([999, "comment after LINE"]);
  });

  it("load handles and comments", () => {
    const tags = [...fromStream(DXF, new Set([5]))];
    expect(tags.length).toBe(5);
    expect(pair(tags[0]!)).toEqual([999, "preceding comment"]);
    expect(pair(tags[1]!)).toEqual([5, "ABBA"]);
    expect(pair(tags[2]!)).toEqual([999, "comment before LINE"]);
    expect(pair(tags[3]!)).toEqual([5, "FEFE"]);
    expect(pair(tags[4]!)).toEqual([999, "comment after LINE"]);
  });

  it("load structure and comments", () => {
    const tags = [...fromStream(DXF, new Set([0]))];
    expect(tags.length).toBe(6);
    expect(pair(tags[0]!)).toEqual([999, "preceding comment"]);
    expect(pair(tags[1]!)).toEqual([0, "SECTION"]);
    expect(pair(tags[2]!)).toEqual([999, "comment before LINE"]);
    expect(pair(tags[3]!)).toEqual([0, "LINE"]);
    expect(pair(tags[4]!)).toEqual([999, "comment after LINE"]);
    expect(pair(tags[5]!)).toEqual([0, "EOF"]);
  });
});
