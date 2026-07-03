// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
// Port of upstream/tests/test_01_dxf_entities/test_104_extension_dict.py
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as factory from "../../src/entities/factory.js";
import { DXFObject } from "../../src/entities/index.js";
import { ExtensionDict, type XDictDictionary } from "../../src/entities/xdict.js";
import type { Drawing } from "../../src/document.js";
import type { Line } from "../../src/entities/line.js";
import type { Placeholder } from "../../src/entities/dxfobj.js";

describe("extension dict", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc();
  });

  function newLineEntity(): Line {
    return doc.modelspace().addLine([0, 0], [1, 1]);
  }

  it("new extension dict", () => {
    const entity = newLineEntity();
    factory.bind(entity, doc);
    expect(entity.hasExtensionDict).toBe(false);
    const xdict = entity.newExtensionDict();
    expect((xdict.dictionary as unknown as { dxftype(): string }).dxftype()).toBe("DICTIONARY");
    expect(xdict.dictionary.length).toBe(0);

    const placeholder = xdict.addPlaceholder("TEST") as Placeholder;
    expect(xdict.dictionary.length).toBe(1);
    expect(placeholder.dxf.owner).toBe(xdict.dictionary.dxf.handle);
    expect(xdict.dictionary.has("TEST")).toBe(true);
  });

  it("direct interface", () => {
    const entity = newLineEntity();
    factory.bind(entity, doc);
    const xdict = entity.newExtensionDict();
    const placeholder = xdict.addPlaceholder("TEST");
    expect(xdict.has("TEST")).toBe(true);
    const placeholder2 = xdict.at("TEST");
    expect(placeholder).toBe(placeholder2);
    xdict.setItem("TEST2", placeholder2);
  });

  it("get returns none for non existing entries", () => {
    const xdict = new ExtensionDict(
      doc.objects.addDictionary() as unknown as XDictDictionary,
    );
    expect(xdict.get("ABC")).toBeNull(); // Python None
  });

  it("supports handle property", () => {
    const xdict = ExtensionDict.new("ABBA", doc);
    expect(typeof xdict.handle).toBe("string");
  });

  it("line new extension dict", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    expect(entity.hasExtensionDict).toBe(false);
    const xdict = entity.newExtensionDict();
    const dxfDict = xdict.dictionary;
    expect((dxfDict as unknown as { dxftype(): string }).dxftype()).toBe("DICTIONARY");
    expect(dxfDict.dxf.owner).toBe(entity.dxf.handle);
    // extension dictionary is a separated storage
    expect(entity.hasAppData("{ACAD_XDICTIONARY")).toBe(false);
    expect(entity.hasExtensionDict).toBe(true);

    const xdict2 = entity.getExtensionDict();
    const dxfDict2 = xdict2.dictionary;
    expect(dxfDict.dxf.handle).toBe(dxfDict2.dxf.handle);
  });

  it("del entity with ext dict", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    const xdict = entity.newExtensionDict();

    const objects = doc.objects;
    expect(objects.has(xdict.dictionary as never)).toBe(true);
    const storeXdict = xdict.dictionary;
    msp.deleteEntity(entity);
    doc.objects.purge();
    expect(xdict.isAlive).toBe(false);
    expect(objects.has(storeXdict as never)).toBe(false);
  });

  it("discard existing extension dict", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    const xdict = entity.newExtensionDict();
    const dictionary = xdict.dictionary;
    const placeholder = xdict.addPlaceholder("TEST") as Placeholder;
    entity.discardExtensionDict();
    expect(placeholder.isAlive).toBe(false);
    expect(dictionary.isAlive).toBe(false);
    expect(xdict.isAlive).toBe(false);
    expect(entity.hasExtensionDict).toBe(false);
  });

  it("discard non existing extension dict without exception", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    entity.discardExtensionDict();
    expect(entity.hasExtensionDict).toBe(false);
  });

  it("discard empty extension", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    entity.discardEmptyExtensionDict();
    expect(entity.hasExtensionDict).toBe(false);
  });

  it("do not discard non empty extension", () => {
    const msp = doc.modelspace();
    const entity = msp.addLine([0, 0], [10, 0]);
    const xdict = entity.newExtensionDict();
    const key = "PLACEHOLDER_KEY";
    xdict.addPlaceholder(key);
    entity.discardEmptyExtensionDict();
    expect(entity.hasExtensionDict).toBe(true);
    expect(xdict.has(key)).toBe(true);
  });

  it("multiple destroy calls", () => {
    const entity = newLineEntity();
    const xdict = ExtensionDict.new("ABBA", doc);
    xdict.destroy();
    xdict.destroy(); // 2nd call should not raise an exception
    expect(xdict.isAlive).toBe(false);
    expect(entity.hasExtensionDict).toBe(false);
  });

  it("link dxf object to extension dict", () => {
    const xdict = ExtensionDict.new("ABBA", doc);
    const owner = xdict.handle;
    const obj = DXFObject.new({ handle: "FEFE" }) as DXFObject;
    xdict.linkDxfObject("MyEntry", obj);
    expect(xdict.has("MyEntry")).toBe(true);
    expect(obj.dxf.owner).toBe(owner);
  });

  it("add new dictionary to xdict", () => {
    // issue #751
    const msp = doc.modelspace();
    const line = msp.addLine([0, 0], [1, 0]);
    const xdict = line.newExtensionDict();
    const newDict = xdict.addDictionary("TEST");
    expect(newDict.dxf.owner).toBe(xdict.handle);
  });
});
