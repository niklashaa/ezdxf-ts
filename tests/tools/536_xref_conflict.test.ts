// Port of upstream/tests/test_05_tools/test_536_xref_conflict.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as xref from "../../src/xref.js";
import * as colors from "../../src/colors.js";
import type { Drawing } from "../../src/document.js";

function documentHasNoErrors(doc: Drawing): boolean {
  const auditor = doc.audit();
  return !auditor.hasIssues;
}

describe("TestLoadLayers", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.layers.add("Layer0", { color: colors.RED });
    doc.layers.add("Layer1", { color: colors.GREEN });
    doc.layers.add("Layer2", { color: colors.BLUE });
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadLayers(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadLayers(["layer0", "layer1", "layer2"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.layers.add("Layer0", { color: colors.CYAN });
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    // Layers "0" and "DEFPOINTS" should not be loaded:
    expect(tdoc.layers.length).toBe(3 + 2);
    const layer0 = tdoc.layers.get("layer0");
    expect(layer0.dxf.color).toBe(colors.CYAN);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.layers.add("Layer0", { color: colors.CYAN });
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.layers.length).toBe(4 + 2);
    const layer0 = tdoc.layers.get("layer0");
    expect(layer0.dxf.color).toBe(colors.CYAN);

    const xrefLayer0 = tdoc.layers.get("xref$0$Layer0");
    expect(xrefLayer0.dxf.color).toBe(colors.RED);
    expect(xrefLayer0.dxf.name).toBe("xref$0$Layer0");
    expect(tdoc.layers.hasEntry("xref$0$Layer1")).toBe(true);
    expect(tdoc.layers.hasEntry("xref$0$Layer2")).toBe(true);
  });

  it("xref rename policy load 2 times", () => {
    const tdoc = newDoc();
    tdoc.layers.add("Layer0", { color: colors.CYAN });
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.layers.get("xref$1$Layer0").dxf.name).toBe("xref$1$Layer0");
    expect(tdoc.layers.hasEntry("xref$1$Layer1")).toBe(true);
    expect(tdoc.layers.hasEntry("xref$1$Layer2")).toBe(true);
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.layers.add("Layer0", { color: colors.CYAN });
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.layers.length).toBe(4 + 2);
    const layer0 = tdoc.layers.get("layer0");
    expect(layer0.dxf.color).toBe(colors.CYAN);

    const xrefLayer0 = tdoc.layers.get("$0$Layer0");
    expect(xrefLayer0.dxf.color).toBe(colors.RED);
    expect(xrefLayer0.dxf.name).toBe("$0$Layer0");
    expect(tdoc.layers.hasEntry("Layer1")).toBe(true);
    expect(tdoc.layers.hasEntry("Layer2")).toBe(true);
  });

  it("numbered rename policy load 2 times", () => {
    const tdoc = newDoc();
    tdoc.layers.add("Layer0", { color: colors.CYAN });
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    loadLayers(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.layers.hasEntry("Layer0")).toBe(true);
    expect(tdoc.layers.hasEntry("$0$Layer0")).toBe(true);
    expect(tdoc.layers.hasEntry("Layer1")).toBe(true);
    expect(tdoc.layers.hasEntry("Layer2")).toBe(true);
    expect(tdoc.layers.hasEntry("$1$Layer0")).toBe(true);
    expect(tdoc.layers.hasEntry("$0$Layer1")).toBe(true);
    expect(tdoc.layers.hasEntry("$0$Layer2")).toBe(true);
  });
});

