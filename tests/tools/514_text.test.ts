// Ported from ezdxf/tests/test_05_tools/test_514_text.py
//
// PORT NOTES
// - `MonospaceFont`/`FontMeasurements` live in `ezdxf.fonts` (not ported, phase
//   6). They are simple pure-math measurement helpers, so a minimal test-local
//   implementation is provided here (matching upstream MonospaceFont exactly)
//   rather than skipping every TextLine / estimate test.
// - `TestIsTextVerticalStacked` needs real entities + a Drawing (ezdxf.new()),
//   which are not ported yet -> `it.skip`.
// - `test_plain_text` uses one `Text.new(...).plain_text()` assertion; that one
//   line is entity-dependent and omitted (noted inline). The rest is ported.
import { describe, it, expect } from "vitest";
import {
  TextLine,
  plainText,
  caretDecode,
  escapeDxfLineEndings,
  replaceNonPrintableCharacters,
  splitMtextString,
  textWrap,
  fastPlainMtext,
  plainMtext,
  hasInlineFormattingCodes,
  isUpsideDownTextAngle,
  uprightTextAngle,
  estimateMtextContentExtents,
  setEstimationSafetyFactor,
  resetEstimationSafetyFactor,
  validTextHeight,
  type AbstractFont,
  type FontMeasurements,
} from "../../src/tools/text.js";
import { TextEntityAlignment } from "../../src/enums.js";
import { Vec3, type UVec } from "../../src/math/vector.js";
import * as constMod from "../../src/lldxf/const.js";
import { expectApprox } from "../helpers.js";

// --- test-local fonts stubs (PORT: mirror ezdxf.fonts.MonospaceFont) ---------
class TestFontMeasurements implements FontMeasurements {
  constructor(
    readonly baseline: number,
    readonly capHeight: number,
    readonly xHeight: number,
    readonly descenderHeight: number,
  ) {}

  scale(factor = 1.0): FontMeasurements {
    return new TestFontMeasurements(
      this.baseline * factor,
      this.capHeight * factor,
      this.xHeight * factor,
      this.descenderHeight * factor,
    );
  }

  get capTop(): number {
    return this.baseline + this.capHeight;
  }
  get bottom(): number {
    return this.baseline - this.descenderHeight;
  }
  get totalHeight(): number {
    return this.capHeight + this.descenderHeight;
  }
}

class MonospaceFont implements AbstractFont {
  readonly measurements: FontMeasurements;
  private _widthFactor: number;
  private _spaceWidth: number;

  constructor(
    capHeight: number,
    widthFactor = 1.0,
    baseline = 0,
    descenderFactor = 0.333, // DESCENDER_FACTOR
    xHeightFactor = 0.666, // X_HEIGHT_FACTOR
  ) {
    this.measurements = new TestFontMeasurements(
      baseline,
      capHeight,
      capHeight * xHeightFactor,
      capHeight * descenderFactor,
    );
    this._widthFactor = Math.abs(widthFactor);
    this._spaceWidth = this.measurements.capHeight * this._widthFactor;
  }

  textWidth(text: string): number {
    return this.textWidthEx(text, this.measurements.capHeight, this._widthFactor);
  }

  textWidthEx(text: string, capHeight: number, widthFactor = 1.0): number {
    return text.length * capHeight * widthFactor;
  }

  spaceWidth(): number {
    return this._spaceWidth;
  }
}

function expectVec3List(actual: Vec3[], expected: readonly UVec[]): void {
  expect(actual.length).toBe(expected.length);
  actual.forEach((v, i) => {
    expect(v.isEqual(expected[i]!), `index ${i}: ${v} != ${expected[i]}`).toBe(true);
  });
}

function makeFont(): MonospaceFont {
  return new MonospaceFont(2.5, 1.0, 0, 0.333);
}
function makeTextLine(): TextLine {
  return new TextLine("text", makeFont());
}

