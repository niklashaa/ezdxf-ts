// Port of upstream/tests/test_02_dxf_graphics/test_208_attrib.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Attrib } from "../../src/entities/attrib.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { Auditor } from "../../src/audit.js";
import { DXF12, DXF2000 } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";

const TEST_TYPE = "ATTRIB";

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length, "tag count mismatch").toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!), `tag ${i} mismatch`).toBe(true);
  }
}

const ENTITY_R12 = `0
ATTRIB
5
0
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
DEFAULTTEXT
50
0.0
51
0.0
7
STANDARD
41
1.0
72
0
11
0.0
21
0.0
31
0.0
71
0
2
TAG
70
0
74
0
`;

const ENTITY_R2000 = `0
ATTRIB
5
0
330
0
100
AcDbEntity
8
0
100
AcDbText
10
0.0
20
0.0
30
0.0
40
1.0
1
DEFAULTTEXT
50
0.0
51
0.0
7
STANDARD
41
1.0
72
0
11
0.0
21
0.0
31
0.0
71
0
100
AcDbAttribute
2
TAG
70
0
73
0
74
0
`;

const ENTITIES = [ENTITY_R12, ENTITY_R2000];

describe("Attrib", () => {
  it("is registered", () => {
    expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
  });

  it("default init", () => {
    const entity = new Attrib();
    expect(entity.dxftype()).toBe(TEST_TYPE);
  });

  it("default new", () => {
    const entity = Attrib.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: "7", insert: [1, 2, 3] },
    }) as Attrib;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.linetype).toBe("BYLAYER");
    expect(entity.dxf.insert.isEqual([1, 2, 3])).toBe(true);
    expect(entity.dxf.insert.x).toBe(1);
    expect(entity.dxf.insert.y).toBe(2);
    expect(entity.dxf.insert.z).toBe(3);
    // can set DXF R2007 value
    entity.dxf.shadow_mode = 1;
    expect(entity.dxf.shadow_mode).toBe(1);
    expect(entity.dxf.extrusion.isEqual([0, 0, 1])).toBe(true);
    expect(entity.dxf.hasattr("extrusion")).toBe(false);
  });

  it.each(ENTITIES)("load from text", (txt) => {
    const entity = Attrib.fromText(txt) as Attrib;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256);
    expect(entity.dxf.insert.isEqual([0, 0, 0])).toBe(true);
  });

  it.each([
    [ENTITY_R2000, DXF2000],
    [ENTITY_R12, DXF12],
  ])("write dxf", (txt, ver) => {
    const expected = basicTagsFromText(txt as string);
    const attrib = Attrib.fromText(txt as string) as Attrib;
    const collector = new TagCollector(ver as string, true, true);
    attrib.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);

    const collector2 = new TagCollector(ver as string, true, false);
    attrib.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });

  it.each([
    "test\ntext\r",
    "test\r\ntext",
    "testtext^",
    "test\ntext^",
    "test\ntext^\r",
  ])("removing invalid chars at setting content", (invalidText) => {
    const txt = new Attrib();
    txt.dxf.text = invalidText;
    expect(txt.dxf.text).toBe("testtext");
  });

  // PORT: the embedded-MTEXT feature and `EmbeddedMText`/`EmbeddedMTextNS`
  // require the MTEXT entity (concurrent port). attrib.ts guards it with a PORT
  // error (see its PORT NOTES), so these tests are skipped until MTEXT lands.
  describe.skip("embedded MTEXT support (needs MTEXT entity)", () => {
    it("has embedded mtext", () => {});
    it("get plain mtext", () => {});
    it("get virtual mtext entity", () => {});
    it("attrib graphic attributes", () => {});
    it("mtext graphic attributes inherited from host", () => {});
    it("mtext entity attributes", () => {});
    it("dxf export matches test data", () => {});
    it("set mtext", () => {});
    it("discard mtext", () => {});
    it("transformation of embedded mtext", () => {});
  });

  describe.skip("EmbeddedMText (needs MTEXT entity)", () => {
    it("special namespace", () => {});
    it("setup", () => {});
    it("set mtext attribute", () => {});
    it("set invalid mtext attribute", () => {});
  });

  it("lock position and ignore version tag", () => {
    const attrib = Attrib.fromText(LOCK_POSITION_AND_VERSION) as Attrib;
    expect(attrib.dxf.lock_position).toBe(2);
  });

  it("lock position without version tag", () => {
    const attrib = Attrib.fromText(LOCK_POSITION_WITHOUT_VERSION) as Attrib;
    expect(attrib.dxf.lock_position).toBe(2);
  });

  it("version without lock position", () => {
    const attrib = Attrib.fromText(VERSION_WITHOUT_LOCK_POSITION) as Attrib;
    expect(attrib.dxf.lock_position).toBe(7);
  });

  it("audit destroys attrib without tag attribute", () => {
    // Unbound entities cannot be audited!
    const doc = newDoc();
    const attrib = Attrib.new();
    doc.modelspace().addEntity(attrib as never);

    const auditor = new Auditor(doc);
    (attrib as unknown as { audit(a: Auditor): void }).audit(auditor);
    auditor.emptyTrashcan();

    expect(auditor.fixes.length).toBe(1);
    expect(attrib.isAlive).toBe(false);
  });
});

const LOCK_POSITION_AND_VERSION = `0
ATTRIB
5
2AE
330
2AD
100
AcDbEntity
8
AttribLayer
62
7
100
AcDbText
10
574.8
20
961.1
30
0.0
40
3.0
1
TEST VENUE
7
Arial_3 NARROW
72
1
11
592.3
21
962.6
31
0.0
100
AcDbAttribute
280
0
2
DRAWING-NAME
70
0
74
2
280
2
`;

const LOCK_POSITION_WITHOUT_VERSION = `0
ATTRIB
5
2AE
330
2AD
100
AcDbEntity
8
AttribLayer
62
7
100
AcDbText
10
574.8
20
961.1
30
0.0
40
3.0
1
TEST VENUE
7
Arial_3 NARROW
72
1
11
592.3
21
962.6
31
0.0
100
AcDbAttribute
2
DRAWING-NAME
70
0
74
2
280
2
`;

const VERSION_WITHOUT_LOCK_POSITION = `0
ATTRIB
5
2AE
330
2AD
100
AcDbEntity
8
AttribLayer
62
7
100
AcDbText
10
574.8
20
961.1
30
0.0
40
3.0
1
TEST VENUE
7
Arial_3 NARROW
72
1
11
592.3
21
962.6
31
0.0
100
AcDbAttribute
280
7
2
DRAWING-NAME
70
0
74
2
`;
