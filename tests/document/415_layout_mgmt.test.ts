// Port of upstream/tests/test_04_dxf_high_level_structs/test_415_layout_management.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License

import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import type { Dictionary } from "../../src/entities/index.js";

describe("layout management", () => {
  let doc: Drawing;
  beforeAll(() => {
    doc = newDoc("R2000");
  });

  const acadLayout = (): Dictionary =>
    doc.rootdict.at("ACAD_LAYOUT") as unknown as Dictionary;

  it("layout dict is not hard owner", () => {
    expect(acadLayout().isHardOwner).toBe(false);
  });

  it("create new layout", () => {
    const NAME = "CreateNewLayout";
    const newLayout = doc.newLayout(NAME);
    // Same name for another layout is invalid.
    expect(() => doc.newLayout(NAME)).toThrow(DXFValueError);

    expect(newLayout.name).toBe(NAME);
    // stored in OBJECTS section
    expect(doc.objects.has(newLayout.dxfLayout as never)).toBe(true);
    // stored in LAYOUT dict
    expect(acadLayout().has(newLayout.name)).toBe(true);
    // required BLOCK_RECORD
    expect(doc.block_records.hasEntry(newLayout.blockRecord.dxf.name as string)).toBe(
      true,
    );
    // required BlockLayout
    expect(doc.blocks.has(newLayout.blockRecord.dxf.name as string)).toBe(true);
  });

  it.each(["Model", "MODEL", "model"])(
    "reserved model space name %s",
    (name) => {
      expect(() => doc.newLayout(name)).toThrow(DXFValueError);
      expect(() => doc.layouts.delete(name)).toThrow(DXFValueError);
      expect(() => doc.layouts.rename(name, "XXX")).toThrow(DXFValueError);
      expect(() => doc.layouts.rename("XXX", name)).toThrow(DXFValueError);
    },
  );

  it("case insensitive layout names", () => {
    const NAME = "CaseInSensitive";
    const layout = doc.layouts.new(NAME);
    expect(layout.name).toBe(NAME);
    expect(doc.layouts.has(NAME.toUpperCase())).toBe(true);
    expect(layout).toBe(doc.layouts.get(NAME.toUpperCase()));

    expect(() => doc.layouts.new(NAME.toUpperCase())).toThrow(DXFValueError);

    const NEW_NAME = "CaseInSensitiveNewName";
    doc.layouts.rename(NAME.toUpperCase(), NEW_NAME);
    expect(layout.name).toBe(NEW_NAME);
    expect(doc.layouts.has(NAME)).toBe(false);
    expect(doc.layouts.has(NEW_NAME)).toBe(true);

    doc.layouts.delete(NEW_NAME.toUpperCase());
    expect(doc.layouts.has(NEW_NAME)).toBe(false);
  });

  it("create and delete new layout", () => {
    const NAME = "CreateAndDeleteNewLayout";
    const newLayout = doc.newLayout(NAME);
    expect(newLayout.name).toBe(NAME);
    expect(doc.objects.has(newLayout.dxfLayout as never)).toBe(true);
    expect(acadLayout().has(newLayout.name)).toBe(true);
    expect(doc.block_records.hasEntry(newLayout.blockRecord.dxf.name as string)).toBe(
      true,
    );
    expect(doc.blocks.has(newLayout.blockRecord.dxf.name as string)).toBe(true);

    const layoutName = newLayout.name;
    const blockName = newLayout.blockRecord.dxf.name as string;
    doc.deleteLayout(layoutName);

    expect(doc.objects.has(newLayout.dxfLayout as never)).toBe(false);
    expect(acadLayout().has(layoutName)).toBe(false);
    expect(newLayout.blockRecord.isAlive).toBe(false);
    expect(doc.blocks.has(blockName)).toBe(false);
  });

  it("set active layout", () => {
    const NAME = "SetActiveLayout";
    const newLayout = doc.newLayout(NAME);
    doc.layouts.setActiveLayout(NAME);
    expect(newLayout.blockRecordName).toBe("*Paper_Space");
    expect(newLayout.layoutKey).toBe(
      doc.block_records.get("*Paper_Space").dxf.handle,
    );
  });

  it("rename layout", () => {
    const THE_NEW_NAME = "TheNewName";
    const RENAME_ME = "RenameMe";
    const layout = doc.layouts.new(RENAME_ME);
    doc.layouts.rename(RENAME_ME, THE_NEW_NAME);

    expect(doc.layouts.has(RENAME_ME)).toBe(false);
    expect(doc.layouts.has(THE_NEW_NAME)).toBe(true);
    expect(layout.name).toBe(THE_NEW_NAME);
    expect(layout.dxfLayout.isAlive).toBe(true);
    expect(doc.objects.has(layout.dxfLayout as never)).toBe(true);

    // Check if management dict ACAD_LAYOUT is maintained:
    const dxfLayouts = doc.rootdict.get("ACAD_LAYOUT") as unknown as Dictionary;
    expect(dxfLayouts.has(RENAME_ME)).toBe(false);
    expect(dxfLayouts.has(THE_NEW_NAME)).toBe(true);
  });

  it("rename not existing layout", () => {
    expect(() => doc.layouts.rename("LayoutDoesNotExist", "XXX")).toThrow(
      DXFValueError,
    );
  });
});