describe("TestLoadLinetypes", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.linetypes.add("LType0", [0.0], { description: "xref0" });
    doc.linetypes.add("LType1", [0.0], { description: "xref1" });
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadLinetypes(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadLinetypes(["LType0", "LType1"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.linetypes.add("LType0", [0.0], { description: "preserve" });
    loadLinetypes(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.linetypes.length).toBe(2 + 3);
    const ltype0 = tdoc.linetypes.get("LType0");
    expect(ltype0.dxf.description).toBe("preserve");
    expect(tdoc.linetypes.hasEntry("LType1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.linetypes.add("LType0", [0.0], { description: "preserve" });
    loadLinetypes(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.linetypes.length).toBe(3 + 3);
    const ltype0 = tdoc.linetypes.get("LType0");
    expect(ltype0.dxf.description).toBe("preserve");
    expect(tdoc.linetypes.get("xref$0$LType0").dxf.name).toBe("xref$0$LType0");
    expect(tdoc.linetypes.hasEntry("xref$0$LType1")).toBe(true);
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.linetypes.add("LType0", [0.0], { description: "preserve" });
    loadLinetypes(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.linetypes.length).toBe(3 + 3);
    const ltype0 = tdoc.linetypes.get("LType0");
    expect(ltype0.dxf.description).toBe("preserve");
    expect(tdoc.linetypes.get("$0$LType0").dxf.name).toBe("$0$LType0");
    expect(tdoc.linetypes.hasEntry("LType1")).toBe(true);
  });
});

describe("TestLoadTextStyles", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.styles.add("Style0", { font: "style0.ttf" });
    doc.styles.add("Style1", { font: "style1.ttf" });
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadStyles(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadTextStyles(["Style0", "Style1", "Standard"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.styles.add("Style0", { font: "preserve.ttf" });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.KEEP);

    expect(tdoc.styles.length).toBe(1 + 2);
    const style0 = tdoc.styles.get("Style0");
    expect(style0.dxf.font).toBe("preserve.ttf");
    expect(tdoc.styles.hasEntry("Style1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.styles.add("Style0", { font: "preserve.ttf" });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.styles.length).toBe(2 + 3);
    const style0 = tdoc.styles.get("Style0");
    expect(style0.dxf.font).toBe("preserve.ttf");
    expect(tdoc.styles.get("xref$0$Style0").dxf.name).toBe("xref$0$Style0");
    expect(tdoc.styles.hasEntry("xref$0$Style1")).toBe(true);
    expect(tdoc.styles.get("xref$0$Standard").dxf.name).toBe("xref$0$Standard");
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.styles.add("Style0", { font: "preserve.ttf" });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.styles.length).toBe(3 + 2);
    const style0 = tdoc.styles.get("Style0");
    expect(style0.dxf.font).toBe("preserve.ttf");
    expect(tdoc.styles.get("$0$Style0").dxf.name).toBe("$0$Style0");
    expect(tdoc.styles.hasEntry("Style1")).toBe(true);
    expect(tdoc.styles.get("$0$Standard").dxf.name).toBe("$0$Standard");
  });
});

describe("TestLoadDimStyles", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.dimstyles.add("Style0", { dxfattribs: { dimpost: "xref" } });
    doc.dimstyles.add("Style1", { dxfattribs: { dimpost: "xref" } });
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadStyles(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadDimStyles(["Style0", "Style1", "Standard"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.dimstyles.add("Style0", { dxfattribs: { dimpost: "preserve" } });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);
    expect(tdoc.dimstyles.length).toBe(1 + 2);

    const style0 = tdoc.dimstyles.get("Style0");
    expect(style0.dxf.dimpost).toBe("preserve");
    expect(tdoc.dimstyles.hasEntry("Style1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.dimstyles.add("Style0", { dxfattribs: { dimpost: "preserve" } });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.dimstyles.length).toBe(2 + 3);
    const style0 = tdoc.dimstyles.get("Style0");
    expect(style0.dxf.dimpost).toBe("preserve");
    expect(tdoc.dimstyles.get("xref$0$Style0").dxf.name).toBe("xref$0$Style0");
    expect(tdoc.dimstyles.hasEntry("xref$0$Style1")).toBe(true);
    expect(tdoc.dimstyles.get("xref$0$Standard").dxf.name).toBe("xref$0$Standard");
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.dimstyles.add("Style0", { dxfattribs: { dimpost: "preserve" } });
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.dimstyles.length).toBe(2 + 3);
    const style0 = tdoc.dimstyles.get("Style0");
    expect(style0.dxf.dimpost).toBe("preserve");
    expect(tdoc.dimstyles.get("$0$Style0").dxf.name).toBe("$0$Style0");
    expect(tdoc.dimstyles.hasEntry("Style1")).toBe(true);
    expect(tdoc.dimstyles.get("$0$Standard").dxf.name).toBe("$0$Standard");
  });
});

describe("TestLoadMaterials", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.materials.new("Mat0").dxf.description = "XrefMat0";
    doc.materials.new("Mat1").dxf.description = "XrefMat1";
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadMaterials(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadMaterials(["mat0", "mat1"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.materials.new("Mat0").dxf.description = "preserve";
    loadMaterials(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.materials.length).toBe(3 + 2);
    const mat0 = tdoc.materials.get("Mat0")!;
    expect(mat0.dxf.description).toBe("preserve");
    expect(tdoc.materials.hasEntry("Mat1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.materials.new("Mat0").dxf.description = "preserve";
    loadMaterials(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.materials.length).toBe(3 + 3);
    const mat0 = tdoc.materials.get("Mat0")!;
    expect(mat0.dxf.description).toBe("preserve");
    expect(tdoc.materials.get("xref$0$Mat0")!.dxf.name).toBe("xref$0$Mat0");
    expect(tdoc.materials.hasEntry("xref$0$Mat1")).toBe(true);
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.materials.new("Mat0").dxf.description = "preserve";
    loadMaterials(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.materials.length).toBe(3 + 3);
    const mat0 = tdoc.materials.get("Mat0")!;
    expect(mat0.dxf.description).toBe("preserve");
    expect(tdoc.materials.get("$0$Mat0")!.dxf.name).toBe("$0$Mat0");
    expect(tdoc.materials.hasEntry("Mat1")).toBe(true);
  });
});

describe("TestLoadMLineStyles", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    const s0 = doc.mline_styles.new("Style0");
    s0.dxf.description = "XrefStyle0";
    s0.elements.append(1);
    const s1 = doc.mline_styles.new("Style1");
    s1.dxf.description = "XrefStyle1";
    s1.elements.append(1);
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadStyles(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadMlineStyles(["style0", "style1"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    const s0 = tdoc.mline_styles.new("Style0");
    s0.dxf.description = "preserve";
    s0.elements.append(1);
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mline_styles.length).toBe(1 + 2);
    const style0 = tdoc.mline_styles.get("Style0")!;
    expect(style0.dxf.description).toBe("preserve");
    expect(tdoc.mline_styles.hasEntry("Style1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    const s0 = tdoc.mline_styles.new("Style0");
    s0.dxf.description = "preserve";
    s0.elements.append(1);
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mline_styles.length).toBe(1 + 3);
    const style0 = tdoc.mline_styles.get("Style0")!;
    expect(style0.dxf.description).toBe("preserve");
    expect(tdoc.mline_styles.get("xref$0$Style0")!.dxf.name).toBe("xref$0$Style0");
    expect(tdoc.mline_styles.hasEntry("xref$0$Style1")).toBe(true);
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    const s0 = tdoc.mline_styles.new("Style0");
    s0.dxf.description = "preserve";
    s0.elements.append(1);
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mline_styles.length).toBe(1 + 3);
    const style0 = tdoc.mline_styles.get("Style0")!;
    expect(style0.dxf.description).toBe("preserve");
    expect(tdoc.mline_styles.get("$0$Style0")!.dxf.name).toBe("$0$Style0");
    expect(tdoc.mline_styles.hasEntry("Style1")).toBe(true);
  });
});

describe("TestLoadMLeaderStyles", () => {
  function makeSdoc(): Drawing {
    const doc = newDoc();
    doc.filename = "xref.dxf";
    doc.mleader_styles.new("Style0").dxf.default_text_content = "XrefStyle0";
    doc.mleader_styles.new("Style1").dxf.default_text_content = "XrefStyle1";
    return doc;
  }
  let sdoc: Drawing;
  beforeAll(() => {
    sdoc = makeSdoc();
  });

  function loadStyles(s: Drawing, t: Drawing, policy: xref.ConflictPolicy): void {
    const loader = new xref.Loader(s, t, policy);
    loader.loadMleaderStyles(["style0", "style1"]);
    loader.execute();
  }

  it("conflict policy keep", () => {
    const tdoc = newDoc();
    tdoc.mleader_styles.new("Style0").dxf.default_text_content = "preserve";
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mleader_styles.length).toBe(1 + 2);
    const style0 = tdoc.mleader_styles.get("Style0")!;
    expect(style0.dxf.default_text_content).toBe("preserve");
    expect(tdoc.mleader_styles.hasEntry("Style1")).toBe(true);
  });

  it("xref rename policy", () => {
    const tdoc = newDoc();
    tdoc.mleader_styles.new("Style0").dxf.default_text_content = "preserve";
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mleader_styles.length).toBe(1 + 3);
    const style0 = tdoc.mleader_styles.get("Style0")!;
    expect(style0.dxf.default_text_content).toBe("preserve");
    expect(tdoc.mleader_styles.get("xref$0$Style0")!.dxf.name).toBe("xref$0$Style0");
    expect(tdoc.mleader_styles.hasEntry("xref$0$Style1")).toBe(true);
  });

  it("numbered rename policy", () => {
    const tdoc = newDoc();
    tdoc.mleader_styles.new("Style0").dxf.default_text_content = "preserve";
    loadStyles(sdoc, tdoc, xref.ConflictPolicy.NUM_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.mleader_styles.length).toBe(1 + 3);
    const style0 = tdoc.mleader_styles.get("Style0")!;
    expect(style0.dxf.default_text_content).toBe("preserve");
    expect(tdoc.mleader_styles.get("$0$Style0")!.dxf.name).toBe("$0$Style0");
    expect(tdoc.mleader_styles.hasEntry("Style1")).toBe(true);
  });
});

describe("TestLoadTextWithExistingTextstyle", () => {
  function makeDoc(font: string): Drawing {
    const doc = newDoc();
    doc.styles.add("Style0", { font });
    const msp = doc.modelspace();
    msp.addText("MyText", { dxfattribs: { style: "Style0" } });
    return doc;
  }

  it("keep policy", () => {
    const sdoc = makeDoc("arial.ttf");
    const tdoc = makeDoc("times.ttf");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.styles.length).toBe(2);
    expect(tdoc.styles.get("Style0").dxf.font).toBe("times.ttf");

    const [existingText, loadedText] = [...tdoc.modelspace()];
    expect(existingText!.dxf.style).toBe("Style0");
    expect(loadedText!.dxf.style).toBe("Style0");
  });

  it("xref policy", () => {
    const sdoc = makeDoc("arial.ttf");
    sdoc.filename = "xref.dxf";
    const tdoc = makeDoc("times.ttf");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.styles.length).toBe(3); // includes "Standard"
    expect(tdoc.styles.get("Style0").dxf.font).toBe("times.ttf");
    expect(tdoc.styles.get("xref$0$Style0").dxf.font).toBe("arial.ttf");

    const [existingText, loadedText] = [...tdoc.modelspace()];
    expect(existingText!.dxf.style).toBe("Style0");
    expect(loadedText!.dxf.style).toBe("xref$0$Style0");
  });
});

