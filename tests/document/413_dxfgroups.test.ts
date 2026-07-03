// Port of upstream/tests/test_04_dxf_high_level_structs/test_413_dxfgroups.py
// Copyright (c) 2020-2021, Manfred Moitzi
// License: MIT License
//
// PORT: `doc.groups` is typed `unknown` on the Drawing, so the group handle is
// cast through `any`. The upstream `edit_data` context manager is `editData`
// (callback convention); Python `list.append` → `push`, and the audit test's
// `group._data.extend([...])` → `_data.push(...)`.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Auditor } from "../../src/audit.js";
import { DXFStructureError } from "../../src/lldxf/const.js";
import type { Drawing } from "../../src/document.js";

describe("DXF groups", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc();
  });

  it("new group", () => {
    const msp = doc.modelspace();
    const group = (doc as any).groups.new("test1");
    group.editData((g: any) => {
      g.push(msp.addPoint([0, 0]));
      g.push(msp.addLine([1, 1], [2, 2]));
    });
    expect(group.length).toBe(2);
    expect(group.at(0).dxftype()).toBe("POINT");
    expect(group.at(1).dxftype()).toBe("LINE");
    expect([...group.handles()].length).toBe(2);
    const handle = group.at(0).dxf.handle;
    expect(group.has(handle)).toBe(true);
  });

  it("unique groups", () => {
    (doc as any).groups.new("test2");
    expect(() => (doc as any).groups.new("test2")).toThrow();
  });

  it("modify group", () => {
    const msp = doc.modelspace();
    const group = (doc as any).groups.new("test3");
    group.editData((g: any) => {
      g.push(msp.addPoint([0, 0]));
      g.push(msp.addLine([1, 1], [2, 2]));
    });
    expect(group.length).toBe(2);
    const e = [msp.addPoint([3, 3]), msp.addPoint([4, 4])];
    group.extend(e);
    expect(group.length).toBe(4);
  });

  it("can not add invalid block entities", () => {
    const group = (doc as any).groups.new("test4");
    const block = doc.blocks.new("Block4");
    const point = block.addPoint([0, 0]);
    expect(() => {
      group.editData((g: any) => {
        g.push(point);
      });
    }).toThrow(DXFStructureError);
  });

  it("can not add invalid table entry", () => {
    const group = (doc as any).groups.new("test5");
    const layer = doc.layers.get("0");
    expect(() => {
      group.editData((g: any) => {
        g.push(layer);
      });
    }).toThrow(DXFStructureError);
  });

  it("audit filters invalid entities", () => {
    const group = (doc as any).groups.new("test6");
    const msp = doc.modelspace();
    const block = doc.blocks.new("Block6");
    const point1 = block.addPoint([0, 0]); // invalid BLOCK entity
    const point2 = msp.addPoint([0, 0]); // valid model space entity ...
    point2.destroy(); // ... but destroyed
    const layer = doc.layers.get("0"); // invalid table entry

    // hack, hack, hack - but since 2024-05-23 group.extend() validates the input!
    group._data.push(point1, point2, layer);
    const auditor = new Auditor(doc);
    group.audit(auditor);
    expect(group.length).toBe(0);
  });
});
