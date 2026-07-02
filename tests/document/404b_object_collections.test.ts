// Port of upstream/tests/test_04_dxf_high_level_structs/test_404b_object_collections.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// Tests the ezdxf.entities.objectcollection module. Upstream exercises the
// generic ObjectCollection through a concrete implementation.
//
// PORT — concrete collection: upstream uses `MLeaderStyleCollection` (and its
// live `ezdxf.new()` document). The MLeaderStyle entity is a phase-5 stub here,
// so the ObjectCollection base class is exercised through `MaterialCollection`
// instead — the only fully-ported concrete collection. Its required entries are
// "ByBlock" / "ByLayer" / "Global" (three), where upstream's MLeaderStyle has a
// single "Standard". The test names are preserved; the entry name "Standard" is
// mapped to "Global" and the expected count 1 → 3. Behavior under test (the
// ObjectCollection get/new/delete/duplicate logic) is identical.
//
// PORT — doc fixture: a fake `doc` (EntityDB + ObjectsSection wired back as
// `doc.objects` + `rootdict` getter), like tests/document/409.

import { describe, it, expect, beforeAll } from "vitest";
import { EntityDB } from "../../src/entitydb.js";
import { ObjectsSection } from "../../src/sections/objects.js";
import { MaterialCollection } from "../../src/entities/material.js";
import { is_dxf_object } from "../../src/entities/dxfobj.js";
import type { Dictionary } from "../../src/entities/dictionary.js";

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
  return doc;
}

// PORT: standard/count values adapted to MaterialCollection (see file header).
const STANDARD = "Global";
const STANDARD_COUNT = 3;

describe("TestGetterMethods", () => {
  // PORT: read-only collection — upstream sets `doc.entitydb.locked = True`
  // after `ezdxf.new()`; the required entries already exist by then.
  let collectionRo: MaterialCollection;
  beforeAll(() => {
    const doc = makeDoc();
    collectionRo = new MaterialCollection(doc);
    doc.entitydb.locked = true;
  });

  it("len", () => {
    expect(collectionRo.length).toBe(STANDARD_COUNT);
  });

  it("iter", () => {
    expect([...collectionRo]).toHaveLength(STANDARD_COUNT);
  });

  it("is unique name", () => {
    expect(collectionRo.isUniqueName(STANDARD.toUpperCase())).toBe(false);
  });

  it("contains", () => {
    expect(collectionRo.has(STANDARD)).toBe(true);
  });

  it("contains is case insensitive", () => {
    expect(collectionRo.has(STANDARD.toUpperCase())).toBe(true);
  });

  it("getitem", () => {
    expect(collectionRo.at(STANDARD).dxf.name).toBe(STANDARD);
  });

  it("getitem is case insensitive", () => {
    expect(collectionRo.at(STANDARD.toUpperCase()).dxf.name).toBe(STANDARD);
  });

  it("get", () => {
    expect(collectionRo.get(STANDARD)!.dxf.name).toBe(STANDARD);
  });

  it("get is case insensitive", () => {
    expect(collectionRo.get(STANDARD.toUpperCase())!.dxf.name).toBe(STANDARD);
  });
});

describe("TestCreateNewEntry", () => {
  // PORT: module-scoped mutable collection, mirrors upstream `collection_rw`.
  let collectionRw: MaterialCollection;
  beforeAll(() => {
    collectionRw = new MaterialCollection(makeDoc());
  });

  it("new entry is an object", () => {
    const obj = collectionRw.new("New1");
    expect(is_dxf_object(obj)).toBe(true);
    expect(obj.dxf.name).toBe("New1");
  });

  it("new entry is added to collection", () => {
    const count = collectionRw.length;
    collectionRw.new("New2");
    expect(collectionRw.length).toBe(count + 1);
    expect(collectionRw.has("NEW2")).toBe(true); // case insensitive names
  });

  it("cannot use existing name", () => {
    collectionRw.new("New3");
    // case insensitive names
    expect(() => collectionRw.new("NEW3")).toThrow();
  });

  it("invalid char in name raises exception", () => {
    expect(() => collectionRw.new("New:")).toThrow();
  });
});

describe("TestDeleteEntry", () => {
  let collectionRw: MaterialCollection;
  beforeAll(() => {
    collectionRw = new MaterialCollection(makeDoc());
  });

  it("delete entry removes entry", () => {
    const count = collectionRw.length;
    collectionRw.new("Del1");
    collectionRw.delete("DEL1");
    expect(collectionRw.length).toBe(count);
  });

  it("delete non existing entry does not raise exception", () => {
    const count = collectionRw.length;
    collectionRw.delete("DEL2");
    expect(collectionRw.length).toBe(count);
  });
});

describe("TestDuplicateEntry", () => {
  let collectionRw: MaterialCollection;
  beforeAll(() => {
    collectionRw = new MaterialCollection(makeDoc());
  });

  it("duplicate existing entry", () => {
    const count = collectionRw.length;
    const obj = collectionRw.duplicateEntry(STANDARD.toUpperCase(), "Dup1");
    expect(is_dxf_object(obj)).toBe(true);
    expect(obj.dxf.name).toBe("Dup1");
    expect(collectionRw.length).toBe(count + 1);
  });

  it("duplicate non existing entry raises exception", () => {
    expect(() => collectionRw.duplicateEntry("NON_EXISTING_ENTRY", "Dup1")).toThrow();
  });

  it("new entry replaces existing entry", () => {
    const count = collectionRw.length;
    const obj1 = collectionRw.duplicateEntry(STANDARD.toUpperCase(), "Dup2");
    const obj2 = collectionRw.duplicateEntry(STANDARD, "DUP2");
    expect(obj1).not.toBe(obj2); // obj2 must be a new object
    expect(collectionRw.get("Dup2")).toBe(obj2); // obj2 should replace obj1
    expect(collectionRw.length).toBe(count + 1);
  });

  it("duplicated entries have same content", () => {
    const attribs = (obj: { dxf: { allExistingDxfAttribs(): Record<string, unknown> } }) => {
      const a = obj.dxf.allExistingDxfAttribs();
      delete a["handle"];
      delete a["name"];
      return a;
    };

    const obj0 = collectionRw.get(STANDARD)!;
    const obj1 = collectionRw.duplicateEntry(STANDARD.toUpperCase(), "Dup3");
    const attribs0 = attribs(obj0);
    const attribs1 = attribs(obj1);
    expect(Object.keys(attribs0).length).toBeGreaterThan(1);
    expect(attribs1).toEqual(attribs0);
    expect(obj1.getReactors()).toEqual(obj0.getReactors());
  });

  it("duplicated entry is stored in objects section", () => {
    const obj = collectionRw.duplicateEntry(STANDARD.toUpperCase(), "Dup4");
    const objDoc = obj.doc as unknown as { objects: ObjectsSection };
    expect(objDoc.objects.has(obj.dxf.handle as string)).toBe(true);
  });

  it("invalid char in new name raises exception", () => {
    expect(() => collectionRw.duplicateEntry(STANDARD, "New:")).toThrow();
  });
});

it("clear", () => {
  const collection = new MaterialCollection(makeDoc());
  collection.clear();
  // This creates an invalid DXF file!!!
  expect(collection.length).toBe(0);
});
