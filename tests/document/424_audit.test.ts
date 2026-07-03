// Port of upstream/tests/test_04_dxf_high_level_structs/test_424_audit.py
// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Auditor, AuditError, BlockCycleDetector } from "../../src/audit.js";
import * as factory from "../../src/entities/factory.js";
import { DXFTagStorage } from "../../src/entities/dxfentity.js";
import { Attrib } from "../../src/entities/attrib.js";
import type { Drawing } from "../../src/document.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

// PORT: `entity.dxf.__dict__["x"] = v` (bypass the 'set' validator) →
// `entity.dxf.unprotectedSet("x", v)`.

const sharedDoc = newDoc("R2000"); // fixture scope="module"

function makeAuditor(doc: Drawing = sharedDoc): Auditor {
  return new Auditor(doc);
}

function makeEntity(doc: Drawing = sharedDoc): DXFEntity {
  return doc.modelspace().addLine([0, 0], [100, 0]) as unknown as DXFEntity;
}

it("test color index", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.unprotectedSet("color", -1); // by pass 'set' validator
  auditor.checkEntityColorIndex(entity);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_COLOR_INDEX);

  auditor.reset();
  entity.dxf.unprotectedSet("color", 258); // by pass 'set' validator
  auditor.checkEntityColorIndex(entity);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_COLOR_INDEX);
});

it("test lineweight too small", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.unprotectedSet("lineweight", -5); // by pass 'set' validator
  auditor.checkEntityLineweight(entity);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_LINEWEIGHT);
  expect(entity.dxf.lineweight).toBe(-1);
});

it("test lineweight too big", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.unprotectedSet("lineweight", 212); // by pass 'set' validator
  auditor.checkEntityLineweight(entity);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_LINEWEIGHT);
  expect(entity.dxf.lineweight).toBe(211);
});

it("test invalid lineweight", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.unprotectedSet("lineweight", 10); // by pass 'set' validator
  auditor.checkEntityLineweight(entity);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_LINEWEIGHT);
  expect(entity.dxf.lineweight).toBe(13);
});

it("test for valid layer name", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.unprotectedSet("layer", "Invalid/"); // by pass 'set' validator
  auditor.checkForValidLayerName(entity);
  expect(auditor.errors.length).toBe(1);
  expect(auditor.errors[0]!.code).toBe(AuditError.INVALID_LAYER_NAME);
});

it("test if layer linetype exist", () => {
  const doc = newDoc();
  doc.layers.add("Layer0", { linetype: "DoesNotExist" });
  const auditor = doc.audit();
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.UNDEFINED_LINETYPE);
});

it("test for existing owner", () => {
  const entity = makeEntity();
  const auditor = makeAuditor();
  entity.dxf.owner = "FFFFFF";
  auditor.checkOwnerExist(entity);
  auditor.emptyTrashcan();
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_OWNER_HANDLE);
  expect(entity.isAlive).toBe(false); // delete entity without valid owner
});

it.each(["TEXT", "MTEXT", "ATTRIB", "ATTDEF"])(
  "test for existing text style: %s",
  (TYPE) => {
    const auditor = makeAuditor();
    const text = factory.new(TYPE, { style: "UNDEFINED" }, sharedDoc);
    auditor.checkTextStyle(text);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.UNDEFINED_TEXT_STYLE);
    expect(text.dxf.style).toBe("Standard");
  },
);

it("test block cycle detector setup", () => {
  const doc = newDoc();
  const a = doc.blocks.new("a");
  const b = doc.blocks.new("b");
  const c = doc.blocks.new("c");
  a.addBlockref("b", [0, 0]);
  a.addBlockref("c", [0, 0]);
  b.addBlockref("c", [0, 0]);
  c.addBlockref("a", [0, 0]); // cycle

  const detector = new BlockCycleDetector(doc);
  expect(detector.hasCycle("a")).toBe(true);
  expect(detector.hasCycle("b")).toBe(true);
  expect(detector.hasCycle("c")).toBe(true);

  const auditor = new Auditor(doc);
  auditor.checkBlockReferenceCycles();
  expect(auditor.errors.length).toBe(3); // one entry for each involved block: 'a','b','c'
  expect(auditor.errors[0]!.code).toBe(AuditError.INVALID_BLOCK_REFERENCE_CYCLE);
  expect(auditor.errors[1]!.code).toBe(AuditError.INVALID_BLOCK_REFERENCE_CYCLE);
  expect(auditor.errors[2]!.code).toBe(AuditError.INVALID_BLOCK_REFERENCE_CYCLE);
});

it("test block cycle detector", () => {
  const detector = new BlockCycleDetector(sharedDoc);
  detector.blocks = {
    a: new Set("bcd"), // no cycle
    b: new Set(),
    c: new Set("x"),
    d: new Set("xy"),
    e: new Set("e"), // short cycle
    f: new Set("g"),
    g: new Set("h"),
    h: new Set("i"),
    i: new Set("f"), // long cycle
    j: new Set("k"),
    k: new Set("j"), // short cycle
    x: new Set(),
    y: new Set(),
  };
  expect(detector.hasCycle("a")).toBe(false);
  expect(detector.hasCycle("b")).toBe(false);
  expect(detector.hasCycle("c")).toBe(false);
  expect(detector.hasCycle("d")).toBe(false);
  expect(detector.hasCycle("e")).toBe(true);
  expect(detector.hasCycle("f")).toBe(true);
  expect(detector.hasCycle("g")).toBe(true);
  expect(detector.hasCycle("h")).toBe(true);
  expect(detector.hasCycle("i")).toBe(true);
  expect(detector.hasCycle("j")).toBe(true);
  expect(detector.hasCycle("k")).toBe(true);
  expect(detector.hasCycle("x")).toBe(false);
  expect(detector.hasCycle("y")).toBe(false);
});