describe("TestLoadLineWithExistingLinetype", () => {
  function makeDoc(desc: string): Drawing {
    const doc = newDoc();
    doc.linetypes.add("LType0", [0.0], { description: desc });
    const msp = doc.modelspace();
    msp.addLine([0, 0], [1, 0], { linetype: "LType0" });
    return doc;
  }

  it("keep policy", () => {
    const sdoc = makeDoc("source");
    const tdoc = makeDoc("keep");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.linetypes.length).toBe(4); // incl. CONTINUOUS, BYLAYER, BYBLOCK
    expect(tdoc.linetypes.get("LType0").dxf.description).toBe("keep");

    const [existingLine, loadedLine] = [...tdoc.modelspace()];
    expect(existingLine!.dxf.linetype).toBe("LType0");
    expect(loadedLine!.dxf.linetype).toBe("LType0");
  });

  it("xref policy", () => {
    const sdoc = makeDoc("source");
    sdoc.filename = "xref.dxf";
    const tdoc = makeDoc("keep");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.linetypes.length).toBe(5);
    expect(tdoc.linetypes.get("LType0").dxf.description).toBe("keep");
    expect(tdoc.linetypes.get("xref$0$LType0").dxf.description).toBe("source");

    const [existingLine, loadedLine] = [...tdoc.modelspace()];
    expect(existingLine!.dxf.linetype).toBe("LType0");
    expect(loadedLine!.dxf.linetype).toBe("xref$0$LType0");
  });
});

