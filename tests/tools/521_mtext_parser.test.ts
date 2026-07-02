// Ported from ezdxf/tests/test_05_tools/test_521_mtext_parser.py
//
// PORT NOTES
// - `list(MTextParser(...))` -> `[...new MTextParser(...)]`.
// - Context comparison `==`/`!=`/`is` -> `MTextContext.isEqual` / `toBe`.
// - `ctx.rgb == (r, g, b)` -> spread the RGB iterable to an array.
// - `ctx.paragraph == (...)` -> `ParagraphProperties.isEqual`.
import { describe, it, expect } from "vitest";
import { MTextParagraphAlignment } from "../../src/enums.js";
import {
  MTextParser,
  MTextToken,
  TokenType,
  ParagraphProperties,
} from "../../src/tools/text.js";

function parse(content: string, yieldProps = false): MTextToken[] {
  return [...new MTextParser(content, null, yieldProps)];
}
function tokenTypes(tokens: MTextToken[]): TokenType[] {
  return tokens.map((t) => t.type);
}
function tokenData(tokens: MTextToken[]): unknown[] {
  return tokens.map((t) => t.data);
}

describe("TestMTextContentParsing", () => {
  it("parse plain text", () => {
    const tokens = parse("word1 word2 word3");
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.SPACE,
      TokenType.WORD,
      TokenType.SPACE,
      TokenType.WORD,
    ]);
    expect(tokenData(tokens)).toEqual(["word1", null, "word2", null, "word3"]);
  });

  it("three adjacent spaces", () => {
    const tokens = parse("   ");
    expect(tokenTypes(tokens)).toEqual([
      TokenType.SPACE,
      TokenType.SPACE,
      TokenType.SPACE,
    ]);
  });

  it("non breaking space", () => {
    const tokens = parse(String.raw`word\~word`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.NBSP,
      TokenType.WORD,
    ]);
  });

  it("space and adjacent non breaking space", () => {
    const tokens = parse(String.raw`word \~ word`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.SPACE,
      TokenType.NBSP,
      TokenType.SPACE,
      TokenType.WORD,
    ]);
  });

  it("tabulator caret I", () => {
    const tokens = parse(String.raw`word^Iword`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.TABULATOR,
      TokenType.WORD,
    ]);
    expect(tokenData(tokens)).toEqual(["word", null, "word"]);
  });

  it("new paragraph caret J", () => {
    const tokens = parse(String.raw`word^Jword`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.NEW_PARAGRAPH,
      TokenType.WORD,
    ]);
    expect(tokenData(tokens)).toEqual(["word", null, "word"]);
  });

  it("replace caret chars by space", () => {
    const tokens = parse(String.raw`word^Mword`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.SPACE,
      TokenType.WORD,
    ]);
    expect(tokenData(tokens)).toEqual(["word", null, "word"]);
  });

  it("escaped letters building words", () => {
    const tokens = parse(String.raw`\\\{\} \\\{\}`);
    expect(tokenTypes(tokens)).toEqual([
      TokenType.WORD,
      TokenType.SPACE,
      TokenType.WORD,
    ]);
    expect(tokenData(tokens)).toEqual([String.raw`\{}`, null, String.raw`\{}`]);
  });

  it("invalid escaped letters printed verbatim", () => {
    // The parser ends the previous word at a backslash. Therefore "\:\;"
    // returns two tokens!
    const w1 = String.raw`\:`;
    const w2 = String.raw`\;`;
    const tokens = parse(w1 + w2);
    const [t0, t1] = tokens;
    expect(t0!.type).toBe(TokenType.WORD);
    expect(t0!.data).toBe(w1);
    expect(t1!.type).toBe(TokenType.WORD);
    expect(t1!.data).toBe(w2);
  });

  it("single new paragraph token", () => {
    expect(tokenTypes(parse(String.raw`\P`))).toEqual([TokenType.NEW_PARAGRAPH]);
  });

  it("new paragraph token in usual context", () => {
    expect(tokenTypes(parse(String.raw`word\Pword`))).toEqual([
      TokenType.WORD,
      TokenType.NEW_PARAGRAPH,
      TokenType.WORD,
    ]);
  });

  it("single new column token", () => {
    expect(tokenTypes(parse(String.raw`\N`))).toEqual([TokenType.NEW_COLUMN]);
  });

  it("grouping chars do not yield tokens", () => {
    expect(tokenTypes(parse("{word{word}}"))).toEqual([
      TokenType.WORD,
      TokenType.WORD,
    ]);
  });

  it("parser does not check valid grouping", () => {
    expect(parse("{{{}").length).toBe(0);
  });

  it("wrap at dimline", () => {
    expect(tokenTypes(parse(String.raw`1\X2`))).toEqual([
      TokenType.WORD,
      TokenType.WRAP_AT_DIMLINE,
      TokenType.WORD,
    ]);
  });

  it("decode special encodings", () => {
    const token = parse("%%c%%d%%p%%C%%D%%P")[0]!;
    expect(token.data).toBe("Ø°±Ø°±");
  });

  it("unknown special encodings", () => {
    // underline codes in TEXT are not supported in MTEXT:
    const token = parse("%%a%%uTEXT%%u%%z")[0]!;
    expect(token.data).toBe("%%a%%uTEXT%%u%%z");
  });

  it("percent sign usage", () => {
    const token = parse("%_%%_%%%_%%%%")[0]!;
    expect(token.data).toBe("%_%%_%%%_%%%%");
  });
});

