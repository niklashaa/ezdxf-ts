// Port of upstream/tests/test_04_dxf_high_level_structs/test_426_ezdxf_metadata.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// PORT: the two upstream file-IO cases (`saveas` + `readfile`) are adapted to a
// string round-trip (`writeText` + `read`).

import { describe, it, expect } from "vitest";
import { new as newDoc, read } from "../../src/filemanagement.js";
import { CREATED_BY_EZDXF, WRITTEN_BY_EZDXF } from "../../src/document.js";
import { __version__ } from "../../src/version.js";
import { DXFKeyError } from "../../src/lldxf/const.js";

describe.each(["R12", "R2000"])("ezdxf metadata %s", (version) => {
  it("created_by_ezdxf metadata", () => {
    const doc = newDoc(version);
    const metadata = doc.ezdxfMetadata();
    expect(metadata.has(CREATED_BY_EZDXF)).toBe(true);
    expect(metadata.getItem(CREATED_BY_EZDXF).startsWith(__version__)).toBe(true);
  });

  it("written_by_ezdxf metadata (after writeText)", () => {
    const doc = newDoc(version);
    doc.writeText();
    const metadata = doc.ezdxfMetadata();
    expect(metadata.has(WRITTEN_BY_EZDXF)).toBe(true);
    expect(metadata.getItem(WRITTEN_BY_EZDXF).startsWith(__version__)).toBe(true);
  });

  it("add custom metadata", () => {
    const doc = newDoc(version);
    const custom = "CUSTOM";
    const metadata = doc.ezdxfMetadata();
    metadata.setItem(custom, custom);
    expect(metadata.has(custom)).toBe(true);
    expect(metadata.getItem(custom)).toBe(custom);
  });

  it("non existing key raises KeyError", () => {
    const metadata = newDoc(version).ezdxfMetadata();
    expect(() => metadata.getItem("XY_UNKNOWN")).toThrow(DXFKeyError);
  });

  it("modify metadata", () => {
    const doc = newDoc(version);
    const modified = "MODIFIED";
    const metadata = doc.ezdxfMetadata();
    metadata.setItem(CREATED_BY_EZDXF, modified);
    expect(metadata.getItem(CREATED_BY_EZDXF)).toBe(modified);
  });

  it("delete metadata", () => {
    const metadata = newDoc(version).ezdxfMetadata();
    metadata.delItem(CREATED_BY_EZDXF);
    expect(metadata.get(CREATED_BY_EZDXF)).toBe("");
    expect(metadata.has(CREATED_BY_EZDXF)).toBe(false);
  });

  it("delete non existing metadata raises KeyError", () => {
    const metadata = newDoc(version).ezdxfMetadata();
    expect(() => metadata.delItem("XY_UNKNOWN")).toThrow(DXFKeyError);
  });

  it("discard non existing metadata without exception", () => {
    const metadata = newDoc(version).ezdxfMetadata();
    metadata.discard("XY_UNKNOWN");
    expect(metadata.has("XY_UNKNOWN")).toBe(false);
  });

  it("write and read metadata (string round-trip)", () => {
    const doc = newDoc(version);
    const custom = "CUSTOM";
    const metadata = doc.ezdxfMetadata();
    metadata.delItem(CREATED_BY_EZDXF);
    metadata.setItem(custom, custom);
    const text = doc.writeText();

    const doc2 = read(text);
    const metadata2 = doc2.ezdxfMetadata();
    expect(metadata2.getItem(WRITTEN_BY_EZDXF).startsWith(__version__)).toBe(true);
    expect(metadata2.has(CREATED_BY_EZDXF)).toBe(false); // should be deleted
    expect(metadata2.getItem(custom)).toBe(custom); // expected custom metadata
  });

  it("key and data is limited to 255 chars", () => {
    const doc = newDoc(version);
    const custom = "CUSTOM".repeat(60);
    const metadata = doc.ezdxfMetadata();
    metadata.setItem(custom, custom);
    expect(metadata.has(custom)).toBe(true);
    // max string length for DXF R12 without line endings
    const custom255 = custom.slice(0, 255);
    expect(metadata.getItem(custom255)).toBe(custom255);
  });

  it("escape line endings in key and data", () => {
    const doc = newDoc(version);
    const custom = "CUSTOM\n";
    const metadata = doc.ezdxfMetadata();
    metadata.setItem(custom, custom);
    expect(metadata.has(custom)).toBe(true);
    // line ending should be replaced by \P
    expect(metadata.getItem(custom)).toBe("CUSTOM\\P");
  });
});
