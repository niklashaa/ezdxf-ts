// Port of upstream/tests/test_00_dxf_low_level_structs/test_051_load_dxf_structure.py
// Created: 25.01.2018
// Copyright (C) 2018-2019, Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { internalTagCompiler } from "../../src/lldxf/tagger.js";
import { loadDxfStructure, type SectionDict } from "../../src/lldxf/loader.js";
import { DXFStructureError } from "../../src/lldxf/const.js";

it("loader", () => {
  const sections = loadDxfStructure(internalTagCompiler(TEST_HEADER));
  expect(sections.size).toBe(3);
  const header = sections.get("HEADER")!;
  expect(header.length).toBe(1); // header load_section has always only one entity
  const headerEntity = header[0]!;
  expect(headerEntity[0]!.isEqual([0, "SECTION"])).toBe(true);
  expect(headerEntity[1]!.isEqual([2, "HEADER"])).toBe(true);
  expect(headerEntity[2]!.isEqual([9, "$ACADVER"])).toBe(true);
  expect(headerEntity[headerEntity.length - 1]!.isEqual([3, "ANSI_1252"])).toBe(
    true,
  );

  const tables = sections.get("TABLES")!;
  expect(tables.length).toBe(1);
  const tablesHeader = tables[0]!;
  expect(tablesHeader[0]!.isEqual([0, "SECTION"])).toBe(true);
  expect(tablesHeader[1]!.isEqual([2, "TABLES"])).toBe(true);

  const entities = sections.get("ENTITIES")!;
  expect(entities.length).toBe(1);
  const entitiesHeader = entities[0]!;
  expect(entitiesHeader[0]!.isEqual([0, "SECTION"])).toBe(true);
  expect(entitiesHeader[1]!.isEqual([2, "ENTITIES"])).toBe(true);
});

it("error section", () => {
  expect(() =>
    loadDxfStructure(internalTagCompiler(SECTION_INVALID_NAME_TAG)),
  ).toThrow(DXFStructureError);

  expect(() =>
    loadDxfStructure(internalTagCompiler(SECTION_NO_NAME_TAG)),
  ).toThrow(DXFStructureError);
});

function validator(text: string): SectionDict {
  const tags = internalTagCompiler(text);
  return loadDxfStructure(tags);
}

it("valid structure", () => {
  const sections = validator(
    "  0\nSECTION\n 2\nHEADER\n  0\nENDSEC\n  0\nSECTION\n  2\nCLASSES\n  0\nENDSEC\n  0\nEOF\n",
  );
  expect(sections.size).toBe(2);
  expect(sections.get("HEADER")!.length).toBe(1); // ENDSEC is not present
  expect(sections.get("CLASSES")!.length).toBe(1); // ENDSEC is not present
});

it("eof without lineending", () => {
  const sections = validator(
    "  0\nSECTION\n 2\nHEADER\n  0\nENDSEC\n  0\nSECTION\n  2\nCLASSES\n  0\nENDSEC\n  0\nEOF",
  );
  expect(sections.size).toBe(2);
  expect(sections.get("HEADER")!.length).toBe(1); // ENDSEC is not present
  expect(sections.get("CLASSES")!.length).toBe(1); // ENDSEC is not present
});

it("missing eof", () => {
  expect(() => validator("999\ncomment")).toThrow(DXFStructureError);
});

it("missing endsec", () => {
  expect(() =>
    validator(
      "  0\nSECTION\n 2\nHEADER\n  0\nSECTION\n  2\nCLASSES\n  0\nENDSEC\n  0\nEOF\n",
    ),
  ).toThrow(DXFStructureError);

  expect(() =>
    validator(
      "  0\nSECTION\n 2\nHEADER\n  0\nSECTION\n  2\nCLASSES\n  0\nEOF\n",
    ),
  ).toThrow(DXFStructureError);
});

it("missing endsec and eof", () => {
  expect(() =>
    validator("  0\nSECTION\n 2\nHEADER\n  0\nENDSEC\n  0\nSECTION\n  2\nCLASSES\n"),
  ).toThrow(DXFStructureError);
});

it("missing section", () => {
  expect(() =>
    validator("  0\nENDSEC\n  0\nSECTION\n  2\nCLASSES\n  0\nENDSEC\n  0\nEOF\n"),
  ).toThrow(DXFStructureError);
});

const TEST_HEADER = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1018
  9
$DWGCODEPAGE
  3
ANSI_1252
  0
ENDSEC
  0
SECTION
  2
TABLES
  0
ENDSEC
  0
SECTION
  2
ENTITIES
  0
ENDSEC
  0
EOF
`;

const SECTION_INVALID_NAME_TAG = `  0
SECTION
  3
HEADER
  0
ENDSEC
`;

const SECTION_NO_NAME_TAG = `  0
SECTION
  0
ENDSEC
`;