describe("TestTextLine", () => {
  it("text width and height", () => {
    const textLine = makeTextLine();
    expect(textLine.width).toBe(10);
    expect(textLine.height).toBe(2.5 * 1.333); // 1 + descender factor
  });

  it("shrink to fit", () => {
    const textLine = makeTextLine();
    textLine.stretch(TextEntityAlignment.FIT, new Vec3(0, 0), new Vec3(5, 0)); // 50% shrink
    expect(textLine.width).toBe(5.0); // should shrink width
    // cap height * 1.333 = 3.3325
    expect(textLine.height).toBe(3.3325); // should not shrink height
  });

  it("stretch to aligned", () => {
    const textLine = makeTextLine();
    textLine.stretch(TextEntityAlignment.ALIGNED, new Vec3(0, 0), new Vec3(15, 0));
    expect(textLine.width).toBe(15.0); // should stretch width
    // cap height * 1.333 * 1.5 = 4.99875
    expect(textLine.height).toBe(4.99875); // should stretch height
  });

  it("baseline vertices left aligned", () => {
    const textLine = makeTextLine();
    expectVec3List(textLine.baselineVertices(new Vec3(0, 0)), [
      new Vec3(0, 0),
      new Vec3(10, 0),
    ]);
  });

  it("baseline vertices center aligned", () => {
    const textLine = makeTextLine();
    expectVec3List(textLine.baselineVertices(new Vec3(0, 0), constMod.CENTER), [
      new Vec3(-5, 0),
      new Vec3(5, 0),
    ]);
  });

  it("baseline vertices right aligned", () => {
    const textLine = makeTextLine();
    expectVec3List(textLine.baselineVertices(new Vec3(0, 0), constMod.RIGHT), [
      new Vec3(-10, 0),
      new Vec3(0, 0),
    ]);
  });

  it("corner vertices baseline aligned", () => {
    const textLine = makeTextLine();
    const fm = textLine.fontMeasurements();
    const top = fm.capHeight;
    const bottom = -fm.descenderHeight;
    expectVec3List(
      textLine.cornerVertices(new Vec3(0, 0), 0, constMod.BASELINE),
      [
        new Vec3(0, bottom),
        new Vec3(10, bottom),
        new Vec3(10, top),
        new Vec3(0, top),
      ],
    );
  });

  it("corner vertices top aligned", () => {
    const textLine = makeTextLine();
    const bottom = -textLine.height;
    expectVec3List(textLine.cornerVertices(new Vec3(0, 0), 0, constMod.TOP), [
      new Vec3(0, bottom),
      new Vec3(10, bottom),
      new Vec3(10, 0),
      new Vec3(0, 0),
    ]);
  });

  it("corner vertices bottom aligned", () => {
    const textLine = makeTextLine();
    const top = textLine.height;
    expectVec3List(textLine.cornerVertices(new Vec3(0, 0), 0, constMod.BOTTOM), [
      new Vec3(0, 0),
      new Vec3(10, 0),
      new Vec3(10, top),
      new Vec3(0, top),
    ]);
  });

  it("corner vertices middle aligned", () => {
    const textLine = makeTextLine();
    const fm = textLine.fontMeasurements();
    const top = fm.capHeight / 2;
    const bottom = -(fm.descenderHeight + top);
    expectVec3List(textLine.cornerVertices(new Vec3(0, 0), 0, constMod.MIDDLE), [
      new Vec3(0, bottom),
      new Vec3(10, bottom),
      new Vec3(10, top),
      new Vec3(0, top),
    ]);
  });
});

