// Port of upstream/tests/test_04_dxf_high_level_structs/test_410_table.py
// Copyright (c) 2011-2021, Manfred Moitzi
// License: MIT License
//
// PORT — fake-doc pattern: the upstream fixtures use `ezdxf.new().appids`, but a
// real `Drawing` lands in phase-4 W6. A `Table` only needs a document with an
// `entitydb` (a real `EntityDB`) + `dxfversion`; `LayerTable`/`ViewportTable`
// additionally read `materials`/`plotstyles` from the doc, stubbed here. The
// APPID table is seeded with the "ACAD" entry that `ezdxf.new()` provides.
//
// PORT — the load-from-text tests (`test_ac1009_load_table`,
// `test_ac1024_load_table`, `test_load_table_with_invalid_table_entry`) need the
// entity-loading half of `loader.ts` (`loadDxfEntities`, still stubbed) and a
// real Drawing, so they are skipped until phase-4 W6/W7.

import { describe, it, expect } from "vitest";
import {
  Table,
  AppIDTable,
  ViewportTable,
  type TableDocument,
} from "../../src/sections/table.js";
import { EntityDB } from "../../src/entitydb.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { DXFTableEntryError } from "../../src/lldxf/const.js";

function fakeDoc(dxfversion = "AC1027"): TableDocument {
  return {
    entitydb: new EntityDB(),
    dxfversion,
    isLoading: false,
    materials: { get: (_n: string) => "0" },
    plotstyles: { get: (_n: string) => "0" },
  } as unknown as TableDocument;
}

// Build an APPID table with a head handle and the default "ACAD" entry, the same
// entry that ezdxf.new() creates during _finalize_setup.
function appidTable(): AppIDTable {
  const doc = fakeDoc();
  const table = new AppIDTable();
  table.reset(doc, doc.entitydb.nextHandle());
  doc.entitydb.add(table.head);
  table.new("ACAD");
  return table;
}

it("table entry dxf type", () => {
  expect(AppIDTable.TABLE_TYPE).toBe("APPID");
  expect(new AppIDTable().TABLE_TYPE).toBe("APPID");
});

it.skip("ac1009 load table (needs loadDxfEntities + Drawing, phase 4 W6/W7)", () => {
  // load_entities(AC1009TABLE) → 10 APPID entries.
});

it.skip("load table with invalid table entry (needs loadDxfEntities, phase 4 W6/W7)", () => {
  // A LAYERS table with an invalid APPID entry, ignored at load stage.
});

it("ac1009 write", () => {
  const table = appidTable();
  const collector = new TagCollector("AC1009");
  table.exportDxf(collector);
  const tags = collector.tags;
  expect([tags[0]!.code, tags[0]!.value]).toEqual([0, "TABLE"]);
  expect([tags[1]!.code, tags[1]!.value]).toEqual([2, "APPID"]);
  // exporting table entries is tested by associated class tests
  const last = tags[tags.length - 1]!;
  expect([last.code, last.value]).toEqual([0, "ENDTAB"]);
});

it.skip("ac1024 load table (needs loadDxfEntities + Drawing, phase 4 W6/W7)", () => {
  // load_entities(AC1024TABLE) → 10 APPID entries.
});

it("ac1024 write", () => {
  const table = appidTable();
  const collector = new TagCollector("R2004");
  table.exportDxf(collector);
  const tags = collector.tags;
  expect([tags[0]!.code, tags[0]!.value]).toEqual([0, "TABLE"]);
  expect([tags[1]!.code, tags[1]!.value]).toEqual([2, "APPID"]);
  const last = tags[tags.length - 1]!;
  expect([last.code, last.value]).toEqual([0, "ENDTAB"]);
});

it("get table entry", () => {
  const table = appidTable();
  const entry = table.get("ACAD");
  expect(entry.dxf.name).toBe("ACAD");
});

it("entry names are case insensitive", () => {
  const table = appidTable();
  const entry = table.get("acad");
  expect(entry.dxf.name).toBe("ACAD");
});

it("duplicate entry", () => {
  const table = appidTable();
  const newEntry = table.duplicateEntry("ACAD", "ACAD2018");
  expect(newEntry.dxf.name).toBe("ACAD2018");

  const entry2 = table.get("ACAD2018");
  expect(newEntry.dxf.handle).toBe(entry2.dxf.handle);

  const newEntry2 = table.duplicateEntry("ACAD2018", "ACAD2019");
  newEntry.dxf.flags = 71;
  newEntry2.dxf.flags = 17;
  // really different entities
  expect(newEntry.dxf.flags).toBe(71);
  expect(newEntry2.dxf.flags).toBe(17);
});

it("create vport table", () => {
  // PORT: replaces the ezdxf.new() fixture with a fake-doc ViewportTable seeded
  // with the standard "*Active" viewport, exercising the multi-entry semantics.
  const doc = fakeDoc();
  const viewports = new ViewportTable();
  viewports.reset(doc, doc.entitydb.nextHandle());
  doc.entitydb.add(viewports.head);
  viewports.new("*Active");

  expect(viewports.length).toBe(1);
  // standard viewport exists
  expect(viewports.hasEntry("*Active")).toBe(true);

  // create a multi-viewport configuration: two entries with the same name
  const vp1 = viewports.new("V1");
  const vp2 = viewports.new("V1");
  expect(viewports.length).toBe(3);

  // get multi-viewport configuration as list
  const conf = viewports.getConfig("V1");
  expect(conf.length).toBe(2);

  // check handles
  const vports = [vp1, vp2];
  expect(vports).toContain(conf[0]);
  expect(vports).toContain(conf[1]);

  expect(viewports.hasEntry("Test")).toBe(false);
  expect(() => viewports.getConfig("test")).toThrow(DXFTableEntryError);

  // delete: ignore not existing configurations
  expect(() => viewports.deleteConfig("test")).toThrow(DXFTableEntryError);

  // delete multi config
  viewports.deleteConfig("V1");
  expect(viewports.length).toBe(1);
});

// PORT: `Table` is imported to mirror upstream; the base-table load tests that
// use it are skipped above.
void Table;
