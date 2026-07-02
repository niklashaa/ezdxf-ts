// Port of upstream/tests/test_01_dxf_entities/test_110_dxfentity.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { DXFAttributeError, DXF12, DXFValueError } from "../../src/lldxf/const.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { TagCollector, TagWriter, StringWriter } from "../../src/lldxf/tagwriter.js";
import { DXFEntity, DXFTagStorage } from "../../src/entities/dxfentity.js";
import { Line } from "../../src/entities/line.js";
import { DXFTag } from "../../src/lldxf/types.js";

// PORT: upstream imports `is_graphic_entity` (dxfgfx) and `Insert` (insert.py),
// both ported in concurrent entity waves.
//  * `is_graphic_entity` / `is_dxf_object` also test isinstance(DXFGraphic /
//    DXFObject); in these tests the entities are only DXFEntity / DXFTagStorage,
//    so the DXFTagStorage branch fully determines the result. Local helper below.
//  * `Insert` is used purely as an opaque alive-able source entity — a plain
//    DXFEntity stands in for it (documented at each use site).
function isGraphicEntity(e: DXFEntity): boolean {
  return e instanceof DXFTagStorage && e.isGraphicEntity;
}

const ENTITY = `0
DXFENTITY
5
FFFF
330
ABBA
`;

function makeEntity(): DXFEntity {
  return DXFEntity.fromText(ENTITY);
}

it("dxfentity is set compatible", () => {
  // PORT: `len({DXFEntity(), DXFEntity(), DXFEntity()}) == 3` — distinct
  // identities occupy a Set separately (no __hash__/__eq__ override upstream).
  expect(new Set([new DXFEntity(), new DXFEntity(), new DXFEntity()]).size).toBe(3);
});

it("is not graphic entity", () => {
  expect(isGraphicEntity(makeEntity())).toBe(false);
});

it("default constructor", () => {
  const entity = new DXFEntity();
  expect(entity.dxftype()).toBe("DXFENTITY");
  expect(entity.dxf.handle).toBe(null);
  expect(entity.dxf.owner).toBe(null);
  expect(entity).toBe(entity);
  expect(entity).not.toBe(new DXFEntity());
});

describe("with tags", () => {
  let entity: DXFEntity;
  beforeEach(() => {
    entity = makeEntity();
  });

  it("init with tags", () => {
    expect(entity.dxftype()).toBe("DXFENTITY");
    expect(entity.dxf.handle).toBe("FFFF");
    expect(entity.dxf.owner).toBe("ABBA");
    expect(String(entity)).toBe("DXFENTITY(#FFFF)");
    // PORT: __repr__ embeds the CPython class path (`<class 'ezdxf...'>`) and is
    // not reproducible; only __str__ (toString) is asserted.
  });

  it("invalid dxf attrib", () => {
    expect(() => entity.dxf.color).toThrow(DXFAttributeError);
  });

  it("get all dxf attribs", () => {
    const dxfattribs = entity.dxfattribs();
    expect(Object.keys(dxfattribs).length).toBe(2);
    expect(dxfattribs["handle"]).toBe("FFFF");
    expect(dxfattribs["owner"]).toBe("ABBA");
  });

  it("get dxf attribs and discard some", () => {
    const dxfattribs = entity.dxfattribs(new Set(["owner"]));
    expect(Object.keys(dxfattribs).length).toBe(1);
    expect(dxfattribs["handle"]).toBe("FFFF");
    expect("owner" in dxfattribs).toBe(false);
  });

  it("write r12 dxf", () => {
    const tagwriter = new TagCollector(DXF12);
    entity.exportDxf(tagwriter);
    const tag = tagwriter.tags;
    expect(tag.length).toBe(2);
    expect(tag[0]!.isEqual([0, "DXFENTITY"])).toBe(true);
    expect(tag[1]!.isEqual([5, "FFFF"])).toBe(true);
  });

  it("write latest dxf", () => {
    const tagwriter = new TagCollector();
    entity.exportDxf(tagwriter);
    const tag = tagwriter.tags;
    expect(tag.length).toBe(3);
    expect(tag[0]!.isEqual([0, "DXFENTITY"])).toBe(true);
    expect(tag[1]!.isEqual([5, "FFFF"])).toBe(true);
    expect(tag[2]!.isEqual([330, "ABBA"])).toBe(true);
  });

  it("is alive", () => {
    expect(entity.isAlive).toBe(true);
    entity.destroy();
    expect(entity.isAlive).toBe(false);
  });

  it("calling destroy multiple times", () => {
    entity.destroy();
    entity.destroy(); // 2nd call should do nothing
    entity.destroy(); // 3rd call should do nothing
    expect(entity.isAlive).toBe(false);
  });

  it("dont write handles for R12", () => {
    const s = new StringWriter();
    const t = new TagWriter(s);
    t.dxfversion = DXF12;
    t.writeHandles = false;
    entity.exportDxf(t);
    const result = s.getValue();
    expect(result.includes("5\nFFFF\n")).toBe(false);
  });
});

