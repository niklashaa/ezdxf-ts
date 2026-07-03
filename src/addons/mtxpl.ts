//  Copyright (c) 2021-2022, Manfred Moitzi
//  License: MIT License
//
// PORT of ezdxf/addons/mtxpl.py — the `MTextExplode` add-on that disassembles
// MTEXT entities into single-line TEXT (+ LINE/SOLID) primitives. snake_case
// methods/attributes → camelCase per CONVENTIONS.md.

import * as const_ from "../lldxf/const.js";
import { DXFValueError, DXFTableEntryError } from "../lldxf/const.js";
import { isClose } from "../python.js";
import { rgb2int } from "../colors.js";
import { MText } from "../entities/mtext.js";
import { Textstyle } from "../entities/textstyle.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import { TextEntityAlignment } from "../enums.js";
import type { Matrix44 } from "../math/index.js";
import * as fonts from "../fonts/fonts.js";
import * as tl from "../tools/textLayout.js";
// PORT: the MTEXT renderer pipeline (AbstractMTextRenderer, MTextContext) uses
// the `tools/text` FontFace stub, which is a distinct type from the real
// `fonts/fontFace` FontFace. Keep the stub as the primary type and bridge to
// the fonts-package FontFace (which has `isBold`/`isItalic` + font lookup) at
// the `fonts.*` boundaries via `toFontsFace()`.
import { MTextContext, FontFace } from "../tools/text.js";
import { AbstractMTextRenderer } from "../render/abstractMtextRenderer.js";
import type { CreatorInterface } from "../graphicsfactory.js";

type GenericLayoutType = CreatorInterface;

function toFontsFace(f: FontFace): fonts.FontFace {
  return new fonts.FontFace(f.filename, f.family, f.style, f.weight, f.width);
}

function fromFontsFace(f: fonts.FontFace): FontFace {
  return new FontFace(f.filename, f.family, f.style, f.weight, f.width);
}

// PORT: the shared `DrawingLike` type does not expose the `styles` table; use a
// narrow structural type for the pieces mtxpl needs.
interface StyleTableLike {
  get(name: string): Textstyle | null;
  addEntry(entry: Textstyle): void;
}
interface DocLike {
  styles: StyleTableLike;
}

class FrameRenderer extends tl.ContentRenderer {
  lineAttribs: Record<string, unknown>;
  layout: GenericLayoutType;

  constructor(attribs: Record<string, unknown>, layout: GenericLayoutType) {
    super();
    this.lineAttribs = attribs;
    this.layout = layout;
  }

  render(
    left: number,
    bottom: number,
    right: number,
    top: number,
    m?: Matrix44,
  ): void {
    const pline = this.layout.addLwpolyline(
      [
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
      ],
      "xyseb",
      { close: true, dxfattribs: this.lineAttribs },
    );
    if (m) {
      pline.transform(m);
    }
  }

  line(x1: number, y1: number, x2: number, y2: number, m?: Matrix44): void {
    const line = this.layout.addLine([x1, y1], [x2, y2], this.lineAttribs);
    if (m) {
      line.transform(m);
    }
  }
}

class ColumnBackgroundRenderer extends FrameRenderer {
  solidAttribs: Record<string, unknown> | null;
  offset: number;
  hasTextFrame: boolean;

  constructor(
    attribs: Record<string, unknown>,
    layout: GenericLayoutType,
    opts: {
      bgAci?: number | null;
      bgTrueColor?: number | null;
      offset?: number;
      textFrame?: boolean;
    } = {},
  ) {
    super(attribs, layout);
    const bgAci = opts.bgAci ?? null;
    const bgTrueColor = opts.bgTrueColor ?? null;
    this.solidAttribs = null;
    if (bgAci !== null) {
      this.solidAttribs = { ...attribs };
      this.solidAttribs["color"] = bgAci;
    } else if (bgTrueColor !== null) {
      this.solidAttribs = { ...attribs };
      this.solidAttribs["true_color"] = bgTrueColor;
    }
    this.offset = opts.offset ?? 0; // background border offset
    this.hasTextFrame = opts.textFrame ?? false;
  }

