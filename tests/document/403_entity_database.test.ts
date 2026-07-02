// Port of upstream/tests/test_04_dxf_high_level_structs/test_403_entity_database.py
// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// PORT — auditor fixture: upstream builds `Auditor(ezdxf.new())`. The real
// `Auditor` / `Drawing` are phase-6 / phase-4 modules, but `EntityDB.audit`
// only calls `auditor.fixedError`, so a minimal fake satisfies every assertion
// here (the tests check DB state, not recorded audit errors). The integrity
// tests are therefore ported in full rather than skipped.
//
// PORT — Python subscript / membership operators map to methods:
//   db["h"]        → db.getItem("h")   (throws on missing, like KeyError)
//   db["h"] = e    → db.setItem("h", e)
//   del db["h"]    → db.delItem("h")
//   "h" in db      → db.has("h")
//   len(db)        → db.length

import { describe, it, expect, beforeEach } from "vitest";
import { EntityDB } from "../../src/entitydb.js";
import { DXFEntity } from "../../src/entities/dxfentity.js";
import type { Auditor } from "../../src/audit.js";

const ENTITY = DXFEntity.new({ handle: "FFFF" });
const auditor = { fixedError(): void {} } as unknown as Auditor;

let db: EntityDB;
beforeEach(() => {
  db = new EntityDB();
  db.setItem("FEFE", ENTITY);
});

