// Port of upstream/tests/test_02_dxf_graphics/test_206_text.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Text } from "../../src/entities/text.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TextEntityAlignment } from "../../src/enums.js";
import { DXF12, DXF2000, DXFValueError } from "../../src/lldxf/const.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { Vec3, Matrix44 } from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";

const TEST_TYPE = "TEXT";

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length, "tag count mismatch").toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!), `tag ${i} mismatch`).toBe(true);
  }
}

const ENTITY_R12 = `0
TEXT
5
0
8
0
10
0.0
20
0.0
30
0.0
40
1.0
1
TEXTCONTENT
50
0.0
51
0.0
7
Standard
41
1.0
71
0
72
0
11
0.0
21
0.0
31
0.0
73
0
`;

const ENTITY_R2000 = `0
TEXT
5
0
330
0
100
AcDbEntity
8
0
100
AcDbText
10
0.0
20
0.0
30
0.0
40
1.0
1
TEXTCONTENT
50
0.0
51
0.0
7
Standard
41
1.0
71
0
72
0
11
0.0
21
0.0
31
0.0
100
AcDbText
73
0
`;

describe("Text", () => {
  it("registered", () => {
    expect(ENTITY_CLASSES.has(TEST_TYPE)).toBe(true);
  });

  it("default init", () => {
    const entity = new Text();
    expect(entity.dxftype()).toBe(TEST_TYPE);
  });

  it("default new", () => {
    const entity = Text.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        color: "7",
        insert: [1, 2, 3],
      },
    }) as Text;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.linetype).toBe("BYLAYER");
    expect((entity.dxf.insert as Vec3).isEqual([1, 2, 3])).toBe(true);
    expect((entity.dxf.insert as Vec3).x).toBe(1); // is not Vec3 compatible
    expect((entity.dxf.insert as Vec3).y).toBe(2); // is not Vec3 compatible
    expect((entity.dxf.insert as Vec3).z).toBe(3); // is not Vec3 compatible
    // can set DXF R2007 value
    entity.dxf.shadow_mode = 1;
    expect(entity.dxf.shadow_mode).toBe(1);
    expect((entity.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
    expect(entity.dxf.hasattr("extrusion")).toBe(false); // just the default value
  });

  // PORT: `@pytest.fixture(params=[ENTITY_R12, ENTITY_R2000])`.
  describe.each([
    ["R12", ENTITY_R12],
    ["R2000", ENTITY_R2000],
  ])("load from text (%s)", (_name, txt) => {
    it("loads layer/color/insert", () => {
      const entity = Text.fromText(txt) as Text;
      expect(entity.dxf.layer).toBe("0");
      expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
      expect((entity.dxf.insert as Vec3).isEqual([0, 0, 0])).toBe(true);
    });
  });

  it.each([
    [ENTITY_R2000, DXF2000],
    [ENTITY_R12, DXF12],
  ])("write dxf", (txt, ver) => {
    const expected = basicTagsFromText(txt);
    const attdef = Text.fromText(txt) as Text;
    const collector = new TagCollector(ver, true, true);
    attdef.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);

    const collector2 = new TagCollector(ver, true, false);
    attdef.exportDxf(collector2);
    expect(collector.hasAllTags(collector2)).toBe(true);
  });

  it.each([
    "test\ntext\r",
    "test\r\ntext",
    "testtext^",
    "test\ntext^",
    "test\ntext^\r",
  ])("removing invalid chars at setting content", (invalidText) => {
    const txt = new Text();
    txt.dxf.text = invalidText;
    expect(txt.dxf.text).toBe("testtext");
  });

  const makeText = (): Text => Text.new({ handle: "ABBA", owner: "0" }) as Text;

  it("set alignment", () => {
    const text = makeText();
    text.setPlacement([2, 2], null, TextEntityAlignment.TOP_CENTER);
    expect(text.dxf.halign).toBe(1);
    expect(text.dxf.valign).toBe(3);
    expect((text.dxf.align_point as Vec3).isEqual([2, 2])).toBe(true);
  });

  it("set fit alignment", () => {
    const text = makeText();
    text.setPlacement([2, 2], [4, 2], TextEntityAlignment.FIT);
    expect(text.dxf.halign).toBe(5);
    expect(text.dxf.valign).toBe(0);
    expect((text.dxf.insert as Vec3).isEqual([2, 2])).toBe(true);
    expect((text.dxf.align_point as Vec3).isEqual([4, 2])).toBe(true);
  });

  it("reset fit alignment", () => {
    const text = makeText();
    text.setPlacement([2, 2], [4, 2], TextEntityAlignment.FIT);
    text.setPlacement([3, 3], [5, 3]);
    expect(text.dxf.halign).toBe(5);
    expect(text.dxf.valign).toBe(0);
    expect((text.dxf.insert as Vec3).isEqual([3, 3])).toBe(true);
    expect((text.dxf.align_point as Vec3).isEqual([5, 3])).toBe(true);
  });

  it("resetting location raises value error for missing point", () => {
    const text = makeText();
    text.setPlacement([2, 2], [4, 2], TextEntityAlignment.FIT);
    expect(() => text.setPlacement([3, 3])).toThrow(DXFValueError);
  });

  it("get align enum", () => {
    const text = makeText();
    text.dxf.halign = 1;
    text.dxf.valign = 3;
    expect(text.getAlignEnum()).toBe(TextEntityAlignment.TOP_CENTER);
  });

  it("get pos enum TOP_CENTER", () => {
    const text = makeText();
    text.setPlacement([2, 2], null, TextEntityAlignment.TOP_CENTER);
    const [align, p1, p2] = text.getPlacement();
    expect(align).toBe(TextEntityAlignment.TOP_CENTER);
    expect((p1 as Vec3).isEqual([2, 2])).toBe(true);
    expect(p2).toBeNull();
  });

  it("get pos LEFT", () => {
    const text = makeText();
    text.setPlacement([2, 2]);
    const [align, p1, p2] = text.getPlacement();
    expect(align).toBe(TextEntityAlignment.LEFT);
    expect((p1 as Vec3).isEqual([2, 2])).toBe(true);
    expect(p2).toBeNull();
  });

  it("transform interface", () => {
    const text = new Text();
    text.dxf.insert = [1, 0, 0];
    text.transform(Matrix44.translate(1, 2, 3));
    expect((text.dxf.insert as Vec3).isEqual([2, 2, 3])).toBe(true);

    // optimized translate
    text.dxf.align_point = [3, 2, 1];
    text.translate(1, 2, 3);
    expect((text.dxf.insert as Vec3).isEqual([3, 4, 6])).toBe(true);
    expect((text.dxf.align_point as Vec3).isEqual([4, 4, 4])).toBe(true);
  });

  it("fit length", () => {
    const text = makeText();
    text.setPlacement([2, 2], [4, 2], TextEntityAlignment.FIT);
    expect(text.fitLength()).toBe(2);

    // remove align point
    delete text.dxf.align_point;
    expect(text.fitLength()).toBe(0);
  });

  it("default font name", () => {
    const text = makeText();
    expect(text.fontName()).toBe("arial.ttf");
  });

  const makeText2 = (): Text =>
    (
      Text.new({
        dxfattribs: {
          text: "TEXT",
          height: 1.0,
          width: 1.0,
          rotation: 0,
          layer: "text",
        },
      }) as Text
    ).setPlacement([0, 0, 0], null, TextEntityAlignment.LEFT);

  it.each([
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ])("scale and reflexion", (rx, ry) => {
    const text2 = makeText2();
    const insert = new Vec3(0, 0, 0);
    const m = Matrix44.chain(
      Matrix44.scale(2 * rx, 3 * ry, 1),
      Matrix44.zRotate(radians(45)),
      Matrix44.translate(3 * rx, 3 * ry, 0),
    );

    text2.transform(m);
    const checkPoint = m.transform(insert);
    const ocs = text2.ocs();
    expect(ocs.toWcs(text2.dxf.insert).isclose(checkPoint)).toBe(true);
    expectApprox(text2.dxf.height, 3.0);
    expectApprox(text2.dxf.width, 2.0 / 3.0);
  });

  it("non uniform scaling", () => {
    const text2 = makeText2();
    text2.rotateZ(radians(30));
    text2.scale(1, 2, 1);
    expectApprox(text2.dxf.oblique, 33.004491598883064);
  });

  it("is backward", () => {
    const text = makeText();
    expect(text.isBackward).toBe(false);
  });

  it("set backward", () => {
    const text = makeText();
    text.isBackward = true;
    expect(text.isBackward).toBe(true);
  });

  it("is upside down", () => {
    const text = makeText();
    expect(text.isUpsideDown).toBe(false);
  });

  it("set is upside down", () => {
    const text = makeText();
    text.isUpsideDown = true;
    expect(text.isUpsideDown).toBe(true);
  });

  it("get pos handles missing align point", () => {
    // Any text alignment except LEFT requires and uses the align_point
    // attribute as text location point. But there are real world example from
    // AutoCAD which do not provide the align_point even it is required.
    // In this case the get_pos() method returns the insert attribute.
    const text = new Text();
    text.dxf.halign = 1; // center
    text.dxf.valign = 1; // bottom
    text.dxf.insert = [1, 2];
    text.dxf.align_point = [3, 4]; // the real alignment point

    // the expected and correct align point:
    let [, p1, p2] = text.getPlacement();
    expect((p1 as Vec3).isEqual([3, 4])).toBe(true);
    expect(p2).toBeNull(); // only used for FIT and ALIGNED

    // remove the align point
    delete text.dxf.align_point;

    [, p1, p2] = text.getPlacement();
    expect((p1 as Vec3).isEqual([1, 2])).toBe(true); // use the insert point instead
    expect(p2).toBeNull(); // only used for FIT and ALIGNED
  });

  it("malformed text", () => {
    const line = Text.fromText(MALFORMED_TEXT) as Text;
    expect(line.dxf.layer).toBe("LY_EZDXF");
    expect(line.dxf.linetype).toBe("LT_EZDXF");
    expect(line.dxf.style).toBe("STY_EZDXF");
    expect(line.dxf.color).toBe(7);
    expect(line.dxf.text).toBe("TEXTCONTENT");
    expect((line.dxf.insert as Vec3).isclose([1, 2, 3])).toBe(true);
    expect((line.dxf.align_point as Vec3).isclose([3, 4, 5])).toBe(true);
    expect(line.dxf.halign).toBe(3);
    expect(line.dxf.valign).toBe(1);
  });
});

const MALFORMED_TEXT = `0
TEXT
5
0
6
LT_EZDXF
8
LY_EZDXF
330
0
100
AcDbEntity
10
1.0
20
2.0
30
3.0
40
1.0
1
TEXTCONTENT
50
0.0
51
0.0
7
STY_EZDXF
41
1.0
71
0
72
3
11
3.0
21
4.0
31
5.0
100
AcDbText
73
1
62
7
`;
