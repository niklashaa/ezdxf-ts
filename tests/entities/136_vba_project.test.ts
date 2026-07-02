// Port of upstream/tests/test_01_dxf_entities/test_136_vba_project.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { VBAProject } from "../../src/entities/dxfobj.js";

// PORT: upstream builds the entity via `ezdxf.new("R2007")` +
// `doc.objects.new_entity(...)`; the Drawing/objects section is a phase-4 module.
it.skip("vba project (needs Drawing, phase 4)", () => {});

const VBA_PROJECT = `0
VBA_PROJECT
5
0
330
0
100
AcDbVbaProject
90
6
310
A0B0C0D0E0F0
`;

describe("VBAProject", () => {
  it("load vba project", () => {
    const vba = VBAProject.fromText(VBA_PROJECT) as VBAProject;
    expect(vba.data.length).toBe(6);
    expect([...vba.data]).toEqual([0xa0, 0xb0, 0xc0, 0xd0, 0xe0, 0xf0]);
  });
});
