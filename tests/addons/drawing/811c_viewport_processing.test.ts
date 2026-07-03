// Port of upstream/tests/test_08_addons/test_811c_viewport_processing.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import "../../../src/index.js"; // register entity classes
import { drawViewports } from "../../../src/addons/drawing/frontend.js";
import type { UniversalFrontend } from "../../../src/addons/drawing/frontend.js";
import { Viewport } from "../../../src/entities/index.js";

// The "id" attribute is not evaluated in the current VIEWPORT processing.
function newViewport(status = 0, id = 0): Viewport {
  return Viewport.new({ dxfattribs: { status, id } }) as Viewport;
}

class FakeFrontend {
  viewports: Viewport[] = [];
  drawViewport(vp: Viewport): void {
    this.viewports.push(vp);
  }
}

function run(frontend: FakeFrontend, viewports: Viewport[]): void {
  drawViewports(frontend as unknown as UniversalFrontend, viewports);
}

describe("_draw_viewports", () => {
  let frontend: FakeFrontend;
  beforeEach(() => {
    frontend = new FakeFrontend();
  });

  it("ignore active viewport", () => {
    const vp0 = newViewport(1, 1); // "active" viewport - ignored
    const vp1 = newViewport(2, 2); // paperspace viewport - drawn
    run(frontend, [vp0, vp1]);
    expect(frontend.viewports[0]).toBe(vp1);
  });

  it("ignore only the first active viewport", () => {
    const vp0 = newViewport(1, 1);
    const vp1 = newViewport(1, 1); // accidentally second "active" - drawn
    const vp2 = newViewport(2, 2);
    run(frontend, [vp0, vp1, vp2]);
    expect(frontend.viewports[0]).toBe(vp1);
    expect(frontend.viewports[1]).toBe(vp2);
  });

  it("ignore missing active viewport", () => {
    const vp0 = newViewport(2, 2);
    const vp1 = newViewport(3, 3);
    run(frontend, [vp0, vp1]);
    expect(frontend.viewports[0]).toBe(vp0);
    expect(frontend.viewports[1]).toBe(vp1);
  });

  it("ignore BricsCAD off viewports", () => {
    const vp0 = newViewport(1, 1);
    // BricsCAD sets id to -1 if the viewport is off and 'status' is absent.
    const vp1 = Viewport.new({ dxfattribs: { id: -1 } }) as Viewport;
    const vp2 = newViewport(3, 3);
    run(frontend, [vp0, vp1, vp2]);
    expect(frontend.viewports[0]).toBe(vp2);
  });

  it("ignore off screen viewports", () => {
    const vp0 = newViewport(1, 1);
    const vp1 = newViewport(-1, 2); // off-screen - ignored
    const vp2 = newViewport(2, 3);
    run(frontend, [vp0, vp1, vp2]);
    expect(frontend.viewports[0]).toBe(vp2);
  });

  it("draw viewports in order of status", () => {
    const vp0 = newViewport(1, 1);
    const vp1 = newViewport(3, 2);
    const vp2 = newViewport(2, 3);
    run(frontend, [vp0, vp1, vp2]);
    expect(frontend.viewports[0]).toBe(vp2);
    expect(frontend.viewports[1]).toBe(vp1);
  });
});