  override render(
    left: number,
    bottom: number,
    right: number,
    top: number,
    m?: Matrix44,
  ): void {
    // Important: this is not a clipping box, it is possible to render anything
    // outside of the given borders!
    const offset = this.offset;
    left -= offset;
    right += offset;
    top += offset;
    bottom -= offset;
    if (this.solidAttribs !== null) {
      const solid = this.layout.addSolid(
        // SOLID! swap last two vertices:
        [
          [left, top],
          [right, top],
          [left, bottom],
          [right, bottom],
        ],
        this.solidAttribs,
      );
      if (m) {
        solid.transform(m);
      }
    }
    if (this.hasTextFrame) {
      super.render(left, bottom, right, top, m);
    }
  }
}

/** Text content renderer. */
class TextRenderer extends FrameRenderer {
  text: string;
  textAttribs: Record<string, unknown>;

  constructor(
    text: string,
    textAttribs: Record<string, unknown>,
    lineAttribs: Record<string, unknown>,
    layout: GenericLayoutType,
  ) {
    super(lineAttribs, layout);
    this.text = text;
    this.textAttribs = textAttribs;
  }

  /** Create/render the text content. */
  override render(
    left: number,
    bottom: number,
    _right: number,
    _top: number,
    m?: Matrix44,
  ): void {
    const text = this.layout.addText(this.text, {
      dxfattribs: this.textAttribs,
    });
    text.setPlacement([left, bottom], null, TextEntityAlignment.LEFT);
    if (m) {
      text.transform(m);
    }
  }
}

// todo: replace by fonts.getEntityFontFace()
/**
 * Returns the `FontFace` defined by the associated text style. Returns the
 * default font face if the `entity` does not have or support the DXF attribute
 * "style".
 *
 * Pass a DXF document as argument `doc` to resolve text styles for virtual
 * entities which are not assigned to a DXF document. `doc` always overrides the
 * DXF document to which the `entity` is assigned.
 */
export function getFontFace(entity: DXFGraphic, doc: DocLike | null = null): FontFace {
  let d = doc;
  if (entity.doc && d === null) {
    d = entity.doc as unknown as DocLike;
  }
  if (d === null) {
    throw new Error("valid DXF document required");
  }

  let styleName = "";
  // This works also for entities which do not support "style", where
  // styleName = entity.dxf.get("style") would fail.
  if (entity.dxf.isSupported("style")) {
    styleName = entity.dxf.get("style", "") as string;
  }

  let fontFace = new FontFace();
  if (styleName && d !== null) {
    const style = d.styles.get(styleName) as Textstyle;
    const [family, italic, bold] = style.getExtendedFontData();
    if (family) {
      const textStyle = italic ? "Italic" : "Regular";
      const textWeight = bold ? 700 : 400;
      fontFace = new FontFace("", family, textStyle, textWeight);
    } else {
      const ttf = style.dxf.get("font", "") as string;
      if (ttf) {
        fontFace = fromFontsFace(fonts.getFontFace(ttf));
      }
    }
  }
  return fontFace;
}

export function getColorAttribs(ctx: MTextContext): Record<string, unknown> {
  const attribs: Record<string, unknown> = { color: ctx.aci };
  if (ctx.rgb !== null) {
    attribs["true_color"] = rgb2int(ctx.rgb);
  }
  return attribs;
}

