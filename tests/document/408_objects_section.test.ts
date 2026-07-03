// Port of upstream/tests/test_04_dxf_high_level_structs/test_408_objects_section.py
// Copyright (c) 2011-2023, Manfred Moitzi
// License: MIT License
//
// PORT: `test_load_section` stays skipped — it builds the section from
// `load_entities(...)`, which needs the `loadDxfEntities` test helper (still
// deferred). `TestAuditObjectSection` now runs against the real `Auditor` and
// the OBJECTS-section `_Sanitizer` (owner-handle restore, orphan removal,
// known-dictionary validation).

import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Point } from "../../src/entities/point.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

it.skip("load section (needs loadDxfEntities, phase 4)", () => {});

describe("TestAuditObjectSection", () => {
  it("auditor removes invalid entities", () => {
    const doc = newDoc();
    const count = doc.objects.length;
    // hack hack hack!
    doc.objects.getEntitySpace().add(new Point() as unknown as DXFEntity);
    const auditor = doc.audit();
    expect(auditor.fixes.length).toBe(1);
    expect(doc.objects.length).toBe(count); // should call purge() automatically
  });

  it("audit restores deleted owner tag", () => {
    const doc = newDoc();
    const d = doc.rootdict.addNewDict("TestMe");
    d.dxf.discard("owner");
    doc.audit();
    // expected rootdict as owner
    expect(d.dxf.owner).toBe(doc.rootdict.dxf.handle);
  });

  it("validate known dictionaries", () => {
    const doc = newDoc();
    const materials = doc.rootdict.getRequiredDict("ACAD_MATERIAL");
    const v1 = materials.addDictVar("X", "VAR1");
    const v2 = materials.addDictVar("Y", "VAR2");
    expect((doc.materials as unknown as { length: number }).length).toBe(5);

    const auditor = doc.audit();
    expect(auditor.fixes.length).toBe(2);
    expect((doc.materials as unknown as { length: number }).length).toBe(3);
    expect(v1.isAlive).toBe(false);
    expect(v2.isAlive).toBe(false);
  });

  it("remove orphaned dictionary and owned entries", () => {
    const doc = newDoc();
    const orphanedDict = doc.objects.addDictionary({ owner: "ABBA" });
    const d1 = orphanedDict.addDictVar("D1", "VAR1");

    doc.audit();
    expect(orphanedDict.isAlive).toBe(false);
    expect(d1.isAlive).toBe(false);
  });

  it("remove orphaned dictionary but preserve shared entries", () => {
    const doc = newDoc();
    const validDict = doc.rootdict.addNewDict("MyDict");
    const d1 = validDict.addDictVar("D1", "VAR1");
    const orphanedDict = doc.objects.addDictionary({ owner: "ABBA" });
    orphanedDict.setItem("D1", d1);

    doc.audit();
    expect(orphanedDict.isAlive).toBe(false);
    expect(d1.isAlive).toBe(true);
  });
});