describe("TestTextLineTransformation", () => {
  it("empty input", () => {
    expect(TextLine.transform2d([])).toEqual([]);
  });

  it.each([
    [0, 0],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ])("translation (%d, %d)", (lx, ly) => {
    const location: [number, number] = [lx, ly];
    const v: [number, number][] = [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const vertices = TextLine.transform2d(v, location);
    for (let index = 0; index < v.length; index++) {
      expect(vertices[index]!.isEqual(new Vec3(location).add(v[index]!))).toBe(true);
    }
  });

  it.each([0, Math.PI / 2, Math.PI / 4, -Math.PI / 2, -Math.PI / 4])(
    "rotate %f",
    (angle) => {
      const vertices = TextLine.transform2d(
        [
          [1, 0],
          [2, 0],
        ],
        undefined,
        undefined,
        angle,
      );
      expect(vertices[0]!.isEqual([Math.cos(angle), Math.sin(angle)])).toBe(true);
      expect(
        vertices[1]!.isEqual([Math.cos(angle) * 2, Math.sin(angle) * 2]),
      ).toBe(true);
    },
  );

  it.each([
    [0, 2, 0],
    [1, 2, 2],
    [2, 2, 4],
    [2, -1, -2],
    [2, -2, -4],
  ])("scale x (x=%d, scale=%d)", (x, scale, expected) => {
    const vertices = TextLine.transform2d(
      [new Vec3(x, 0), new Vec3(x, 1), new Vec3(x, -1)],
      undefined,
      undefined,
      undefined,
      [scale, 1],
    );
    expect(vertices[0]!.isEqual([expected, 0])).toBe(true);
    expect(vertices[1]!.isEqual([expected, 1])).toBe(true);
    expect(vertices[2]!.isEqual([expected, -1])).toBe(true);
  });

  it.each([
    [0, 2, 0],
    [1, 2, 2],
    [2, 2, 4],
    [2, -1, -2],
    [2, -2, -4],
  ])("scale y (y=%d, scale=%d)", (y, scale, expected) => {
    const vertices = TextLine.transform2d(
      [new Vec3(0, y), new Vec3(1, y), new Vec3(-1, y)],
      undefined,
      undefined,
      undefined,
      [1, scale],
    );
    expect(vertices[0]!.isEqual([0, expected])).toBe(true);
    expect(vertices[1]!.isEqual([1, expected])).toBe(true);
    expect(vertices[2]!.isEqual([-1, expected])).toBe(true);
  });

  it("oblique", () => {
    const oblique = Math.PI / 4; // 45 deg
    const vertices = TextLine.transform2d(
      [new Vec3(0, 0), new Vec3(0, 1), new Vec3(0, -1), new Vec3(10, 1)],
      undefined,
      undefined,
      undefined,
      undefined,
      oblique,
    );
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[1]!.isclose([1, 1])).toBe(true);
    expect(vertices[2]!.isclose([-1, -1])).toBe(true);
    expect(vertices[3]!.isclose([11, 1])).toBe(true);
  });
});

it("plain text", () => {
  expect(plainText("%%C")).toBe("Ø"); // alt-0216
  expect(plainText("%%D")).toBe("°"); // alt-0176
  expect(plainText("%%P")).toBe("±"); // alt-0177
  // underline
  expect(plainText("%%u")).toBe("");
  expect(plainText("%%utext%%u")).toBe("text");
  // overline
  expect(plainText("%%o")).toBe("");
  // strike through
  expect(plainText("%%k")).toBe("");

  // single %
  expect(plainText("%u%d%")).toBe("%u%d%");
  // PORT: `Text.new(...).plain_text() == "45°"` omitted (needs entities, phase 5).

  expect(plainText("abc^a")).toBe("abc!");
  expect(plainText("abc^Jdef")).toBe("abcdef");
  expect(plainText("abc^@def")).toBe("abc\0def");
});

