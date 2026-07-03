// Port of upstream/tests/test_02_dxf_graphics/test_212_insert.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// Plus a bridge-handoff test (not in upstream): now that INSERT is a real
// entity, the `entity_linker` links ATTRIB + SEQEND to a real `Insert` instead
// of the interim `DXFTagStorage` fallback (see subentity.ts PORT NOTES).
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Insert } from "../../src/entities/insert.js";
import { Attrib } from "../../src/entities/attrib.js";
import { entity_linker } from "../../src/entities/subentity.js";
import { supportsVirtualEntities, queryVirtualEntities } from "../../src/protocols.js";
import * as factory from "../../src/entities/factory.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Matrix44 } from "../../src/math/index.js";
import type { DXFTag } from "../../src/lldxf/types.js";

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length, "tag count mismatch").toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!), `tag ${i} mismatch`).toBe(true);
  }
}

const ENTITY_R12 = `0
INSERT
5
0
8
0
2
BLOCKNAME
10
0.0
20
0.0
30
0.0
41
1.0
42
1.0
43
1.0
50
0.0
`;

const ENTITY_R2000 = `0
INSERT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbBlockReference
2
BLOCKNAME
10
0.0
20
0.0
30
0.0
41
1.0
42
1.0
43
1.0
50
0.0
`;

const ENTITIES = [ENTITY_R12, ENTITY_R2000];

