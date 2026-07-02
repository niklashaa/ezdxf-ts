// Port of upstream/tests/test_04_dxf_high_level_structs/test_407_entity_section.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
//
// The entities section is a virtual construct while working on a document: in
// reality it is a section in the DXF file containing the entities of the
// modelspace and the active paperspace.
//
// The only upstream case round-trips through a live `Drawing`:
// `ezdxf.new()` -> `doc.modelspace().add_line(...)` -> `list(doc.entities)[-1]`,
// then asserts `entity.doc is doc`. That exercises the full Drawing + layouts +
// graphicsfactory wiring (phase 4 W6), none of which is available yet, and a
// fake-doc stand-in would only test the stand-in. Kept as a skip so the coverage
// ledger stays complete.

import { it } from "vitest";

it.skip("iterate entities section (needs Drawing + modelspace.add_line, phase 4 W6)", () => {});