it("caret decode", () => {
  expect(caretDecode("")).toBe("");
  expect(caretDecode("^")).toBe("^"); // no match
  expect(caretDecode("^ ")).toBe("^");
  expect(caretDecode("abc")).toBe("abc");
  expect(caretDecode("ab\\Pc")).toBe("ab\\Pc");
  expect(caretDecode("1^J\\P2")).toBe("1\n\\P2");
  expect(caretDecode("1^J2")).toBe("1\n2");
  expect(caretDecode("1^M2")).toBe("1\r2");
  expect(caretDecode("1^M^J2")).toBe("1\r\n2");
  expect(caretDecode("1^J^M2")).toBe("1\n\r2");
  expect(caretDecode("abc^ def")).toBe("abc^def");
  expect(caretDecode("abc^Idef")).toBe("abc\tdef");
  expect(caretDecode("abc^adef")).toBe("abc!def");
  expect(caretDecode("abc^ddef")).toBe("abc$def");
  expect(caretDecode("abc^zdef")).toBe("abc:def");
  expect(caretDecode("abc^@def")).toBe("abc\0def");
  expect(caretDecode("abc^^def")).toBe("abc\x1edef");
});

it("dxf escape line endings", () => {
  expect(escapeDxfLineEndings("\\P test")).toBe("\\P test");
  expect(escapeDxfLineEndings("abc\ndef")).toBe("abc\\Pdef");
  expect(escapeDxfLineEndings("abc\rdef")).toBe("abcdef"); // a single '\r' is ignored
  expect(escapeDxfLineEndings("abc\r\ndef")).toBe("abc\\Pdef"); // '\r\n' is one newline
});

it("replace non printable", () => {
  expect(replaceNonPrintableCharacters("abc")).toBe("abc");
  expect(replaceNonPrintableCharacters("abc def")).toBe("abc def");
  expect(replaceNonPrintableCharacters("abc \tdef")).toBe("abc \tdef");
  expect(replaceNonPrintableCharacters("abc\0def")).toBe("abc▯def");
  expect(replaceNonPrintableCharacters("abc\0def", " ")).toBe("abc def");
});

it("plain mtext removes formatting (fast)", () => {
  const rawText = String.raw`\A1;Das ist eine MText\PZeile mit {\LFormat}ierung\Pänder die Farbe\P\pi-7.5,l7.5,t7.5;1.^INummerierung\P2.^INummerierung\P\pi0,l0,tz;\P{\H0.7x;\S1/2500;}  ein Bruch`;
  const expected =
    "Das ist eine MText\nZeile mit Formatierung\nänder die Farbe\n" +
    "1.\tNummerierung\n2.\tNummerierung\n\n1/2500  ein Bruch";
  // Includes caret decoding!
  expect(fastPlainMtext(rawText)).toBe(expected);
  expect(fastPlainMtext("\\:")).toBe("\\:"); // invalid escape code is printed verbatim
});

it("plain mtext2 removes formatting (plain)", () => {
  const rawText = String.raw`\A1;Das ist eine MText\PZeile mit {\LFormat}ierung\Pänder die Farbe\P\pi-7.5,l7.5,t7.5;1.^INummerierung\P2.^INummerierung\P\pi0,l0,tz;\P{\H0.7x;\S1/2500;}  ein Bruch`;
  const expected =
    "Das ist eine MText\nZeile mit Formatierung\nänder die Farbe\n" +
    "1. Nummerierung\n2. Nummerierung\n\n1/2500  ein Bruch";
  expect(plainMtext(rawText, false, 1)).toBe(expected);
  expect(plainMtext("\\:\\;")).toBe("\\:\\;"); // invalid escape code is printed verbatim
});

it("remove commands without terminating semicolon", () => {
  // single letter commands do not need a trailing semicolon:
  expect(plainMtext("\\C1Text")).toBe("Text");
  expect(fastPlainMtext("\\C1Text")).toBe("\\C1Text"); // not the expected result
});

describe.each([
  ["fastPlainMtext", fastPlainMtext],
  ["plainMtext", plainMtext],
])("plain mtext decoding special chars (%s)", (_name, func) => {
  it("decodes special chars, leaves unknown codes", () => {
    expect(func("%%C")).toBe("Ø"); // alt-0216
    expect(func("%%D")).toBe("°"); // alt-0176
    expect(func("%%P")).toBe("±"); // alt-0177
    // formatting codes of TEXT are not supported in MTEXT
    // and unknown codes are rendered as they are:
    const s = "%%a%%u_%%U_%%k_%%K_%%o_%%O_%%z";
    expect(func(s)).toBe(s);
  });
});