describe("Insert", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has("INSERT")).toBe(true);
  });

  it("default constructor", () => {
    const insert = new Insert();
    expect(insert.dxftype()).toBe("INSERT");
    expect(insert.isVirtual).toBe(true);
    expect(insert.seqend).toBeNull();
  });

  it("new constructor", () => {
    const insert = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: "7", insert: [1, 2, 3] },
    }) as Insert;
    expect(insert.isVirtual).toBe(true);
    expect(insert.dxf.layer).toBe("0");
    expect(insert.dxf.color).toBe(7);
    expect(insert.dxf.linetype).toBe("BYLAYER");
    expect(insert.dxf.insert.isEqual([1, 2, 3])).toBe(true);
    expect(insert.dxf.insert.x).toBe(1);
    expect(insert.dxf.insert.y).toBe(2);
    expect(insert.dxf.insert.z).toBe(3);
    expect(insert.hasScaling).toBe(false);
    expect(insert.hasUniformScaling).toBe(true);
    insert.dxf.shadow_mode = 1;
    expect(insert.dxf.shadow_mode).toBe(1);
  });

  it("has scaling", () => {
    let entity = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { xscale: 2 },
    }) as Insert;
    expect(entity.hasScaling).toBe(true);
    expect(entity.hasUniformScaling).toBe(false);
    entity = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { yscale: 2 },
    }) as Insert;
    expect(entity.hasScaling).toBe(true);
    expect(entity.hasUniformScaling).toBe(false);
    entity = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { zscale: 2 },
    }) as Insert;
    expect(entity.hasScaling).toBe(true);
    expect(entity.hasUniformScaling).toBe(false);

    // reflections are under control, so (-2, 2, 2) is a uniform scaling
    entity = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { xscale: -2, yscale: 2, zscale: 2 },
    }) as Insert;
    expect(entity.hasUniformScaling).toBe(true);
  });

  it.each(ENTITIES)("load from text", (txt) => {
    const entity = Insert.fromText(txt) as Insert;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256);
    expect(entity.dxf.insert.isEqual([0, 0, 0])).toBe(true);
    expect(entity.hasScaling).toBe(false);
  });

  it.each([
    [ENTITY_R2000, DXF2000],
    [ENTITY_R12, DXF12],
  ])("write dxf", (txt, ver) => {
    const expected = basicTagsFromText(txt as string);
    const vertex = Insert.fromText(txt as string) as Insert;
    const collector = new TagCollector(ver as string, true, true);
    vertex.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);

    const collector2 = new TagCollector(ver as string, true, false);
    vertex.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });

  it("add attribs", () => {
    const insert = new Insert();
    expect(insert.attribs_follow).toBe(false);
    insert.addAttrib("T1", "value1", [0, 0]);
    expect(insert.attribs.length).toBe(1);
    expect(insert.attribs_follow).toBe(true);
  });

  it("get block", () => {
    const doc = newDoc();
    const blk = doc.blocks.new("TEST-2020-02-29");
    const msp = doc.modelspace();
    let insert = msp.addBlockref("TEST-2020-02-29", [0, 0]);
    expect(insert.block()).toBe(blk);
    insert = msp.addBlockref("NOT-EXIST-2020-02-29", [0, 0]);
    expect(insert.block()).toBeNull();
    insert = new Insert();
    expect(insert.block()).toBeNull();
  });

  it("clone with insert", () => {
    const insert = new Insert();
    insert.addAttrib("T1", "value1", [0, 0]);
    const clone = insert.copy() as Insert;
    expect(clone.dxf.handle).toBeNull();
    expect(clone.dxf.owner).toBeNull();
    expect(clone.attribs.length).toBe(1);
    const attrib = clone.attribs[0]!;
    expect(attrib.dxf.handle).toBeNull();
    expect(attrib.dxf.tag).toBe("T1");
    expect(attrib.dxf.text).toBe("value1");
    // change cloned attrib
    attrib.dxf.tag = "T2";
    attrib.dxf.text = "value2";
    // source attrib is unchanged
    expect(insert.attribs[0]!.dxf.tag).toBe("T1");
    expect(insert.attribs[0]!.dxf.text).toBe("value1");
  });

  it("export without sub entities to dxf", () => {
    const doc = newDoc();
    const blk = doc.blocks.new("INSERT_WITHOUT_ATTRIBS");
    blk.addBlockref("TEST", [0, 0]);
    const writer = new TagCollector();
    blk.entitySpace.exportDxf(writer);
    const structureTags = writer.tags.filter((t) => t.code === 0);
    expect(structureTags.length).toBe(1);
    expect(structureTags[0]!.value).toBe("INSERT");
  });

  it("export with sub entities to dxf", () => {
    const doc = newDoc();
    const blk = doc.blocks.new("INSERT_WITH_ATTRIBS");
    const insert = blk.addBlockref("TEST", [0, 0]);
    insert.addAttrib("TAG", "TEXT", [0, 0]);
    const writer = new TagCollector();
    blk.entitySpace.exportDxf(writer);
    const structureTags = writer.tags.filter((t) => t.code === 0);
    expect(structureTags[0]!.value).toBe("INSERT");
    expect(structureTags[1]!.value).toBe("ATTRIB");
    expect(structureTags[2]!.value).toBe("SEQEND");
  });

  it("copy with insert", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const mspCount = msp.length;
    const db = doc.entitydb;
    const dbLen = db.length;

    const insert = msp.addBlockref("Test", [0, 0]);
    expect(insert.seqend!.dxf.owner).toBe(insert.dxf.handle);
    expect(insert.seqend!.dxf.handle).not.toBeNull();
    expect(db.has(insert.seqend!.dxf.handle as string)).toBe(true);

    insert.addAttrib("T1", "value1");

    // linked attribs not stored in the entity space
    expect(msp.length).toBe(mspCount + 1);
    // added INSERT + SEQEND + ATTRIB
    expect(db.length).toBe(dbLen + 3);

    const copy = doc.entitydb.duplicateEntity(insert) as Insert;

    // not duplicated in entity space
    expect(msp.length).toBe(mspCount + 1);
    // duplicated in entity database (2x SEQEND)
    expect(doc.entitydb.length).toBe(dbLen + 6);

    // get 1. paperspace in tab order
    const psp = doc.layout();
    psp.addEntity(copy);
    expect(psp.length).toBe(1);

    expect(copy.dxf.handle).not.toBeNull();
    expect(copy.dxf.handle).not.toBe(insert.dxf.handle);
    expect(copy.dxf.owner).toBe(psp.layoutKey);
    expect(copy.attribs[0]!.dxf.owner).toBe(copy.dxf.handle);
  });

  it("matrix44 no transform", () => {
    const insert = Insert.new({ handle: "ABBA", owner: "0" }) as Insert;
    const m = insert.matrix44();
    expect(m.transform([0, 0, 0]).isEqual([0, 0, 0])).toBe(true);
    expect(m.transformDirection([1, 0, 0]).isEqual([1, 0, 0])).toBe(true);
  });

  it("matrix44 insert", () => {
    const insert = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { insert: [1, 2, 3] },
    }) as Insert;
    const m = insert.matrix44();
    expect(m.transform([0, 0, 0]).isEqual([1, 2, 3])).toBe(true);
    expect(m.transformDirection([1, 0, 0]).isEqual([1, 0, 0])).toBe(true);
  });

  it("matrix44 insert and base point", () => {
    const doc = newDoc();
    doc.blocks.new("Matrix44_001", [2, 2, 2]);
    const insert = doc.modelspace().addBlockref("Matrix44_001", [1, 2, 3]);
    const m = insert.matrix44();
    expect(m.transform([0, 0, 0]).isEqual([-1, 0, 1])).toBe(true);
    expect(m.transformDirection([1, 0, 0]).isEqual([1, 0, 0])).toBe(true);
  });

  it("matrix44 rotation", () => {
    const insert = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { insert: [0, 0, 0], rotation: 90 },
    }) as Insert;
    const m = insert.matrix44();
    const results = [...m.transformVertices([[1, 0, 0], [0, 0, 1]])];
    expect(results[0]!.isclose([0, 1, 0])).toBe(true);
    expect(results[1]!.isclose([0, 0, 1])).toBe(true);
    expect(m.transformDirection([1, 0, 0]).isclose([0, 1, 0])).toBe(true);
  });

  it("matrix44 scaled", () => {
    const insert = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { xscale: 2, yscale: 3, zscale: 4 },
    }) as Insert;
    const m = insert.matrix44();
    expect(m.transform([1, 1, 1]).isEqual([2, 3, 4])).toBe(true);
    // scaling has to be applied for directions
    expect(m.transformDirection([1, 0, 0]).isEqual([2, 0, 0])).toBe(true);
  });

  it("matrix44 direction", () => {
    const insert = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { insert: [1, 2, 3], xscale: 2 },
    }) as Insert;
    const m = insert.matrix44();
    expect(m.transform([1, 0, 0]).isEqual([3, 2, 3])).toBe(true);
    // only scaling has to be applied for directions
    expect(m.transformDirection([1, 0, 0]).isEqual([2, 0, 0])).toBe(true);
  });

  it("insert transform interface", () => {
    const insert = new Insert();
    insert.dxf.insert = [1, 0, 0];

    insert.transform(Matrix44.translate(1, 2, 3));
    expect(insert.dxf.insert.isEqual([2, 2, 3])).toBe(true);

    // optimized translate implementation
    insert.translate(-1, -2, -3);
    expect(insert.dxf.insert.isEqual([1, 0, 0])).toBe(true);
  });

  it("insert scaling", () => {
    // Insert.transform() changes the extrusion vector; sign of scaling factors
    // depend from new extrusion vector, just compare absolute values.
    const insert = new Insert();
    insert.dxf.insert = [0, 0, 0];

    insert.scale(2, 3, 4);
    expect(Math.abs(insert.dxf.xscale as number)).toBe(2);
    expect(Math.abs(insert.dxf.yscale as number)).toBe(3);
    expect(Math.abs(insert.dxf.zscale as number)).toBe(4);

    insert.scale(-1, 1, 1);
    expect(Math.abs(insert.dxf.xscale as number)).toBe(2);
    expect(Math.abs(insert.dxf.yscale as number)).toBe(3);
    expect(Math.abs(insert.dxf.zscale as number)).toBe(4);

    insert.scale(-1, -1, 1);
    expect(Math.abs(insert.dxf.xscale as number)).toBe(2);
    expect(Math.abs(insert.dxf.yscale as number)).toBe(3);
    expect(Math.abs(insert.dxf.zscale as number)).toBe(4);

    insert.scale(-2, -2, -2);
    expect(Math.abs(insert.dxf.xscale as number)).toBe(4);
    expect(Math.abs(insert.dxf.yscale as number)).toBe(6);
    expect(Math.abs(insert.dxf.zscale as number)).toBe(8);
  });

  it("add virtual insert with attribs to layout", () => {
    const doc = newDoc();
    doc.blocks.new("TestAddVirtualInsert");
    const msp = doc.modelspace();
    const insert = Insert.new({ dxfattribs: { name: "TestAddVirtualInsert" } }) as Insert;
    insert.addAttrib("TAG", "TEXT", [0, 0]);
    msp.addEntity(insert);

    expect(factory.isBound(insert, doc as never)).toBe(true);
    expect(factory.isBound(insert.seqend as never, doc as never)).toBe(true);

    expect(insert.attribs_follow).toBe(true);
    expect(factory.isBound(insert.attribs[0] as never, doc as never)).toBe(true);
  });

  // PORT: `isinstance(insert, SupportsVirtualEntities)` becomes the duck-typed
  // predicate `supportsVirtualEntities()` from `ezdxf.protocols`.
  describe("SupportsVirtualEntities protocol", () => {
    function makeInsert(): Insert {
      const doc = newDoc();
      const blk = doc.blocks.new("POINT");
      blk.addPoint([0, 0]);
      const msp = doc.modelspace();
      return msp.addBlockref("POINT", [0, 0]) as Insert;
    }

    it("supports virtual entities protocol", () => {
      expect(supportsVirtualEntities(makeInsert())).toBe(true);
    });

    it("query virtual entities", () => {
      const entities = queryVirtualEntities(makeInsert());
      expect(entities.length).toBe(1);
      expect(entities.entities[0]!.dxftype()).toBe("POINT");
    });
  });

  it("load malformed insert", () => {
    const insert = Insert.fromText(MALFORMED_INSERT) as Insert;
    expect(insert.dxf.layer).toBe("LY_EZDXF");
    expect(insert.dxf.linetype).toBe("LT_EZDXF");
    expect(insert.dxf.color).toBe(7);
    expect(insert.dxf.insert.isclose([1, 2, 3])).toBe(true);
    expect(insert.dxf.name).toBe("BLOCKNAME");
  });

  // Bridge-handoff: entity_linker now links ATTRIB + SEQEND to a real Insert.
  it("entity_linker links ATTRIB and SEQEND to a real Insert", () => {
    const insert = Insert.fromText(INSERT_WITH_ATTRIBS) as Insert;
    const attrib = Attrib.fromText(ATTRIB_ENTITY) as Attrib;
    const seqend = factory.new("SEQEND", { layer: "0" });

    const linker = entity_linker();
    // INSERT is a main entity — it is stored in the entity space, not linked.
    expect(linker(insert)).toBe(false);
    // ATTRIB follows the INSERT — linked.
    expect(linker(attrib)).toBe(true);
    // SEQEND terminates the INSERT — linked.
    expect(linker(seqend)).toBe(true);

    expect(insert instanceof Insert).toBe(true);
    expect(insert.attribs.length).toBe(1);
    expect(insert.attribs[0]).toBe(attrib);
    expect(insert.attribs[0]!.dxf.tag).toBe("T1");
    expect(insert.seqend).toBe(seqend);
    // INSERT is hard owner of the linked ATTRIB entity.
    expect(attrib.dxf.owner).toBe(insert.dxf.handle);
  });
});

const MALFORMED_INSERT = `0
INSERT
2
BLOCKNAME
5
0
62
7
330
0
6
LT_EZDXF
8
LY_EZDXF
100
AcDbEntity
100
AcDbArc
2
BLOCKNAME
10
1.0
20
2.0
30
3.0
41
1.0
42
1.0
43
1.0
100
AcDbBlockReference
50
0.0
`;

const INSERT_WITH_ATTRIBS = `0
INSERT
5
FF
8
0
66
1
2
BLOCKNAME
10
0.0
20
0.0
30
0.0
`;

const ATTRIB_ENTITY = `0
ATTRIB
5
FE
8
0
10
0.0
20
0.0
30
0.0
40
1.0
1
value1
2
T1
70
0
`;