it("uuid", () => {
  const e1 = new DXFEntity();
  const e2 = new DXFEntity();
  expect(e1.dxf.handle).toBe(e2.dxf.handle); // can't distinguish by handle
  expect(e1.uuid).not.toBe(e2.uuid); // can distinguish by uuid
});

it("source of copy is none for a new entity", () => {
  const e = new DXFEntity();
  expect(e.sourceOfCopy).toBe(null);
});

it("set source of copy", () => {
  const e = new DXFEntity();
  e.setSourceOfCopy(e);
  expect(e.sourceOfCopy).toBe(e);
});

it("delete missing source of copy without exception", () => {
  const e = new DXFEntity();
  e.delSourceOfCopy();
  expect(true).toBe(true);
});

it("source block reference is none for a new entity", () => {
  const e = new DXFEntity();
  expect(e.hasSourceBlockReference).toBe(false);
  expect(e.sourceBlockReference).toBe(null);
});

it("set source block reference", () => {
  const e = new DXFEntity();
  // PORT: Insert() → DXFEntity() (opaque alive-able source; see header note).
  const insert = new DXFEntity();
  e.setSourceBlockReference(insert);
  expect(e.hasSourceBlockReference).toBe(true);
  expect(e.sourceBlockReference).toBe(insert);
});

it("setting source block reference twice without exception", () => {
  const e = new DXFEntity();
  e.setSourceBlockReference(new DXFEntity());
  e.setSourceBlockReference(new DXFEntity());
  expect(true).toBe(true);
});

it("setting source block reference a second time has no effect", () => {
  const e = new DXFEntity();
  const insert = new DXFEntity();
  e.setSourceBlockReference(insert);
  e.setSourceBlockReference(new DXFEntity());
  expect(e.sourceBlockReference).toBe(insert); // should not change
});

it("do not copy source block reference", () => {
  const e = new DXFEntity();
  const insert = new DXFEntity();
  e.setSourceBlockReference(insert);
  const copy = e.copy();
  expect(copy.hasSourceBlockReference).toBe(false);
  expect(copy.sourceBlockReference).toBe(null);
});

it("delete missing source block reference without exception", () => {
  const e = new DXFEntity();
  e.delSourceBlockReference();
  expect(true).toBe(true);
});

const LINE_DATA = `  0
LINE
  5
0
330
0
100
AcDbEntity
  8
0
100
AcDbLine
 10
0.0
 20
0.0
 30
0.0
 11
1.0
 21
1.0
 31
1.0
`;

// PORT: these three cases assert Line-specific behavior (str/repr, thickness
// default, ocs).
function lineFixture(): Line {
  return Line.fromText(LINE_DATA) as Line;
}

it("str", () => {
  const line = lineFixture();
  expect(String(line)).toBe("LINE(#0)");
  // PORT: repr embeds the CPython class path (`<class 'ezdxf...'>`) and is not
  // reproducible; only str (toString) is asserted.
});

it("get dxf default", () => {
  const line = lineFixture();
  // getDefault returns the DXF default value for unset attributes
  expect(line.dxf.getDefault("thickness")).toBe(0);
  // get returns the given default for unset attributes, which is null by default
  expect(line.dxf.get("thickness")).toBe(null);
});

it("ocs", () => {
  const line = lineFixture();
  const ocs = line.ocs();
  expect(ocs.uz.isEqual([0, 0, 1])).toBe(true);
  expect(ocs.transform).toBe(false);
});

// PORT: upstream uses `Line.from_text(LINE_DATA)` only as a carrier entity —
// the assertions exercise DXFEntity's app-data / xdata / reactor API. A base
// DXFEntity loads the same base-class attributes and is used as the carrier
// until the Line entity is available.
function makeCarrier(): DXFEntity {
  return DXFEntity.fromText(LINE_DATA);
}

