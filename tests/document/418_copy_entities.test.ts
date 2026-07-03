// Port of upstream/tests/test_04_dxf_high_level_structs/test_418_copy_entities.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Dictionary, Placeholder, LWPolyline } from "../../src/entities/index.js";

it("copy entity with extension dict", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const entity = msp.addPoint([0, 0]);
  const xdict = entity.newExtensionDict();
  const placeholder = xdict.addPlaceholder("Test");

  // recommended copy procedure:
  const newEntity = doc.entitydb.duplicateEntity(entity);

  expect(newEntity.hasExtensionDict).toBe(true); // copied entity lost the extension dictionary
  const newXdict = newEntity.getExtensionDict();
  const newDictionary = newXdict.dictionary;
  expect(newDictionary).not.toBe(xdict.dictionary); // deep copy of the dictionary required
  expect(newDictionary instanceof Dictionary).toBe(true);
  expect(doc.objects.has(newDictionary as never)).toBe(true); // copied dictionary should be added to OBJECTS section
  expect(newDictionary.dxf.owner).toBe(newEntity.dxf.handle);

  const newPlaceholder = newXdict.at("Test");
  expect(newPlaceholder instanceof Placeholder).toBe(true);
  expect(newPlaceholder).not.toBe(placeholder); // deep copy of the dictionary required
  expect(doc.objects.has(newPlaceholder as Placeholder)).toBe(true); // copied dictionary content should be added to OBJECTS section
});

it("virtual copy with extension dict", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  const block = doc.blocks.new("TEST");
  const entity = block.addPoint([0, 0]);
  const xdict = entity.newExtensionDict();
  const placeholder = xdict.addPlaceholder("Test");

  const insert = msp.addBlockref("TEST", [0, 0]);
  const count = doc.objects.length;
  // virtual entities are entity copies:
  const newEntity = [...insert.virtualEntities()][0]!;

  // virtual entities should not store new objects in the OBJECTS section
  expect(doc.objects.length).toBe(count);

  expect(newEntity.hasExtensionDict).toBe(true); // new entity lost the extension dictionary
  const newXdict = newEntity.getExtensionDict();
  const newDictionary = newXdict.dictionary;

  // Problem of virtual entities:
  // The owner handle of the extension dictionary is None, because the entity
  // has no handle:
  expect(newEntity.dxf.handle).toBeNull();
  expect(newDictionary.dxf.owner).toBeNull();

  // Adding the entity to a layout should fix this issue and also binds the
  // virtual extension dictionary to the document and adds all dictionary
  // entries to the entity database and the OBJECTS section:
  msp.addEntity(newEntity);
  expect(newEntity.dxf.handle).not.toBeNull();
  expect(newDictionary.dxf.owner).toBe(newEntity.dxf.handle);

  expect(newDictionary).not.toBe(xdict.dictionary); // deep copy of the dictionary required
  expect(newDictionary instanceof Dictionary).toBe(true);
  expect(doc.objects.has(newDictionary as never)).toBe(true); // copied dictionary should be added to OBJECTS section
  expect(newDictionary.dxf.owner).toBe(newEntity.dxf.handle);

  const newPlaceholder = newXdict.at("Test");
  expect(newPlaceholder instanceof Placeholder).toBe(true);
  expect(newPlaceholder).not.toBe(placeholder); // deep copy of the dictionary required
  expect(doc.objects.has(newPlaceholder as Placeholder)).toBe(true); // copied dictionary content should be added to OBJECTS section
});

it("source of copy for bound entity", () => {
  const doc = newDoc();
  const e = doc.modelspace().addLwpolyline([
    [0, 0],
    [1, 0],
    [1, 1],
  ]);
  expect(e.isVirtual).toBe(false);

  const c0 = e.copy();
  expect(c0.isVirtual).toBe(true); // copy should be a virtual entity
  expect(c0.isCopy).toBe(true);
  expect(c0.sourceOfCopy).toBe(e); // should return the immediate source of the copy
  expect(c0.originOfCopy).toBe(e); // should return the non virtual DXF entity as source of the copy
});

it("is copy state", () => {
  const doc = newDoc();
  const e = doc.modelspace().addLwpolyline([
    [0, 0],
    [1, 0],
    [1, 1],
  ]);
  expect(e.isCopy).toBe(false);
  const c0 = e.copy();
  expect(c0.isCopy).toBe(true);
  const c1 = c0.copy();
  expect(c1.isCopy).toBe(true);
});

it("origin of copy for copy chains", () => {
  const doc = newDoc();
  const e = doc.modelspace().addLwpolyline([
    [0, 0],
    [1, 0],
    [1, 1],
  ]);

  // first level copy
  const c0 = e.copy();
  // second level copy
  const c1 = c0.copy();
  expect(c1.sourceOfCopy).toBe(c0); // should return the immediate source of the copy
  expect(c1.originOfCopy).toBe(e); // should return the non virtual DXF entity as source of the copy

  // third level copy
  const c2 = c1.copy();
  expect(c2.sourceOfCopy).toBe(c1); // should return the immediate source of the copy
  expect(c2.originOfCopy).toBe(e); // should return the non virtual DXF entity as source of the copy
});

it("source of copy for virtual entity", () => {
  const e = new LWPolyline();
  // PORT: upstream `e.vertices = [...]` shadows the plain `vertices` method with
  // an unused instance attribute (vertices is NOT a property); it has no bearing
  // on the copy behavior tested here, so it is omitted.
  expect(e.isVirtual).toBe(true);
  const c = e.copy();
  expect(c.isVirtual).toBe(true); // copy should be a virtual entity
  expect(c.isCopy).toBe(true); // should be a copy
  expect(c.sourceOfCopy).toBe(e); // should return the immediate source of the copy
  expect(c.originOfCopy).toBeNull(); // has no real DXF entity as source of the copy
});