describe("TestSplitMText", () => {
  const MTEXT_SHORT_STR = "0123456789";

  it("do not split at caret", () => {
    const chunks = splitMtextString("a".repeat(19) + "^Ixxx^", 20);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toBe("a".repeat(19));
    expect(chunks[1]).toBe("^Ixxx^");
  });

  it("split empty string", () => {
    expect(splitMtextString("", 20).length).toBe(0);
  });

  it("split short string", () => {
    const chunks = splitMtextString(MTEXT_SHORT_STR, 20);
    expect(chunks.length).toBe(1);
    expect(MTEXT_SHORT_STR).toBe(chunks[0]);
  });

  it("split long string", () => {
    const chunks = splitMtextString(MTEXT_SHORT_STR.repeat(3), 20);
    expect(chunks.length).toBe(2);
    expect(MTEXT_SHORT_STR.repeat(2)).toBe(chunks[0]);
    expect(MTEXT_SHORT_STR).toBe(chunks[1]);
  });

  it("split longer string", () => {
    const chunks = splitMtextString(MTEXT_SHORT_STR.repeat(4), 20);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toBe(MTEXT_SHORT_STR.repeat(2));
    expect(chunks[1]).toBe(MTEXT_SHORT_STR.repeat(2));
  });
});

it("text wrapping", () => {
  const getTextWidth = (s: string): number => s.length;

  expect(textWrap("", 0, getTextWidth)).toEqual([]);
  expect(textWrap("   \n    ", 1, getTextWidth)).toEqual([]);

  expect(textWrap("abc", 0, getTextWidth)).toEqual(["abc"]);
  expect(textWrap(" abc", 6, getTextWidth)).toEqual([" abc"]); // preserve leading spaces
  expect(textWrap("abc ", 1, getTextWidth)).toEqual(["abc"]); // do not wrap too long words
  expect(textWrap(" abc ", 6, getTextWidth)).toEqual([" abc"]); // remove trailing spaces

  expect(textWrap("abc\ndef", 1, getTextWidth)).toEqual(["abc", "def"]);
  expect(textWrap("   abc\ndef", 1, getTextWidth)).toEqual(["", "abc", "def"]);
  expect(textWrap("   abc\ndef", 6, getTextWidth)).toEqual(["   abc", "def"]);
  expect(textWrap("abc    \n    def", 1, getTextWidth)).toEqual(["abc", "def"]);

  expect(textWrap(" a ", 1, getTextWidth)).toEqual(["", "a"]);
  expect(textWrap("\na ", 2, getTextWidth)).toEqual(["", "a"]);
  expect(textWrap(" \na ", 1, getTextWidth)).toEqual(["", "a"]);
  expect(textWrap(" \n \n ", 1, getTextWidth)).toEqual([]);
  expect(textWrap(" \n \n a", 1, getTextWidth)).toEqual(["", "", "a"]);

  expect(textWrap("  abc", 6, getTextWidth)).toEqual(["  abc"]);
  expect(textWrap("  abc def", 6, getTextWidth)).toEqual(["  abc", "def"]);
  expect(textWrap("  abc def  ", 6, getTextWidth)).toEqual(["  abc", "def"]);
  expect(textWrap("  abc def", 1, getTextWidth)).toEqual(["", "abc", "def"]);
  expect(textWrap("  abc def", 6, getTextWidth)).toEqual(["  abc", "def"]);
});

describe.skip("TestIsTextVerticalStacked (needs entities + Drawing, phase 5)", () => {
  it("virtual text entity", () => {});
  it("standard text entity", () => {});
  it("stacked text entity", () => {});
  it("stacked mtext entity", () => {});
  it("raise type error for unsupported types", () => {});
});