export function makeBgRenderer(
  mtext: MText,
  layout: GenericLayoutType,
): tl.ContentRenderer {
  const attribs = getBaseAttribs(mtext);
  const dxf = mtext.dxf;
  const bgFill = dxf.get("bg_fill", 0) as number;

  let bgAci: number | null = null;
  let bgTrueColor: number | null = null;
  let hasTextFrame = false;
  let offset = 0;
  if (bgFill) {
    // The fill scale is a multiple of the initial char height and a scale of 1
    // fits exact the outer border of the column -> offset = 0
    offset =
      (dxf.get("char_height", 0) as number) *
      ((dxf.get("box_fill_scale", 1.5) as number) - 1);
    if (bgFill & const_.MTEXT_BG_COLOR) {
      if (dxf.hasattr("bg_fill_color")) {
        bgAci = dxf.get("bg_fill_color", null) as number;
      }

      if (dxf.hasattr("bg_fill_true_color")) {
        bgAci = null;
        bgTrueColor = dxf.get("bg_fill_true_color", null) as number;
      }

      if ((bgFill & 3) === 3) {
        // canvas color = bit 0 and 1 set
        // can not detect canvas color from DXF document!
        // do not draw any background:
        bgAci = null;
        bgTrueColor = null;
      }
    }

    if (bgFill & const_.MTEXT_TEXT_FRAME) {
      hasTextFrame = true;
    }
  }

  return new ColumnBackgroundRenderer(attribs, layout, {
    bgAci,
    bgTrueColor,
    offset,
    textFrame: hasTextFrame,
  });
}

export function getBaseAttribs(mtext: MText): Record<string, unknown> {
  const dxf = mtext.dxf;
  return {
    layer: dxf.get("layer", "0"),
    color: dxf.get("color", 256),
  };
}

/**
 * The `MTextExplode` class is a tool to disassemble MTEXT entities into single
 * line TEXT entities and additional LINE entities if required to emulate
 * strokes.
 *
 * The `layout` argument defines the target layout for "exploded" parts of the
 * MTEXT entity. Use argument `doc` if the target layout has no DXF document
 * assigned like virtual layouts. The `spacingFactor` argument is an advanced
 * tuning parameter to scale the size of space chars.
 */
export class MTextExplode extends AbstractMTextRenderer {
  layout: GenericLayoutType;
  private _doc: DocLike | null;
  private _spacingFactor: number;
  private _requiredTextStyles: Map<string, FontFace>;
  currentBaseAttribs: Record<string, unknown>;

  constructor(
    layout: GenericLayoutType,
    doc: DocLike | null = null,
    spacingFactor = 1.0,
  ) {
    super();
    this.layout = layout;
    this._doc = doc;
    // scale the width of spaces by this factor:
    this._spacingFactor = Number(spacingFactor);
    this._requiredTextStyles = new Map<string, FontFace>();
    this.currentBaseAttribs = {};
  }

  // Implementation of required AbstractMTextRenderer methods and overrides:

  override layoutEngine(mtext: MText): tl.Layout {
    this.currentBaseAttribs = getBaseAttribs(mtext);
    return super.layoutEngine(mtext);
  }

  word(text: string, ctx: MTextContext): tl.ContentCell {
    const lineAttribs: Record<string, unknown> = {
      ...(this.currentBaseAttribs || {}),
    };
    Object.assign(lineAttribs, getColorAttribs(ctx));
    const textAttribs: Record<string, unknown> = { ...lineAttribs };
    Object.assign(textAttribs, this.getTextAttribs(ctx));
    return new tl.Text(
      this.getFont(ctx).textWidth(text),
      ctx.capHeight,
      ctx.align as unknown as tl.CellAlignment,
      this.getStroke(ctx),
      new TextRenderer(text, textAttribs, lineAttribs, this.layout),
    );
  }

  fraction(
    data: readonly [string, string, string],
    ctx: MTextContext,
  ): tl.ContentCell {
    const [upr, lwr, type_] = data;
    if (type_) {
      return new tl.Fraction(
        this.word(upr, ctx),
        this.word(lwr, ctx),
        this.getStacking(type_),
        undefined,
        // renders just the divider line:
        new FrameRenderer(this.currentBaseAttribs, this.layout),
      );
    } else {
      return this.word(upr, ctx);
    }
  }

  getFontFace(mtext: MText): FontFace {
    // PORT: bare `getFontFace(mtext)` resolves to the module-level function
    // (mirrors upstream where the method and the free function share a name).
    return getFontFace(mtext);
  }

  makeBgRenderer(mtext: MText): tl.ContentRenderer {
    return makeBgRenderer(mtext, this.layout);
  }

