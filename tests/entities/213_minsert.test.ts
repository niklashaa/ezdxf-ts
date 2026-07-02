// Port of upstream/tests/test_02_dxf_graphics/test_213_minsert.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Insert } from "../../src/entities/insert.js";
import type { Vec3 } from "../../src/math/index.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

function docWithPointBlock() {
  const doc = newDoc();
  const blk = doc.blocks.new("POINT");
  blk.addPoint([0, 0]);
  return doc;
}

describe("MINSERT", () => {
  it("mcount property", () => {
    const insert = Insert.new() as Insert;
    insert.grid([2, 2], [10, 10]);
    expect(insert.mcount).toBe(4);

    insert.grid([2, 2], [10, 0]);
    expect(insert.mcount).toBe(2);

    insert.grid([2, 2], [0, 10]);
    expect(insert.mcount).toBe(2);

    insert.grid([2, 2], [0, 0]);
    expect(insert.mcount).toBe(1);
  });

  describe("simple block (no ATTRIB, no rotation, no extrusion)", () => {
    function makeInsert(): Insert {
      const doc = docWithPointBlock();
      return doc.modelspace().addBlockref("POINT", [0, 0]);
    }

    it("minsert normal spacing", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 10]);
      const minsert = [...insert.multiInsert()];
      expect(minsert.length).toBe(4);
      expect(minsert[0]!.dxf.insert.isEqual([0, 0])).toBe(true);
      expect(minsert[1]!.dxf.insert.isEqual([10, 0])).toBe(true);
      expect(minsert[2]!.dxf.insert.isEqual([0, 10])).toBe(true);
      expect(minsert[3]!.dxf.insert.isEqual([10, 10])).toBe(true);
    });

    it("discard minsert attribs from virtual insert", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 10]);
      const vinsert = insert.multiInsert().next().value as Insert;
      expect(vinsert.dxf.hasattr("row_count")).toBe(false);
      expect(vinsert.dxf.hasattr("column_count")).toBe(false);
      expect(vinsert.dxf.hasattr("row_spacing")).toBe(false);
      expect(vinsert.dxf.hasattr("column_spacing")).toBe(false);
    });

    it("minsert zero column spacing", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 0]);
      const minsert = [...insert.multiInsert()];
      expect(minsert.length).toBe(2);
      expect(minsert[0]!.dxf.insert.isEqual([0, 0])).toBe(true);
      expect(minsert[1]!.dxf.insert.isEqual([0, 10])).toBe(true);
    });

    it("minsert zero row spacing", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [0, 10]);
      const minsert = [...insert.multiInsert()];
      expect(minsert.length).toBe(2);
      expect(minsert[0]!.dxf.insert.isEqual([0, 0])).toBe(true);
      expect(minsert[1]!.dxf.insert.isEqual([10, 0])).toBe(true);
    });

    it("explode", () => {
      const insert = makeInsert();
      const db = insert.doc!.entitydb as unknown as { purge(): void; has(h: string | null): boolean };
      const handle = insert.dxf.handle;
      insert.grid([2, 2], [10, 10]);
      const points = insert.explode();
      db.purge();

      expect(insert.isAlive).toBe(false);
      expect(db.has(handle)).toBe(false);
      expect(points.entities.length).toBe(4);
      const point = points.entities[3]! as unknown as DXFGraphic;
      expect(point.dxf.owner).not.toBeNull(); // not assigned to a layout
      expect((point.getLayout() as unknown as { name: string }).name).toBe("Model");
      expect((point.dxf.get("location") as Vec3).isEqual([10, 10])).toBe(true);
    });
  });

  describe("insert attributes", () => {
    function makeInsert(): Insert {
      const doc = docWithPointBlock();
      const insert = doc.modelspace().addBlockref("POINT", [0, 0]);
      insert.addAttrib("TEST", "text", [0, 0]);
      return insert;
    }

    it("attribs transformation", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 10]);
      const attribs = [...insert.multiInsert()].map((i) => i.attribs[0]!);

      expect(attribs.length).toBe(4);
      expect(new Set(attribs).size).toBe(4);
      expect(attribs[0]!.dxf.insert.isEqual([0, 0])).toBe(true);
      expect(attribs[1]!.dxf.insert.isEqual([10, 0])).toBe(true);
      expect(attribs[2]!.dxf.insert.isEqual([0, 10])).toBe(true);
      expect(attribs[3]!.dxf.insert.isEqual([10, 10])).toBe(true);
    });

    it("explode", () => {
      const insert = makeInsert();
      const db = insert.doc!.entitydb as unknown as { purge(): void; has(h: string | null): boolean };
      const handle = insert.dxf.handle;
      insert.grid([2, 2], [10, 10]);
      const entities = insert.explode();
      db.purge();

      expect(insert.isAlive).toBe(false);
      expect(db.has(handle)).toBe(false);
      expect(entities.entities.length).toBe(8);
      // ATTRIB -> TEXT
      const attrib = entities.query("TEXT").at(3) as unknown as DXFGraphic;
      expect(attrib.dxf.owner).not.toBeNull(); // not assigned to a layout
      expect((attrib.getLayout() as unknown as { name: string }).name).toBe("Model");
      expect((attrib.dxf.get("insert") as Vec3).isEqual([10, 10])).toBe(true);
    });
  });

  describe("rotated insert", () => {
    const angle = 90;
    function makeInsert(): Insert {
      const doc = docWithPointBlock();
      const insert = doc.modelspace().addBlockref("POINT", [0, 0]);
      insert.dxf.rotation = angle;
      // ATTRIB is placed outside of BLOCK in WCS, INSERT rotation is not
      // applied automatically:
      const attrib = insert.addAttrib("TEST", "text", [0, 0]);
      attrib.dxf.rotation = angle;
      return insert;
    }

    it("minsert transformation", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 10]);
      const minsert = [...insert.multiInsert()];
      expect(minsert.length).toBe(4);
      // Rotated 90 degrees counter clockwise:
      expect(minsert[0]!.dxf.insert.isclose([0, 0])).toBe(true);
      expect(minsert[1]!.dxf.insert.isclose([0, 10])).toBe(true);
      expect(minsert[2]!.dxf.insert.isclose([-10, 0])).toBe(true);
      expect(minsert[3]!.dxf.insert.isclose([-10, 10])).toBe(true);
    });

    it("attribs transformation", () => {
      const insert = makeInsert();
      insert.grid([2, 2], [10, 10]);
      const attribs = [...insert.multiInsert()].map((i) => i.attribs[0]!);
      expect(attribs.length).toBe(4);
      expect(new Set(attribs).size).toBe(4);
      // Rotated 90 degrees counter clockwise:
      expect(attribs[0]!.dxf.insert.isclose([0, 0])).toBe(true);
      expect(attribs[1]!.dxf.insert.isclose([0, 10])).toBe(true);
      expect(attribs[2]!.dxf.insert.isclose([-10, 0])).toBe(true);
      expect(attribs[3]!.dxf.insert.isclose([-10, 10])).toBe(true);
    });
  });
});