describe("TestParsingFractions", () => {
  it("simple horizontal fraction", () => {
    expect(parse("\\S1/2;")[0]!.data).toEqual(["1", "2", "/"]);
  });

  it("simple diagonal fraction", () => {
    expect(parse("\\S1#2;")[0]!.data).toEqual(["1", "2", "#"]);
  });

  it("simple limit style fraction", () => {
    expect(parse("\\S1^ 2;")[0]!.data).toEqual(["1", "2", "^"]);
  });

  it("without terminator parsing until end of string", () => {
    expect(parse("\\S1/2")[0]!.data).toEqual(["1", "2", "/"]);
  });

  it.each([..."AIJMZ"])(
    "replace all caret encoded chars by space (%s)",
    (char) => {
      const token = parse(`\\S\\^${char}^ 2;`)[0]!;
      expect(token.data).toEqual([" ", "2", "^"]);
    },
  );

  it("escape terminator char", () => {
    expect(parse("\\S1\\;/2;")[0]!.data).toEqual(["1;", "2", "/"]);
  });

  it("escape backslash char", () => {
    expect(parse("\\S\\\\1/\\\\2;")[0]!.data).toEqual(["\\1", "\\2", "/"]);
  });

  it("escape stacking type char", () => {
    expect(parse("\\S1\\/2;")[0]!.data).toEqual(["1/2", "", ""]);
    expect(parse("\\S1\\#2;")[0]!.data).toEqual(["1#2", "", ""]);
  });

  it("escape caret char", () => {
    expect(parse("\\S1\\^ 2;")[0]!.data).toEqual(["1^2", "", ""]);
  });

  it("escape caret new line", () => {
    expect(parse("\\S\\^J^ 2;")[0]!.data).toEqual([" ", "2", "^"]);
  });

  it("remove backslash escape char", () => {
    expect(parse("\\S\\N^ \\P;")[0]!.data).toEqual(["N", "P", "^"]);
  });

  it("preserve second stacking type char", () => {
    expect(parse("\\S1/2/3;")[0]!.data).toEqual(["1", "2/3", "/"]);
    expect(parse("\\S1#2/3;")[0]!.data).toEqual(["1", "2/3", "#"]);
  });

  it("preserve second caret char", () => {
    expect(parse("\\S1^ 2^ 3;")[0]!.data).toEqual(["1", "2^3", "^"]);
  });

  it("parse without stacking type char", () => {
    expect(parse("\\S123;")[0]!.data).toEqual(["123", "", ""]);
  });

  it("next word after stacking", () => {
    const tokens = parse("\\S1/2;word");
    expect(tokenTypes(tokens)).toEqual([TokenType.STACK, TokenType.WORD]);
    expect(tokens[1]!.data).toBe("word");
  });

  it("next semi colon after stacking", () => {
    const tokens = parse("\\S1/2;;");
    expect(tokenTypes(tokens)).toEqual([TokenType.STACK, TokenType.WORD]);
    expect(tokens[1]!.data).toBe(";");
  });

  it.each([
    String.raw`word\p______;word`,
    String.raw`word\f______;word`,
    String.raw`word\F______;word`,
  ])("extraction of expression (%s)", (expr) => {
    const tokens = parse(expr);
    expect(tokenTypes(tokens)).toEqual([TokenType.WORD, TokenType.WORD]);
    expect(tokenData(tokens)).toEqual(["word", "word"]);
  });
});

