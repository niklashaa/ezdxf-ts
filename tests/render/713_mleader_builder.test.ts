// Port of upstream/tests/test_07_render/test_713_mleader_builder.py
// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Vec2 } from "../../src/math/index.js";
import {
  MultiLeaderMTextBuilder,
  MultiLeaderBlockBuilder,
} from "../../src/render/mleaderRenderer.js";
import { MultiLeader } from "../../src/entities/mleader.js";

let doc: ReturnType<typeof newDoc>;

beforeAll(() => {
  doc = newDoc();
});

function makeMultiLeader(): MultiLeader {
  const style = (
    doc.mleader_styles as never as { get(name: string): { dxf: { handle: string } } }
  ).get("Standard");
  const ml = MultiLeader.new({ doc: doc as never }) as MultiLeader;
  ml.dxf.style_handle = style.dxf.handle;
  return ml;
}

describe("TestMultiLeaderMTextBuilder", () => {
  it("test set content", () => {
    const ml = makeMultiLeader();
    const builder = new MultiLeaderMTextBuilder(ml);
    builder.setContent("line1");
    builder.build(new Vec2(0, 0));
    expect(ml.context.mtext).not.toBeNull();
    expect(ml.context.mtext!.default_content).toBe("line1");
  });
});

describe("TestMultiLeaderBlockBuilder", () => {
  it("test set content", () => {
    const ml = makeMultiLeader();
    const builder = new MultiLeaderBlockBuilder(ml);
    expect(builder).not.toBeNull();
  });
});
