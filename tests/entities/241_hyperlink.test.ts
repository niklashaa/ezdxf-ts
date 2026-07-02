// Port of upstream/tests/test_02_dxf_graphics/test_241_hyperlink.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFGraphic } from "../../src/entities/dxfgfx.js";

describe("hyperlink", () => {
  it("set hyperlink", () => {
    const entity = new DXFGraphic();
    expect(entity.hasHyperlink()).toBe(false);
    entity.setHyperlink("link");
    expect(entity.hasHyperlink()).toBe(true);
    const [hyperlink, description, location] = entity.getHyperlink();
    expect(hyperlink).toBe("link");
    expect(description).toBe("");
    expect(location).toBe("");
  });

  it("set description", () => {
    const entity = new DXFGraphic();
    entity.setHyperlink("link", "description");
    const [hyperlink, description, location] = entity.getHyperlink();
    expect(hyperlink).toBe("link");
    expect(description).toBe("description");
    expect(location).toBe("");
  });

  it("set location", () => {
    const entity = new DXFGraphic();
    entity.setHyperlink("link", "description", "location");
    const [hyperlink, description, location] = entity.getHyperlink();
    expect(hyperlink).toBe("link");
    expect(description).toBe("description");
    expect(location).toBe("location");
  });
});
