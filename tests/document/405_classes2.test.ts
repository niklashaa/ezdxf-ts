// Port of upstream/tests/test_04_dxf_high_level_structs/test_405_classes.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
//
// PORT — `test_load_section` uses upstream `load_entities` + a real Drawing; the
// port rebuilds the CLASS entities via the ported `factory.load` (like test 402)
// and passes `null` as the document (`ClassesSection.load` does not touch the
// doc). The tuple registry keys are checked via the exported {@link classKey}.

import { describe, it, expect } from "vitest";
import {
  ClassesSection,
  classKey,
} from "../../src/sections/classes.js";
import { DXFClass } from "../../src/entities/dxfclass.js";
import { factory, DXFEntity } from "../../src/entities/index.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { loadDxfStructure } from "../../src/lldxf/loader.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { DXF2004 } from "../../src/lldxf/const.js";

function loadSectionEntities(text: string, name: string): DXFEntity[] {
  const structure = loadDxfStructure(internalTagCompiler(text), true);
  const sectionTags = structure.get(name)!;
  return sectionTags.map((tags) => factory.load(new ExtendedTags(tags)));
}

it("init", () => {
  const classes = new ClassesSection();
  expect(classes.classes.size).toBe(0);
});

it("add known class", () => {
  const classes = new ClassesSection();
  classes.addClass("SUN");
  expect(classes.classes.size).toBe(1);
});

it("add required classes", () => {
  const classes = new ClassesSection();
  classes.addRequiredClasses(DXF2004);
  expect(classes.classes.size).toBeGreaterThan(10); // may change
});

it("double keys", () => {
  const classes = new ClassesSection();
  const sun1 = new DXFClass();
  sun1.updateDxfAttribs({ name: "SUN", cpp_class_name: "AcDbSun1" });

  const sun2 = new DXFClass();
  sun2.updateDxfAttribs({ name: "SUN", cpp_class_name: "AcDbSun2" });
  // same class 'name' but different 'cpp class name', example:
  // 'CADKitSamples/AEC Plan Elev Sample.dxf'
  classes.register([sun1, sun2]);
  expect(classes.classes.size).toBe(2);
});

it("export dxf", () => {
  const classes = new ClassesSection();
  classes.addClass("SUN");
  const collector = new TagCollector(DXF2004);
  classes.exportDxf(collector);
  const tags = collector.tags;
  expect([tags[0]!.code, tags[0]!.value]).toEqual([0, "SECTION"]);
  expect([tags[1]!.code, tags[1]!.value]).toEqual([2, "CLASSES"]);
  expect([tags[2]!.code, tags[2]!.value]).toEqual([0, "CLASS"]);
  // writing classes is tested in 'test_113_dxfclass.py'
  const last = tags[tags.length - 1]!;
  expect([last.code, last.value]).toEqual([0, "ENDSEC"]);
});

it("load section", () => {
  const entities = loadSectionEntities(TEST_CLASSES, "CLASSES");
  const classes = new ClassesSection(null, entities);
  expect(classes.classes.size).toBe(3);

  // this tests internals - the storage key is not exposed by the public API
  expect(
    classes.classes.has(
      classKey("ACDBDICTIONARYWDFLT", "AcDbDictionaryWithDefault"),
    ),
  ).toBe(true);
  expect(
    classes.classes.has(classKey("DICTIONARYVAR", "AcDbDictionaryVar")),
  ).toBe(true);
  expect(
    classes.classes.has(classKey("TABLESTYLE", "AcDbTableStyle")),
  ).toBe(true);
});

const TEST_CLASSES = `  0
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
  0
EOF
`;
