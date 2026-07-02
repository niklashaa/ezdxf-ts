// Port of upstream/tests/test_02_dxf_graphics/test_248_mtext_linked_columns_R2000_to_R2013.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import {
  loadColumnsFromXdata,
  MText,
  ColumnType,
  MTextColumns,
} from "../../src/entities/mtext.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import * as const_ from "../../src/lldxf/const.js";
import { XData } from "../../src/entities/xdata.js";
import { Vec3 } from "../../src/math/index.js";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import type { MTextColumns as MTextColumnsType } from "../../src/entities/mtext.js";

const DYNAMIC_MANUAL_HEIGHT = `0
MTEXT
5
9C
330
1F
100
AcDbEntity
8
0
100
AcDbMText
1001
ACAD
1000
ACAD_MTEXT_COLUMN_INFO_BEGIN
1070
75
1070
2
1070
79
1070
0
1070
76
1070
3
1070
78
1070
0
1070
48
1040
50.0
1070
49
1040
12.5
1070
50
1070
3
1040
164.8
1040
154.3
1040
0.0
1000
ACAD_MTEXT_COLUMN_INFO_END
1000
ACAD_MTEXT_COLUMNS_BEGIN
1070
47
1070
3
1005
238
1005
239
1000
ACAD_MTEXT_COLUMNS_END
`;

const DYNAMIC_AUTO_HEIGHT = `0
MTEXT
5
A2
330
1F
100
AcDbEntity
8
0
100
AcDbMText
1001
ACAD
1000
ACAD_MTEXT_COLUMN_INFO_BEGIN
1070
75
1070
2
1070
79
1070
1
1070
76
1070
3
1070
78
1070
0
1070
48
1040
50.0
1070
49
1040
12.5
1000
ACAD_MTEXT_COLUMN_INFO_END
1000
ACAD_MTEXT_COLUMNS_BEGIN
1070
47
1070
3
1005
23C
1005
23D
1000
ACAD_MTEXT_COLUMNS_END
1000
ACAD_MTEXT_DEFINED_HEIGHT_BEGIN
1070
46
1040
158.1
1000
ACAD_MTEXT_DEFINED_HEIGHT_END
`;

const STATIC = `0
MTEXT
5
9D
330
1F
100
AcDbEntity
8
0
100
AcDbMText
1001
ACAD
1000
ACAD_MTEXT_COLUMN_INFO_BEGIN
1070
75
1070
1
1070
79
1070
0
1070
76
1070
3
1070
78
1070
0
1070
48
1040
50.0
1070
49
1040
12.5
1000
ACAD_MTEXT_COLUMN_INFO_END
1000
ACAD_MTEXT_COLUMNS_BEGIN
1070
47
1070
3
1005
23A
1005
23B
1000
ACAD_MTEXT_COLUMNS_END
1000
ACAD_MTEXT_DEFINED_HEIGHT_BEGIN
1070
46
1040
150.0
1000
ACAD_MTEXT_DEFINED_HEIGHT_END
`;

const NO_COLUMN_INFO = `0
MTEXT
5
9D
330
1F
100
AcDbEntity
8
0
100
AcDbMText
1001
ACAD
`;

function getXdata(txt: string): XData {
  const tags = ExtendedTags.fromText(txt);
  return new XData(tags.xdata);
}

