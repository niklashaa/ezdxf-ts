// Port of upstream/tests/test_01_dxf_entities/test_112a_dxfgfx.py
// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { DXFGraphic, isGraphicEntity } from "../../src/entities/dxfgfx.js";
import { Matrix44 } from "../../src/math/index.js";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFTag } from "../../src/lldxf/types.js";
import { recoverGraphicAttributes } from "../../src/entities/dxfns.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { RGB } from "../../src/colors.js";

function makeEntity(): DXFGraphic {
  return DXFGraphic.fromText(LINE) as DXFGraphic;
}

describe("DXFGraphic", () => {
  let entity: DXFGraphic;
  beforeEach(() => {
    entity = makeEntity();
  });

  it("is graphic entity", () => {
    expect(isGraphicEntity(entity)).toBe(true);
  });

  it("init from tags", () => {
    expect(entity.dxf.layer).toBe("Layer");
  });

  it("true color", () => {
    entity.dxf.true_color = 0x0f0f0f;
    expect(entity.dxf.true_color).toBe(0x0f0f0f);
    // shortcut for modern graphic entities
    expect([...entity.rgb!]).toEqual([0x0f, 0x0f, 0x0f]);
    entity.rgb = [255, 255, 255]; // shortcut for modern graphic entities
    expect(entity.dxf.true_color).toBe(0xffffff);
  });

  it("color name", () => {
    entity.dxf.color_name = "Rot";
    expect(entity.dxf.color_name).toBe("Rot");
  });

  it("transparency", () => {
    // 0xFF = opaque; 0x00 = 100% transparent
    entity.dxf.transparency = 0x020000ff;
    expect(entity.dxf.transparency).toBe(0x020000ff);
    // recommend usage: helper property transparency
    expect(entity.transparency).toBe(0.0); // 0. = opaque; 1. = 100% transparent
    entity.transparency = 1.0;
    expect(entity.dxf.transparency).toBe(0x02000000);
  });

  it("default attributes", () => {
    const e = DXFGraphic.new() as DXFGraphic;
    expect(e.dxf.layer).toBe("0");
    expect(e.dxf.hasattr("layer")).toBe(true); // real attribute required
    expect(e.dxf.color).toBe(256);
    expect(e.dxf.hasattr("color")).toBe(false); // just the default value
    expect(e.dxf.linetype).toBe("BYLAYER");
    expect(e.dxf.hasattr("linetype")).toBe(false); // just the default value
  });

  it("aci color index fixer", () => {
    entity.dxf.color = -1;
    expect(entity.dxf.color).toBe(256); // fixed as BYLAYER
    entity.dxf.color = 258;
    expect(entity.dxf.color).toBe(256); // fixed as BYLAYER
  });

  it("lineweight fixer", () => {
    entity.dxf.lineweight = -5;
    expect(entity.dxf.lineweight).toBe(-1); // fixed as BYLAYER
    entity.dxf.lineweight = 17;
    expect(entity.dxf.lineweight).toBe(18); // fixed as nearest valid lineweight
    entity.dxf.lineweight = 255;
    expect(entity.dxf.lineweight).toBe(211); // fixed as nearest valid lineweight
  });

  it("is linetype validator active", () => {
    expect(() => {
      entity.dxf.linetype = "*Invalid";
    }).toThrow(DXFValueError);
  });

  it("is layer name validator active", () => {
    expect(() => {
      entity.dxf.layer = "Invalid*";
    }).toThrow(DXFValueError);
  });

  it("clone graphical entity", () => {
    entity.dxf.handle = "EFEF";
    entity.dxf.owner = "ABBA";
    entity.dxf.layer = "Layer1";
    entity.dxf.color = 13;
    entity.setReactors(["A", "F"]);
    entity.setXdata("MOZMAN", [[1000, "extended data"]]);

    const clone = entity.copy();
    expect(clone.dxf).not.toBe(entity.dxf); // should be different objects
    expect(clone.dxf.handle).toBeNull(); // should not have a handle
    expect(clone.dxf.owner).toBeNull();
    expect(clone.dxf.layer).toBe("Layer1");
    expect(clone.dxf.color).toBe(13);
    expect(clone.reactors).not.toBe(entity.reactors); // should be different objects
    expect(clone.getReactors().length).toBe(0);
    expect(clone.xdata).not.toBe(entity.xdata); // should be different objects
    expect([...clone.getXdata("MOZMAN")].map((t) => [t.code, t.value])).toEqual([
      [1000, "extended data"],
    ]);

    clone.dxf.handle = "CDCD";
    clone.dxf.owner = "FEFE";
    clone.dxf.layer = "Layer2";
    clone.dxf.color = 77;
    clone.setReactors([]);
    clone.setXdata("MOZMAN", [[1000, "extended data1"]]);

    // don't change source entity
    expect(entity.dxf.handle).toBe("EFEF");
    expect(entity.dxf.owner).toBe("ABBA");
    expect(entity.dxf.layer).toBe("Layer1");
    expect(entity.dxf.color).toBe(13);
    expect(entity.getReactors()).toEqual(["A", "F"]);
    expect([...entity.getXdata("MOZMAN")].map((t) => [t.code, t.value])).toEqual([
      [1000, "extended data"],
    ]);
  });

  it("basic transformation interfaces", () => {
    // test basic implementation = forward operation to transform interface
    class BasicGraphic extends DXFGraphic {
      override transform(_m: Matrix44): this {
        return this;
      }
    }

    const mockup = BasicGraphic.new() as BasicGraphic;
    expect(mockup.translate(1, 2, 3)).toBe(mockup);
    expect(mockup.scale(1, 2, 3)).toBe(mockup);
    expect(mockup.scaleUniform(1)).toBe(mockup);
    expect(mockup.rotateAxis([1, 2, 3], 1)).toBe(mockup);
    expect(mockup.rotateX(1)).toBe(mockup);
    expect(mockup.rotateY(1)).toBe(mockup);
    expect(mockup.rotateZ(1)).toBe(mockup);
  });

  // DEFERRED sweep (phase 4 W6): activated once Drawing / layouts landed.
  it("unlink from layout", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const point = msp.addPoint([0, 0]);
    expect(point.dxf.owner).not.toBeNull();
    point.unlinkFromLayout();
    expect(point.dxf.owner).toBeNull();
    // Do not delete unlinked entity from entitydb.
    expect(doc.entitydb.has(point.dxf.handle as string)).toBe(true);

    // unlinking an already unlinked entity should pass silently
    point.unlinkFromLayout();
  });

  it("unlink from layout without doc", () => {
    entity.unlinkFromLayout();
    expect(entity.dxf.owner).toBeNull();
  });

  it("unlink destroyed entity from layout", () => {
    entity.destroy();
    expect(() => {
      entity.unlinkFromLayout();
    }).toThrow(TypeError);
  });

  it("recover acdb entity tags", () => {
    const e = new DXFGraphic();
    const tags = new Tags([
      new DXFTag(62, 1),
      new DXFTag(8, "Layer"),
      new DXFTag(6, "Linetype"),
    ]);

    recoverGraphicAttributes(tags, e.dxf);
    expect(e.dxf.color).toBe(1);
    expect(e.dxf.layer).toBe("Layer");
    expect(e.dxf.linetype).toBe("Linetype");
  });

  it("recover acdb entity tags does not replace existing attribs", () => {
    const e = new DXFGraphic();
    e.dxf.color = 7;
    e.dxf.layer = "HasLayer";
    e.dxf.linetype = "HasLinetype";
    const tags = new Tags([
      new DXFTag(62, 1),
      new DXFTag(8, "Layer"),
      new DXFTag(6, "Linetype"),
    ]);

    recoverGraphicAttributes(tags, e.dxf);
    expect(e.dxf.color).toBe(7);
    expect(e.dxf.layer).toBe("HasLayer");
    expect(e.dxf.linetype).toBe("HasLinetype");
  });

  it("recover acdb entity tags ignores unknown tags", () => {
    const e = new DXFGraphic();
    const tags = new Tags([
      new DXFTag(62, 1),
      new DXFTag(8, "Layer"),
      new DXFTag(99, "Unknown"),
    ]);

    const unprocessedTags = recoverGraphicAttributes(tags, e.dxf);
    expect(unprocessedTags.length).toBe(1);
    expect(unprocessedTags[0]!.isEqual([99, "Unknown"])).toBe(true);
  });
});