describe("EntityDB", () => {
  it("get value", () => {
    expect(db.getItem("FEFE")).toBe(ENTITY);
  });

  it("set value", () => {
    const newEntity = DXFEntity.new({ handle: "FEFE" });
    db.setItem("FEFE", newEntity);
    expect(db.getItem("FEFE")).toBe(newEntity);
  });

  it("del value", () => {
    db.delItem("FEFE");
    expect(() => db.getItem("FEFE")).toThrow();
    expect(db.length).toBe(0);
  });

  it("delete entity", () => {
    const localDb = new EntityDB();
    const entity = new DXFEntity();
    localDb.add(entity);
    expect(localDb.length).toBe(1);
    localDb.deleteEntity(entity);
    expect(localDb.length).toBe(0);
  });

  it("delete dead entity", () => {
    const localDb = new EntityDB();
    const entity = DXFEntity.new({ handle: "FEFE" });
    localDb.add(entity);
    expect(localDb.length).toBe(1);
    entity.destroy();
    // deleteEntity() should not raise an error if entity is not alive!
    localDb.deleteEntity(entity);
    // but entity.destroy() does not remove entity from EntityDB!
    expect(localDb.has("FEFE")).toBe(true);
    expect(localDb.length).toBe(1);
    // Auditor() removes such dead entities from database, see restore integrity purge.
  });

  it("keys", () => {
    expect([...db.keys()]).toEqual(["FEFE"]);
  });

  it("values", () => {
    const values = [...db.values()];
    expect(values).toHaveLength(1);
    expect(values[0]).toBe(ENTITY);
  });

  it("items", () => {
    const items = [...db.items()];
    expect(items).toHaveLength(1);
    expect(items[0]![0]).toBe("FEFE");
    expect(items[0]![1]).toBe(ENTITY);
  });

  it("get", () => {
    expect(db.get("ABCD")).toBeUndefined();
  });

  it("add tags", () => {
    const localDb = new EntityDB();
    localDb.add(ENTITY);
    expect(localDb.has("FFFF")).toBe(true);
  });

  it("len", () => {
    expect(db.length).toBe(1);
  });

  it("restore integrity purge", () => {
    const localDb = new EntityDB();
    const e = DXFEntity.new();
    localDb.add(e);
    expect(localDb.length).toBe(1);
    localDb.audit(auditor);
    expect(localDb.length).toBe(1);
    e.destroy();
    localDb.audit(auditor);
    expect(localDb.length).toBe(0);
  });

  it("restore integrity recover", () => {
    const localDb = new EntityDB();
    const e = DXFEntity.new({ handle: "ABBA" });
    localDb.add(e);
    expect(localDb.length).toBe(1);

    // modify handle
    e.dxf.handle = "FEFE";
    expect(localDb.has("ABBA")).toBe(true);
    expect(localDb.has("FEFE")).toBe(false);

    localDb.audit(auditor);
    expect(localDb.length).toBe(1);
    expect(localDb.has("FEFE")).toBe(true);
    expect(localDb.has("ABBA")).toBe(false);
  });

  it("restore integrity remove invalid None", () => {
    const localDb = new EntityDB();
    const e = DXFEntity.new();
    localDb.add(e);
    expect(localDb.length).toBe(1);

    // set invalid handle
    e.dxf.handle = null;
    localDb.audit(auditor);
    expect(localDb.length).toBe(0);
  });

  it("restore integrity remove invalid handle", () => {
    const localDb = new EntityDB();
    const e = DXFEntity.new({ handle: "ABBA" });
    localDb.add(e);
    expect(localDb.length).toBe(1);

    // set invalid handle
    e.dxf.handle = "XFFF";
    localDb.audit(auditor);
    expect(localDb.length).toBe(0);
  });

  it("add entity multiple times", () => {
    const localDb = new EntityDB();
    const e = new DXFEntity();
    localDb.add(e);
    const handle = e.dxf.handle;
    expect(localDb.length).toBe(1);

    localDb.add(e);
    expect(e.dxf.handle).toBe(handle); // handle must not change
    expect(localDb.length).toBe(1); // do not store same entity multiple times
  });

  it("discard contained entity", () => {
    const localDb = new EntityDB();
    const e = new DXFEntity();
    localDb.add(e);
    expect(localDb.length).toBe(1);
    localDb.discard(e);
    expect(localDb.length).toBe(0);
    expect(e.dxf.handle).toBeNull();
  });

  it("discard entity with none handle", () => {
    const localDb = new EntityDB();
    const e = new DXFEntity();
    expect(e.dxf.handle).toBeNull();
    // call should not raise any Exception
    localDb.discard(e);
    // 2nd call should not raise any Exception
    localDb.discard(e);
  });

  it("discard entity with handle not in database", () => {
    const localDb = new EntityDB();
    const e = new DXFEntity();
    e.dxf.handle = "ABBA";
    expect(localDb.has(e.dxf.handle as string)).toBe(false);
    // call should not raise any Exception
    localDb.discard(e);
    // 2nd call should not raise any Exception
    localDb.discard(e);
    // set handle to None, only if entity was removed
    expect(e.dxf.handle).toBe("ABBA");
  });

  it("trashcan context manager", () => {
    const localDb = new EntityDB();
    const entities = Array.from({ length: 5 }, () => new DXFEntity());
    for (const e of entities) {
      localDb.add(e);
    }
    const handles = [...localDb.keys()];
    localDb.trashcan((trashcan) => {
      trashcan.add(handles[0]!);
      trashcan.add(handles[1]!);
    });

    expect(localDb.length).toBe(3);
    expect(entities[0]!.isAlive).toBe(false);
    expect(entities[1]!.isAlive).toBe(false);
  });

  it("reset entity handle", () => {
    const localDb = new EntityDB();
    const entity = new DXFEntity();
    localDb.add(entity);
    expect(localDb.resetHandle(entity, "FEFE")).toBe(true);
    expect(entity.dxf.handle).toBe("FEFE");
    expect(localDb.has("FEFE")).toBe(true);
  });

  it("can not reset entity handle", () => {
    // Can not reset the DXF handle of an entity to a handle, which is already
    // used by another entity.
    const localDb = new EntityDB();
    const entity1 = new DXFEntity();
    const entity2 = new DXFEntity();
    localDb.add(entity1);
    localDb.add(entity2);
    const handle = entity1.dxf.handle;

    expect(localDb.resetHandle(entity1, entity2.dxf.handle as string)).toBe(false);
    expect(entity1.dxf.handle).toBe(handle);
  });

  it("query method exist", () => {
    const localDb = new EntityDB();
    localDb.add(new DXFEntity());
    localDb.add(new DXFEntity());
    expect(localDb.query().length).toBe(2);
  });
});
