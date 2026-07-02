// Port of upstream/tests/test_04_dxf_high_level_structs/test_409_create_objects.py
// Copyright (c) 2016-2017, Manfred Moitzi
// License: MIT License
//
// PORT — doc fixture: upstream uses `ezdxf.new("R2000")` (a live Drawing, phase 4
// W6). Here the OBJECTS-section bootstrap is reproduced directly: a fake `doc`
// carrying an `EntityDB`, an `ObjectsSection` wired back as `doc.objects`, and a
// `rootdict` getter delegating to the section. `setupObjectManagementTables`
// (called by `Drawing._finalize_setup`) creates the 11 management dictionaries,
// so the assertions run against the real objects/dictionary code paths.

import { describe, it, expect, beforeEach } from "vitest";
import { EntityDB } from "../../src/entitydb.js";
import { ObjectsSection } from "../../src/sections/objects.js";
import type { Dictionary } from "../../src/entities/dictionary.js";
import type { DXFObject } from "../../src/entities/dxfobj.js";

const _OBJECT_TABLE_NAMES = [
  "ACAD_COLOR",
  "ACAD_GROUP",
  "ACAD_LAYOUT",
  "ACAD_MATERIAL",
  "ACAD_MLEADERSTYLE",
  "ACAD_MLINESTYLE",
  "ACAD_PLOTSETTINGS",
  "ACAD_PLOTSTYLENAME",
  "ACAD_SCALELIST",
  "ACAD_TABLESTYLE",
  "ACAD_VISUALSTYLE",
];

interface FakeDoc {
  entitydb: EntityDB;
  dxfversion: string;
  isLoading: boolean;
  objects: ObjectsSection;
  readonly rootdict: Dictionary;
}

function makeDoc(): FakeDoc {
  const entitydb = new EntityDB();
  const doc = {
    entitydb,
    dxfversion: "AC1015",
    isLoading: false,
  } as unknown as FakeDoc;
  const objects = new ObjectsSection(doc);
  (doc as { objects: ObjectsSection }).objects = objects;
  Object.defineProperty(doc, "rootdict", { get: () => objects.rootdict });
  objects.setupObjectManagementTables(objects.rootdict);
  return doc;
}

let doc: FakeDoc;
beforeEach(() => {
  doc = makeDoc();
});

describe("create objects", () => {
  it("setup rootdict", () => {
    const rootdict = doc.rootdict;
    expect(rootdict.dxftype()).toBe("DICTIONARY");
  });

  it("add new sub dict", () => {
    const rootdict = doc.rootdict;
    const newDict = rootdict.addNewDict("A_SUB_DICT");
    expect(newDict.dxftype()).toBe("DICTIONARY");
    expect(newDict.length).toBe(0);
    expect(rootdict.has("A_SUB_DICT")).toBe(true);
    expect(rootdict.dxf.handle).toBe(newDict.dxf.owner);
  });

  it("required tables exist", () => {
    const rootdict = doc.rootdict;
    for (const tableName of _OBJECT_TABLE_NAMES) {
      expect(rootdict.has(tableName), `table ${tableName} not found.`).toBe(true);
    }
  });

  it("new plot style name table", () => {
    const rootdict = doc.rootdict;
    const plotStyleNameTable = rootdict.at("ACAD_PLOTSTYLENAME") as DXFObject;
    expect(plotStyleNameTable.dxftype()).toBe("ACDBDICTIONARYWDFLT");
    const placeHolder = (plotStyleNameTable as unknown as Dictionary).at("Normal") as DXFObject;
    expect(placeHolder.dxftype()).toBe("ACDBPLACEHOLDER");
    expect(placeHolder.dxf.owner).toBe(plotStyleNameTable.dxf.handle);
  });
});