  // Implementation details of MTextExplode:

  mtextExplodedTextStyle(fontFace: FontFace): string {
    const ff = toFontsFace(fontFace);
    let style = 0;
    if (ff.isBold) {
      style += 1;
    }
    if (ff.isItalic) {
      style += 2;
    }
    const styleStr = style > 0 ? String(style) : "";
    // BricsCAD naming convention for exploded MTEXT styles:
    const textStyle = `MtXpl_${fontFace.family}${styleStr}`;
    this._requiredTextStyles.set(textStyle, fontFace);
    return textStyle;
  }

  // PORT: upstream mtxpl overrides `get_font` with logic identical to
  // `AbstractMTextRenderer.get_font`. The ported base was adapted to the fonts
  // shim (which measures every font as a MonospaceFont and avoids the
  // font-manager lookup that is unavailable when no fonts are registered), so
  // we inherit it instead of re-introducing `findFontFileName` here.

  getTextAttribs(ctx: MTextContext): Record<string, unknown> {
    const attribs: Record<string, unknown> = {
      height: ctx.capHeight,
      style: this.mtextExplodedTextStyle(ctx.fontFace),
    };
    if (!isClose(ctx.widthFactor, 1.0)) {
      attribs["width"] = ctx.widthFactor;
    }
    if (Math.abs(ctx.oblique) > 1e-6) {
      attribs["oblique"] = ctx.oblique;
    }
    return attribs;
  }

  /**
   * Explode `mtext` and destroy the source entity if argument `destroy` is
   * `true`.
   */
  explode(mtext: MText, destroy = true): void {
    const align = mtext.dxf.get(
      "attachment_point",
      1,
    ) as unknown as tl.LayoutAlignment;
    const layoutEngine = this.layoutEngine(mtext);
    layoutEngine.place(0, 0, align);
    layoutEngine.render(mtext.ucs().matrix);
    if (destroy) {
      mtext.destroy();
    }
  }

  /**
   * Create required text styles. This method is called automatically if the
   * class is used as context manager. This method does not work with virtual
   * layouts if no document was assigned at initialization!
   */
  finalize(): void {
    let doc = this._doc;
    if (doc === null) {
      doc = (this.layout.doc as unknown as DocLike) ?? null;
    }
    if (doc === null) {
      throw new DXFValueError(
        "DXF document required, finalize() does not work with virtual layouts " +
          "if no document was assigned at initialization.",
      );
    }
    const textStyles = doc.styles;
    for (const style of this.makeRequiredStyleTableEntries()) {
      try {
        textStyles.addEntry(style);
      } catch (e) {
        if (!(e instanceof DXFTableEntryError)) {
          throw e;
        }
      }
    }
  }

  makeRequiredStyleTableEntries(): Textstyle[] {
    const ttfPath = (fontFace: FontFace): string => {
      let ttf = fontFace.filename;
      if (!ttf) {
        // PORT: `findFontFileName` needs a populated font manager; fall back to
        // the family name when no fonts are registered (the fonts shim does not
        // use the filename for measurement).
        try {
          ttf = fonts.findFontFileName(toFontsFace(fontFace));
        } catch {
          ttf = fontFace.family;
        }
      } else {
        // remapping SHX replacement fonts to SHX fonts,
        // like "txt_____.ttf" to "TXT.SHX":
        const shx = fonts.mapTtfToShx(ttf);
        if (shx) {
          ttf = shx;
        }
      }
      return ttf;
    };

    const textStyles: Textstyle[] = [];
    for (const [name, fontFace] of this._requiredTextStyles) {
      const ttf = ttfPath(fontFace);
      const style = Textstyle.new({
        dxfattribs: { name, font: ttf },
      }) as unknown as Textstyle;
      if (!ttf.endsWith(".SHX")) {
        const ff = toFontsFace(fontFace);
        style.setExtendedFontData(fontFace.family, {
          italic: ff.isItalic,
          bold: ff.isBold,
        });
      }
      textStyles.push(style);
    }
    return textStyles;
  }
}
