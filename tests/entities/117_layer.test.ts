// Port of upstream/tests/test_01_dxf_entities/test_117_layer_table_entry.py
// Copyright (C) 2011-2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { Layer } from "../../src/entities/layer.js";
import { DXFValueError } from "../../src/lldxf/const.js";

function newLayer(): Layer {
  return Layer.new({ handle: "FFFF" }) as Layer;
}

// PORT: Python `round(x, 2)`; none of the tested values land on a .xx5
// tie-break, so Math.round of the scaled value matches CPython here.
function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

describe("Layer table entry", () => {
  let layer: Layer;
  beforeEach(() => {
    layer = newLayer();
  });

  it("test get handle", () => {
    expect(layer.dxf.handle).toBe("FFFF");
  });

  it("test get name", () => {
    expect(layer.dxf.name).toBe("0");
  });

  it("test get flags", () => {
    expect(layer.dxf.flags).toBe(0);
  });

  it("test get color", () => {
    expect(layer.dxf.color).toBe(7);
  });

  it("test get linetype", () => {
    expect((layer.dxf.linetype as string).toUpperCase()).toBe("CONTINUOUS");
  });

  it("test set name", () => {
    layer.dxf.name = "MOZMAN";
    expect(layer.dxf.name).toBe("MOZMAN");
  });

  it("test set color", () => {
    layer.dxf.color = "1";
    expect(layer.dxf.color).toBe(1);
  });

  it("test set color 2", () => {
    layer.setColor(-1);
    expect(layer.getColor()).toBe(1);
  });

  it("test set color for off layer", () => {
    layer.setColor(7);
    layer.off();
    expect(layer.getColor()).toBe(7);
    expect(layer.dxf.color).toBe(-7);
  });

  it("test color as property", () => {
    layer.color = 7;
    layer.off();
    expect(layer.color).toBe(7);
    expect(layer.dxf.color).toBe(-7);
  });

  it("test is locked", () => {
    layer.lock();
    expect(layer.isLocked()).toBe(true);
  });

  it("test is not locked", () => {
    expect(layer.isLocked()).toBe(false);
  });

  it("test is on", () => {
    expect(layer.isOn()).toBe(true);
  });

  it("test is off", () => {
    layer.dxf.color = -100;
    expect(layer.isOff()).toBe(true);
  });

  it("test is frozen", () => {
    expect(layer.isFrozen()).toBe(false);
  });

  it("test freeze", () => {
    layer.freeze();
    expect(layer.isFrozen()).toBe(true);
    expect(layer.dxf.flags).toBe(1);
  });

  it("test thaw", () => {
    layer.dxf.flags = 1;
    expect(layer.isFrozen()).toBe(true);
    layer.thaw();
    expect(layer.isFrozen()).toBe(false);
    expect(layer.dxf.flags).toBe(0);
  });

  it("test invalid layer name", () => {
    expect(() => Layer.new({ handle: "FFFF", dxfattribs: { name: "Layer/" } })).toThrow(
      DXFValueError,
    );
  });

  it("test set true color as rgb", () => {
    layer.rgb = [10, 10, 10];
    expect(layer.dxf.true_color).toBe(657930);
  });

  it("test get true color as rgb", () => {
    layer.dxf.true_color = 657930;
    expect([...layer.rgb!]).toEqual([10, 10, 10]);
  });

  it("test get default description", () => {
    expect(layer.description).toBe("");
  });

  it("test get default description at existing xdata", () => {
    layer.setXdata("mozman", [[1000, "test"]]);
    expect(layer.description).toBe("");
  });

  it("test description for unusual xdata structure", () => {
    // Just one group code 1000 tag - not reproducible with BricsCAD
    layer.setXdata("AcAecLayerStandard", [[1000, "test"]]);
    expect(layer.description).toBe("");

    // or empty XDATA section - not reproducible with BricsCAD
    layer.setXdata("AcAecLayerStandard", []);
    expect(layer.description).toBe("");
  });

  it("test set description", () => {
    layer.description = "my Layer";
    expect(layer.description).toBe("my Layer");

    // test DXF internals
    expect(layer.xdata!.has("AcAecLayerStandard")).toBe(true);
  });

  it("test replace description", () => {
    layer.description = "my Layer";
    expect(layer.description).toBe("my Layer");
    layer.description = "new Description";
    expect(layer.description).toBe("new Description");
  });

  it("test get default transparency", () => {
    expect(layer.transparency).toBe(0);
  });

  it("test fully transparent layer", () => {
    layer.setXdata("AcCmTransparency", [[1071, 0x02000000]]);
    expect(layer.transparency).toBe(1.0);
  });

  it("test half transparent layer", () => {
    layer.setXdata("AcCmTransparency", [[1071, 0x0200007f]]);
    expect(round2(layer.transparency)).toBe(0.5);
  });

  it("test opaque layer", () => {
    layer.setXdata("AcCmTransparency", [[1071, 0x020000ff]]);
    expect(layer.transparency).toBe(0.0);
  });

  it("test invalid transparency returns opaque", () => {
    // The flag 0x02000000 has to be set for a valid transparency
    layer.setXdata("AcCmTransparency", [[1071, 0]]);
    expect(layer.transparency).toBe(0.0);
  });

  it("test transparency byblock returns opaque", () => {
    // Transparency BYBLOCK (0x01000000) make no sense for a layer!?
    layer.setXdata("AcCmTransparency", [[1071, 0x01000000]]);
    expect(layer.transparency).toBe(0.0);
  });

  it("test set transparency", () => {
    layer.transparency = 0.11;
    expect(round2(layer.transparency)).toBe(0.11);

    // test DXF internals
    expect(layer.xdata!.has("AcCmTransparency")).toBe(true);
  });

  it("test replace transparency", () => {
    layer.transparency = 0.11;
    expect(round2(layer.transparency)).toBe(0.11);
    layer.transparency = 0.77;
    expect(round2(layer.transparency)).toBe(0.77);
  });
});

const MALFORMED_LAYER = `0
LAYER
2
LY_EZDXF
5
FEFE
100
AcDbLayerTableRecord
70
0
62
7
6
CONTINUOUS
100
AcDbSymbolTableRecord
`;

it("test malformed layer", () => {
  const layer = Layer.fromText(MALFORMED_LAYER) as Layer;
  expect(layer.dxf.name).toBe("LY_EZDXF");
  expect(layer.dxf.handle).toBe("FEFE");
  expect(layer.dxf.color).toBe(7);
  expect(layer.dxf.linetype).toBe("CONTINUOUS");
});
