// Port of upstream/tests/test_04_dxf_high_level_structs/test_402_classessection.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
//
// PORT — the upstream `section` fixture builds CLASS entities from raw tags with
// `factory.load(ExtendedTags(e))`; the real `factory.load` is ported, so no fake
// Drawing is needed. `test_write` / `test_empty_section` round-trip through a
// `TagCollector` and compare (code, value) pairs instead of the text stream.
//
// PORT — `test_count_class_instances` needs a full `Drawing` (add_image_def,
// modelspace().add_image) and is skipped until phase-4 W6.

import { describe, it, expect } from "vitest";
import { ClassesSection } from "../../src/sections/classes.js";
import { factory, DXFEntity } from "../../src/entities/index.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { loadDxfStructure } from "../../src/lldxf/loader.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";

function loadSection(text: string, name: string): DXFEntity[] {
  const structure = loadDxfStructure(internalTagCompiler(text), true);
  const sectionTags = structure.get(name)!;
  return sectionTags.map((tags) => factory.load(new ExtendedTags(tags)));
}

function pairs(tags: Iterable<DXFTag>): [number, unknown][] {
  return [...tags].map((t) => [t.code, t.value] as [number, unknown]);
}

function makeSection(): ClassesSection {
  const clsEntities = loadSection(TESTCLASSES, "CLASSES");
  return new ClassesSection(null, clsEntities);
}

it("init", () => {
  const classes = new ClassesSection();
  expect(classes.classes.size).toBe(0);
});

it("write", () => {
  const section = makeSection();
  const collector = new TagCollector();
  section.exportDxf(collector);
  const t1 = pairs(internalTagCompiler(TESTCLASSES));
  const t2 = pairs(collector.tags);
  expect(t2).toEqual(t1);
});

it("empty section", () => {
  const clsEntities = loadSection(EMPTYSEC, "CLASSES");
  const section = new ClassesSection(null, clsEntities);
  const collector = new TagCollector();
  section.exportDxf(collector);
  const t1 = pairs(internalTagCompiler(EMPTYSEC));
  const t2 = pairs(collector.tags);
  expect(t2).toEqual(t1);
});

// DEFERRED sweep (phase 4 W6): the counter-reset half is activated; the second
// half (add_image_def + add_image incrementing the counters) needs the IMAGE /
// IMAGEDEF entities (phase 5) and stays skipped below.
it("count class instances — zero before any instances exist", async () => {
  const { new: newDoc } = await import("../../src/filemanagement.js");
  const doc = newDoc("R2004");
  const instanceCount = (name: string): number =>
    doc.classes.get(name).dxf.instance_count as number;

  doc.classes.addClass("IMAGE");
  doc.classes.addClass("IMAGEDEF");
  doc.classes.addClass("IMAGEDEF_REACTOR");
  doc.classes.addClass("RASTERVARIABLES");

  doc.classes.updateInstanceCounters();
  expect(instanceCount("IMAGE")).toBe(0);
  expect(instanceCount("IMAGEDEF")).toBe(0);
  expect(instanceCount("IMAGEDEF_REACTOR")).toBe(0);
  expect(instanceCount("RASTERVARIABLES")).toBe(0);
});

// DEFERRED sweep (phase 5): IMAGE / IMAGEDEF entities and doc.addImageDef /
// msp.addImage now exist, so the increment path is ported for real.
it("count class instances — increments after add_image", async () => {
  const { new: newDoc } = await import("../../src/filemanagement.js");
  const doc = newDoc("R2004");
  const instanceCount = (name: string): number =>
    doc.classes.get(name).dxf.instance_count as number;

  doc.classes.addClass("IMAGE");
  doc.classes.addClass("IMAGEDEF");
  doc.classes.addClass("IMAGEDEF_REACTOR");
  doc.classes.addClass("RASTERVARIABLES");

  doc.classes.updateInstanceCounters();
  expect(instanceCount("IMAGE")).toBe(0);
  expect(instanceCount("IMAGEDEF")).toBe(0);
  expect(instanceCount("IMAGEDEF_REACTOR")).toBe(0);
  expect(instanceCount("RASTERVARIABLES")).toBe(0);

  const imageDef = doc.addImageDef("test", [400, 400]);
  const msp = doc.modelspace();
  msp.addImage(imageDef, [0, 0], [10, 10]);

  doc.classes.updateInstanceCounters();
  expect(instanceCount("IMAGE")).toBe(1);
  expect(instanceCount("IMAGEDEF")).toBe(1);
  expect(instanceCount("IMAGEDEF_REACTOR")).toBe(1);
  expect(instanceCount("RASTERVARIABLES")).toBe(1);
});

const EMPTYSEC = `  0
SECTION
  2
CLASSES
  0
ENDSEC
`;

const TESTCLASSES = `  0
SECTION
  2
CLASSES
  0
CLASS
  1
ACDBDICTIONARYWDFLT
  2
AcDbDictionaryWithDefault
  3
ObjectDBX Classes
 90
        0
 91
        1
280
     0
281
     0
  0
CLASS
  1
DICTIONARYVAR
  2
AcDbDictionaryVar
  3
ObjectDBX Classes
 90
        0
 91
       13
280
     0
281
     0
  0
CLASS
  1
TABLESTYLE
  2
AcDbTableStyle
  3
ObjectDBX Classes
 90
     4095
 91
        1
280
     0
281
     0
0
ENDSEC
`;
