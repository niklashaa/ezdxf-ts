// Port of upstream/tests/test_02_dxf_graphics/test_253_ole2frame.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { OLE2Frame } from "../../src/entities/index.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { hexStringsToBytes } from "../../src/tools/binarydata.js";

function ole2frame(): OLE2Frame {
  return OLE2Frame.fromText(BITMAP) as OLE2Frame;
}

it("test subclass is loaded", () => {
  expect(ole2frame().acdb_ole2frame).not.toBeNull();
});

it("test dxf type", () => {
  expect(ole2frame().dxftype()).toBe("OLE2FRAME");
});

it("test bounding box", () => {
  const bbox = ole2frame().bbox();
  expect(bbox.extmin.isclose([58, 296])).toBe(true);
  expect(bbox.extmax.isclose([104, 304])).toBe(true);
});

it("test export exact original data", () => {
  const expected = basicTagsFromText(BITMAP);
  const collector = new TagCollector("AC1015", true, true);
  ole2frame().exportDxf(collector);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("test binary data", () => {
  const expected = hexStringsToBytes([
    "8055A6788D2B542F4D401E9880AF920E73400000000000000000078BDDB41A3E" +
      "5A401E9880AF920E73400000000000000000078BDDB41A3E5A40938EBE02EC84" +
      "72400000000000000000A6788D2B542F4D40938EBE02EC847240000000000000",
  ]);
  expect(ole2frame().binaryData()).toEqual(expected);
});

const BITMAP = `  0
OLE2FRAME
  5
9A
330
1F
100
AcDbEntity
  8
0
100
AcDbOle2Frame
 70
2
  3
Picture (Device Independent Bitmap)
 10
58
 20
304
 30
0.0
 11
104
 21
296
 31
0.0
 71
3
 72
0
 73
0
 90
0
310
8055A6788D2B542F4D401E9880AF920E73400000000000000000078BDDB41A3E
310
5A401E9880AF920E73400000000000000000078BDDB41A3E5A40938EBE02EC84
310
72400000000000000000A6788D2B542F4D40938EBE02EC847240000000000000
  1
OLE
1001
ACAD
1000
OLEBEGIN
1070
70
1070
1
1070
71
1070
1
1070
40
1040
0.0
1070
41
1040
46.600623867295
1070
42
1040
8.603192098578
1070
72
1070
0
1070
3
1000

1070
90
1071
12
1070
43
1040
4.23333
1070
4
1000

1070
91
1071
12
1070
44
1040
4.23333
1000
OLEEND
`;
