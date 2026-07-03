// Port of upstream/tests/test_08_addons/test_804_importer.py
// Copyright (c) 2013-2019, Manfred Moitzi
// License: MIT
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { Importer } from "../../src/addons/importer.js";

function create_source_drawing(version: string): Drawing {
  const dwg = newDoc(version);
  // complex shape linetype
  dwg.linetypes.new("BORDER", {
    description: "Border square ----[]-----[]----[]-----[]----[]--",
    length: 1.45,
    pattern: "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1",
  });
  // complex text linetype
  dwg.linetypes.new("GAS", {
    description: "Gas ----GAS----GAS----GAS----GAS----GAS----GAS--",
    length: 1,
    pattern: 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25',
  });
  dwg.layers.new("Test", { color: 17 });
  dwg.layers.new("TestConflict", { color: 18 });
  const msp = dwg.modelspace();
  msp.addLine([0, 0], [10, 0]);
  msp.addCircle([0, 0], 5);
  msp.addLine([0, 1], [10, 1], { linetype: "BORDER" });
  msp.addLine([0, 2], [10, 2], { linetype: "GAS" });
  msp.addBlockref("TestBlock", [0, 0]);
  msp.addBlockref("ConflictBlock", [0, 0]);
  build_block(dwg, "TestBlock");
  build_block(dwg, "ConflictBlock");
  const block = build_block(dwg, "RefToConflictBlock");
  block.addBlockref("ConflictBlock", [0, 0]);
  return dwg;
}

function create_target_drawing(version: string): Drawing {
  const dwg = newDoc(version);
  dwg.layers.new("TestConflict", { color: 19 });
  const conflict_block = build_block(dwg, "ConflictBlock");
  conflict_block.addCircle([1, 1], 7);
  return dwg;
}

function build_block(dwg: Drawing, name: string) {
  const block = dwg.blocks.new(name);
  block.addLine([0, 0], [10, 0]);
  block.addCircle([0, 0], 5);
  return block;
}

// PORT: upstream builds the source docs once at module scope; recreate per case
// so each test gets a fresh source (the importer mutates handle mappings).
function makeImporter(version: string): Importer {
  const source = create_source_drawing(version);
  const target = create_target_drawing(version);
  return new Importer(source, target);
}

const VERSIONS = ["R12", "R2000"];

describe.each(VERSIONS)("Importer (%s)", (version) => {
  it("import simple modelspace", () => {
    const importer = makeImporter(version);
    importer.import_modelspace();
    importer.finalize();

    const source_entities = [...importer.source.modelspace()];
    const target_entities = [...importer.target.modelspace()];
    expect(target_entities.length).toBe(source_entities.length);
  });

  it("import tables without conflict", () => {
    const importer = makeImporter(version);
    importer.import_table("layers");
    importer.finalize();

    const layer = importer.target.layers.get("Test");
    expect(layer.getColor()).toBe(17);
  });

  it("import tables with conflict discard", () => {
    const importer = makeImporter(version);
    importer.import_table("layers", "*", false);
    importer.finalize();

    const layer = importer.target.layers.get("TestConflict");
    expect(layer.getColor()).toBe(19);
  });

  it("import tables with conflict replace", () => {
    const importer = makeImporter(version);
    importer.import_table("layers", "*", true);
    importer.finalize();

    const layer = importer.target.layers.get("TestConflict");
    expect(layer.getColor()).toBe(18);
  });

  it("import block without conflict", () => {
    const importer = makeImporter(version);
    importer.import_block("TestBlock");
    importer.finalize();

    const block = importer.target.blocks.getItem("TestBlock");
    expect([...block].length).toBe(2);
  });

  it("import block with conflict discard", () => {
    const importer = makeImporter(version);
    importer.import_blocks(["ConflictBlock"], false);
    importer.finalize();

    const block = importer.target.blocks.getItem("ConflictBlock");
    expect([...block].length).toBe(3);
  });

  it("import block with conflict rename", () => {
    const importer = makeImporter(version);
    importer.import_blocks(["ConflictBlock"], true);
    importer.finalize();

    const block = importer.target.blocks.getItem("ConflictBlock0");
    expect([...block].length).toBe(2);
  });

  it("import block with conflict rename resolve block ref", () => {
    const importer = makeImporter(version);
    importer.import_blocks(["ConflictBlock"], true);
    const inserts = importer.source.query("INSERT");
    importer.import_entities(inserts as unknown as Iterable<never>);
    importer.finalize();

    const msp = [...importer.target.modelspace()];
    expect(msp[1]!.dxf.get("name")).toBe("ConflictBlock0");
  });

  it("import block with conflict rename resolve block ref inside block def", () => {
    const importer = makeImporter(version);
    const src_blocks = [...importer.source.blocks]
      .filter((block) => !block.isAnyLayout)
      .map((block) => block.name);
    importer.import_blocks(src_blocks, true);
    importer.finalize();

    const block = importer.target.blocks.getItem("RefToConflictBlock");
    const block_entities = [...block];
    const block_ref_to_conflict_block = block_entities[2]!;
    expect(block_ref_to_conflict_block.dxf.get("name")).toBe("ConflictBlock0");
  });
});

