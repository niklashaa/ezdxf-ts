// Port of upstream/tests/test_00_dxf_low_level_structs/test_021_fix_line_coordinates.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { asciiTagsLoader } from "../../src/lldxf/tagger.js";
import { fixCoordinateOrder, tagReorderLayer } from "../../src/lldxf/repair.js";
import type { DXFTag } from "../../src/lldxf/types.js";

function stringReorderTagger(s: string): IterableIterator<DXFTag> {
  return tagReorderLayer(asciiTagsLoader(s));
}

it("low level tagger", () => {
  const tags = [...asciiTagsLoader(TEST_LINE1)];
  expect(tags.length).toBe(14);
});

it("fix line coordinate order", () => {
  const tags = [...asciiTagsLoader(TEST_LINE1)];
  const orderedTags = [...fixCoordinateOrder(tags, [10, 11])];
  const n = orderedTags.length;
  expect(orderedTags[0]!.isEqual([0, "LINE"])).toBe(true);
  expect(orderedTags[n - 6]!.isEqual([10, "1000."])).toBe(true);
  expect(orderedTags[n - 5]!.isEqual([20, "2000."])).toBe(true);
  expect(orderedTags[n - 4]!.isEqual([11, "1100."])).toBe(true);
  expect(orderedTags[n - 3]!.isEqual([21, "2100."])).toBe(true);
  expect(orderedTags[n - 2]!.isEqual([1000, "ExtData"])).toBe(true);
  expect(orderedTags[n - 1]!.isEqual([0, "EOF"])).toBe(true);
});

it("fix 2d coordinates", () => {
  const orderedTags = [...stringReorderTagger(TEST_LINE1)];
  const n = orderedTags.length;
  expect(orderedTags[0]!.isEqual([0, "LINE"])).toBe(true);
  expect(orderedTags[n - 6]!.isEqual([10, "1000."])).toBe(true);
  expect(orderedTags[n - 5]!.isEqual([20, "2000."])).toBe(true);
  expect(orderedTags[n - 4]!.isEqual([11, "1100."])).toBe(true);
  expect(orderedTags[n - 3]!.isEqual([21, "2100."])).toBe(true);
  expect(orderedTags[n - 2]!.isEqual([1000, "ExtData"])).toBe(true);
  expect(orderedTags[n - 1]!.isEqual([0, "EOF"])).toBe(true);
});

it("dont fix invalid coordinates", () => {
  // do not change invalid (missing) coordinates
  const orderedTags = [...stringReorderTagger(TEST_INVALID_LINE)];
  const n = orderedTags.length;
  expect(orderedTags[0]!.isEqual([0, "LINE"])).toBe(true);
  expect(orderedTags[n - 5]!.isEqual([10, "1000."])).toBe(true);
  expect(orderedTags[n - 4]!.isEqual([11, "1100."])).toBe(true);
  expect(orderedTags[n - 3]!.isEqual([21, "2100."])).toBe(true);
  expect(orderedTags[n - 2]!.isEqual([1000, "ExtData"])).toBe(true);
  expect(orderedTags[n - 1]!.isEqual([0, "EOF"])).toBe(true);
});

it("fix 3d coordinates", () => {
  const orderedTags = [...stringReorderTagger(TEST_3D_LINE)];
  const n = orderedTags.length;
  expect(orderedTags[0]!.isEqual([0, "LINE"])).toBe(true);
  expect(orderedTags[n - 8]!.isEqual([10, "1000."])).toBe(true);
  expect(orderedTags[n - 7]!.isEqual([20, "2000."])).toBe(true);
  expect(orderedTags[n - 6]!.isEqual([30, "3000."])).toBe(true);
  expect(orderedTags[n - 5]!.isEqual([11, "1100."])).toBe(true);
  expect(orderedTags[n - 4]!.isEqual([21, "2100."])).toBe(true);
  expect(orderedTags[n - 3]!.isEqual([31, "3100."])).toBe(true);
  expect(orderedTags[n - 2]!.isEqual([1000, "ExtData"])).toBe(true);
  expect(orderedTags[n - 1]!.isEqual([0, "EOF"])).toBe(true);
});

it("fix two lines coordinate order", () => {
  const orderedTags = [...stringReorderTagger(TEST_TWO_LINES)];
  const n = orderedTags.length;
  expect(orderedTags.length).toBe(27);
  expect(orderedTags[0]!.isEqual([0, "LINE"])).toBe(true);
  expect(orderedTags[n - 6]!.isEqual([10, "1000."])).toBe(true);
  expect(orderedTags[n - 5]!.isEqual([20, "2000."])).toBe(true);
  expect(orderedTags[n - 4]!.isEqual([11, "1100."])).toBe(true);
  expect(orderedTags[n - 3]!.isEqual([21, "2100."])).toBe(true);
  expect(orderedTags[n - 2]!.isEqual([1000, "ExtData"])).toBe(true);
  expect(orderedTags[n - 1]!.isEqual([0, "EOF"])).toBe(true);
});

const TEST_LINE1 = `  0
LINE
  5
45
100
AcDbEntity
  8
4
  6
BYLAYER
 62
  256
370
   -1
100
AcDbLine
 10
1000.
 11
1100.
 20
2000.
 21
2100.
1000
ExtData
  0
EOF
`;

const TEST_INVALID_LINE = `  0
LINE
  5
45
100
AcDbEntity
  8
4
  6
BYLAYER
 62
  256
370
   -1
100
AcDbLine
 10
1000.
 11
1100.
 21
2100.
1000
ExtData
  0
EOF
`;

const TEST_3D_LINE = `  0
LINE
  5
45
100
AcDbEntity
  8
4
  6
BYLAYER
 62
  256
370
   -1
100
AcDbLine
 30
3000.
 31
3100.
 10
1000.
 11
1100.
 20
2000.
 21
2100.
1000
ExtData
  0
EOF
`;

const TEST_TWO_LINES = `  0
LINE
  5
45
100
AcDbEntity
  8
4
  6
BYLAYER
 62
  256
370
   -1
100
AcDbLine
 10
1000.
 11
1100.
 20
2000.
 21
2100.
1000
ExtData
  0
LINE
  5
45
100
AcDbEntity
  8
4
  6
BYLAYER
 62
  256
370
   -1
100
AcDbLine
 10
1000.
 11
1100.
 20
2000.
 21
2100.
1000
ExtData
  0
EOF
`;
