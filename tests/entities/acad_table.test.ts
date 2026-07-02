// Hand-written tests for src/entities/acadTable.ts — no upstream equivalent.
// ezdxf ships acad_table.py as a partial implementation with no test module of
// its own; these tests pin the ported behaviour: registration shape, verbatim
// round-trip of ACAD_TABLE via AcadTableBlockContent, TABLESTYLE falling back to
// DXFTagStorage (TableStyle unregistered), and read_acad_table_content parsing.
import { describe, it, expect } from "vitest";
import {
  AcadTable,
  AcadTableBlockContent,
  TableStyle,
  read_acad_table_content,
} from "../../src/entities/acadTable.js";
import { DXFTagStorage } from "../../src/entities/dxfentity.js";
import { ENTITY_CLASSES, cls } from "../../src/entities/factory.js";
import { DXFTypeError } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

const ACAD_TABLE = `0
ACAD_TABLE
5
2E1
330
1F
100
AcDbEntity
8
0
100
AcDbBlockReference
2
*T1
10
100.0
20
200.0
30
0.0
100
AcDbTable
280
0
342
ABC
343
DEF
91
1
92
2
171
1
1
Cell A
171
1
1
Cell B
`;

describe("acad_table registration", () => {
  it("only AcadTableBlockContent is registered for ACAD_TABLE", () => {
    // PORT: upstream decorates only AcadTableBlockContent with
    // @factory.register_entity; AcadTable and TableStyle stay unregistered.
    expect(ENTITY_CLASSES.get("ACAD_TABLE")).toBe(
      AcadTableBlockContent as unknown,
    );
    expect(ENTITY_CLASSES.has("TABLESTYLE")).toBe(false);
  });

  it("TABLESTYLE falls back to DXFTagStorage", () => {
    // TableStyle is defined but not registered, so the factory default class
    // (DXFTagStorage) handles TABLESTYLE — and it round-trips verbatim.
    expect(cls("TABLESTYLE")).toBe(DXFTagStorage as unknown);
    expect(new TableStyle().dxftype()).toBe("TABLESTYLE");
    expect(new AcadTable().dxftype()).toBe("ACAD_TABLE");
  });
});

describe("AcadTableBlockContent", () => {
  it("loads block reference and table attributes", () => {
    const table = AcadTableBlockContent.fromText(
      ACAD_TABLE,
    ) as AcadTableBlockContent;
    expect(table.dxftype()).toBe("ACAD_TABLE");
    expect(table.getBlockName()).toBe("*T1");
    expect(table.getInsertLocation().isEqual([100, 200, 0])).toBe(true);
    expect(table.dxf.table_style_id).toBe("ABC");
    expect(table.dxf.block_record_handle).toBe("DEF");
    expect(table.dxf.n_rows).toBe(1);
    expect(table.dxf.n_cols).toBe(2);
  });

  it("round-trips verbatim", () => {
    const table = AcadTableBlockContent.fromText(
      ACAD_TABLE,
    ) as AcadTableBlockContent;
    const collector = new TagCollector();
    table.exportDxf(collector);
    const expected = basicTagsFromText(ACAD_TABLE);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});

describe("read_acad_table_content", () => {
  it("returns the table content as rows", () => {
    const table = AcadTableBlockContent.fromText(
      ACAD_TABLE,
    ) as AcadTableBlockContent;
    const content = read_acad_table_content(table);
    expect(content).toEqual([["Cell A", "Cell B"]]);
  });

  it("stores all values in the first row when row/column count is missing", () => {
    const TABLE_NO_COUNT = `0
ACAD_TABLE
5
2E1
330
1F
100
AcDbEntity
8
0
100
AcDbBlockReference
2
*T1
100
AcDbTable
280
0
171
1
1
Cell A
171
1
1
Cell B
`;
    const table = AcadTableBlockContent.fromText(
      TABLE_NO_COUNT,
    ) as AcadTableBlockContent;
    const content = read_acad_table_content(table);
    expect(content).toEqual([["Cell A", "Cell B"]]);
  });

  it("raises DXFTypeError for a non ACAD_TABLE entity", () => {
    const notATable = DXFTagStorage.fromText(`0
POINT
5
2E1
100
AcDbEntity
8
0
100
AcDbPoint
10
0.0
20
0.0
30
0.0
`) as DXFTagStorage;
    expect(() => read_acad_table_content(notATable)).toThrow(DXFTypeError);
  });
});