describe.each([
  ["BORDER", "", "ltypeshp.shx"], // shape file entry has no name
  ["GAS", "Standard", "txt"], // text
])(
  "import entities using complex linetypes",
  (name, style_name, font) => {
    it.each(VERSIONS)("%s", (version) => {
      const importer = makeImporter(version);
      const lines = importer.source.query(`LINE[linetype=="${name}"]`);
      expect(lines.length).toBe(1); // Required test LINE does not exist.

      importer.import_entities(lines as unknown as Iterable<never>);
      importer.finalize();

      expect(importer.target.linetypes.hasEntry(name)).toBe(true);
      const ltype = importer.target.linetypes.get(name);

      if (importer.source.dxfversion === "AC1009") {
        return; // complex line types are not supported by DXF R12
      }

      const style_handle = ltype.patternTags.getStyleHandle();
      expect(style_handle).not.toBe("0"); // Invalid shape file handle.

      const style = importer.target.entitydb.getItem(style_handle);
      // PORT: Python `style.dxf.name` / `style.dxf.font` return the DXF default
      // for unset attributes (font defaults to "txt"); `getDefault` mirrors it.
      expect(style.dxf.getDefault("name")).toBe(style_name);
      expect(style.dxf.getDefault("font")).toBe(font);
    });
  },
);

describe("Importer misc", () => {
  it("import polyline", () => {
    const source = newDoc();
    source.modelspace().addPolyline3d([
      [0, 0],
      [3, 0],
      [3, 3],
      [0, 3],
    ]);
    const target = newDoc();
    const importer = new Importer(source, target);
    importer.import_modelspace();
    const tpoly = target.modelspace().at(0) as never as {
      vertices: unknown[];
      seqend: { dxf: { get(k: string): unknown } } | null;
      dxf: { get(k: string): unknown };
    };
    expect(tpoly.vertices.length).toBe(4);
    expect(tpoly.seqend).not.toBeNull();
    expect(tpoly.seqend!.dxf.get("layer")).toBe(tpoly.dxf.get("layer"));
  });

  it("import insert with attribs", () => {
    const source = newDoc();
    source.blocks.new("Test");
    const sinsert = source.modelspace().addBlockref("Test", [0, 0]);
    sinsert.addAttrib("A1", "text1");
    sinsert.addAttrib("A2", "text2");
    const target = newDoc();
    const importer = new Importer(source, target);
    importer.import_modelspace();
    const tinsert = target.modelspace().at(0) as never as {
      attribs: unknown[];
      seqend: { dxf: { get(k: string): unknown } } | null;
      dxf: { get(k: string): unknown };
    };
    expect(tinsert.attribs.length).toBe(2);
    expect(tinsert.seqend).not.toBeNull();
    expect(tinsert.seqend!.dxf.get("layer")).toBe(tinsert.dxf.get("layer"));
  });
});
