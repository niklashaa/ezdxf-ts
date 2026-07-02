// Port of upstream/tests/test_00_dxf_low_level_structs/test_015_entity_structure_validator.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { entityStructureValidator } from "../../src/lldxf/validator.js";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { DXFAppDataError, DXFXDataError } from "../../src/lldxf/const.js";
import type { DXFTag } from "../../src/lldxf/types.js";

function compile(s: string): DXFTag[] {
  return [...internalTagCompiler(s)];
}

// The structure validator does not know anything about entities, except its
// basic tag structure
const VALID_ENTITY = `0
LINE
102
{APP
40
1
102
}
1001
TEST
1000
STRING
`;

it("valid tags", () => {
  const tags = [...entityStructureValidator(compile(VALID_ENTITY))];
  expect(tags.length).toBe(6);
});

const INVALID_APPDATA_NO_CLOSING_TAG = `0
LINE
102
{APP
40
1
1001
TEST
1000
STRING
`;

it("invalid app data without closing tag", () => {
  expect(() => [
    ...entityStructureValidator(compile(INVALID_APPDATA_NO_CLOSING_TAG)),
  ]).toThrow(DXFAppDataError);
});

const INVALID_APPDATA_NO_OPENING_TAG = `0
LINE
102
}
40
1
1001
TEST
1000
STRING
`;

it("invalid app data without opening tag", () => {
  expect(() => [
    ...entityStructureValidator(compile(INVALID_APPDATA_NO_OPENING_TAG)),
  ]).toThrow(DXFAppDataError);
});

const INVALID_APPDATA_STRUCTURE_TAG = `0
LINE
102
INVALID_APPDATA_STRUCTURE_TAG
40
1
1001
TEST
1000
STRING
`;

it("invalid app data structure tag", () => {
  expect(() => [
    ...entityStructureValidator(compile(INVALID_APPDATA_STRUCTURE_TAG)),
  ]).toThrow(DXFAppDataError);
});

const XRECORD_WITH_GROUP_CODE_102 = `0
XRECORD
5
4E6F
102
{ACAD_REACTORS
330
4E50
102
}
330
4E50
100
AcDbXrecord
280
1
1
dik
40
20.0
1
bt.var
102
{
102
{
1
<!I@M:DOT!>
1
kbez
102
}
102
}
`;

it("xrecord with group code 102", () => {
  const tags = [
    ...entityStructureValidator(compile(XRECORD_WITH_GROUP_CODE_102)),
  ];
  expect(tags[0]!.isEqual([0, "XRECORD"])).toBe(true);
});

const XRECORD_APP_DATA_LONG_CLOSING_TAG = `  0
XRECORD
5
2F9
102
{ACAD_REACTORS
330
2FF
102
}
330
2FF
100
AcDbXrecord
280
1
1
AcDb_Thumbnail_Schema
102
{ATTRRECORD
341
2FA
2
AcDbDs::TreatedAsObjectData
280
1
291
1
102
ATTRRECORD}
102
{ATTRRECORD
341
2FB
2
AcDbDs::Legacy
280
1
291
1
102
ATTRRECORD}
2
AcDbDs::ID
280
10
91
8
102
{ATTRRECORD
341
2FC
2
AcDs:Indexable
280
1
291
1
102
ATTRRECORD}
102
{ATTRRECORD
341
2FD
2
AcDbDs::HandleAttribute
280
7
282
1
102
ATTRRECORD}
2
Thumbnail_Data
280
15
91
0
`;

it("xrecord with long closing tag", () => {
  const tags = [
    ...entityStructureValidator(compile(XRECORD_APP_DATA_LONG_CLOSING_TAG)),
  ];
  expect(tags[0]!.isEqual([0, "XRECORD"])).toBe(true);
});

const INVALID_XDATA_STRUCTURE_TAG = `0
LINE
40
1
1001
TEST
1000
STRING
1
NO GROUP CODE < 1000 in XDATA SECTION
`;

it("invalid xdata", () => {
  expect(() => [
    ...entityStructureValidator(compile(INVALID_XDATA_STRUCTURE_TAG)),
  ]).toThrow(DXFXDataError);
});

const UNBALANCED_XDATA_LIST_1 = `0
LINE
40
1
1001
TEST
1000
STRING
1002
{
1002
{
1002
}
`;

it("unbalanced xdata list 1", () => {
  expect(() => [
    ...entityStructureValidator(compile(UNBALANCED_XDATA_LIST_1)),
  ]).toThrow(DXFXDataError);
});

const UNBALANCED_XDATA_LIST_2 = `0
LINE
40
1
1001
TEST
1000
STRING
1002
{
1002
{
1002
}
`;

it("unbalanced xdata list 2", () => {
  expect(() => [
    ...entityStructureValidator(compile(UNBALANCED_XDATA_LIST_2)),
  ]).toThrow(DXFXDataError);
});

const INVALID_XDATA_LIST_NESTING = `0
LINE
40
1
1001
TEST
1000
STRING
1002
{
1002
}
1002
}
1002
{
`;

it("invalid xdata list nesting", () => {
  expect(() => [
    ...entityStructureValidator(compile(INVALID_XDATA_LIST_NESTING)),
  ]).toThrow(DXFXDataError);
});

const BLOCKBASEPOINTPARAMETER_CVIL_3D_2018 = `0
BLOCKBASEPOINTPARAMETER
5
4C25
330
4C23
100
AcDbEvalExpr
90
1
98
33
99
4
100
AcDbBlockElement
300
Base Point
98
33
99
4
1071
0
100
AcDbBlockParameter
280
1
281
0
100
AcDbBlock1PtParameter
1010
-3.108080399920343
1020
-0.9562299080084814
1030
0.0
93
0
170
0
171
0
100
AcDbBlockBasepointParameter
1011
0.0
1021
0.0
1031
0.0
1012
0.0
1022
0.0
1032
0.0
`;

it("extended group code before XDATA", () => {
  const tags = [
    ...entityStructureValidator(compile(BLOCKBASEPOINTPARAMETER_CVIL_3D_2018)),
  ];
  expect(tags[0]!.isEqual([0, "BLOCKBASEPOINTPARAMETER"])).toBe(true);
});

const ENTITY_W_EMBEDDED_OBJECT = `0
LINE
102
{APP
40
1
102
}
1001
TEST
1000
STRING
101
Embedded Object
1
Text
`;

it("embedded object follows XDATA", () => {
  const tags = [...entityStructureValidator(compile(ENTITY_W_EMBEDDED_OBJECT))];
  expect(tags.length).toBe(8);
  expect(tags[tags.length - 1]!.isEqual([1, "Text"])).toBe(true);
});