describe("TestMTextContextParsing", () => {
  it("switch underline on", () => {
    const tokens = parse(String.raw`\Lword`);
    expect(tokens.length).toBe(1); // property changes should not yield tokens
    expect(tokens[0]!.ctx.underline).toBe(true);
  });

  it("switch underline on off for multiple words", () => {
    const tokens = parse(String.raw`\Lword\l \Lword\l \Lword\l`);
    expect(tokens.length).toBe(5);
    expect(tokens[0]!.ctx.underline).toBe(true);
    expect(tokens[1]!.ctx.underline).toBe(false);
    expect(tokens[2]!.ctx.underline).toBe(true);
    expect(tokens[3]!.ctx.underline).toBe(false);
    expect(tokens[4]!.ctx.underline).toBe(true);
  });

  it("consecutive tokens get the same context objects if unchanged", () => {
    const [t0, t1, t2] = parse(String.raw`\Lword word`);
    expect(t0!.ctx).toBe(t1!.ctx);
    expect(t0!.ctx.isEqual(t1!.ctx)).toBe(true);
    expect(t1!.ctx).toBe(t2!.ctx);
    expect(t1!.ctx.isEqual(t2!.ctx)).toBe(true);
  });

  it("switch underline on off creates different context objects", () => {
    const [t0, t1] = parse(String.raw`\Lword\lword`);
    expect(t0!.ctx.underline).toBe(true);
    expect(t1!.ctx.underline).toBe(false);
    expect(t0!.ctx.isEqual(t1!.ctx)).toBe(false);
  });

  it("switch overline on off", () => {
    const mp = new MTextParser(String.raw`\Oword\o`);
    const tokens = [...mp];
    expect(tokens.length).toBe(1);
    const t0 = tokens[0]!;
    // attribute context store the final context
    const finalCtx = mp.ctx;
    expect(t0.ctx.overline).not.toBe(finalCtx.overline);
    expect(t0.ctx.isEqual(finalCtx)).toBe(false);
  });

  it("switch strike through on off", () => {
    const mp = new MTextParser(String.raw`\Kword word\k`);
    const tokens = [...mp];
    const [, , t2] = tokens;
    const finalCtx = mp.ctx;
    expect(t2!.ctx.strikeThrough).not.toBe(finalCtx.strikeThrough);
    expect(t2!.ctx.isEqual(finalCtx)).toBe(false);
  });

  it.each([
    ["\\L", "\\l", "underline"],
    ["\\K", "\\k", "strikeThrough"],
    ["\\O", "\\o", "overline"],
  ] as const)("switch stroke on off multiple times (%s)", (s, e, attr) => {
    const text = s + "word word" + e + " " + s + "word word" + e + " word";
    const mp = new MTextParser(text);
    const states = [...mp].map((t) => t.ctx[attr]);
    expect(states).toEqual([
      true, // 0
      true, // 1
      true, // 2
      false, // 3
      true, // 4
      true, // 5
      true, // 6
      false, // 7
      false, // 8
    ]);
  });

  it("context stack for grouping", () => {
    const [t0, t1, t2] = parse(String.raw`word{\Lword}word`);
    expect(t0!.ctx.underline).toBe(false);
    expect(t1!.ctx.underline).toBe(true);
    expect(t2!.ctx.underline).toBe(false);
    expect(t0!.ctx).not.toBe(t1!.ctx);
    expect(t0!.ctx).toBe(t2!.ctx); // initial context should be restored
  });

  it("bottom alignment with terminator", () => {
    const tokens = parse(String.raw`\A0;word`);
    expect(tokens.length).toBe(1);
    const t0 = tokens[0]!;
    expect(t0.data).toBe("word"); // terminator should be removed
    expect(t0.ctx.align).toBe(0);
  });

  it("middle alignment without terminator", () => {
    const tokens = parse(String.raw`\A10`);
    expect(tokens.length).toBe(1);
    expect(tokens[0]!.ctx.align).toBe(1);
  });

  it("top alignment without terminator", () => {
    const tokens = parse(String.raw`\A2word`);
    expect(tokens.length).toBe(1);
    expect(tokens[0]!.ctx.align).toBe(2);
  });

  it("alignment default value for invalid argument", () => {
    const tokens = parse(String.raw`\A3word`);
    expect(tokens.length).toBe(1);
    const t0 = tokens[0]!;
    expect(t0.ctx.align).toBe(0);
    expect(t0.data).toBe("word"); // invalid argument should be removed
  });

  it("font b0 i0", () => {
    const t0 = parse(String.raw`\fArial Narrow;word`)[0]!;
    const fontFace = t0.ctx.fontFace;
    expect(fontFace.family).toBe("Arial Narrow");
    expect(fontFace.style).toBe("Regular");
    expect(fontFace.weight).toBe(400);
  });

  it("font b1 i0", () => {
    const t0 = parse(String.raw`\fArial Narrow|b1;word`)[0]!;
    expect(t0.ctx.fontFace.weight).toBe(700);
  });

  it("font b0 i1", () => {
    const t0 = parse(String.raw`\fArial Narrow|i1;word`)[0]!;
    expect(t0.ctx.fontFace.style).toBe("Italic");
  });

  it("font b1 i1", () => {
    const t0 = parse(String.raw`\fArial Narrow|i1|b1;word`)[0]!;
    expect(t0.ctx.fontFace.style).toBe("Italic");
    expect(t0.ctx.fontFace.weight).toBe(700);
  });

  it("font uppercase command", () => {
    const t0 = parse(String.raw`\FArial Narrow;word`)[0]!;
    expect(t0.ctx.fontFace.family).toBe("Arial Narrow");
  });

  it("empty font command does not change font properties", () => {
    const [t0, t1] = parse(String.raw`\fArial;word\f;word`);
    expect(t0!.ctx.fontFace.family).toBe("Arial");
    expect(t0!.ctx.fontFace).toBe(t1!.ctx.fontFace);
  });

  it("empty font family name does not change font properties", () => {
    const [t0, t1] = parse(String.raw`\fArial;word\f|b1|i1;word`);
    expect(t0!.ctx.fontFace.family).toBe("Arial");
    expect(t0!.ctx.fontFace).toBe(t1!.ctx.fontFace);
  });

  it.each([
    String.raw`\H3`,
    String.raw`\H3;`,
    String.raw`\H+3`,
    String.raw`\H+3;`,
    String.raw`\H-3`, // ignore sign
    String.raw`\H-3;`, // ignore sign
    String.raw`\H0.3e1`,
    String.raw`\H0.3e1;`,
    String.raw`\H30e-1`,
    String.raw`\H30e-1;`,
    String.raw`\H.3e1`, // this does work in AutoCAD
    String.raw`\H.3e1;`, // this does work in AutoCAD
  ])("absolut height command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.capHeight).toBe(3);
  });

  it.each([
    String.raw`\H3x`,
    String.raw`\H3x;`,
    String.raw`\H+3x`,
    String.raw`\H+3x;`,
    String.raw`\H-3x`, // ignore sign
    String.raw`\H-3x;`, // ignore sign
    String.raw`\H0.3e1x`,
    String.raw`\H0.3e1x;`,
    String.raw`\H30e-1x`,
    String.raw`\H30e-1x;`,
    String.raw`\H.3e1x`, // this does work in AutoCAD
    String.raw`\H.3e1x;`, // this does work in AutoCAD
  ])("relative height command (%s)", (expr) => {
    const t1 = parse(String.raw`\H2;word` + expr + "word")[1]!;
    expect(t1.ctx.capHeight).toBe(6.0);
    expect(t1.data).toBe("word");
  });

  it.each([
    String.raw`\H`,
    String.raw`\H;`,
    String.raw`\Hx`,
    String.raw`\Hx;`,
    String.raw`\H1-2;`,
    String.raw`\H.`,
    String.raw`\H.;`,
  ])("invalid height command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.capHeight).toBe(1.0);
    // The important part: does not raise an exception.
  });

  it.each([
    String.raw`\W3`,
    String.raw`\W3;`,
    String.raw`\W+3`,
    String.raw`\W+3;`,
    String.raw`\W-3`, // ignore sign
    String.raw`\W-3;`, // ignore sign
    String.raw`\W0.3e1`,
    String.raw`\W0.3e1;`,
    String.raw`\W30e-1`,
    String.raw`\W30e-1;`,
  ])("absolut width command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.widthFactor).toBe(3);
  });

  it.each([
    String.raw`\W3x`,
    String.raw`\W3x;`,
    String.raw`\W+3x`,
    String.raw`\W+3x;`,
    String.raw`\W-3x`, // ignore sign
    String.raw`\W-3x;`, // ignore sign
    String.raw`\W0.3e1x`,
    String.raw`\W0.3e1x;`,
    String.raw`\W30e-1x`,
    String.raw`\W30e-1x;`,
  ])("relative width command (%s)", (expr) => {
    const t1 = parse(String.raw`\W2;word` + expr + "word")[1]!;
    expect(t1.ctx.widthFactor).toBe(6.0);
    expect(t1.data).toBe("word");
  });

  it.each([
    String.raw`\T3`,
    String.raw`\T3;`,
    String.raw`\T+3`,
    String.raw`\T+3;`,
    String.raw`\T-3`, // ignore sign
    String.raw`\T-3;`, // ignore sign
    String.raw`\T0.3e1`,
    String.raw`\T0.3e1;`,
    String.raw`\T30e-1`,
    String.raw`\T30e-1;`,
  ])("absolut char tracking command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.charTrackingFactor).toBe(3);
  });

  it.each([
    String.raw`\T3x`,
    String.raw`\T3x;`,
    String.raw`\T+3x`,
    String.raw`\T+3x;`,
    String.raw`\T-3x`, // ignore sign
    String.raw`\T-3x;`, // ignore sign
    String.raw`\T0.3e1x`,
    String.raw`\T0.3e1x;`,
    String.raw`\T30e-1x`,
    String.raw`\T30e-1x;`,
  ])("relative char tracking command (%s)", (expr) => {
    const t1 = parse(String.raw`\T2;word` + expr + "word")[1]!;
    expect(t1.ctx.charTrackingFactor).toBe(6.0);
    expect(t1.data).toBe("word");
  });

  it.each([
    String.raw`\Q3`,
    String.raw`\Q3;`,
    String.raw`\Q+3`,
    String.raw`\Q+3;`,
    String.raw`\Q0.3e1`,
    String.raw`\Q0.3e1;`,
    String.raw`\Q30e-1`,
    String.raw`\Q30e-1;`,
  ])("positive oblique command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.oblique).toBe(3);
  });

  it.each([
    String.raw`\Q-3`,
    String.raw`\Q-3;`,
    String.raw`\Q-0.3e1`,
    String.raw`\Q-0.3e1;`,
    String.raw`\Q-30e-1`,
    String.raw`\Q-30e-1;`,
  ])("negative oblique command (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.oblique).toBe(-3);
  });

  it.each([
    String.raw`\C3`,
    String.raw`\C3;`,
    String.raw`\C03`,
    String.raw`\C03;`,
  ])("aci color (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.aci).toBe(3);
    expect(t0.ctx.rgb).toBeNull();
  });

  it.each([String.raw`\C1000`, String.raw`\C1000;`])(
    "aci color is limited to 256 (%s)",
    (expr) => {
      const t0 = parse(`${expr}word`)[0]!;
      expect(t0.ctx.aci).toBe(7); // default value
      expect(t0.ctx.rgb).toBeNull();
      expect(t0.data).toBe("word");
    },
  );

  it.each([
    String.raw`\c255`,
    String.raw`\c255;`,
    String.raw`\c0255`,
    String.raw`\c0255;`,
  ])("rgb color (%s)", (expr) => {
    const t0 = parse(`${expr}word`)[0]!;
    expect(t0.ctx.aci).toBe(7); // default value
    expect([...t0.ctx.rgb!]).toEqual([255, 0, 0]);
  });

  it("rgb color overflow", () => {
    const t0 = parse(String.raw`\c9999999999;word`)[0]!;
    expect([...t0.ctx.rgb!]).toEqual([255, 227, 11]);
  });
});

