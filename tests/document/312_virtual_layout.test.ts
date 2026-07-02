// Port of upstream/tests/test_03_dxf_layouts/test_312_virtual_layout.py
// Copyright (c) 2020-2021, Manfred Moitzi
// License: MIT License
//
// PORT — the `VirtualLayout`-only cases run for real. The cases that need a real
// `Drawing` (`ezdxf.new()` / modelspace) are ported as `it.skip` with the reason
// "needs Drawing, W6 document"; the document agent enables them once `Drawing`
// lands.

import { describe, it, expect, beforeEach } from "vitest";
import { VirtualLayout } from "../../src/layouts/index.js";
import { new as newDoc } from "../../src/filemanagement.js";

describe("VirtualLayout", () => {
  let layout: VirtualLayout;

  beforeEach(() => {
    layout = new VirtualLayout();
  });

  it("test_add_simple_entities", () => {
    layout.addLine([0, 0], [1, 0]);
    layout.addCircle([0, 0], 2);
    layout.addPoint([0, 0]);
    expect(layout.length).toBe(3);
  });

  it("test_entities_have_no_handle", () => {
    layout.addPoint([0, 0]);
    const entity = layout.at(0);
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
    expect(entity.doc).toBe(null);
  });

  it("test_removing_entiy_does_not_destroy_entity", () => {
    const point = layout.addPoint([0, 0]);
    layout.deleteEntity(point);
    expect(layout.length).toBe(0);
    expect(point.isAlive).toBe(true);
  });

  it("test_purge_destroyed_entities", () => {
    const point = layout.addPoint([1, 1]);
    point.destroy();
    expect(layout.length).toBe(1); // entity should not be removed immediately
    layout.purge();
    // destroyed entity should be removed from entity space
    expect(layout.length).toBe(0);
  });

  // DEFERRED sweep (phase 4 W6): activated once Drawing / layouts landed.
  it("test_can_add_entity_to_a_real_layout", () => {
    const msp = newDoc().modelspace();
    const point = layout.addPoint([0, 0]);
    msp.addEntity(point);
    expect(msp.has(point)).toBe(true);
    expect(point.dxf.handle).not.toBeNull();
  });

  it("test_copy_all_entities_to_a_real_layout", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const point = layout.addPoint([0, 0]);
    layout.copyAllToLayout(msp);
    const copy = msp.at(-1);
    expect(layout.length).toBe(1); // do not remove from virtual layout
    expect(copy).not.toBe(point); // entity should be copied
    expect(copy.doc).toBe(doc);
    expect(copy.dxf.handle).not.toBeNull();
    expect(copy.dxf.owner).toBe(msp.layoutKey); // new layout as owner
    expect(doc.entitydb.has(copy.dxf.handle as string)).toBe(true);
  });

  it("test_move_all_entities_to_a_real_layout", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const point = layout.addPoint([0, 0]);
    layout.moveAllToLayout(msp);
    const entity = msp.at(-1);
    expect(layout.length).toBe(0); // remove from virtual layout
    expect(entity).toBe(point);
    expect(entity.doc).toBe(doc);
    expect(entity.dxf.handle).not.toBeNull();
    expect(entity.dxf.owner).toBe(msp.layoutKey);
    expect(doc.entitydb.has(entity.dxf.handle as string)).toBe(true);
  });

  // PORT: the two sub-entity cases add a POLYLINE (VERTEX/SEQEND) — needs the
  // POLYLINE entity (phase 5).
  it.skip("test_copy_all_sub_entities_to_a_real_layout (needs POLYLINE, phase 5)", () => {});
  it.skip("test_move_all_sub_entities_to_a_real_layout (needs POLYLINE, phase 5)", () => {});
});