describe("TestLoadLineWithExistingComplexLinetype", () => {
  function makeDoc(): Drawing {
    const doc = newDoc();
    doc.styles.addShx("ltypeshp.shx");
    doc.linetypes.add(
      "SQUARE",
      "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1",
      {
        description: "Square -[]-----[]-----[]-----[]----[]----",
        length: 1.45,
      },
    );
    const msp = doc.modelspace();
    msp.addLine([0, 0], [1, 0], { linetype: "SQUARE" });
    return doc;
  }

  it("xref policy", () => {
    const sdoc = makeDoc();
    sdoc.filename = "xref.dxf";

    const tdoc = makeDoc();
    const existingShapeFile = tdoc.styles.findShx("ltypeshp.shx");
    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    const shapeFile = tdoc.styles.findShx("ltypeshp.shx");
    expect(shapeFile).toBe(existingShapeFile);
    const loadedLtype = tdoc.linetypes.get("xref$0$SQUARE");
    expect(loadedLtype.patternTags.getStyleHandle()).toBe(shapeFile!.dxf.handle);
  });
});

describe("TestLoadEntityWithExistingMaterial", () => {
  function makeDoc(desc: string): Drawing {
    const doc = newDoc();
    const mat0 = doc.materials.new("Mat0");
    mat0.dxf.description = desc;
    const msp = doc.modelspace();
    msp.addLine([0, 0], [1, 0], { material_handle: mat0.dxf.handle });
    return doc;
  }

  it("keep policy", () => {
    const sdoc = makeDoc("source");
    const tdoc = makeDoc("keep");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.KEEP);
    expect(documentHasNoErrors(tdoc)).toBe(true);

    expect(tdoc.materials.length).toBe(4); // incl. GLOBAL, BYLAYER, BYBLOCK
    const mat0 = tdoc.materials.get("Mat0")!;
    expect(mat0.dxf.description).toBe("keep");
    const [existingLine, loadedLine] = [...tdoc.modelspace()];
    expect(existingLine!.dxf.material_handle).toBe(mat0.dxf.handle);
    expect(loadedLine!.dxf.material_handle).toBe(mat0.dxf.handle);
  });

  it("xref policy", () => {
    const sdoc = makeDoc("source");
    sdoc.filename = "xref.dxf";
    const tdoc = makeDoc("keep");

    xref.loadModelspace(sdoc, tdoc, undefined, xref.ConflictPolicy.XREF_PREFIX);
    expect(documentHasNoErrors(tdoc)).toBe(true);
    expect(tdoc.materials.length).toBe(5);

    const existingMat0 = tdoc.materials.get("Mat0")!;
    const loadedMat0 = tdoc.materials.get("xref$0$Mat0")!;
    expect(loadedMat0.dxf.name).toBe("xref$0$Mat0");
    expect(loadedMat0.dxf.description).toBe("source");

    const [existingLine, loadedLine] = [...tdoc.modelspace()];
    expect(existingLine!.dxf.material_handle).toBe(existingMat0.dxf.handle);
    expect(loadedLine!.dxf.material_handle).toBe(loadedMat0.dxf.handle);
  });
});
