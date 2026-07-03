//  Copyright (c) 2021-2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_527_gfxattribs.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as colors from "../../src/colors.js";
import { LINEWEIGHT_BYLAYER, DXFValueError } from "../../src/lldxf/const.js";
import * as factory from "../../src/entities/factory.js";
import {
  GfxAttribs,
  TRANSPARENCY_BYBLOCK,
  DEFAULT_LAYER,
  DEFAULT_ACI_COLOR,
  DEFAULT_LINETYPE,
  DEFAULT_LINEWEIGHT,
  DEFAULT_LTSCALE,
} from "../../src/gfxattribs.js";

describe("TestDefaultGfxAttribs", () => {
  it("default init", () => {
    const attribs = new GfxAttribs();
    expect(attribs.layer).toBe("0");
    expect(attribs.color).toBe(colors.BYLAYER);
    expect(attribs.rgb).toBeNull();
    expect(attribs.linetype).toBe("ByLayer");
    expect(attribs.lineweight).toBe(LINEWEIGHT_BYLAYER);
    expect(attribs.transparency).toBeNull();
    expect(attribs.ltscale).toBe(1.0);
  });

  it("str", () => {
    expect(new GfxAttribs().toString()).toBe("");
  });

  it("repr", () => {
    expect(new GfxAttribs().repr()).toBe("GfxAttribs()");
  });

  it("as dict", () => {
    expect(Object.fromEntries(new GfxAttribs())).toEqual({});
  });

  it("as dict default values", () => {
    expect(new GfxAttribs().asdict(true)).toEqual({
      layer: DEFAULT_LAYER,
      color: DEFAULT_ACI_COLOR,
      linetype: DEFAULT_LINETYPE,
      lineweight: DEFAULT_LINEWEIGHT,
      ltscale: DEFAULT_LTSCALE,
    });
  });
});

describe("TestGfxAttribsFromDict", () => {
  it("set aci color", () => {
    const attribs = GfxAttribs.fromDict({ color: 10 });
    expect(attribs.layer).toBe("0");
    expect(attribs.color).toBe(10);
    expect(attribs.rgb).toBeNull();
    expect(attribs.linetype).toBe("ByLayer");
    expect(attribs.lineweight).toBe(LINEWEIGHT_BYLAYER);
    expect(attribs.transparency).toBeNull();
    expect(attribs.ltscale).toBe(1.0);
  });

  it("set transparency as float", () => {
    const attribs = GfxAttribs.fromDict({ transparency: 0.5 });
    expect(attribs.transparency).toBe(0.5);
  });

  it("set transparency by block", () => {
    const attribs = GfxAttribs.fromDict({
      transparency: colors.TRANSPARENCY_BYBLOCK,
    });
    expect(attribs.transparency).toBe(-1.0);
  });

  it("set transparency as raw dxf value", () => {
    const attribs = GfxAttribs.fromDict({ transparency: colors.TRANSPARENCY_40 });
    expect(attribs.transparency).toBeCloseTo(0.4, 6);
  });

  it("validation errors", () => {
    expect(() => GfxAttribs.fromDict({ color: 300 })).toThrow(DXFValueError);
    expect(() => GfxAttribs.fromDict({ rgb: [0] })).toThrow(DXFValueError);
  });
});

describe("TestGfxAttribLayer", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ layer: "Test" }).layer).toBe("Test");
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ layer: "Test*" })).toThrow(DXFValueError);
  });

  it("set value", () => {
    const attribs = new GfxAttribs();
    attribs.layer = "Test";
    expect(attribs.layer).toBe("Test");
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.layer = "Test*";
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ layer: "Test" }).toString()).toBe("layer='Test'");
  });

  it("repr", () => {
    expect(new GfxAttribs({ layer: "Test" }).repr()).toBe("GfxAttribs(layer='Test')");
  });
});

describe("TestGfxAttribColor", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ color: colors.RED }).color).toBe(colors.RED);
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ color: 300 })).toThrow(DXFValueError);
  });

  it("set value", () => {
    const attribs = new GfxAttribs();
    attribs.color = colors.RED;
    expect(attribs.color).toBe(colors.RED);
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.color = 300;
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ color: 1 }).toString()).toBe("color=1");
  });

  it("repr", () => {
    expect(new GfxAttribs({ color: 1 }).repr()).toBe("GfxAttribs(color=1)");
  });
});

