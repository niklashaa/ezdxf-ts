// Copyright (c) 2021-2025, Manfred Moitzi
// License: MIT License
//
// Port of upstream/src/ezdxf/render/abstract_mtext_renderer.py
//
// This is the abstract link between the text layout engine implemented in
// ezdxf.tools.text_layout and a concrete MTEXT renderer implementation like
// MTextExplode or ComplexMTextRenderer.

import * as const_ from "../lldxf/const.js";
import { RGB } from "../colors.js";
import { MText, MTextColumns } from "../entities/mtext.js";
import { getTextstyle } from "../entities/textstyle.js";
import { MTextParagraphAlignment } from "../enums.js";
import { type AbstractFont, makeFont } from "../fonts/fonts.js";
import * as tl from "../tools/textLayout.js";
import {
  MTextParser,
  MTextContext,
  TokenType,
  ParagraphProperties,
  estimateMtextContentExtents,
  validTextHeight,
  FontFace,
  type TabStop as MTextTabStop,
} from "../tools/text.js";

// ALIGN maps upstream `MTextParagraphAlignment` -> `tl.ParagraphAlignment`.
const ALIGN = new Map<MTextParagraphAlignment, tl.ParagraphAlignment>([
  [MTextParagraphAlignment.LEFT, tl.ParagraphAlignment.LEFT],
  [MTextParagraphAlignment.RIGHT, tl.ParagraphAlignment.RIGHT],
  [MTextParagraphAlignment.CENTER, tl.ParagraphAlignment.CENTER],
  [MTextParagraphAlignment.JUSTIFIED, tl.ParagraphAlignment.JUSTIFIED],
  [MTextParagraphAlignment.DISTRIBUTED, tl.ParagraphAlignment.JUSTIFIED],
  [MTextParagraphAlignment.DEFAULT, tl.ParagraphAlignment.LEFT],
]);

const ATTACHMENT_POINT_TO_ALIGN = new Map<number, tl.ParagraphAlignment>([
  [const_.MTEXT_TOP_LEFT, tl.ParagraphAlignment.LEFT],
  [const_.MTEXT_MIDDLE_LEFT, tl.ParagraphAlignment.LEFT],
  [const_.MTEXT_BOTTOM_LEFT, tl.ParagraphAlignment.LEFT],
  [const_.MTEXT_TOP_CENTER, tl.ParagraphAlignment.CENTER],
  [const_.MTEXT_MIDDLE_CENTER, tl.ParagraphAlignment.CENTER],
  [const_.MTEXT_BOTTOM_CENTER, tl.ParagraphAlignment.CENTER],
  [const_.MTEXT_TOP_RIGHT, tl.ParagraphAlignment.RIGHT],
  [const_.MTEXT_MIDDLE_RIGHT, tl.ParagraphAlignment.RIGHT],
  [const_.MTEXT_BOTTOM_RIGHT, tl.ParagraphAlignment.RIGHT],
]);

const STACKING = new Map<string, tl.Stacking>([
  ["^", tl.Stacking.OVER],
  ["/", tl.Stacking.LINE],
  ["#", tl.Stacking.SLANTED],
]);

export function makeDefaultTabStops(capHeight: number, width: number): tl.TabStop[] {
  const tabStops: tl.TabStop[] = [];
  capHeight = validTextHeight(capHeight);
  const step = 4.0 * capHeight;
  let pos = step;
  while (pos < width) {
    tabStops.push(new tl.TabStop(pos, tl.TabStopType.LEFT));
    pos += step;
  }
  return tabStops;
}

export function appendDefaultTabStops(
  tabStops: tl.TabStop[],
  defaultStops: readonly tl.TabStop[],
): void {
  let lastPos = 0.0;
  if (tabStops.length) {
    lastPos = tabStops[tabStops.length - 1]!.pos;
  }
  for (const stop of defaultStops) {
    if (stop.pos > lastPos) {
      tabStops.push(stop);
    }
  }
}

export function makeTabStops(
  capHeight: number,
  width: number,
  tabStops: readonly MTextTabStop[],
  defaultStops: readonly tl.TabStop[],
): tl.TabStop[] {
  capHeight = validTextHeight(capHeight);
  const _tabStops: tl.TabStop[] = [];
  for (const stop of tabStops) {
    let kind: tl.TabStopType;
    let value: number;
    if (typeof stop === "string") {
      value = Number(stop.slice(1));
      if (stop[0] === "c") {
        kind = tl.TabStopType.CENTER;
      } else {
        kind = tl.TabStopType.RIGHT;
      }
    } else {
      kind = tl.TabStopType.LEFT;
      value = Number(stop);
    }
    const pos = value * capHeight;
    if (pos < width) {
      _tabStops.push(new tl.TabStop(pos, kind));
    }
  }

  appendDefaultTabStops(_tabStops, defaultStops);
  return _tabStops;
}

