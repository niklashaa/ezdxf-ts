// Ported from ezdxf/tests/test_05_tools/test_520_mtext_context.py
//
// PORT: upstream compares contexts with `==`/`!=` (via a tuple __hash__); here
// MTextContext exposes `isEqual`. `p.rgb = (0, 1, 2)` becomes `new RGB(0, 1, 2)`.
import { describe, it, expect } from "vitest";
import { MTextParagraphAlignment } from "../../src/enums.js";
import { MTextContext, ParagraphProperties } from "../../src/tools/text.js";
import { RGB } from "../../src/colors.js";

it("underline", () => {
  const p = new MTextContext();
  expect(p.underline).toBe(false);
  p.underline = true;
  expect(p.underline).toBe(true);
});

it("strike", () => {
  const p = new MTextContext();
  expect(p.strikeThrough).toBe(false);
  p.strikeThrough = true;
  expect(p.strikeThrough).toBe(true);
});

it("overstrike", () => {
  const p = new MTextContext();
  expect(p.overline).toBe(false);
  p.overline = true;
  expect(p.overline).toBe(true);
});

it("copy", () => {
  const p = new MTextContext();
  p.underline = true;
  const p2 = p.copy();
  p2.underline = false;
  expect(p.isEqual(p2)).toBe(false);
});

it("equality", () => {
  const p = new MTextContext();
  p.underline = true;
  const p2 = new MTextContext();
  p2.underline = true;
  expect(p.isEqual(p2)).toBe(true);
});

it("set aci", () => {
  const p = new MTextContext();
  p.rgb = new RGB(0, 1, 2);
  p.aci = 7;
  expect(p.aci).toBe(7);
  expect(p.rgb).toBeNull(); // should reset rgb value
});

describe("TestParagraphPropertiesToString", () => {
  it("default properties", () => {
    expect(new ParagraphProperties().tostring()).toBe("");
  });

  it("indent first line", () => {
    expect(new ParagraphProperties(2).tostring()).toBe("\\pxi2;");
  });

  it("indent paragraph left", () => {
    expect(new ParagraphProperties(0, 3).tostring()).toBe("\\pxl3;");
  });

  it("indent paragraph right", () => {
    expect(new ParagraphProperties(0, 0, 4).tostring()).toBe("\\pxr4;");
  });

  it("center alignment without indentation", () => {
    expect(
      new ParagraphProperties(
        0,
        0,
        0,
        MTextParagraphAlignment.CENTER,
      ).tostring(),
    ).toBe("\\pxqc;");
  });

  it("center alignment with indentation", () => {
    // always a "," after indentations
    expect(
      new ParagraphProperties(
        2.5,
        0,
        0,
        MTextParagraphAlignment.CENTER,
      ).tostring(),
    ).toBe("\\pxi2.5,qc;");
  });

  it("one tab stop", () => {
    const p = new ParagraphProperties(0, 0, 0, MTextParagraphAlignment.DEFAULT, [1]);
    expect(p.tostring()).toBe("\\pxt1;");
  });

  it("multiple tab stops", () => {
    const p = new ParagraphProperties(0, 0, 0, MTextParagraphAlignment.DEFAULT, [
      1, 2, 3,
    ]);
    expect(p.tostring()).toBe("\\pxt1,2,3;");
  });

  it("different kinds of tab stops", () => {
    const p = new ParagraphProperties(0, 0, 0, MTextParagraphAlignment.DEFAULT, [
      1,
      "c2",
      "r3.7",
    ]);
    expect(p.tostring()).toBe("\\pxt1,c2,r3.7;");
  });

  it("indentation and multiple tab stops", () => {
    const p = new ParagraphProperties(1, 0, 0, MTextParagraphAlignment.DEFAULT, [
      1, 2, 3,
    ]);
    // always a "," after indentations
    expect(p.tostring()).toBe("\\pxi1,t1,2,3;");
  });

  it("justified alignment and multiple tab stops", () => {
    const p = new ParagraphProperties(
      0,
      0,
      0,
      MTextParagraphAlignment.JUSTIFIED,
      [1, 2, 3],
    );
    expect(p.tostring()).toBe("\\pxqj,t1,2,3;");
  });
});
