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

  // The following cases require a real Drawing document (ezdxf.new() /
  // modelspace), which lands with the W6 document wave.
  it.skip("test_can_add_entity_to_a_real_layout — needs Drawing, W6 document", () => {});
  it.skip("test_copy_all_entities_to_a_real_layout — needs Drawing, W6 document", () => {});
  it.skip("test_move_all_entities_to_a_real_layout — needs Drawing, W6 document", () => {});
  it.skip("test_copy_all_sub_entities_to_a_real_layout — needs Drawing, W6 document", () => {});
  it.skip("test_move_all_sub_entities_to_a_real_layout — needs Drawing, W6 document", () => {});
});
