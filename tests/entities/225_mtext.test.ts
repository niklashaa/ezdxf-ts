// Port of upstream/tests/test_02_dxf_graphics/test_225_mtext.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { MText } from "../../src/entities/mtext.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { VirtualLayout } from "../../src/layouts/index.js";
import * as const_ from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { rgb2int } from "../../src/colors.js";

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length, "tag count mismatch").toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!), `tag ${i} mismatch`).toBe(true);
  }
}

const MTEXT = `0
MTEXT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbMText
 10
0
 20
0
 30
0
40
1.0
71
1
1

73
1
`;

function newEntity(): MText {
  return MText.fromText(MTEXT) as MText;
}

describe("MText", () => {
  it("test_registered", () => {
    expect(ENTITY_CLASSES.has("MTEXT")).toBe(true);
  });

  it("test_default_init", () => {
    const entity = new MText();
    expect(entity.dxftype()).toBe("MTEXT");
    expect(entity.dxf.handle).toBe(null);
    expect(entity.dxf.owner).toBe(null);
  });

  it("test_virtual_text_attribute", () => {
    // The MText content is stored in multiple tags (1, 3, 3, ...) and cannot
    // be supported as a simple DXF tag.
    const entity = new MText();
    expect(entity.isSupportedDxfAttrib("text")).toBe(true);

    entity.dxf.text = "Hello";
    expect(entity.text).toBe("Hello");
    expect(entity.dxf.text).toBe("Hello");
  });

  it("test_setup_by_virtual_text_attribute", () => {
    const entity = MText.new({ dxfattribs: { text: "content" } }) as MText;
    expect(entity.text).toBe("content");
    expect(entity.dxf.text).toBe("content");
  });

  it("test_hasattr_for_virtual_text_attribute_is_always_false", () => {
    const entity = new MText();
    entity.dxf.text = "Hello";
    expect(entity.dxf.hasattr("text")).toBe(false);
  });

  it("test_default_new", () => {
    const entity = MText.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        color: 7,
        insert: [1, 2, 3],
        char_height: 1.8,
        width: 20,
        defined_height: 30,
        attachment_point: 3,
        flow_direction: 3,
        style: "OpenSans",
        extrusion: [4, 5, 6],
        text_direction: [7, 8, 9],
        rect_width: 42,
        rect_height: 43,
        rotation: 50,
        line_spacing_style: 2,
        line_spacing_factor: 1.7,
        box_fill_scale: 1.1,
        bg_fill: 3,
        bg_fill_color: 14,
        bg_fill_true_color: 111222,
        bg_fill_color_name: "magenta",
        bg_fill_transparency: 1,
      },
    }) as MText;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(7);
    expect((entity.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([1, 2, 3])).toBe(true);
    expect(entity.dxf.char_height).toBe(1.8);
    expect(entity.dxf.width).toBe(20);
    expect(entity.dxf.defined_height).toBe(30);
    expect(entity.dxf.attachment_point).toBe(3);
    expect(entity.dxf.flow_direction).toBe(3);
    expect((entity.dxf.extrusion as { isEqual(o: unknown): boolean }).isEqual([4, 5, 6])).toBe(true);
    expect((entity.dxf.text_direction as { isEqual(o: unknown): boolean }).isEqual([7, 8, 9])).toBe(true);
    expect(entity.dxf.rect_width).toBe(42);
    expect(entity.dxf.rect_height).toBe(43);
    expect(entity.dxf.rotation).toBe(50);
    expect(entity.dxf.line_spacing_style).toBe(2);
    expect(entity.dxf.line_spacing_factor).toBe(1.7);
    expect(entity.dxf.box_fill_scale).toBe(1.1);
    expect(entity.dxf.bg_fill).toBe(3);
    expect(entity.dxf.bg_fill_color).toBe(14);
    expect(entity.dxf.bg_fill_true_color).toBe(111222);
    expect(entity.dxf.bg_fill_color_name).toBe("magenta");
    expect(entity.dxf.bg_fill_transparency).toBe(1);
  });

  it("test_load_from_text", () => {
    const entity = newEntity();
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color, "default color is 256 (by layer)").toBe(256);
    expect((entity.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([0, 0, 0])).toBe(true);
    expect(entity.dxf.char_height).toBe(1.0);
    expect(entity.dxf.attachment_point).toBe(1);
    expect(entity.dxf.line_spacing_style).toBe(1);
    expect(entity.text).toBe("");
  });

  it("test_write_dxf", () => {
    const entity = MText.fromText(MTEXT) as MText;
    const collector = new TagCollector();
    entity.exportDxf(collector);
    const expected = basicTagsFromText(MTEXT);
    expectTagsEqual(collector.tags, expected);
  });

  it("test_expected_python_backslash_decoding", () => {
    const s =
      "Swiss 721 (helvetica-like)\\P\\P\\pt7.1875,8.38542;{\\H0.6667x;Regular" +
      "\\P\\P\\pl0.899488,t8.38542;Swiss Light^I\\fSwis721 Lt BT|b0|i0|c0|p34" +
      ";\\C5;abcdefghijABCDEFGHIJ123456789!@#$%^ &*()\\P\\Ftxt.shx|c1;\\P\\C25" +
      "6;Swiss Light Italic\\Ftxt.shx|c0;^I\\fSwis721 Lt BT|b0|i";
    expect(s.length).toBe(253);
  });

  describe("with virtual layout", () => {
    let layout: VirtualLayout;
    beforeEach(() => {
      layout = new VirtualLayout();
    });

    it.each([
      "test\ntext", // single new line
      "test\r\ntext", // single new line
      "test\ntext\rtext", // ignore a single '\r'
    ])("test_required_escaping_of_line_endings_at_dxf_export: %j", (text) => {
      const txt = layout.addMtext(text);
      const collector = new TagCollector(undefined, true, true);
      txt.exportDxf(collector);
      for (const tag of collector.tags) {
        if (tag.code === 1) {
          const value = tag.value as string;
          expect((value.match(/\\P/g) || []).length).toBe(1);
          expect(value.includes("\n")).toBe(false);
          expect(value.includes("\r")).toBe(false);
        }
      }
    });

    it.each([
      "a new mtext",
      "0123456789".repeat(25) + "a new mtext",
      "0123456789".repeat(25) + "abcdefghij".repeat(25),
    ])("test_new_long_mtext: %j", (text) => {
      const mtext = layout.addMtext(text);
      expect(mtext.text).toBe(text);
      expect(mtext.plainText()).toBe(text);
    });

    it("test_default_text_chunk_size_of_250_chars", () => {
      const text =
        "0123456789".repeat(25) + "abcdefghij".repeat(25) + "a new mtext";
      const mtext = layout.addMtext(text);
      const collector = new TagCollector();
      mtext.exportDxf(collector);
      const [first, second, last] = collector.tags.filter(
        (tag) => tag.code === 1 || tag.code === 3,
      );

      expect(first!.code).toBe(3);
      expect((first!.value as string).length).toBe(250);
      expect(text.startsWith(first!.value as string)).toBe(true);

      expect(second!.code).toBe(3);
      expect((second!.value as string).length).toBe(250);
      expect(text.slice(250, 500)).toBe(second!.value);

      expect(last!.code).toBe(1);
      expect(text.endsWith(last!.value as string)).toBe(true);
    });

    it("test_text_direction_wins_over_rotation", () => {
      const mtext = layout.addMtext("TEST");
      mtext.dxf.text_direction = [1, 1, 0]; // 45 deg
      mtext.dxf.rotation = 30;
      expect(
        mtext.getRotation(),
        "Text direction should have higher priority than text rotation, if both are present.",
      ).toBe(45);
    });

    it("test_set_rotation_replaces_text_direction", () => {
      const mtext = layout.addMtext("TEST");
      mtext.dxf.text_direction = [1, 1, 0]; // 45 deg
      mtext.setRotation(30);
      expect(mtext.getRotation()).toBe(30);
      expect(mtext.dxf.hasattr("text_direction")).toBe(false);
    });

    it("test_append_text", () => {
      const mtext = layout.addMtext("abc");
      mtext.append("def");
      expect(mtext.text).toBe("abcdef");
    });

    it("test_set_location", () => {
      const mtext = layout.addMtext("TEST");
      mtext.setLocation([3, 4], 15, const_.MTEXT_MIDDLE_CENTER);
      expect(mtext.dxf.attachment_point).toBe(const_.MTEXT_MIDDLE_CENTER);
      expect(mtext.dxf.rotation).toBe(15);
      expect((mtext.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([3, 4, 0])).toBe(true);
    });

    it("test_set_bg_color", () => {
      const mtext = layout.addMtext("TEST").setBgColor(2);
      expect(mtext.dxf.bg_fill).toBe(1);
      expect(mtext.dxf.bg_fill_color).toBe(2);
      expect(
        mtext.dxf.hasattr("box_fill_scale"),
        "box_fill_scale attribute must exists, else AutoCAD complains",
      ).toBe(true);
    });

    it("test_set_bg_true_color", () => {
      const mtext = layout.addMtext("TEST").setBgColor([10, 20, 30], 2);
      expect(mtext.dxf.bg_fill).toBe(1);
      expect(mtext.dxf.bg_fill_true_color).toBe(rgb2int([10, 20, 30]));
      expect(mtext.dxf.box_fill_scale).toBe(2);
      expect(
        mtext.dxf.hasattr("bg_fill_color"),
        "bg_fill_color attribute must exists, else AutoCAD complains",
      ).toBe(true);
    });

    it("test_delete_bg_color", () => {
      const mtext = layout.addMtext("TEST").setBgColor(null);
      // AutoCAD always complains about anything if bg_fill is set to 0,
      // so I delete all related tags.
      expect(mtext.dxf.hasattr("bg_fill")).toBe(false);
      expect(mtext.dxf.hasattr("bg_fill_color")).toBe(false);
      expect(mtext.dxf.hasattr("bg_fill_true_color")).toBe(false);
      expect(mtext.dxf.hasattr("bg_fill_color_name")).toBe(false);
      expect(mtext.dxf.hasattr("box_fill_scale")).toBe(false);
    });

    it("test_set_bg_canvas_color", () => {
      const mtext = layout.addMtext("TEST").setBgColor("canvas");
      expect(mtext.dxf.bg_fill).toBe(3);
      expect(
        mtext.hasDxfAttrib("bg_fill_color"),
        "bg_fill_color attribute must exists, else AutoCAD complains",
      ).toBe(true);
      expect(
        mtext.hasDxfAttrib("box_fill_scale"),
        "box_fill_scale attribute must exists, else AutoCAD complains",
      ).toBe(true);
    });

    it("test_set_text_frame_only", () => {
      // special case, text frame only with scaling factor = 1.5
      const mtext = layout.addMtext("TEST").setBgColor(null, 1.5, true);
      expect(mtext.dxf.bg_fill).toBe(const_.MTEXT_TEXT_FRAME);
      expect(mtext.dxf.hasattr("bg_fill_color")).toBe(false);
      expect(mtext.dxf.hasattr("bg_fill_true_color")).toBe(false);
      expect(mtext.dxf.hasattr("bg_fill_color_name")).toBe(false);
      expect(mtext.dxf.hasattr("box_fill_scale")).toBe(false);
    });
  });

  it("test_transform_interface", () => {
    const mtext = new MText();
    mtext.dxf.insert = [1, 0, 0];
    mtext.translate(1, 2, 3);
    expect((mtext.dxf.insert as { isEqual(o: unknown): boolean }).isEqual([2, 2, 3])).toBe(true);
  });

  it("test_bg_fill_flags", () => {
    const mtext = MText.new() as MText;
    mtext.dxf.bg_fill = 0; // bg fill off
    mtext.dxf.bg_fill = 1; // bg fill as color
    expect(mtext.dxf.bg_fill).toBe(1);
    mtext.dxf.bg_fill = 2; // bg fill as window color
    expect(mtext.dxf.bg_fill).toBe(2);
    mtext.dxf.bg_fill = 3; // bg fill as background color
    expect(mtext.dxf.bg_fill).toBe(3);
    mtext.dxf.bg_fill = 0x10; // text frame?
    expect(mtext.dxf.bg_fill).toBe(0x10);
    mtext.dxf.bg_fill = 4; // invalid flag
    expect(mtext.dxf.bg_fill).toBe(0);
    mtext.dxf.bg_fill = 0x20; // invalid flag
    expect(mtext.dxf.bg_fill).toBe(0);
  });

  it("test_get_text_direction_from_text_direction", () => {
    const mtext = new MText();
    mtext.dxf.text_direction = [1, 2, 3];
    expect(mtext.getTextDirection().isclose([1, 2, 3])).toBe(true);
  });

  it("test_get_text_direction_from_rotation", () => {
    const mtext = new MText();
    mtext.dxf.rotation = 45;
    const s = Math.sin(radians(mtext.dxf.rotation as number));
    expect(mtext.getTextDirection().isclose([s, s, 0])).toBe(true);
  });

  it("test_convert_rotation_to_text_direction", () => {
    const mtext = new MText();
    mtext.dxf.rotation = 45;
    mtext.convertRotationToTextDirection();
    expect(mtext.dxf.hasattr("rotation")).toBe(false);
    expect(mtext.dxf.hasattr("text_direction")).toBe(true);
    const old = mtext.dxf.text_direction as { isclose(o: unknown): boolean };

    // calling again, does nothing
    mtext.convertRotationToTextDirection();
    expect(mtext.dxf.hasattr("rotation")).toBe(false);
    expect(mtext.dxf.hasattr("text_direction")).toBe(true);
    expect(old.isclose(mtext.dxf.text_direction)).toBe(true);
  });

  it("test_get_ucs", () => {
    const mtext = new MText();
    mtext.dxf.insert = [1, 2, 3];
    const m = mtext.ucs().matrix;
    expect(m.origin.isclose([1, 2, 3])).toBe(true);
    expect(m.ux.isclose([1, 0, 0])).toBe(true);
    expect(m.uy.isclose([0, 1, 0])).toBe(true);
    expect(m.uz.isclose([0, 0, 1])).toBe(true);
  });
});
