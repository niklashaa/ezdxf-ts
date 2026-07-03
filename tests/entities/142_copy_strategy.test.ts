// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
// Port of upstream/tests/test_01_dxf_entities/test_142_copy_strategy.py
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import {
  CopyStrategy,
  makeCopySettings,
  default_copy,
  CopyNotSupported,
} from "../../src/entities/copy.js";
import { DXFObject } from "../../src/entities/index.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import type { Placeholder } from "../../src/entities/dxfobj.js";

// PORT: `CopySettings()` is `makeCopySettings()` here (interface + factory, not a
// class); `ignore_copy_errors_in_linked_entities` -> `ignoreCopyErrorsInLinkedEntities`.
class UnknownEntity extends DXFObject {
  override copy(_copyStrategy: CopyStrategy = default_copy): this {
    throw new CopyNotSupported();
  }
}

describe("copy strategy", () => {
  let msp: Modelspace;
  beforeAll(() => {
    msp = newDoc().modelspace();
  });

  it("basic copy", () => {
    const line = msp.addLine([0, 0], [10, 0], { layer: "MyLayer" });
    const strategy = new CopyStrategy(makeCopySettings());
    const line2 = strategy.copy(line);

    expect(line2).not.toBeNull();
    expect(line2).not.toBe(line);

    expect(line2.dxf.start.isEqual([0, 0])).toBe(true);
    expect(line2.dxf.end.isEqual([10, 0])).toBe(true);
    expect(line2.dxf.layer).toBe("MyLayer");
  });

  it("ignore errors in linked entities", () => {
    const line = msp.addLine([0, 0], [10, 0]);
    const xdict = line.newExtensionDict();
    const dictionary = xdict.dictionary;
    dictionary.setItem("MyKey", new UnknownEntity() as unknown as Placeholder);
    const clone = line.copy(default_copy);

    const cloneXdict = clone.getExtensionDict();
    const keys = [...(cloneXdict.keys() as Iterable<string>)];
    expect(keys.length).toBe(0); // unsupported entry was not copied
  });

  it("raise copy not supported exception", () => {
    const line = msp.addLine([0, 0], [10, 0]);
    const xdict = line.newExtensionDict();
    const dictionary = xdict.dictionary;
    dictionary.setItem("MyKey", new UnknownEntity() as unknown as Placeholder);
    const copyStrategy = new CopyStrategy(
      makeCopySettings({ ignoreCopyErrorsInLinkedEntities: false }),
    );
    expect(() => line.copy(copyStrategy)).toThrow(CopyNotSupported);
  });
});
