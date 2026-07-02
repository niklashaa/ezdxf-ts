// Port of upstream/tests/test_01_dxf_entities/test_103_reactors.py
// Created 2019-02-13
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Reactors } from "../../src/entities/appdata.js";
import {
  REACTOR_HANDLE_CODE,
  ACAD_REACTORS,
  APP_DATA_MARKER,
} from "../../src/lldxf/const.js";
import { Tags } from "../../src/lldxf/tags.js";

/** Mockup TagWriter — collects each `(code, value)` pair. */
class TagWriter {
  tags: [number, unknown][] = [];
  writeTag2(code: number, value: unknown): void {
    this.tags.push([code, value]);
  }
}

const HANDLES = `102
{ACAD_REACTORS
330
D000
330
C000
330
E000
102
}
`;

describe("Reactors", () => {
  it("reactors new", () => {
    const reactors = new Reactors(["DDDD", "AA", "CCCC", "BBB"]);
    expect(reactors.length).toBe(4);
    const handles = reactors.get();
    // sorted handles
    expect(handles[0]).toBe("AA");
    expect(handles[3]).toBe("DDDD");
  });

  it("copy reactors", () => {
    const reactors0 = new Reactors(["DDDD", "AA", "CCCC", "BBB"]);
    const reactors = reactors0.copy();
    expect(reactors).not.toBe(reactors0);

    expect(reactors.length).toBe(4);
    const handles = reactors.get();
    // sorted handles
    expect(handles[0]).toBe("AA");
    expect(handles[3]).toBe("DDDD");
  });

  it("reactors add", () => {
    const reactors = new Reactors(["AA", "BBB", "CCCC"]);
    reactors.add("AA");
    expect(reactors.length).toBe(3); // do not add duplicates
    reactors.add("0");
    expect(reactors.length).toBe(4); // add unique handles
  });

  it("reactors set", () => {
    const reactors = new Reactors();
    expect(reactors.length).toBe(0);
    reactors.set(["0", "1", "2"]);
    expect(reactors.length).toBe(3);
    reactors.set(["0"]);
    expect(reactors.length).toBe(1);
    // delete all
    reactors.set([]);
    expect(reactors.length).toBe(0);
  });

  it("reactors discard", () => {
    const reactors = new Reactors(["AA", "BBB", "CCCC"]);
    reactors.discard("AA");
    expect(reactors.length).toBe(2);

    // ignore non existing handles
    reactors.discard("abcd");
    expect(reactors.length).toBe(2);
  });

  it("export dxf", () => {
    const reactors = new Reactors(["AA", "BBB", "CCCC"]);
    const tagwriter = new TagWriter();
    reactors.exportDxf(tagwriter);
    const tags = tagwriter.tags;
    expect(tags.length).toBe(5);
    // sorted handles!
    expect(tags[0]).toEqual([APP_DATA_MARKER, ACAD_REACTORS]);
    expect(tags[1]).toEqual([REACTOR_HANDLE_CODE, "AA"]);
    expect(tags[2]).toEqual([REACTOR_HANDLE_CODE, "BBB"]);
    expect(tags[3]).toEqual([REACTOR_HANDLE_CODE, "CCCC"]);
    expect(tags[4]).toEqual([APP_DATA_MARKER, "}"]);
  });

  it("from tags", () => {
    const reactors = Reactors.fromTags(Tags.fromText(HANDLES));
    const handles = reactors.get();
    expect(handles.length).toBe(3);
    expect(handles[0]).toBe("C000");
    expect(handles[1]).toBe("D000");
    expect(handles[2]).toBe("E000");
  });
});