describe("TestMTextParagraphProperties", () => {
  it.each([
    ["i0;", 0],
    ["i+1;", 1],
    ["i1.1;", 1.1],
    ["i-1;", -1],
    ["i-1.1;", -1.1],
  ])("indent first line (%s)", (expr, expected) => {
    const t0 = parse(`\\p${expr}word`)[0]!;
    expect(t0.ctx.paragraph.indent).toBe(expected);
  });

  it.each([
    ["l0;", 0],
    ["l+1;", 1],
    ["l1.1;", 1.1],
    ["l-1;", -1],
    ["l-1.1;", -1.1],
  ])("indent left (%s)", (expr, expected) => {
    const t0 = parse(`\\p${expr}word`)[0]!;
    expect(t0.ctx.paragraph.left).toBe(expected);
  });

  it.each([
    ["r0;", 0],
    ["r+1;", 1],
    ["r1.1;", 1.1],
    ["r-1;", -1],
    ["r-1.1;", -1.1],
  ])("indent right (%s)", (expr, expected) => {
    const t0 = parse(`\\p${expr}word`)[0]!;
    expect(t0.ctx.paragraph.right).toBe(expected);
  });

  it.each([
    ["ql;", MTextParagraphAlignment.LEFT],
    ["qr;", MTextParagraphAlignment.RIGHT],
    ["qc;", MTextParagraphAlignment.CENTER],
    ["qj;", MTextParagraphAlignment.JUSTIFIED],
    ["qd;", MTextParagraphAlignment.DISTRIBUTED],
    ["q?;", MTextParagraphAlignment.DEFAULT],
  ])("paragraph alignment (%s)", (expr, expected) => {
    const t0 = parse(`\\p${expr}word`)[0]!;
    expect(t0.ctx.paragraph.align).toBe(expected);
  });

  it("tab stops", () => {
    const t0 = parse(String.raw`\pxt4,c5,r6,7.5;word`)[0]!;
    expect(t0.ctx.paragraph.tabStops).toEqual([4, "c5", "r6", 7.5]);
  });

  it.each([
    "i1,l2,r3,qc,t1,2,3;", // regular order
    "qc,l2,r3,i1,t1,2,3;", // tab stops have to be the last argument
    "xqc,xl2,xr3,xi1,xt1,2,3;", // ignore "x"
    "xqcl2xr3xi1xt1,2,3;", // ezdxf: commas not required between arguments
  ])("combinations (%s)", (expr) => {
    const t0 = parse(`\\p${expr}word`)[0]!;
    expect(
      t0.ctx.paragraph.isEqual(
        new ParagraphProperties(
          1,
          2,
          3,
          MTextParagraphAlignment.CENTER,
          [1, 2, 3],
        ),
      ),
    ).toBe(true);
  });

  it("reset arguments", () => {
    const [t0, t1] = parse(
      String.raw`\pi1,l2,r3,qc,t1,2,3;word\pi*,l*,r*,q*,t;word`,
    );
    expect(
      t0!.ctx.paragraph.isEqual(
        new ParagraphProperties(
          1,
          2,
          3,
          MTextParagraphAlignment.CENTER,
          [1, 2, 3],
        ),
      ),
    ).toBe(true);
    expect(t1!.ctx.paragraph.isEqual(new ParagraphProperties())).toBe(true); // reset
  });

  it("invalid tab stops", () => {
    const tokens = parse(String.raw`\pi0,l0,tz;A`);
    const t = tokens[0]!;
    expect(t.ctx.paragraph.tabStops).toEqual([]);
  });

  it("unknown escape sequence", () => {
    const [, t1] = parse(String.raw`word\Yword`);
    expect(t1!.type).toBe(TokenType.WORD);
    expect(t1!.data).toBe(String.raw`\Yword`);
  });
});