describe("TestGfxAttribTrueColor", () => {
  it("init by value", () => {
    expect([...new GfxAttribs({ rgb: [10, 20, 30] }).rgb!]).toEqual([10, 20, 30]);
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ rgb: [-1, 0, 0] })).toThrow(DXFValueError);
  });

  it("set value", () => {
    const attribs = new GfxAttribs();
    attribs.rgb = [10, 20, 30];
    expect([...attribs.rgb!]).toEqual([10, 20, 30]);
  });

  it("reset value", () => {
    const attribs = new GfxAttribs({ rgb: [10, 20, 30] });
    attribs.rgb = null;
    expect(attribs.rgb).toBeNull();
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.rgb = [-1, 0, 0];
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ rgb: [10, 20, 30] }).toString()).toBe("rgb=(10, 20, 30)");
  });

  it("repr", () => {
    expect(new GfxAttribs({ rgb: [10, 20, 30] }).repr()).toBe(
      "GfxAttribs(rgb=(10, 20, 30))",
    );
  });
});

describe("TestGfxAttribLinetype", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ linetype: "Test" }).linetype).toBe("Test");
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ linetype: "*Test" })).toThrow(DXFValueError);
  });

  it("set value", () => {
    const attribs = new GfxAttribs();
    attribs.linetype = "Test";
    expect(attribs.linetype).toBe("Test");
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.linetype = "*Test";
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ linetype: "Test" }).toString()).toBe("linetype='Test'");
  });

  it("repr", () => {
    expect(new GfxAttribs({ linetype: "Test" }).repr()).toBe(
      "GfxAttribs(linetype='Test')",
    );
  });
});

describe("TestGfxAttribLineweight", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ lineweight: 18 }).lineweight).toBe(18);
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ lineweight: 300 })).toThrow(DXFValueError);
  });

  it("set value", () => {
    const attribs = new GfxAttribs();
    attribs.lineweight = 25;
    expect(attribs.lineweight).toBe(25);
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.lineweight = 300;
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ lineweight: 18 }).toString()).toBe("lineweight=18");
  });

  it("repr", () => {
    expect(new GfxAttribs({ lineweight: 18 }).repr()).toBe("GfxAttribs(lineweight=18)");
  });
});

describe("TestGfxAttribTransparency", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ transparency: 0.5 }).transparency).toBe(0.5);
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ transparency: 2.0 })).toThrow(DXFValueError);
  });

  it.each([0.0, 0.5, 1.0])("set value %s", (value) => {
    const attribs = new GfxAttribs();
    attribs.transparency = value;
    expect(attribs.transparency).toBe(value);
  });

  it("set by block value", () => {
    const attribs = new GfxAttribs();
    attribs.transparency = TRANSPARENCY_BYBLOCK;
    expect(attribs.transparency).toBe(TRANSPARENCY_BYBLOCK);
  });

  it("reset value", () => {
    const attribs = new GfxAttribs({ transparency: 0.5 });
    attribs.transparency = null;
    expect(attribs.transparency).toBeNull();
  });

  it("set invalid value raises exception", () => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.transparency = 2.0;
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ transparency: 0.5001 }).toString()).toBe(
      "transparency=0.5",
    );
  });

  it("by block str", () => {
    expect(new GfxAttribs({ transparency: -1 }).toString()).toBe("transparency=-1.0");
  });

  it("repr", () => {
    expect(new GfxAttribs({ transparency: 0.5001 }).repr()).toBe(
      "GfxAttribs(transparency=0.5)",
    );
  });
});

describe("TestGfxAttribLinetypeScale", () => {
  it("init by value", () => {
    expect(new GfxAttribs({ ltscale: 0.5 }).ltscale).toBe(0.5);
  });

  it("init by invalid value raises exception", () => {
    expect(() => new GfxAttribs({ ltscale: -1.0 })).toThrow(DXFValueError);
  });

  it.each([0.5, 1.0, 2.0, 1])("set value %s", (value) => {
    const attribs = new GfxAttribs();
    attribs.ltscale = value;
    expect(attribs.ltscale).toBe(value);
  });

  it.each([-1.0, 0.0, -1])("set invalid value %s raises exception", (value) => {
    const attribs = new GfxAttribs();
    expect(() => {
      attribs.ltscale = value;
    }).toThrow(DXFValueError);
  });

  it("str", () => {
    expect(new GfxAttribs({ ltscale: 0.5001 }).toString()).toBe("ltscale=0.5");
  });

  it("repr", () => {
    expect(new GfxAttribs({ ltscale: 0.5001 }).repr()).toBe("GfxAttribs(ltscale=0.5)");
  });
});

it("gfx attribs as dict", () => {
  const attribs = new GfxAttribs({
    layer: "Test",
    color: 1,
    rgb: [0xa, 0xb, 0xc],
    linetype: "SOLID",
    lineweight: 50,
    transparency: 0.5,
    ltscale: 2,
  });
  const expected = {
    layer: "Test",
    color: 1,
    true_color: 0x0a0b0c,
    linetype: "SOLID",
    lineweight: 50,
    transparency: 0x200007f,
    ltscale: 2.0,
  };
  expect(attribs.asdict()).toEqual(expected);
  expect(Object.fromEntries(attribs)).toEqual(expected);
});