describe("MTEXT linked columns R2000-R2013 (XDATA)", () => {
  it("test_load_dynamic_cols_manual_height", () => {
    const xdata = getXdata(DYNAMIC_MANUAL_HEIGHT);
    const cols = loadColumnsFromXdata(new MText().dxf, xdata)!;
    expect(cols.count).toBe(3);
    expect(cols.column_type).toBe(ColumnType.DYNAMIC);
    expect(cols.auto_height).toBe(false);
    expect(cols.reversed_column_flow).toBe(false);
    expect(cols.defined_height, "not defined if auto_height is False").toBe(0.0);
    expect(cols.width).toBe(50.0);
    expect(cols.gutter_width).toBe(12.5);
    expect(cols.total_width).toBe(175.0); // 3 * 50 + 2 * 12.5
    // total_height = max(heights) even if the last column is the tallest
    expect(cols.total_height).toBe(164.8); // max height
    expect(cols.linked_handles!.length).toBe(2);
    expect(cols.heights.length).toBe(3); // not stored the main MTEXT entity
    expect(cols.heights[cols.heights.length - 1], "last column height has to be 0.0").toBe(0.0);
    expect(cols.heights).toEqual([164.8, 154.3, 0.0]);
  });

  it("test_load_dynamic_cols_with_auto_height", () => {
    const xdata = getXdata(DYNAMIC_AUTO_HEIGHT);
    const cols = loadColumnsFromXdata(new MText().dxf, xdata)!;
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
    expect(cols.linked_handles!.length).toBe(2);
    expect(cols.heights.length).toBe(0);
  });

  it("test_load_static_cols", () => {
    const xdata = getXdata(STATIC);
    const cols = loadColumnsFromXdata(new MText().dxf, xdata)!;
    expect(cols.count).toBe(3);
    expect(cols.column_type).toBe(ColumnType.STATIC);
    expect(cols.auto_height).toBe(false);
    expect(cols.reversed_column_flow).toBe(false);
    expect(cols.defined_height, "required for static columns").toBe(150.0);
    expect(cols.width).toBe(50.0);
    expect(cols.gutter_width).toBe(12.5);
    expect(cols.total_width).toBe(175.0); // 3 * 50 + 2 * 12.5
    expect(cols.total_height).toBe(150.0);
    expect(cols.linked_handles!.length).toBe(2);
    expect(cols.heights.length).toBe(0);
  });

  it("test_mtext_without_column_info", () => {
    const xdata = getXdata(NO_COLUMN_INFO);
    const cols = loadColumnsFromXdata(new MText().dxf, xdata);
    expect(cols).toBe(null);
  });

  function makeMtext(txt: string): MText {
    const mtext = new MText();
    const xdata = getXdata(txt);
    (mtext as unknown as { _columns: MTextColumnsType | null })._columns =
      loadColumnsFromXdata(mtext.dxf, xdata);
    return mtext;
  }

  it.each([
    ["STATIC", STATIC],
    ["DYNAMIC_AUTO", DYNAMIC_AUTO_HEIGHT],
    ["DYNAMIC_MANUAL", DYNAMIC_MANUAL_HEIGHT],
  ])("test_set_columns_xdata: %s", (_id, txt) => {
    // Create column data as XDATA for DXF versions before R2018.
    const mtext = makeMtext(txt);
    mtext.setColumnXdata();
    const acad = mtext.xdata!.get("ACAD");
    const expectedXdata = getXdata(txt);
    const expectedAcad = expectedXdata.get("ACAD");
    expect(acad.length).toBe(expectedAcad.length);
    for (let i = 0; i < acad.length; i++) {
      expect(acad[i]!.isEqual(expectedAcad[i]!), `tag ${i} mismatch`).toBe(true);
    }
  });

  function newMtextWithLinkedColumns(count = 3): MText {
    const columns = new MTextColumns();
    columns.count = count;
    columns.width = 10;
    columns.gutter_width = 0.5;
    columns.defined_height = 50;
    const mtext = MText.new() as MText;
    mtext.setupColumns(columns, true);
    return mtext;
  }

  it("test_create_new_mtext_with_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    const columns = mtext.columns!;
    expect(columns.column_type).toBe(ColumnType.STATIC);
    expect(columns.linked_columns.length).toBe(2);
    expect(columns.heights.length, "all columns have the same defined height").toBe(0);
    expect(mtext.dxf.width).toBe(columns.width);
    expect(columns.total_height).toBe(columns.defined_height);
    expect(columns.total_width).toBe(31);

    // default location and text direction:
    expect((mtext.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([0, 0, 0])).toBe(true);
    expect((mtext.dxf.text_direction as { isEqual(o: unknown): boolean }).isEqual([1, 0, 0])).toBe(true);

    for (const column of columns.linked_columns) {
      expect(column.columns).toBe(null);
      expect(column.dxf.width).toBe(columns.width);
      expect(column.dxf.defined_height).toBe(columns.defined_height);
      expect((column.dxf.text_direction as { isEqual(o: unknown): boolean }).isEqual([1, 0, 0])).toBe(true);
    }

    const [col0, col1] = columns.linked_columns;
    expect((col0!.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([10.5, 0, 0])).toBe(true);
    expect((col1!.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([21, 0, 0])).toBe(true);
  });

  it("test_destroy_mtext_with_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    const columns = mtext.columns!;
    mtext.destroy();
    expect(mtext.isAlive).toBe(false);
    for (const col of columns.linked_columns) {
      expect(col.isAlive).toBe(false);
    }
  });

  describe("with a document", () => {
    let doc: Drawing;
    beforeAll(() => {
      doc = newDoc("R2013");
    });

    it("test_add_mtext_with_linked_columns_to_entitydb", () => {
      const db = doc.entitydb;
      const mtext = newMtextWithLinkedColumns(3);
      const count = db.length;
      doc.entitydb.add(mtext);
      expect(db.length, "should add all columns to the entitydb").toBe(count + 3);
      const columns = mtext.columns!;
      for (const col of columns.linked_columns) {
        expect(col.dxf.handle).not.toBe(null);
        expect(db.has(col.dxf.handle as string), "should be stored in the entity db").toBe(true);
      }
    });

    it("test_add_mtext_with_linked_columns_to_msp", () => {
      const msp = doc.modelspace();
      const mtext = newMtextWithLinkedColumns(3);
      const count = msp.length;
      msp.addEntity(mtext);
      expect(msp.length, "should only add the main column to the msp").toBe(count + 1);

      const columns = mtext.columns!;
      const db = doc.entitydb;
      for (const col of columns.linked_columns) {
        expect(col.dxf.handle).not.toBe(null);
        expect(db.has(col.dxf.handle as string), "should be stored in the entity db").toBe(true);
        expect(col.dxf.owner, "should not be stored in an entity space").toBe(null);
      }
    });

    it("test_delete_mtext_with_linked_columns_from_entitydb", () => {
      // Delete MTEXT by EntityDB.delete_entity().
      const db = doc.entitydb;
      const mtext = newMtextWithLinkedColumns(3);
      doc.entitydb.add(mtext);
      const count = db.length;
      doc.entitydb.deleteEntity(mtext);
      db.purge();
      expect(db.length, "should delete all columns from entitydb").toBe(count - 3);
    });

    it("test_discard_mtext_with_linked_columns_from_entitydb", () => {
      // Discard MTEXT columns from entitydb, but do not destroy the entities.
      const db = doc.entitydb;
      const mtext = newMtextWithLinkedColumns(3);
      doc.entitydb.add(mtext);
      const count = db.length;
      doc.entitydb.discard(mtext);
      expect(db.length, "should discard all columns from entitydb").toBe(count - 3);
      expect(mtext.isAlive).toBe(true);
      for (const col of mtext.columns!.linked_columns) {
        expect(col.isAlive).toBe(true);
      }
    });

    it("test_destroy_mtext_with_linked_columns_from_entitydb", () => {
      // Delete MTEXT from EntityDB using MText.destroy().
      const db = doc.entitydb;
      const mtext = newMtextWithLinkedColumns(3);
      doc.entitydb.add(mtext);
      const count = db.length;
      mtext.destroy();
      db.purge();
      expect(db.length, "should delete all columns from entitydb").toBe(count - 3);
    });

    it("test_remove_dependencies_from_mtext_and_linked_columns", () => {
      const mtext = newMtextWithLinkedColumns(3);
      mtext.dxf.style = "StyleNotExist";
      mtext.syncCommonAttribsOfLinkedColumns();
      mtext.removeDependencies(doc as never);
      expect(mtext.dxf.style).toBe("Standard");
      for (const column of mtext.columns!.linked_columns) {
        expect(column.dxf.handle).toBe(null);
        expect(column.dxf.owner).toBe(null);
        expect(column.dxf.style).toBe("Standard");
      }
    });
  });

  it("test_copy_mtext_with_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    const mtext2 = mtext.copy();
    const columns = mtext.columns!;
    const columns2 = mtext2.columns!;
    expect(columns).not.toBe(columns2);
    expect(columns2.linked_columns.length).toBe(2);

    for (let i = 0; i < columns.linked_columns.length; i++) {
      expect(columns.linked_columns[i]).not.toBe(columns2.linked_columns[i]);
    }
  });

  it("test_transform_mtext_with_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    const offset = new Vec3(1, 2, 3);
    const mtext2 = mtext.copy();
    mtext2.translate(offset.x, offset.y, offset.z);
    expect((mtext2.dxf.insert as Vec3).isclose((mtext.dxf.insert as Vec3).add(offset))).toBe(true);
    const cols1 = mtext.columns!.linked_columns;
    const cols2 = mtext2.columns!.linked_columns;
    for (let i = 0; i < cols1.length; i++) {
      expect((cols2[i]!.dxf.insert as Vec3).isclose((cols1[i]!.dxf.insert as Vec3).add(offset))).toBe(true);
    }
  });

  it("test_scale_mtext_with_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    mtext.scale(2, 3, 1);
    expect(mtext.dxf.width).toBe(20);
    const columns = mtext.columns!;
    expect(columns.width).toBe(20);
    expect(columns.gutter_width).toBe(1);
    expect(columns.total_width).toBe(62);
    expect(columns.defined_height).toBe(150);
    for (const column of columns.linked_columns) {
      expect(column.dxf.width).toBe(20);
    }
  });

  it("test_sync_common_attribs_of_linked_columns", () => {
    const mtext = newMtextWithLinkedColumns(3);
    mtext.dxf.style = "NewStyle";
    // manual sync required - this is done automatically at DXF export:
    mtext.syncCommonAttribsOfLinkedColumns();
    for (const column of mtext.columns!.linked_columns) {
      expect(column.dxf.style).toBe("NewStyle");
    }
  });

  describe("TestPreprocessDXFExport", () => {
    const collector = new TagCollector(const_.DXF2000);

    it("test_successful_preprocessing", () => {
      const mtext = newMtextWithLinkedColumns(3);
      expect(mtext.preprocessExport(collector)).toBe(true);
    });

    it("test_accept_invalid_column_count", () => {
      // AutoCAD accepts a different column count as linked MTEXT entities.
      const mtext = newMtextWithLinkedColumns(3);
      (mtext as unknown as { _columns: MTextColumns })._columns.count = 4;
      expect(mtext.preprocessExport(collector)).toBe(true);
    });

    it("test_fail_for_destroyed_columns", () => {
      const mtext = newMtextWithLinkedColumns(3);
      mtext.columns!.linked_columns[0]!.destroy();
      expect(mtext.preprocessExport(collector)).toBe(false);
    });
  });

  describe("TestGetColumnContent", () => {
    function newMtext(): MText {
      const mtext = newMtextWithLinkedColumns(3);
      mtext.text = "Line1\\PLine2\\P";
      const cols = (mtext as unknown as { _columns: MTextColumns })._columns;
      cols.linked_columns[0]!.text = "Line3\\PLine4\\P";
      cols.linked_columns[1]!.text = "Line5\\PLine6\\P";
      return mtext;
    }

    it("test_get_raw_content_of_all_columns", () => {
      const mtext = newMtext();
      const content = mtext.allColumnsRawContent();
      expect(content).toBe("Line1\\PLine2\\PLine3\\PLine4\\PLine5\\PLine6\\P");
    });

    it("test_get_plain_text_of_all_columns_as_string", () => {
      const mtext = newMtext();
      const content = mtext.allColumnsPlainText(false);
      expect(content).toBe("Line1\nLine2\nLine3\nLine4\nLine5\nLine6\n");
    });

    it("test_get_plain_text_of_all_columns_as_list_of_strings", () => {
      const mtext = newMtext();
      const content = mtext.allColumnsPlainText(true);
      expect(content).toEqual("Line1 Line2 Line3 Line4 Line5 Line6".split(" "));
    });
  });
});
