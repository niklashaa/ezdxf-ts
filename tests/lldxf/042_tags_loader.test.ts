// Port of upstream/tests/test_00_dxf_low_level_structs/test_042_tags_loader.py
// Copyright (c) 2010-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  internalTagCompiler,
  asciiTagsLoader,
  tagCompiler,
  DXFStructureError,
} from "../../src/lldxf/tagger.js";
import { strtag, DXFTag, DXFVertex } from "../../src/lldxf/types.js";
import { Vec3 } from "../../src/math/index.js";

function externalTagCompiler(text: string): IterableIterator<DXFTag> {
  return tagCompiler(asciiTagsLoader(text));
}

it("strtag int", () => {
  expect(strtag([1, 1])).toBe("  1\n1\n");
});

it("strtag float", () => {
  expect(strtag([10, 3.1415])).toBe(" 10\n3.1415\n");
});

it("strtag str", () => {
  expect(strtag([0, "SECTION"])).toBe("  0\nSECTION\n");
});

it("strtag2 vector", () => {
  expect(new DXFVertex(10, new Vec3(1, 2, 3)).dxfstr()).toBe(
    " 10\n1.0\n 20\n2.0\n 30\n3.0\n",
  );
  expect(new DXFVertex(10, new Vec3([1, 2, 3])).dxfstr()).toBe(
    " 10\n1.0\n 20\n2.0\n 30\n3.0\n",
  );
  expect(new DXFVertex(10, new Vec3(1, 2)).dxfstr()).toBe(
    " 10\n1.0\n 20\n2.0\n 30\n0.0\n",
  );
  expect(new DXFVertex(10, new Vec3([1, 2])).dxfstr()).toBe(
    " 10\n1.0\n 20\n2.0\n 30\n0.0\n",
  );
});

it("int not skip comments", () => {
  const tags = [...internalTagCompiler(TAGS1)];
  expect(tags.length).toBe(9);
  expect(new DXFTag(999, "comment").isEqual(tags[0]!)).toBe(true);
});

it("int 3d coords", () => {
  const tags = [...internalTagCompiler(TAGS_3D_COORDS)];
  expect(tags.length).toBe(2);
  expect(tags[1]!.isEqual([10, [100, 200, 300]])).toBe(true);
});

it("int 2d coords", () => {
  const tags = [...internalTagCompiler(TAGS_2D_COORDS)];
  expect(tags.length).toBe(2);
  expect(tags[1]!.isEqual([10, [100, 200]])).toBe(true);
});

it("int multiple 2d coords", () => {
  const tags = [...internalTagCompiler(TAGS_2D_COORDS2)];
  expect(tags.length).toBe(3);
  expect(tags[1]!.isEqual([10, [100, 200]])).toBe(true);
  expect(tags[2]!.isEqual([11, [1000, 2000]])).toBe(true);
});

it("int no line break at eof", () => {
  const tags = [...internalTagCompiler(TAGS_NO_LINE_BREAK_AT_EOF)];
  expect(tags.length).toBe(3);
  expect(tags[1]!.isEqual([10, [100, 200]])).toBe(true);
  expect(tags[2]!.isEqual([11, [1000, 2000]])).toBe(true);
});

it("int float to int", () => {
  // Floats as int not allowed for internal tag compiler.
  expect(() => [...internalTagCompiler(FLOAT_FOR_INT_TAGS)]).toThrow();
});

it("int no eof", () => {
  const tags = [...internalTagCompiler(TEST_NO_EOF)];
  expect(tags.length).toBe(7);
  expect(tags.at(-1)!.isEqual([0, "ENDSEC"])).toBe(true);
});

it("low level tagger skip comments", () => {
  const tags = [...asciiTagsLoader("999\ncomment\n0\nEOF\n")];
  expect(tags[0]!.isEqual([0, "EOF"])).toBe(true);
  expect(tags.length).toBe(1);
});

it("low level tagger not skip comments", () => {
  const tags = [...asciiTagsLoader("999\ncomment\n0\nEOF\n", false)];
  expect(tags[0]!.isEqual([999, "comment"])).toBe(true);
  expect(tags[1]!.isEqual([0, "EOF"])).toBe(true);
  expect(tags.length).toBe(2);
});

