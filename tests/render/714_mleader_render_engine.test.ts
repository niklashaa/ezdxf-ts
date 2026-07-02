// Port of upstream/tests/test_07_render/test_714_mleader_render_engine.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Vec2 } from "../../src/math/index.js";
import {
  MultiLeaderMTextBuilder,
  RenderEngine,
} from "../../src/render/mleaderRenderer.js";
import { MultiLeader } from "../../src/entities/mleader.js";
import { MText } from "../../src/entities/mtext.js";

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

describe("TestRenderEngine", () => {
  function mlMtext(): MultiLeader {
    const ml = makeMultiLeader();
    const builder = new MultiLeaderMTextBuilder(ml);
    builder.setContent("line");
    builder.build(new Vec2(0, 0));
    return ml;
  }

  it("test add mtext content", () => {
    const ml = mlMtext();
    const engine = new RenderEngine(ml, ml.doc as never);
    engine.addMtextContent();
    expect(engine.entities[0] instanceof MText).toBe(true);
  });
});