describe("Rgb attribute", () => {
  let entity: DXFGraphic;
  beforeEach(() => {
    entity = makeEntity();
  });

  it("set rgb from tuple", () => {
    entity.rgb = [1, 2, 3];
    expect(entity.dxf.true_color).toBe(66051);
  });

  it("set rgb from rgb", () => {
    entity.rgb = new RGB(1, 2, 3);
    expect([...entity.rgb!]).toEqual([1, 2, 3]);
  });

  it("setting none raises type error", () => {
    expect(() => {
      (entity as unknown as { rgb: unknown }).rgb = null;
    }).toThrow(TypeError);
  });

  it("get rgb", () => {
    entity.rgb = [1, 2, 3];
    expect([...entity.rgb!]).toEqual([1, 2, 3]);
  });

  it("get rgb unset true color", () => {
    expect(entity.rgb).toBeNull();
  });

  it("delete rgb", () => {
    entity.rgb = [1, 2, 3];
    // PORT: upstream `del entity.rgb` → deleteRgb() (TS accessors have no deleter).
    entity.deleteRgb();
    expect(entity.dxf.hasattr("true_color")).toBe(false);
  });

  it("deleting unset value does not raise exception", () => {
    entity.deleteRgb();
    expect(entity.dxf.hasattr("true_color")).toBe(false);
  });
});

const LINE = String.raw`0
LINE
5
0
330
0
100
AcDbEntity
8
Layer
6
Linetype
62
77
370
25
100
AcDbLine
10
0.0
20
0.0
30
0.0
11
1.0
21
1.0
31
1.0
`;
