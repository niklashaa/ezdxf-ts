// Port of upstream/tests/test_01_dxf_entities/test_137_sortentstable.py
// Copyright (c) 2018 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { SortEntsTable } from "../../src/entities/dxfobj.js";

// PORT: upstream constructs the entity via `ezdxf.new("R2000")` +
// `doc.objects.new_entity("SORTENTSTABLE", ...)`; the Drawing/objects section and
// the entity database (needed by remove_invalid_handles) are phase-4 modules.
it.skip("sort entities table (needs Drawing, phase 4)", () => {});
it.skip("sort entities table as list (needs Drawing, phase 4)", () => {});
it.skip("sort entities table to dict (needs Drawing, phase 4)", () => {});
it.skip("remove invalid handles (needs Drawing, phase 4)", () => {});
it.skip("remove handle (needs Drawing, phase 4)", () => {});

const SORT_ENTITIES_TABLE = `0
SORTENTSTABLE
5
0
102
{ACAD_REACTORS
330
0
102
}
330
0
100
AcDbSortentsTable
330
ABBA
331
1
5
A
331
2
5
B
`;

describe("SortEntsTable", () => {
  it("load table", () => {
    const table = SortEntsTable.fromText(SORT_ENTITIES_TABLE) as SortEntsTable;
    expect(table.dxf.block_record_handle).toBe("ABBA");
    expect(table.length).toBe(2);
    expect(table.table.get("1")).toBe("A");
    expect(table.table.get("2")).toBe("B");
  });
});