export function getStroke(ctx: MTextContext): number {
  let stroke = 0;
  if (ctx.underline) {
    stroke += tl.Stroke.UNDERLINE;
  }
  if (ctx.strikeThrough) {
    stroke += tl.Stroke.STRIKE_THROUGH;
  }
  if (ctx.overline) {
    stroke += tl.Stroke.OVERLINE;
  }
  if (ctx.continueStroke) {
    stroke += tl.Stroke.CONTINUE;
  }
  return stroke;
}

export function newParagraph(
  cells: tl.Cell[],
  ctx: MTextContext,
  capHeight: number,
  lineSpacing = 1,
  width = 0,
  defaultStops: readonly tl.TabStop[] | null = null,
): tl.ParagraphLike {
  capHeight = validTextHeight(capHeight);
  let paragraph: tl.ParagraphLike;
  if (cells.length) {
    const p = ctx.paragraph;
    const align = ALIGN.get(p.align) ?? tl.ParagraphAlignment.LEFT;
    const left = p.left * capHeight;
    const right = p.right * capHeight;
    const first = left + p.indent * capHeight; // relative to left
    const _defaultStops: readonly tl.TabStop[] = defaultStops || [];
    let tabStops: readonly tl.TabStop[] = _defaultStops;
    if (p.tabStops.length) {
      tabStops = makeTabStops(capHeight, width, p.tabStops, _defaultStops);
    }
    const par = new tl.Paragraph(
      null,
      align,
      [first, left, right],
      lineSpacing,
      undefined,
      tabStops,
    );
    par.appendContent(cells);
    paragraph = par;
  } else {
    paragraph = new tl.EmptyParagraph(ctx.capHeight, lineSpacing);
  }
  return paragraph;
}

export function superGlue(): tl.NonBreakingSpace {
  return new tl.NonBreakingSpace(0, 0, 0);
}

// PORT: inlined `ezdxf.tools.text.estimate_mtext_extents` (which imports the
// MText entity, so it cannot live in tools/text.ts without a circular import).
// Uses the ported fonts shim; the font file / face only selects the fallback
// MonospaceFont measurement.
export function estimateMtextExtents(mtext: MText): [number, number] {
  const capHeight = mtext.dxf.getDefault("char_height") as number;
  let font: AbstractFont;
  const doc = mtext.doc as unknown as {
    styles: { get(name: string): { makeFont(capHeight: number): unknown } | null };
  } | null;
  if (doc) {
    const style = doc.styles.get(mtext.dxf.getDefault("style") as string);
    if (style != null) {
      font = style.makeFont(capHeight) as AbstractFont;
    } else {
      font = makeFont(const_.DEFAULT_TTF, capHeight);
    }
  } else {
    font = makeFont(const_.DEFAULT_TTF, capHeight);
  }
  return estimateMtextContentExtents(
    mtext.text,
    font,
    mtext.dxf.get("width", 0.0) as number,
    mtext.dxf.getDefault("line_spacing_factor") as number,
  );
}

export function definedWidth(mtext: MText): number {
  let width = mtext.dxf.get("width", 0.0) as number;
  if (width < 1e-6) {
    [width] = estimateMtextExtents(mtext);
  }
  return width;
}

export function columnHeights(columns: MTextColumns): (number | null)[] {
  if (columns.heights.length) {
    // dynamic manual
    const heights: (number | null)[] = [...columns.heights];
    // last height has to be auto height = None
    heights[heights.length - 1] = null;
    return heights;
  }
  // static, dynamic auto
  const definedHeight = Math.abs(columns.defined_height);
  if (definedHeight < 1e-6) {
    return [null];
  }
  return new Array<number | null>(columns.count).fill(definedHeight);
}

export abstract class AbstractMTextRenderer {
  protected _fontCache: Map<string, AbstractFont> = new Map();

  abstract word(text: string, ctx: MTextContext): tl.ContentCell;

  abstract fraction(
    data: readonly [string, string, string],
    ctx: MTextContext,
  ): tl.ContentCell;

  abstract getFontFace(mtext: MText): FontFace;

  abstract makeBgRenderer(mtext: MText): tl.ContentRenderer;