it("test broken block cycle detector", () => {
  const detector = new BlockCycleDetector(sharedDoc);
  detector.blocks = {
    a: new Set("bcd"), // 'd' does not exist
    b: new Set(),
    c: new Set(),
  };
  expect(detector.hasCycle("a")).toBe(false);
  expect(detector.hasCycle("b")).toBe(false);
});

it("test fix invalid leader", () => {
  const doc = sharedDoc;
  const msp = doc.modelspace();
  // no creator interface for LEADER (yet)
  const leader = factory.new("LEADER", undefined, doc);
  doc.entitydb.add(leader);
  msp.addEntity(leader as never);
  expect(leader.isAlive).toBe(true);

  const auditor = makeAuditor();
  leader.audit(auditor);
  expect(leader.isAlive).toBe(false);
  expect(auditor.fixes[auditor.fixes.length - 1]!.code).toBe(
    AuditError.INVALID_VERTEX_COUNT,
  );
});

it("test fix invalid insert", () => {
  const doc = sharedDoc;
  const msp = doc.modelspace();
  const auditor = makeAuditor();
  const insert = msp.addBlockref("TEST_INVALID_INSERT", [0, 0]);
  insert.audit(auditor);
  auditor.emptyTrashcan(); // explicit call required
  expect(insert.isAlive).toBe(false);
  expect(auditor.fixes[auditor.fixes.length - 1]!.code).toBe(
    AuditError.UNDEFINED_BLOCK,
  );
});

it("test fix insert scale", () => {
  const doc = sharedDoc;
  const msp = doc.modelspace();
  const auditor = makeAuditor();
  const testBlock = "TEST_INSERT";
  if (!doc.blocks.has(testBlock)) {
    doc.blocks.new(testBlock);
  }
  const insert = msp.addBlockref(testBlock, [0, 0], {
    xscale: 0,
    yscale: 0,
    zscale: 0,
  });
  insert.audit(auditor);
  expect(insert.dxf.xscale).toBe(1.0);
  expect(insert.dxf.yscale).toBe(1.0);
  expect(insert.dxf.zscale).toBe(1.0);
});

it("test remove invalid entities from blocks", () => {
  // The model space is just a BLOCK!
  const doc = newDoc();
  const msp = doc.modelspace();
  // hack hack hack!
  msp.entitySpace.add(new DXFTagStorage());
  const auditor = doc.audit();
  expect([...msp].length).toBe(0);
  expect(auditor.fixes.length).toBe(1);
});

it("test remove standalone attrib entities from blocks", () => {
  // The model space is just a BLOCK!
  const doc = newDoc();
  const msp = doc.modelspace();
  // Missing tag is a different issue!
  msp.addEntity(Attrib.new({ dxfattribs: { tag: "test" } }) as never);
  const auditor = doc.audit();
  expect([...msp].length).toBe(0);
  expect(auditor.fixes.length).toBe(1);
});

it("test fix invalid transparency", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const line = msp.addLine([0, 0], [1, 0]);
  // transparency value requires 0x02000000 bit set
  line.dxf.unprotectedSet("transparency", 0x10000000);
  const auditor = new Auditor(doc);
  (line as unknown as DXFEntity).audit(auditor);
  expect(line.dxf.hasattr("transparency")).toBe(false);
  expect(auditor.fixes.length).toBe(1);
});

it("test fix entities with invalid owner handle", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const line = msp.addLine([0, 0], [1, 0]);

  const block = doc.blocks.new("TEST");
  block.addEntity(line as unknown as never);

  const result = doc.audit();
  const fix = result.fixes[0]!;
  expect(fix.code).toBe(AuditError.REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE);

  expect(block.length).toBe(1);
  expect(msp.length).toBe(0);
  expect(line.dxf.owner).toBe(block.dxf.handle);
});

it("test destroyed modelspace", () => {
  // User destroyed modelspace layout?
  const doc = newDoc();
  const msp = doc.modelspace();
  // You can shoot yourself in the foot if you want:
  msp.blockRecord.destroy();

  const result = doc.audit();
  expect(result.hasErrors).toBe(true); // non-recoverable error expected
  expect(
    result.errors.some((error) => error.code === AuditError.MODELSPACE_NOT_FOUND),
  ).toBe(true);
});

it("test destroyed active paperspace", () => {
  // User destroyed paperspace layouts?
  const doc = newDoc();
  // You can shoot yourself in the foot if you want:
  for (const block of doc.blocks) {
    if (block.isAnyPaperspace) {
      block.blockRecord.destroy();
    }
  }

  const result = doc.audit();
  expect(result.hasErrors).toBe(true); // non-recoverable error expected
  expect(
    result.errors.some(
      (error) => error.code === AuditError.ACTIVE_PAPERSPACE_LAYOUT_NOT_FOUND,
    ),
  ).toBe(true);
});

// PORT: silence unused-import lints for symbols kept to mirror upstream fixtures.
void describe;
void beforeEach;
