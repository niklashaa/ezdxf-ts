// Port of upstream/tests/test_04_dxf_high_level_structs/test_407_entity_section.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
//
// The entities section is a virtual construct while working on a document: in
// reality it is a section in the DXF file containing the entities of the
// modelspace and the active paperspace.
//
// DEFERRED sweep (phase 4 W6): activated once Drawing + layouts + the graphics
// factory landed.

import { it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";

it("iterate entities section", () => {
  const doc = newDoc();
  const m = doc.modelspace();
  m.addLine([0, 0], [1, 1]);
  const entity = [...doc.entities].at(-1)!;
  expect(entity.doc).toBe(doc); // check drawing attribute
});
