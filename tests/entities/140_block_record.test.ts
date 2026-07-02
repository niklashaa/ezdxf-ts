// Port of upstream/tests/test_01_dxf_entities/test_140_block_record.py
// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { BlockRecord } from "../../src/entities/blockrecord.js";
import { EntitySpace } from "../../src/entitydb.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";

describe("BlockRecord", () => {
  // Smoke test (no upstream equivalent): the sole upstream test is doc-bound and
  // skipped below, so exercise construction + registration here so the module's
  // registration side effect is retained.
  it("registers and constructs", () => {
    const br = new BlockRecord();
    expect(br.dxftype()).toBe("BLOCK_RECORD");
    expect(br.entitySpace).toBeInstanceOf(EntitySpace);
    expect(br.block).toBe(null);
    expect(br.endblk).toBe(null);
    expect(ENTITY_CLASSES.has("BLOCK_RECORD")).toBe(true);
  });

  // The only upstream test exercises the full document/audit pipeline
  // (ezdxf.new() → modelspace → duplicate handle → block_records.get(...).audit).
  // That requires Drawing + Layouts + a real Auditor, which land in phase 4 W6.
  it.skip("duplicate handle loading error — needs Drawing, phase 4 W6", () => {});
});