describe("AppData", () => {
  let entity: DXFEntity;
  beforeEach(() => {
    entity = makeCarrier();
  });

  it("new app data", () => {
    expect(entity.hasAppData("{MOZMAN")).toBe(false);
    entity.setAppData("{MOZMAN", [new DXFTag(330, "DEAD")]);
    expect(entity.hasAppData("{MOZMAN")).toBe(true);
  });

  it("get app data", () => {
    entity.setAppData("{MOZMAN", [new DXFTag(330, "DEAD")]);
    const appData = entity.getAppData("{MOZMAN");
    expect(appData.length).toBe(1);
    expect(new DXFTag(330, "DEAD").isEqual(appData[0]!)).toBe(true);
  });

  it("set app data", () => {
    entity.setAppData("{MOZMAN", [new DXFTag(330, "DEAD")]);
    let appData = entity.getAppData("{MOZMAN");
    expect(appData.length).toBe(1);
    expect(new DXFTag(330, "DEAD").isEqual(appData[0]!)).toBe(true);
    appData.push(new DXFTag(360, "DEAD2"));
    entity.setAppData("{MOZMAN", appData);

    appData = entity.getAppData("{MOZMAN");
    expect(appData.length).toBe(2);
    expect(new DXFTag(330, "DEAD").isEqual(appData[0]!)).toBe(true);
    expect(new DXFTag(360, "DEAD2").isEqual(appData[1]!)).toBe(true);
  });

  it("not existing appid", () => {
    expect(() => entity.getAppData("XYZ")).toThrow(DXFValueError);
  });
});

describe("XData", () => {
  let entity: DXFEntity;
  beforeEach(() => {
    entity = makeCarrier();
  });

  it("new xdata", () => {
    expect(entity.hasXdata("MOZMAN")).toBe(false);
    entity.setXdata("MOZMAN", [new DXFTag(1000, "Extended Data String")]);
    expect(entity.hasXdata("MOZMAN")).toBe(true);
  });

  it("get xdata", () => {
    entity.setXdata("MOZMAN", [new DXFTag(1000, "Extended Data String")]);
    const xdata = entity.getXdata("MOZMAN");
    expect(xdata.length).toBe(1);
    expect(new DXFTag(1000, "Extended Data String").isEqual(xdata[0]!)).toBe(true);
  });

  it("set xdata", () => {
    entity.setXdata("MOZMAN", [new DXFTag(1000, "Extended Data String")]);
    let xdata = entity.getXdata("MOZMAN");
    expect(xdata.length).toBe(1);
    expect(new DXFTag(1000, "Extended Data String").isEqual(xdata[0]!)).toBe(true);
    xdata.push(new DXFTag(1000, "Extended Data String2"));
    entity.setXdata("MOZMAN", xdata);

    xdata = entity.getXdata("MOZMAN");
    expect(xdata.length).toBe(2);
    expect(new DXFTag(1000, "Extended Data String").isEqual(xdata[0]!)).toBe(true);
    expect(new DXFTag(1000, "Extended Data String2").isEqual(xdata[1]!)).toBe(true);
  });

  it("not existing appid", () => {
    expect(() => entity.getXdata("XYZ")).toThrow(DXFValueError);
  });

  it("get xdata list exception", () => {
    expect(() => entity.getXdataList("ACAD", "DSTYLE")).toThrow(DXFValueError);
    entity.setXdata("ACAD", [new DXFTag(1000, "Extended Data String")]);
    expect(() => entity.getXdataList("ACAD", "DSTYLE")).toThrow(DXFValueError);
  });

  it("has xdata list", () => {
    expect(entity.hasXdataList("ACAD", "DSTYLE")).toBe(false);
    entity.setXdata("ACAD", [new DXFTag(1000, "Extended Data String")]);
    expect(entity.hasXdataList("ACAD", "DSTYLE")).toBe(false);
  });

  it("set xdata list", () => {
    entity.setXdataList("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    let xdataList = entity.getXdataList("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(5);
    expectTags(xdataList, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 1],
      [1000, "String"],
      [1002, "}"],
    ]);
    // add another list to ACAD
    entity.setXdataList("ACAD", "MOZMAN", [
      [1070, 2],
      [1000, "mozman"],
    ]);
    const xdata = entity.getXdataList("ACAD", "MOZMAN");
    expect(xdata.length).toBe(5);
    expectTags(xdata, [
      [1000, "MOZMAN"],
      [1002, "{"],
      [1070, 2],
      [1000, "mozman"],
      [1002, "}"],
    ]);
    const all = entity.getXdata("ACAD");
    expect(all.length).toBe(10);
    void xdataList;
  });

  it("discard xdata list", () => {
    entity.setXdataList("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    const xdataList = entity.getXdataList("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(5);
    entity.discardXdataList("ACAD", "DSTYLE");
    expect(() => entity.getXdataList("ACAD", "DSTYLE")).toThrow(DXFValueError);
    entity.discardXdataList("ACAD", "DSTYLE");
  });

  it("replace xdata list", () => {
    entity.setXdataList("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    let xdataList = entity.getXdataList("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(5);
    expectTags(xdataList, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 1],
      [1000, "String"],
      [1002, "}"],
    ]);
    entity.setXdataList("ACAD", "DSTYLE", [
      [1070, 2],
      [1000, "mozman"],
      [1000, "data"],
    ]);
    xdataList = entity.getXdataList("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(6);
    expectTags(xdataList, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 2],
      [1000, "mozman"],
      [1000, "data"],
      [1002, "}"],
    ]);
    // replace not existing list -> append list
    entity.replaceXdataList("ACAD", "MOZMAN", [
      [1070, 3],
      [1000, "new"],
    ]);
    xdataList = entity.getXdataList("ACAD", "MOZMAN");
    expect(xdataList.length).toBe(5);
    expectTags(xdataList, [
      [1000, "MOZMAN"],
      [1002, "{"],
      [1070, 3],
      [1000, "new"],
      [1002, "}"],
    ]);
    const xdata = entity.getXdata("ACAD");
    expect(xdata.length).toBe(6 + 5);
  });
});

