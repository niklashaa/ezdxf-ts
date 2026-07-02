// Port of upstream/tests/test_00_dxf_low_level_structs/test_019_complex_line_type.py
// Copyright (C) 2018-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  linTokenizer,
  linParser,
  linCompiler,
  ComplexLineTypePart,
} from "../../src/tools/complexLtype.js";
import type { DXFTag } from "../../src/lldxf/types.js";

/** Assert a DXFTag equals a `[code, value]` tuple (upstream `tag == (c, v)`). */
function expectTag(tag: DXFTag, code: number, value: unknown): void {
  expect(tag.isEqual([code, value])).toBe(true);
}

describe("complex line type", () => {
  it("line type tokenizer just numbers", () => {
    const ltype = "A,.25,-.125,.25,-.125,0,-.125";
    const result = [...linTokenizer(ltype)];
    expect(result).toEqual(["A", ".25", "-.125", ".25", "-.125", "0", "-.125"]);
  });

  it("line type tokenizer strings", () => {
    const ltype = 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25';
    const result = [...linTokenizer(ltype)];
    expect(result).toEqual([
      "A",
      ".5",
      "-.2",
      '["GAS"',
      "STANDARD",
      "S=.1",
      "U=0.0",
      "X=-0.1",
      "Y=-.05]",
      "-.25",
    ]);
  });

  it("line type tokenizer string with comma", () => {
    const ltype = 'A, "TEXT, TEXT", 0';
    const result = [...linTokenizer(ltype)];
    expect(result).toEqual(["A", '"TEXT, TEXT"', "0"]);
  });

  it("line type tokenizer shapes", () => {
    // A,.25,-.1,[BOX,ltypeshp.shx,x=-.1,s=.1],-.1,1 replacing BOX by shape index 132
    const ltype = "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1";
    const result = [...linTokenizer(ltype)];
    expect(result).toEqual([
      "A",
      ".25",
      "-.1",
      "[132",
      "ltypeshp.shx",
      "x=-.1",
      "s=.1]",
      "-.1",
      "1",
    ]);
  });

  it("line type parser just numbers", () => {
    const ltype = "A,.25,-.125,.25,-.125,0,-.125";
    const result = linParser(ltype);
    expect(result).toEqual(["A", 0.25, -0.125, 0.25, -0.125, 0, -0.125]);
  });

  it("line type parser strings", () => {
    const ltype = 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25';
    const result = linParser(ltype);
    expect(result).toEqual([
      "A",
      0.5,
      -0.2,
      ["TEXT", "GAS", "STANDARD", "s", 0.1, "u", 0.0, "x", -0.1, "y", -0.05],
      -0.25,
    ]);
  });

  it("line type parser shape", () => {
    // A,.25,-.1,[BOX,ltypeshp.shx,x=-.1,s=.1],-.1,1 replacing BOX by shape index 132
    const ltype = "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1";
    const result = linParser(ltype);
    expect(result).toEqual([
      "A",
      0.25,
      -0.1,
      ["SHAPE", 132, "ltypeshp.shx", "x", -0.1, "s", 0.1],
      -0.1,
      1,
    ]);
  });

  it("lin compiler floats", () => {
    const ltype = "A,.25,-.125,.25,-.125,0,-.125";
    const result = linCompiler(ltype);
    const expected: Array<[number, number]> = [
      [49, 0.25],
      [49, -0.125],
      [49, 0.25],
      [49, -0.125],
      [49, 0],
      [49, -0.125],
    ];
    expect(result.length).toBe(expected.length);
    result.forEach((tag, i) => {
      expectTag(tag as DXFTag, expected[i]![0], expected[i]![1]);
    });
  });

  it("lin compiler strings", () => {
    const ltype = 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25';
    const result = linCompiler(ltype);
    expectTag(result[0] as DXFTag, 49, 0.5);
    expectTag(result[1] as DXFTag, 49, -0.2);
    const text = result[2] as ComplexLineTypePart;
    expect(text.type).toBe("TEXT");
    expect(text.value).toBe("GAS");
    expect(text.font).toBe("STANDARD");
    expectTag(text.tags[0]!, 46, 0.1);
    expectTag(text.tags[1]!, 50, 0);
    expectTag(text.tags[2]!, 44, -0.1);
    expectTag(text.tags[3]!, 45, -0.05);
    expectTag(result[3] as DXFTag, 49, -0.25);
  });

  it("lin compiler shape", () => {
    // A,.25,-.1,[BOX,ltypeshp.shx,x=-.1,s=.1],-.1,1 replacing BOX by shape index 132
    const ltype = "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1";
    const result = linCompiler(ltype);
    expectTag(result[0] as DXFTag, 49, 0.25);
    expectTag(result[1] as DXFTag, 49, -0.1);
    const text = result[2] as ComplexLineTypePart;
    expect(text.type).toBe("SHAPE");
    expect(text.value).toBe(132);
    expect(text.font).toBe("ltypeshp.shx");
    expectTag(text.tags[0]!, 46, 0.1);
    expectTag(text.tags[1]!, 50, 0.0);
    expectTag(text.tags[2]!, 44, -0.1);
    expectTag(text.tags[3]!, 45, 0.0);
    expectTag(result[3] as DXFTag, 49, -0.1);
    expectTag(result[4] as DXFTag, 49, 1);
  });

  it("tags from complex text", () => {
    const ltype = 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25';
    const result = linCompiler(ltype);
    const cxPart = result[2];
    expect(cxPart).toBeInstanceOf(ComplexLineTypePart);
    const part = cxPart as ComplexLineTypePart;
    expect(part.type).toBe("TEXT");
    const tags = part.complexLtypeTags(null);
    expectTag(tags[0]!, 74, 2);
    expectTag(tags[1]!, 75, 0);
    expectTag(tags[2]!, 340, "0"); // default handle without a DXF document
    expectTag(tags[3]!, 46, 0.1); // s
    expectTag(tags[4]!, 50, 0); // r
    expectTag(tags[5]!, 44, -0.1); // x
    expectTag(tags[6]!, 45, -0.05); // y
    expectTag(tags[7]!, 9, "GAS");
  });

  it("tags from complex shape", () => {
    const ltype = "A,.25,-.1,[132,ltypeshp.shx,x=-.1,s=.1],-.1,1";
    const result = linCompiler(ltype);
    const cxPart = result[2];
    expect(cxPart).toBeInstanceOf(ComplexLineTypePart);
    const part = cxPart as ComplexLineTypePart;
    expect(part.type).toBe("SHAPE");
    const tags = part.complexLtypeTags(null);
    expectTag(tags[0]!, 74, 4);
    expectTag(tags[1]!, 75, 132); // shape index
    expectTag(tags[2]!, 340, "0"); // default handle with a DXF document
    expectTag(tags[3]!, 46, 0.1); // s
    expectTag(tags[4]!, 50, 0.0); // r
    expectTag(tags[5]!, 44, -0.1); // x
    expectTag(tags[6]!, 45, 0.0); // y
  });

  // PORT: needs ezdxf.new() (Drawing + tables + linetypes.new + style handles),
  // not ported until phase 4.
  it.skip("new table entry has text style handle (needs Drawing, phase 4)", () => {
    // import ezdxf
    // doc = ezdxf.new("R2013")
    // ltype = doc.linetypes.new("GASLEITUNG2", dxfattribs={
    //   "description": "Gasleitung2 ----GAS----GAS----GAS----GAS----GAS----GAS--",
    //   "length": 1,
    //   "pattern": 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25',
    // })
    // style_handle = ltype.pattern_tags.get_style_handle()
    // assert style_handle == doc.styles.get("Standard").dxf.handle
  });
});