it("ext next", () => {
  const reader = externalTagCompiler(TEST_TAGREADER);
  expect(reader.next().value.isEqual([0, "SECTION"])).toBe(true);
});

it("ext to list", () => {
  expect([...externalTagCompiler(TEST_TAGREADER)].length).toBe(8);
});

it("ext one point reader", () => {
  const tags = [...externalTagCompiler(POINT_TAGS)];
  const pointTag = tags[1]!;
  expect(pointTag.value).toEqual([100, 200, 300]);
});

it("xdata coords", () => {
  const tags = [...externalTagCompiler(XDATA_COORDS)];
  expect(tags[0]!.isEqual([1011, [100, 200, 300]])).toBe(true);
  expect(tags.length).toBe(1);
});

it("ext read 2D points", () => {
  const tags = [...internalTagCompiler(POINT_2D_TAGS)];
  expect(tags[0]!.value).toEqual([100, 200]); // 2D point
  expect(tags[1]!.value).toBe("check mark 1"); // check mark
  expect(tags[2]!.value).toEqual([100, 200, 300]); // 3D point
  expect(tags[3]!.value).toBe("check mark 2"); // check mark
});

it("ext error tag", () => {
  const tags = [...externalTagCompiler(TAGS_WITH_ERROR)];
  expect(tags.length).toBe(1);
});

it("ext float to int", () => {
  // Floats as int allowed for external tag compiler (thx ProE).
  expect([...externalTagCompiler(FLOAT_FOR_INT_TAGS)][0]!.isEqual([71, 1])).toBe(
    true,
  );
});

it("ext coord error tag", () => {
  expect(() => [...externalTagCompiler(TAGS_WITH_COORD_ERROR)]).toThrow(
    DXFStructureError,
  );
});

it("polyline with xdata", () => {
  const tags = [...tagCompiler(asciiTagsLoader(POLYLINE_WITH_XDATA))];
  expect(tags.length).toBe(49);
});

const TAGS1 = `999
comment
  0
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

const TAGS_3D_COORDS = `  9
$EXTMIN
 10
100
 20
200
 30
300
`;

const XDATA_COORDS = `1011
100
1021
200
1031
300
`;

const TAGS_2D_COORDS = `  9
$EXTMIN
 10
100
 20
200
`;

const TAGS_2D_COORDS2 = `  9
$EXTMIN
 10
100
 20
200
 11
1000
 21
2000
`;

const TAGS_NO_LINE_BREAK_AT_EOF = `  9
$EXTMIN
 10
100
 20
200
 11
1000
 21
2000`;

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

const TEST_NO_EOF = `  0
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
`;

const POINT_TAGS = `  9
$EXTMIN
 10
100
 20
200
 30
300
`;

const POINT_2D_TAGS = ` 10
100
 20
200
  9
check mark 1
 10
100
 20
200
 30
300
  9
check mark 2
`;

const FLOAT_FOR_INT_TAGS = `  71
1.0
`;

const TAGS_WITH_ERROR = `  9
$EXTMIN
 10
100
 20
`;

const TAGS_WITH_COORD_ERROR = `  9
$EXTMIN
 20
100
 10
100
 40
1.0
`;

const POLYLINE_WITH_XDATA = `  0
POLYLINE
  5
2A
  8
T-POLYFACE-3DS
 62
     3
 66
     1
 10
0.0
 20
0.0
 30
0.0
 70
    64
 71
     8
 72
    12
1001
AVE_FINISH
1002
{
1070
     0
1005
0
1002
}
1001
AVE_ENTITY_MATERIAL
1002
{
1000

1002
{
1071
        0
1070
     0
1070
     0
1002
{
1070
     0
1070
     0
1070
     0
1040
0.0
1002
}
1070
     0
1070
     0
1002
{
1002
}
1002
}
1002
{
1002
}
1002
{
1002
}
1011
0.0
1021
0.0
1031
0.0
1021
0.0
1031
0.0
1011
1.0
1021
0.0
1031
0.0
1021
0.0
1031
0.0
1011
0.0
1021
0.0
1031
0.0
1021
1.0
1031
0.0
1011
0.0
1021
0.0
1031
0.0
1021
0.0
1031
1.0
1002
}
`;
