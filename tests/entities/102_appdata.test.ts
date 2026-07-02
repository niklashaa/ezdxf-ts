// Port of upstream/tests/test_01_dxf_entities/test_102_appdata.py
// Created 2019-02-13
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { AppData } from "../../src/entities/appdata.js";
import { cloneTags } from "../../src/entities/copy.js";
import { DXFTag } from "../../src/lldxf/types.js";
import type { Tags } from "../../src/lldxf/tags.js";

/** Mockup TagWriter — collects each Tags container passed to `writeTags`. */
class TagWriter {
  tags: Iterable<DXFTag>[] = [];
  writeTags(tags: Iterable<DXFTag>): void {
    this.tags.push(tags);
  }
}

const APPDATA = `0
DXFENTITY
5
FFFF
102
{MOZMAN
40
1.0
70
9
102
}
`;

/** PORT: `@pytest.fixture def tags()`. */
function makeTags(): ExtendedTags {
  return ExtendedTags.fromText(APPDATA);
}

/** PORT: `copy.deepcopy(AppData)` — new container, cloned tag lists. */
function deepcopyAppData(src: AppData): AppData {
  const clone = new AppData();
  for (const [appid, tags] of src.data) {
    clone.data.set(appid, cloneTags(tags));
  }
  return clone;
}

describe("AppData", () => {
  let tags: ExtendedTags;
  beforeEach(() => {
    tags = makeTags();
  });

  it("app data get", () => {
    const appdata = new AppData();
    appdata.set(tags.appdata[0]!);
    const mozman = appdata.get("MOZMAN");
    expect(mozman[0]!.isEqual([102, "{MOZMAN"])).toBe(true);
    expect(mozman[mozman.length - 1]!.isEqual([102, "}"])).toBe(true);
  });

  it("app data add", () => {
    const appdata = new AppData();
    appdata.add("XXX", [
      [40, 3],
      [70, 19],
      [1, "Text"],
    ]);
    expect(appdata.has("XXX")).toBe(true);
    const data = appdata.get("XXX");
    expect(data.length).toBe(5);
    // is DXFTag()
    expect(data[0]!.code).toBe(102);
    expect(data[0]!.value).toBe("{XXX");
    expect(data[data.length - 1]!.code).toBe(102);
    expect(data[data.length - 1]!.value).toBe("}");
  });

  it("app data add data", () => {
    const appdata = new AppData();
    appdata.add("XXX", [
      [40, 3],
      [70, 19],
      [1, "Text"],
    ]);
    expect(appdata.has("XXX")).toBe(true);
    const data = appdata.get("XXX");
    expect(data.length).toBe(5);
    // is DXFTag()
    expect(data[0]!.code).toBe(102);
    expect(data[0]!.value).toBe("{XXX");
    expect(data[data.length - 1]!.code).toBe(102);
    expect(data[data.length - 1]!.value).toBe("}");
  });

  it("app data delete", () => {
    const appdata = new AppData();
    appdata.set(tags.appdata[0]!);
    expect(appdata.has("MOZMAN")).toBe(true);
    appdata.discard("MOZMAN");
    expect(appdata.has("MOZMAN")).toBe(false);
    // nothing happens if appid does not exist
    appdata.discard("MOZMAN");
  });

  it("app data dxf export", () => {
    const appdata = new AppData();
    appdata.set(tags.appdata[0]!);
    appdata.add("XXX", [
      [40, 3],
      [70, 19],
      [1, "Text"],
    ]);
    expect(appdata.length).toBe(2);
    const tagwriter = new TagWriter();
    appdata.exportDxf(tagwriter);

    expect(tagwriter.tags.length).toBe(2);
    const [tags1, tags2] = tagwriter.tags as [Tags, Tags];
    expect(tags1[0]!.isEqual([102, "{MOZMAN"])).toBe(true);
    expect(tags1[tags1.length - 1]!.isEqual([102, "}"])).toBe(true);
    expect(tags2[0]!.isEqual([102, "{XXX"])).toBe(true);
    expect(tags2[tags2.length - 1]!.isEqual([102, "}"])).toBe(true);
  });

  it("clone", () => {
    const appdata = new AppData();
    appdata.set(tags.appdata[0]!);
    const newAppdata = deepcopyAppData(appdata);
    newAppdata.add("MOZMAN", [[1, "Text"]]);
    const d1 = appdata.get("MOZMAN");
    const d2 = newAppdata.get("MOZMAN");
    expect(d1.length).toBe(4);
    expect(d2.length).toBe(3);
    expect(d1[1]!.isEqual([40, 1.0])).toBe(true);
    expect(d2[1]!.isEqual([1, "Text"])).toBe(true);
  });
});
