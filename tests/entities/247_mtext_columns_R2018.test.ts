// Port of upstream/tests/test_02_dxf_graphics/test_247_mtext_columns_R2018.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  loadColumnsFromEmbeddedObject,
  MText,
  ColumnType,
  MTextColumns,
} from "../../src/entities/mtext.js";
import * as const_ from "../../src/lldxf/const.js";
import { EMBEDDED_OBJ_STR, EMBEDDED_OBJ_MARKER } from "../../src/lldxf/types.js";
import { Tags } from "../../src/lldxf/tags.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";

const DYNAMIC_MANUAL_HEIGHT = `101
Embedded Object
70
1
10
1.0
20
0.0
30
0.0
11
69.8
21
276.1
31
0.0
40
62.6
41
0.0
42
175.0
43
164.8
71
2
72
3
44
50.0
45
12.5
73
0
74
0
46
164.8
46
154.3
46
0.0
`;

const DYNAMIC_AUTO_HEIGHT = `101
Embedded Object
70
1
10
1.0
20
0.0
30
0.0
11
69.8
21
276.1
31
0.0
40
62.6
41
158.1
42
175.0
43
158.1
71
2
72
0
44
50.0
45
12.5
73
1
74
0
`;

const STATIC = `101
Embedded Object
70
1
10
1.0
20
0.0
30
0.0
11
69.8
21
276.1
31
0.0
40
62.6
41
150.0
42
175.0
43
150.0
71
1
72
3
44
50.0
45
12.5
73
0
74
0
`;

// The dynamic auto height and static types are very similar, the difference is
// important for CAD applications, but not for the DXF format itself.

