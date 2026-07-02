// Port of upstream/tests/test_00_dxf_low_level_structs/test_052_tag_writer.py
// Copyright (c) 2010-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import {
  TagWriter,
  TagCollector,
  StringWriter,
} from "../../src/lldxf/tagwriter.js";
import { DXFTag, DXFVertex } from "../../src/lldxf/types.js";

function setupStream(): { stream: StringWriter; tagwriter: TagWriter } {
  const stream = new StringWriter();
  const tagwriter = new TagWriter(stream);
  return { stream, tagwriter };
}

it("write tag2", () => {
  const { stream, tagwriter } = setupStream();
  tagwriter.writeTag2(0, "SECTION");
  expect(stream.getValue()).toBe("  0\nSECTION\n");
});

it("write tag", () => {
  const { stream, tagwriter } = setupStream();
  tagwriter.writeTag(new DXFTag(0, "SECTION"));
  expect(stream.getValue()).toBe("  0\nSECTION\n");
});

it("write point tag", () => {
  const { stream, tagwriter } = setupStream();
  tagwriter.writeTag(new DXFVertex(10, [7.0, 8.0, 9.0]));
  expect(stream.getValue()).toBe(" 10\n7.0\n 20\n8.0\n 30\n9.0\n");
});

it("write str", () => {
  const { stream, tagwriter } = setupStream();
  tagwriter.writeStr(" 10\n7.0\n 20\n8.0\n 30\n9.0\n");
  expect(stream.getValue()).toBe(" 10\n7.0\n 20\n8.0\n 30\n9.0\n");
});

it("write anything", () => {
  const { stream, tagwriter } = setupStream();
  tagwriter.writeStr("... writes just any nonsense ...");
  expect(stream.getValue()).toBe("... writes just any nonsense ...");
});

describe("TagCollector", () => {
  let t: TagCollector;

  beforeEach(() => {
    t = new TagCollector();
  });

  it("write tag2", () => {
    t.writeTag2(0, "SECTION");
    expect(t.tags[0]!.isEqual([0, "SECTION"])).toBe(true);
  });

  it("write tag", () => {
    t.writeTag(new DXFTag(0, "SECTION"));
    expect(t.tags[0]!.isEqual([0, "SECTION"])).toBe(true);
  });

  it("write point tag", () => {
    t.writeTag(new DXFVertex(10, [7.0, 8.0, 9.0]));
    expect(t.tags[0]!.isEqual([10, 7.0])).toBe(true);
    expect(t.tags[1]!.isEqual([20, 8.0])).toBe(true);
    expect(t.tags[2]!.isEqual([30, 9.0])).toBe(true);
  });

  it("write str", () => {
    t.writeStr(" 10\n7.0\n 20\n8.0\n 30\n9.0\n");
    expect(t.tags[0]!.isEqual([10, 7.0])).toBe(true);
    expect(t.tags[1]!.isEqual([20, 8.0])).toBe(true);
    expect(t.tags[2]!.isEqual([30, 9.0])).toBe(true);
  });
});