it("transparency by block as dict", () => {
  const attribs = new GfxAttribs({ transparency: TRANSPARENCY_BYBLOCK });
  const expected: [string, unknown][] = [
    ["transparency", colors.TRANSPARENCY_BYBLOCK],
  ];
  expect(attribs.items()).toEqual(expected);
  expect(attribs.asdict()).toEqual(Object.fromEntries(expected));
  expect(Object.fromEntries(attribs)).toEqual(Object.fromEntries(expected));
});

it("gfx attribs string", () => {
  const attribs = new GfxAttribs({ layer: "Test", color: 1, ltscale: 2 });
  expect(attribs.toString()).toBe("layer='Test', color=1, ltscale=2.0");
});

it("gfx attribs repr", () => {
  const attribs = new GfxAttribs({ layer: "Test", color: 1, ltscale: 2 });
  expect(attribs.repr()).toBe("GfxAttribs(layer='Test', color=1, ltscale=2.0)");
});

it("load header defaults", () => {
  const doc = newDoc();
  const attribs = GfxAttribs.loadFromHeader(doc);
  expect(attribs.layer).toBe("0");
  expect(attribs.color).toBe(colors.BYLAYER);
  expect(attribs.linetype).toBe("ByLayer");
  expect(attribs.lineweight).toBe(LINEWEIGHT_BYLAYER);
  expect(attribs.ltscale).toBe(1.0);
});

it("write back header defaults", () => {
  const doc = newDoc();
  doc.layers.new("Test");
  doc.linetypes.new("SOLID");
  const attribs = new GfxAttribs({
    layer: "Test",
    color: 1,
    linetype: "SOLID",
    lineweight: 50,
    ltscale: 2,
  });
  attribs.writeToHeader(doc);
  expect(doc.header.getItem("$CLAYER")).toBe("Test");
  expect(doc.header.getItem("$CECOLOR")).toBe(1);
  expect(doc.header.getItem("$CELTYPE")).toBe("SOLID");
  expect(doc.header.getItem("$CELWEIGHT")).toBe(50);
  expect(doc.header.getItem("$CELTSCALE")).toBe(2.0);
});

it("from entity", () => {
  const line = factory.new("LINE", {
    ...Object.fromEntries(
      new GfxAttribs({
        layer: "Test",
        color: 3,
        rgb: [10, 20, 30],
        transparency: 0.3019607843137255,
        linetype: "SOLID",
        lineweight: 50,
        ltscale: 3.0,
      }),
    ),
  });
  const attribs = GfxAttribs.fromEntity(line);
  expect(attribs.layer).toBe("Test");
  expect(attribs.color).toBe(3);
  expect([...attribs.rgb!]).toEqual([10, 20, 30]);
  expect(attribs.transparency).toBe(0.3019607843137255);
  expect(attribs.linetype).toBe("SOLID");
  expect(attribs.ltscale).toBe(3.0);
});

it("update dxf attributes from gfx attribs", () => {
  const attribs = new GfxAttribs({
    layer: "Test",
    color: 3,
    rgb: [10, 20, 30],
    transparency: 0.3019607843137255,
    linetype: "SOLID",
    lineweight: 50,
    ltscale: 3.0,
  });
  let line = factory.new("LINE");
  line.updateDxfAttribs(Object.fromEntries(attribs));
  expect(attribs.layer).toBe(line.dxf.get("layer"));
  expect(attribs.color).toBe(line.dxf.get("color"));
  expect([...attribs.rgb!]).toEqual([...colors.int2rgb(line.dxf.get("true_color") as number)]);
  expect(attribs.transparency).toBe(
    colors.transparency2float(line.dxf.get("transparency") as number),
  );
  expect(attribs.linetype).toBe(line.dxf.get("linetype"));
  expect(attribs.ltscale).toBe(line.dxf.get("ltscale"));

  line = factory.new("LINE");
  line.dxf.update(Object.fromEntries(attribs));
  expect(attribs.layer).toBe(line.dxf.get("layer"));
  expect(attribs.color).toBe(line.dxf.get("color"));
  expect([...attribs.rgb!]).toEqual([...colors.int2rgb(line.dxf.get("true_color") as number)]);
  expect(attribs.transparency).toBe(
    colors.transparency2float(line.dxf.get("transparency") as number),
  );
  expect(attribs.linetype).toBe(line.dxf.get("linetype"));
  expect(attribs.ltscale).toBe(line.dxf.get("ltscale"));
});

it("update transparency by block from gfx attribs", () => {
  const attribs = new GfxAttribs({ transparency: TRANSPARENCY_BYBLOCK });
  const line = factory.new("LINE");
  line.dxf.update(Object.fromEntries(attribs));
  expect(line.dxf.get("transparency")).toBe(colors.TRANSPARENCY_BYBLOCK);
});