describe("MTEXT columns R2018 (embedded object)", () => {
  it.each([
    ["DYN_MANUAL", DYNAMIC_MANUAL_HEIGHT],
    ["DYN_AUTO", DYNAMIC_AUTO_HEIGHT],
    ["STATIC", STATIC],
  ])(
    "test_load_mtext_attribs_from_embedded_object: %s",
    (_id, obj) => {
      const embeddedObj = Tags.fromText(obj);
      const dxf = new MText().dxf;
      dxf.rotation = 45;

      loadColumnsFromEmbeddedObject(dxf, embeddedObj);
      expect(dxf.width).toBe(62.6);
      expect((dxf.text_direction as { isEqual(o: unknown): boolean }).isEqual([1, 0, 0])).toBe(true);
      expect(dxf.hasattr("rotation"), "remove rotation attribute").toBe(false);
      expect((dxf.insert as { isEqual(o: unknown): boolean }).isEqual([69.8, 276.1, 0])).toBe(true);
    },
  );

  it("test_load_dynamic_cols_manual_height", () => {
    // Every column can have a different height.
    const embeddedObj = Tags.fromText(DYNAMIC_MANUAL_HEIGHT);
    const cols = loadColumnsFromEmbeddedObject(new MText().dxf, embeddedObj);
    expect(cols.count).toBe(3);
    expect(cols.column_type).toBe(ColumnType.DYNAMIC);
    expect(cols.auto_height).toBe(false);
    expect(cols.reversed_column_flow).toBe(false);
    expect(cols.defined_height, "not defined if auto_height is False").toBe(0.0);
    expect(cols.width).toBe(50.0);
    expect(cols.gutter_width).toBe(12.5);
    expect(cols.total_width).toBe(175.0); // 3 * 50 + 2 * 12.5
    // total_height = max(heights) even if the last column is the tallest
    expect(cols.total_height).toBe(164.8);
    expect(cols.total_height).toBe(Math.max(...cols.heights));
    expect(cols.linked_columns.length, "MTEXT is a single entity in R2018").toBe(0);
    expect(cols.heights.length).toBe(3);
    expect(cols.heights[cols.heights.length - 1], "last column height has to be 0.0").toBe(0.0);
    expect(cols.heights).toEqual([164.8, 154.3, 0.0]);
  });

  it("test_load_dynamic_cols_with_auto_height", () => {
    // All columns have the same column height.
    const embeddedObj = Tags.fromText(DYNAMIC_AUTO_HEIGHT);
    const cols = loadColumnsFromEmbeddedObject(new MText().dxf, embeddedObj);
    // Count is a calculated value, group code 72 (column height count) is 0!
    expect(cols.count).toBe(3);
    expect(cols.column_type).toBe(ColumnType.DYNAMIC);
    expect(cols.auto_height).toBe(true);
    expect(cols.reversed_column_flow).toBe(false);
    expect(cols.defined_height, "required if auto_height is True").toBe(158.1);
    expect(cols.width).toBe(50.0);
    expect(cols.gutter_width).toBe(12.5);
    expect(cols.total_width).toBe(175.0); // 3 * 50 + 2 * 12.5
    expect(cols.total_height).toBe(158.1);
    expect(cols.linked_columns.length, "MTEXT is a single entity in R2018").toBe(0);
    expect(cols.heights.length).toBe(0);
  });

  it("test_load_static_cols", () => {
    // All columns have the same column height.
    const embeddedObj = Tags.fromText(STATIC);
    const cols = loadColumnsFromEmbeddedObject(new MText().dxf, embeddedObj);
    expect(cols.count).toBe(3);
    expect(cols.column_type).toBe(ColumnType.STATIC);
    expect(cols.auto_height).toBe(false);
    expect(cols.reversed_column_flow).toBe(false);
    expect(cols.defined_height, "required for static columns").toBe(150.0);
    expect(cols.width).toBe(50.0);
    expect(cols.gutter_width).toBe(12.5);
    expect(cols.total_width).toBe(175.0); // 3 * 50 + 2 * 12.5
    expect(cols.total_height).toBe(150.0);
    expect(cols.linked_columns.length, "MTEXT is a single entity in R2018").toBe(0);
    expect(cols.heights.length).toBe(0);
  });

  function makeMtext(txt: string): MText {
    const mtext = new MText();
    const embeddedObj = Tags.fromText(txt);
    (mtext as unknown as { _columns: MTextColumns })._columns =
      loadColumnsFromEmbeddedObject(mtext.dxf, embeddedObj);
    return mtext;
  }

  it("test_export_static_columns_as_embedded_object", () => {
    const mtext = makeMtext(STATIC);
    const collector = new TagCollector(const_.DXF2018);
    mtext.exportEmbeddedObject(collector);
    const tags = collector.tags;
    expect(tags.length).toBe(18);
    expect(tags[0]!.isEqual([EMBEDDED_OBJ_MARKER, EMBEDDED_OBJ_STR])).toBe(true);
    expect(tags[1]!.isEqual([70, 1])).toBe(true);
    expect(tags[2]!.isEqual([10, 1])).toBe(true);
    expect(tags[3]!.isEqual([20, 0])).toBe(true);
    expect(tags[4]!.isEqual([30, 0])).toBe(true);
    expect(tags[5]!.isEqual([11, 69.8])).toBe(true);
    expect(tags[6]!.isEqual([21, 276.1])).toBe(true);
    expect(tags[7]!.isEqual([31, 0])).toBe(true);
    expect(tags[8]!.isEqual([40, 62.6])).toBe(true);
    expect(tags[9]!.isEqual([41, 150.0])).toBe(true);
    expect(tags[10]!.isEqual([42, 175.0])).toBe(true);
    expect(tags[11]!.isEqual([43, 150.0])).toBe(true);
    expect(tags[12]!.isEqual([71, 1])).toBe(true);
    expect(tags[13]!.isEqual([72, 3])).toBe(true);
    expect(tags[14]!.isEqual([44, 50.0])).toBe(true);
    expect(tags[15]!.isEqual([45, 12.5])).toBe(true);
    expect(tags[16]!.isEqual([73, 0])).toBe(true);
    expect(tags[17]!.isEqual([74, 0])).toBe(true);
  });

  it("test_export_dynamic_columns_auto_height_as_embedded_object", () => {
    const mtext = makeMtext(DYNAMIC_AUTO_HEIGHT);
    const collector = new TagCollector(const_.DXF2018);
    mtext.exportEmbeddedObject(collector);
    const tags = collector.tags;
    expect(tags.length).toBe(18);
    expect(tags[0]!.isEqual([EMBEDDED_OBJ_MARKER, EMBEDDED_OBJ_STR])).toBe(true);
    expect(tags[1]!.isEqual([70, 1])).toBe(true);
    expect(tags[2]!.isEqual([10, 1])).toBe(true);
    expect(tags[3]!.isEqual([20, 0])).toBe(true);
    expect(tags[4]!.isEqual([30, 0])).toBe(true);
    expect(tags[5]!.isEqual([11, 69.8])).toBe(true);
    expect(tags[6]!.isEqual([21, 276.1])).toBe(true);
    expect(tags[7]!.isEqual([31, 0])).toBe(true);
    expect(tags[8]!.isEqual([40, 62.6])).toBe(true);
    expect(tags[9]!.isEqual([41, 158.1])).toBe(true);
    expect(tags[10]!.isEqual([42, 175.0])).toBe(true);
    expect(tags[11]!.isEqual([43, 158.1])).toBe(true);
    expect(tags[12]!.isEqual([71, 2])).toBe(true);
    expect(tags[13]!.isEqual([72, 0])).toBe(true);
    expect(tags[14]!.isEqual([44, 50.0])).toBe(true);
    expect(tags[15]!.isEqual([45, 12.5])).toBe(true);
    expect(tags[16]!.isEqual([73, 1])).toBe(true);
    expect(tags[17]!.isEqual([74, 0])).toBe(true);
  });

  it("test_export_dynamic_columns_manual_height_as_embedded_object", () => {
    const mtext = makeMtext(DYNAMIC_MANUAL_HEIGHT);
    const collector = new TagCollector(const_.DXF2018);
    mtext.exportEmbeddedObject(collector);
    const tags = collector.tags;
    expect(tags.length).toBe(21);
    expect(tags[0]!.isEqual([EMBEDDED_OBJ_MARKER, EMBEDDED_OBJ_STR])).toBe(true);
    expect(tags[1]!.isEqual([70, 1])).toBe(true);
    expect(tags[2]!.isEqual([10, 1])).toBe(true);
    expect(tags[3]!.isEqual([20, 0])).toBe(true);
    expect(tags[4]!.isEqual([30, 0])).toBe(true);
    expect(tags[5]!.isEqual([11, 69.8])).toBe(true);
    expect(tags[6]!.isEqual([21, 276.1])).toBe(true);
    expect(tags[7]!.isEqual([31, 0])).toBe(true);
    expect(tags[8]!.isEqual([40, 62.6])).toBe(true);
    expect(tags[9]!.isEqual([41, 0.0])).toBe(true);
    expect(tags[10]!.isEqual([42, 175.0])).toBe(true);
    expect(tags[11]!.isEqual([43, 164.8])).toBe(true);
    expect(tags[12]!.isEqual([71, 2])).toBe(true);
    expect(tags[13]!.isEqual([72, 3])).toBe(true);
    expect(tags[14]!.isEqual([44, 50.0])).toBe(true);
    expect(tags[15]!.isEqual([45, 12.5])).toBe(true);
    expect(tags[16]!.isEqual([73, 0])).toBe(true);
    expect(tags[17]!.isEqual([74, 0])).toBe(true);
    expect(tags[18]!.isEqual([46, 164.8])).toBe(true);
    expect(tags[19]!.isEqual([46, 154.3])).toBe(true);
    expect(tags[20]!.isEqual([46, 0])).toBe(true);
  });

  function newMtextWithColumns(count = 3): MText {
    const columns = new MTextColumns();
    columns.count = count;
    columns.width = 10;
    columns.gutter_width = 0.5;
    columns.defined_height = 50;
    const mtext = MText.new() as MText;
    mtext.setupColumns(columns, false);
    return mtext;
  }

  it("test_create_new_mtext_with_columns", () => {
    const mtext = newMtextWithColumns(3);
    const columns = mtext.columns!;
    expect(columns.column_type).toBe(ColumnType.STATIC);
    expect(columns.linked_columns.length).toBe(0);
    expect(columns.heights.length, "all columns have the same defined height").toBe(0);
    expect(mtext.dxf.width).toBe(columns.width);
    expect(columns.total_height).toBe(columns.defined_height);
    expect(columns.total_width).toBe(31);

    // default location and text direction:
    expect((mtext.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([0, 0, 0])).toBe(true);
    expect((mtext.dxf.text_direction as { isEqual(o: unknown): boolean }).isEqual([1, 0, 0])).toBe(true);
  });
});