describe("TestMTextContentHasInlineFormattingCodes", () => {
  it("line breaks is not an inline code", () => {
    expect(hasInlineFormattingCodes(String.raw`line\Pline`)).toBe(false);
  });
  it("non breaking space is not an inline code", () => {
    expect(hasInlineFormattingCodes(String.raw`line\~line`)).toBe(false);
  });
  it("inline formatting code", () => {
    expect(hasInlineFormattingCodes(String.raw`\Lline`)).toBe(true);
  });
  it("line break and inline formatting code", () => {
    expect(hasInlineFormattingCodes(String.raw`\Kline\Pline\k`)).toBe(true);
  });
});

it.each([95, 180, 265, -95, -180, -265])(
  "is upside down text angle (%d)",
  (a) => {
    expect(isUpsideDownTextAngle(a)).toBe(true);
  },
);

it.each([0, 90, 270, -90, -270])("is not upside down text angle (%d)", (a) => {
  expect(isUpsideDownTextAngle(a)).toBe(false);
});

it("flipping tolerance", () => {
  expect(isUpsideDownTextAngle(95.0, 3.0)).toBe(true);
  expect(isUpsideDownTextAngle(95.0, 5.0)).toBe(false);
  expect(isUpsideDownTextAngle(265.0, 3.0)).toBe(true);
  expect(isUpsideDownTextAngle(265.0, 5.0)).toBe(false);
});

it("upright text angle", () => {
  expect(uprightTextAngle(0.0)).toBe(0.0);
  expect(uprightTextAngle(90.0)).toBe(90.0);
  expect(uprightTextAngle(95.0)).toBe(275.0);
  expect(uprightTextAngle(180.0)).toBe(0.0);
  expect(uprightTextAngle(265.0)).toBe(85.0);
  expect(uprightTextAngle(270.0)).toBe(270.0);
});

describe("TestEstimateMTextContentExtents", () => {
  const font = (): MonospaceFont => new MonospaceFont(2.0, 1.0);

  it("empty text", () => {
    const [width, height] = estimateMtextContentExtents("", font());
    expect(height).toBe(0.0);
    expect(width).toBe(0.0);
  });

  it("more empty text", () => {
    const [width, height] = estimateMtextContentExtents("\n\n\n", font());
    expect(height).toBe(0.0);
    expect(width).toBe(0.0);
  });

  it("single line", () => {
    setEstimationSafetyFactor(1.0);
    const [width, height] = estimateMtextContentExtents("XXX", font());
    expect(height).toBe(2.0);
    expect(width).toBe(6.0);
    resetEstimationSafetyFactor();
  });

  it("many lines no line wrapping", () => {
    setEstimationSafetyFactor(1.0);
    const [width, height] = estimateMtextContentExtents("XXX\nYYYY\nZ", font());
    expectApprox(height, 8.668); // 3x line height + 2x spacing
    expect(width).toBe(8.0);
    resetEstimationSafetyFactor();
  });

  it("many lines with line wrapping", () => {
    setEstimationSafetyFactor(1.0);
    const [width, height] = estimateMtextContentExtents(
      "XXXXXXXXXXXX\nYYYY\nZ",
      font(),
      8.0,
    );
    expectApprox(height, 15.336); // 5x line height + 4x spacing
    expect(width).toBe(8.0);
    resetEstimationSafetyFactor();
  });

  it("estimation safety factor", () => {
    setEstimationSafetyFactor(1.01);
    const [width, height] = estimateMtextContentExtents("XXX", font());
    expect(height).toBe(2.0);
    expectApprox(width, 6.0 * 1.01);
    resetEstimationSafetyFactor();
  });
});

it("valid text height", () => {
  expect(validTextHeight(0.5)).toBe(0.5);
});

it("valid text height zero", () => {
  expect(validTextHeight(0)).toBeGreaterThan(0);
});