  makeMtextContext(mtext: MText): MTextContext {
    const ctx = new MTextContext();
    ctx.paragraph = new ParagraphProperties(
      0,
      0,
      0,
      (ATTACHMENT_POINT_TO_ALIGN.get(mtext.dxf.attachment_point as number) ??
        tl.ParagraphAlignment.LEFT) as unknown as MTextParagraphAlignment,
    );
    ctx.fontFace = this.getFontFace(mtext);
    ctx.capHeight = validTextHeight(mtext.dxf.char_height as number);
    ctx.aci = mtext.dxf.color as number;
    const textstyle = getTextstyle(mtext);
    ctx.widthFactor = textstyle.dxf.width as number;
    ctx.oblique = textstyle.dxf.oblique as number;
    const rgb = mtext.rgb;
    if (rgb !== null) {
      ctx.rgb = new RGB(rgb.r, rgb.g, rgb.b);
    }
    return ctx;
  }

  getFont(ctx: MTextContext): AbstractFont {
    // PORT: upstream resolves `find_font_file_name(ctx.font_face)`; the fonts
    // shim ignores the file name (always MonospaceFont), so a stable cache key
    // derived from the face is sufficient and measurement is identical.
    const ttf = ctx.fontFace.filename || ctx.fontFace.family || const_.DEFAULT_TTF;
    const key = `${ttf}|${ctx.capHeight}|${ctx.widthFactor}`;
    let font = this._fontCache.get(key);
    if (font === undefined) {
      font = makeFont(ttf, ctx.capHeight, ctx.widthFactor);
      this._fontCache.set(key, font);
    }
    return font;
  }

  getStroke(ctx: MTextContext): number {
    return getStroke(ctx);
  }

  getStacking(type_: string): tl.Stacking {
    return STACKING.get(type_) ?? tl.Stacking.LINE;
  }

  spaceWidth(ctx: MTextContext): number {
    return this.getFont(ctx).spaceWidth();
  }

  space(ctx: MTextContext): tl.Space {
    return new tl.Space(this.spaceWidth(ctx));
  }

  tabulator(ctx: MTextContext): tl.Tabulator {
    return new tl.Tabulator(this.spaceWidth(ctx));
  }

  nonBreakingSpace(ctx: MTextContext): tl.NonBreakingSpace {
    return new tl.NonBreakingSpace(this.spaceWidth(ctx));
  }

  layoutEngine(mtext: MText): tl.Layout {
    const initialCapHeight = validTextHeight(mtext.dxf.char_height as number);
    const lineSpacing = mtext.dxf.line_spacing_factor as number;
    let cells: tl.Cell[] = [];

    const appendParagraph = (): void => {
      const paragraph = newParagraph(
        cells,
        ctx,
        initialCapHeight,
        lineSpacing,
        width,
        defaultStops,
      );
      layout.appendParagraphs([paragraph]);
      cells = [];
    };

    const bgRenderer = this.makeBgRenderer(mtext);
    const width = definedWidth(mtext);
    const defaultStops = makeDefaultTabStops(initialCapHeight, width);
    const layout = new tl.Layout(width);
    if (mtext.hasColumns) {
      const columns = mtext.columns!;
      for (const height of columnHeights(columns)) {
        layout.appendColumn(columns.width, height, columns.gutter_width, undefined, bgRenderer);
      }
    } else {
      // column with auto height and default width
      layout.appendColumn(undefined, null, 0, undefined, bgRenderer);
    }

    const content = mtext.allColumnsRawContent();
    let ctx = this.makeMtextContext(mtext);
    for (const token of new MTextParser(content, ctx)) {
      ctx = token.ctx;
      if (token.type === TokenType.NEW_PARAGRAPH) {
        appendParagraph();
      } else if (token.type === TokenType.NEW_COLUMN) {
        appendParagraph();
        layout.nextColumn();
      } else if (token.type === TokenType.SPACE) {
        cells.push(this.space(ctx));
      } else if (token.type === TokenType.NBSP) {
        cells.push(this.nonBreakingSpace(ctx));
      } else if (token.type === TokenType.TABULATOR) {
        cells.push(this.tabulator(ctx));
      } else if (token.type === TokenType.WORD) {
        const last = cells[cells.length - 1];
        if (last && (last instanceof tl.Text || last instanceof tl.Fraction)) {
          // Create an unbreakable connection between those two parts.
          cells.push(superGlue());
        }
        cells.push(this.word(token.data as string, ctx));
      } else if (token.type === TokenType.STACK) {
        const last = cells[cells.length - 1];
        if (last && (last instanceof tl.Text || last instanceof tl.Fraction)) {
          // Create an unbreakable connection between those two parts.
          cells.push(superGlue());
        }
        cells.push(this.fraction(token.data as readonly [string, string, string], ctx));
      }
    }

    if (cells.length) {
      appendParagraph();
    }

    return layout;
  }
}
