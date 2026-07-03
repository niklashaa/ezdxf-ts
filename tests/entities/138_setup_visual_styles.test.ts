// Port of upstream/tests/test_01_dxf_entities/test_138_setup_visual_styles.py
// Copyright (c) 2018 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { VisualStyle } from "../../src/entities/visualstyle.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { setupVisualStyles } from "../../src/tools/standards.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";

describe("VisualStyle", () => {
  it("visualstyle via document", () => {
    const doc = newDoc("R2007");
    const vstyle = doc.objects.newEntity("VISUALSTYLE", {
      description: "Testing",
      style_type: 7,
    }) as unknown as VisualStyle;
    expect(vstyle.dxftype()).toBe("VISUALSTYLE");
    expect(vstyle.dxf.description).toBe("Testing");
    expect(vstyle.dxf.style_type).toBe(7);
  });

  // test_setup_standard_visual_styles
  it("setup standard visual styles", () => {
    const doc = newDoc("R2007");
    setupVisualStyles(doc);
    const styles = doc.rootdict.at("ACAD_VISUALSTYLE") as unknown as {
      length: number;
      has(key: string): boolean;
    };
    expect(styles.length).toBe(25);
    expect(styles.has("Wireframe")).toBe(true);
  });

  // PORT: hand-written round-trip test, no upstream equivalent — upstream only
  // exercises VISUALSTYLE through `doc.objects.new_entity` and the standards
  // setup, never a from_text/write_dxf round-trip. Sample derived from the
  // acdb_visualstyle DXFATTRIBS (attributes in export order, then the internal
  // AutoCAD xdata group that follows tag 291).
  it("round-trips from text (hand-written, no upstream equivalent)", () => {
    const VISUALSTYLE = `0
VISUALSTYLE
5
0
330
0
100
AcDbVisualStyle
2
Testing
70
7
291
0
70
2
62
7
420
16777215
176
1
`;
    const entity = VisualStyle.fromText(VISUALSTYLE) as VisualStyle;
    expect(entity.dxf.description).toBe("Testing");
    expect(entity.dxf.style_type).toBe(7);
    expect(entity.dxf.internal_use_only_flag).toBe(0);
    // xdata after tag 291 is preserved verbatim:
    expect(entity.acad_xdata).not.toBeNull();
    expect(entity.acad_xdata!.map((t) => [t.code, t.value])).toEqual([
      [70, 2],
      [62, 7],
      [420, 16777215],
      [176, 1],
    ]);

    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(VISUALSTYLE);
    expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
      expected.map((t) => [t.code, t.value]),
    );
  });
});
