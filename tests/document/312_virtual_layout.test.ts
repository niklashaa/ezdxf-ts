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
import type { Polyline } from "../../src/entities/index.js";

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

  // DEFERRED sweep (phase 5): the POLYLINE entity now exists, so the copy/move
  // sub-entity DB behavior is ported for real.
  // PORT: upstream ends each case with `audit.audit(entity, doc)` asserting no
  // errors/fixes; the top-level `Auditor` driver is a phase-6 module (src/audit
  // exports only the interface), so that final sanity check is deferred.
  it("test_copy_all_sub_entities_to_a_real_layout", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const polyline = layout.addPolyline3d([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    const lenDb = doc.entitydb.length;
    layout.copyAllToLayout(msp);
    const copy = msp.at(-1) as unknown as Polyline;
    // check copied entity
    expect(layout.length).toBe(1); // do not remove from virtual layout
    expect(copy).not.toBe(polyline); // POLYLINE entity should be copied
    expect(copy.doc).toBe(doc);
    // add 1x POLYLINE, 3x VERTEX and 1x SEQEND to entity database
    expect(doc.entitydb.length).toBe(lenDb + 5);
    expect(copy.dxf.handle).not.toBeNull();
    expect(copy.dxf.owner).toBe(msp.layoutKey); // copy should have `msp` as owner
    expect(doc.entitydb.has(copy.dxf.handle as string)).toBe(true);
    // check VERTEX entities
    const vertex = copy.vertices[0]!;
    expect(vertex.doc).toBe(doc);
    expect(doc.entitydb.has(vertex.dxf.handle as string)).toBe(true);
    // check SEQEND
    expect(copy.seqend!.doc).toBe(doc);
    expect(doc.entitydb.has(copy.seqend!.dxf.handle as string)).toBe(true);
  });

  it("test_move_all_sub_entities_to_a_real_layout", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const polyline = layout.addPolyline3d([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    const lenDb = doc.entitydb.length;
    layout.moveAllToLayout(msp);
    const entity = msp.at(-1) as unknown as Polyline;
    // check moved entity
    expect(layout.length).toBe(0); // remove from virtual layout
    expect(entity).toBe(polyline);
    expect(entity.doc).toBe(doc);
    // add 1x POLYLINE, 3x VERTEX and 1x SEQEND to entity database
    expect(doc.entitydb.length).toBe(lenDb + 5);
    expect(entity.dxf.handle).not.toBeNull();
    expect(entity.dxf.owner).toBe(msp.layoutKey);
    expect(doc.entitydb.has(entity.dxf.handle as string)).toBe(true);
    // check VERTEX entities
    const vertex = entity.vertices[0]!;
    expect(vertex.doc).toBe(doc);
    expect(doc.entitydb.has(vertex.dxf.handle as string)).toBe(true);
    // check SEQEND
    expect(entity.seqend!.doc).toBe(doc);
    expect(doc.entitydb.has(entity.seqend!.dxf.handle as string)).toBe(true);
  });
});