describe("TestMTextParserYieldsPropertyChangeCommands", () => {
  it("change height", () => {
    const [, t1] = parse(String.raw`word\H150;word`, true);
    expect(t1!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t1!.ctx.capHeight).toBe(150);
    expect(t1!.data).toBe(String.raw`\H150;`);
  });

  it("change height without semicolon", () => {
    const [, t1] = parse(String.raw`word\H150word`, true);
    expect(t1!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t1!.ctx.capHeight).toBe(150);
    expect(t1!.data).toBe(String.raw`\H150`);
  });

  it("change char tracking", () => {
    const [, t1] = parse(String.raw`word\T150;word`, true);
    expect(t1!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t1!.ctx.charTrackingFactor).toBe(150);
    expect(t1!.data).toBe(String.raw`\T150;`);
  });

  it("change paragraph", () => {
    const [t0] = parse(String.raw`\pxt4,c5,r6,7.5;word`, true);
    expect(t0!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t0!.data).toBe(String.raw`\pxt4,c5,r6,7.5;`);
  });

  it("one char commands", () => {
    const [t0, , t2] = parse(String.raw`\Lword\l`, true);
    expect(t0!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t0!.data).toBe("\\L");
    expect(t2!.type).toBe(TokenType.PROPERTIES_CHANGED);
    expect(t2!.data).toBe("\\l");
  });

  it("unknown escape sequence (yield property commands)", () => {
    const [, t1] = parse(String.raw`word\Yword`, true);
    expect(t1!.type).toBe(TokenType.WORD);
    expect(t1!.data).toBe(String.raw`\Yword`);
  });
});