describe("Reactors", () => {
  let entity: DXFEntity;
  beforeEach(() => {
    entity = makeCarrier();
  });

  it("has no reactors", () => {
    expect(entity.hasReactors()).toBe(false);
  });

  it("set reactors", () => {
    entity.setReactors(["A000", "B000", "C000"]);
    expect(entity.hasReactors()).toBe(true);
    expect(entity.getReactors()).toEqual(["A000", "B000", "C000"]);
  });

  it("append handle", () => {
    entity.setReactors([]);
    expect(entity.getReactors().length).toBe(0);
    entity.appendReactorHandle("A000");
    expect(entity.getReactors().includes("A000")).toBe(true);
    entity.appendReactorHandle("B000");
    expect(entity.getReactors().includes("B000")).toBe(true);
    expect(entity.getReactors().length).toBe(2);

    entity.appendReactorHandle("B000"); // same handle again
    expect(entity.getReactors().includes("B000")).toBe(true);
    expect(entity.getReactors().length).toBe(2); // handle entries should be unique

    entity.appendReactorHandle("FF"); // smallest handle, should be first
    expect(entity.getReactors()[0]).toBe("FF");

    entity.appendReactorHandle("FFFF"); // biggest handle, should be last
    const reactors = entity.getReactors();
    expect(reactors[reactors.length - 1]).toBe("FFFF");
  });

  it("discard handle", () => {
    entity.setReactors(["A000", "B000", "C000"]);
    entity.discardReactorHandle("A000");
    expect(entity.getReactors().length).toBe(2); // Handle not deleted
    entity.discardReactorHandle("FFFF"); // ignore not existing handles
    expect(entity.getReactors().length).toBe(2);
  });
});

// DEFERRED sweep (phase 4 W6): activated once Drawing / layouts landed.
describe("GetLayout", () => {
  const makeDoc = () => newDoc();

  it("get layout model space", () => {
    const doc = makeDoc();
    const msp = doc.modelspace();
    const circle = msp.addCircle([0, 0], 1);
    const layout = circle.getLayout() as unknown as { name: string };
    expect(msp.name).toBe(layout.name);
  });

  it("get layout paper space", () => {
    const doc = makeDoc();
    const psp = doc.layout();
    const circle = psp.addCircle([0, 0], 1);
    const layout = circle.getLayout() as unknown as { name: string };
    expect(psp.name).toBe(layout.name);
  });

  it("get layout block", () => {
    const doc = makeDoc();
    const block = doc.blocks.new("TEST");
    const circle = block.addCircle([0, 0], 1);
    const layout = circle.getLayout() as unknown as { name: string };
    expect(block.name).toBe(layout.name);
  });

  it("get layout without layout", () => {
    const doc = makeDoc();
    const msp = doc.modelspace();
    const circle = msp.addCircle([0, 0], 1);
    msp.unlinkEntity(circle);
    expect(circle.getLayout()).toBeNull();
  });
});

// PORT: `xdata_list == [(1000, "DSTYLE"), ...]` — compare a Tags container to a
// list of (code, value) tuples via DXFTag.isEqual.
function expectTags(tags: Iterable<DXFTag>, expected: readonly [number, unknown][]): void {
  const arr = [...tags];
  expect(arr.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(arr[i]!.isEqual(expected[i]!)).toBe(true);
  }
}
