// Port of upstream/src/ezdxf/addons/drawing/mtext_complex.py
// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
import * as colors from "../../colors.js";
import { MText } from "../../entities/index.js";
import * as constNs from "../../lldxf/const.js";
import { Matrix44, Vec3, type UVec } from "../../math/index.js";
import { AbstractMTextRenderer } from "../../render/abstractMtextRenderer.js";
import * as fonts from "../../fonts/index.js";
import * as tl from "../../tools/textLayout.js";
import type { MTextContext, FontFace as MTextFontFace } from "../../tools/text.js";
import {
  Properties,
  RenderContext,
  rgbToHex,
} from "./properties.js";
import type { Color } from "./typeHints.js";

/** The subset of the pipeline used by the complex MTEXT renderer. */
export interface DrawInterface {
  drawLine(start: UVec, end: UVec, properties: Properties): void;
  drawFilledPolygon(points: Iterable<UVec>, properties: Properties): void;
  drawText(
    text: string,
    transform: Matrix44,
    properties: Properties,
    capHeight: number,
    dxftype?: string,
  ): void;
}

function cornerVertices(
  left: number,
  bottom: number,
  right: number,
  top: number,
  m?: Matrix44,
): Vec3[] {
  const corners = [
    // closed polygon: first vertex == last vertex
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
    [left, top],
  ];
  if (m === undefined) {
    return corners.map((c) => new Vec3(c[0]!, c[1]!, 0));
  } else {
    return [...m.transformVertices(corners)];
  }
}

export class FrameRenderer extends tl.ContentRenderer {
  constructor(
    protected properties: Properties,
    protected backend: DrawInterface,
  ) {
    super();
  }

  override render(
    left: number,
    bottom: number,
    right: number,
    top: number,
    m?: Matrix44,
  ): void {
    this._renderOutline(cornerVertices(left, bottom, right, top, m));
  }

  protected _renderOutline(vertices: Vec3[]): void {
    const backend = this.backend;
    const properties = this.properties;
    let prev = vertices.shift()!;
    for (const vertex of vertices) {
      backend.drawLine(prev, vertex, properties);
      prev = vertex;
    }
  }

  override line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    m?: Matrix44,
  ): void {
    const points = [
      [x1, y1],
      [x2, y2],
    ];
    let p1: Vec3, p2: Vec3;
    if (m !== undefined) {
      const [a, b] = [...m.transformVertices(points)];
      p1 = a!;
      p2 = b!;
    } else {
      p1 = new Vec3(x1, y1, 0);
      p2 = new Vec3(x2, y2, 0);
    }
    this.backend.drawLine(p1, p2, this.properties);
  }
}

export class ColumnBackgroundRenderer extends FrameRenderer {
  constructor(
    properties: Properties,
    backend: DrawInterface,
    private bgProperties: Properties | null = null,
    private offset = 0,
    private hasTextFrame = false,
  ) {
    super(properties, backend);
  }

  override render(
    left: number,
    bottom: number,
    right: number,
    top: number,
    m?: Matrix44,
  ): void {
    // Important: this is not a clipping box, anything outside can be rendered!
    const offset = this.offset;
    const vertices = cornerVertices(
      left - offset,
      bottom - offset,
      right + offset,
      top + offset,
      m,
    );
    if (this.bgProperties !== null) {
      this.backend.drawFilledPolygon(vertices, this.bgProperties);
    }
    if (this.hasTextFrame) {
      this._renderOutline(vertices);
    }
  }
}

export class TextRenderer extends FrameRenderer {
  constructor(
    private text: string,
    private capHeight: number,
    private widthFactor: number,
    private oblique: number, // angle in degrees
    properties: Properties,
    backend: DrawInterface,
  ) {
    super(properties, backend);
  }

  override render(
    left: number,
    bottom: number,
    _right: number,
    _top: number,
    m?: Matrix44,
  ): void {
    let sx = 1.0;
    let tx = 0.0;
    if (!isClose(this.widthFactor, 1.0)) {
      sx = this.widthFactor;
    }
    if (Math.abs(this.oblique) > 1e-3) {
      tx = Math.tan((this.oblique * Math.PI) / 180);
    }
    // fmt: off
    let t = new Matrix44([
      sx, 0.0, 0.0, 0.0,
      tx, 1.0, 0.0, 0.0,
      0.0, 0.0, 1.0, 0.0,
      left, bottom, 0.0, 1.0,
    ]);
    // fmt: on
    if (m !== undefined) {
      t = t.mul(m);
    }
    this.backend.drawText(this.text, t, this.properties, this.capHeight);
  }
}

export function complexMtextRenderer(
  ctx: RenderContext,
  backend: DrawInterface,
  mtext: MText,
  properties: Properties,
): void {
  const cmr = new ComplexMTextRenderer(ctx, backend, properties);
  const align = mtext.dxf.attachment_point as unknown as tl.LayoutAlignment;
  const layoutEngine = cmr.layoutEngine(mtext);
  layoutEngine.place(0, 0, align);
  layoutEngine.render(mtext.ucs().matrix);
}

export class ComplexMTextRenderer extends AbstractMTextRenderer {
  private _renderCtx: RenderContext;
  private _backend: DrawInterface;
  private _properties: Properties;

  constructor(ctx: RenderContext, backend: DrawInterface, properties: Properties) {
    super();
    this._renderCtx = ctx;
    this._backend = backend;
    this._properties = properties;
  }

  override word(text: string, ctx: MTextContext): tl.ContentCell {
    return new tl.Text(
      this.getFont(ctx).textWidth(text),
      ctx.capHeight,
      ctx.align as unknown as tl.CellAlignment,
      this.getStroke(ctx),
      new TextRenderer(
        text,
        ctx.capHeight,
        ctx.widthFactor,
        ctx.oblique,
        this.newTextProperties(this._properties, ctx),
        this._backend,
      ),
    );
  }

  override fraction(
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
        new FrameRenderer(this._properties, this._backend),
      );
    } else {
      return this.word(upr, ctx);
    }
  }

  override getFontFace(_mtext: MText): MTextFontFace {
    // PORT: the MTEXT layout machinery uses the tools/text FontFace stub while
    // Properties.font is a fonts.FontFace; bridge the two structurally.
    return this._properties.font as unknown as MTextFontFace;
  }

  override makeBgRenderer(mtext: MText): tl.ContentRenderer {
    const dxf = mtext.dxf;
    const bgFill = (dxf.get("bg_fill", 0) as number) ?? 0;

    let bgAci: number | null = null;
    let bgTrueColor: number | null = null;
    let bgProperties: Properties | null = null;
    let hasTextFrame = false;
    let offset = 0;
    if (bgFill) {
      // The fill scale is a multiple of the initial char height; a scale of 1
      // fits exactly the outer border of the column -> offset = 0
      offset = (dxf.char_height as number) * ((dxf.get("box_fill_scale", 1.5) as number) - 1);
      if (bgFill & constNs.MTEXT_BG_COLOR) {
        if (dxf.hasattr("bg_fill_color")) {
          bgAci = dxf.bg_fill_color as number;
        }
        if (dxf.hasattr("bg_fill_true_color")) {
          bgAci = null;
          bgTrueColor = dxf.bg_fill_true_color as number;
        }
        if ((bgFill & 3) === 3) {
          // canvas color = bit 0 and 1 set; cannot detect from DXF document
          bgAci = null;
          bgTrueColor = null;
        }
      }
      if (bgFill & constNs.MTEXT_TEXT_FRAME) {
        hasTextFrame = true;
      }
      bgProperties = this.newBgProperties(bgAci, bgTrueColor);
    }

    return new ColumnBackgroundRenderer(
      this._properties,
      this._backend,
      bgProperties,
      offset,
      hasTextFrame,
    );
  }

  get backend(): DrawInterface {
    return this._backend;
  }

  resolveAciColor(aci: number): Color {
    return this._renderCtx.resolveAciColor(aci, this._properties.layer);
  }

  newTextProperties(properties: Properties, ctx: MTextContext): Properties {
    const newProperties = copyProperties(properties);
    if (ctx.rgb === null) {
      newProperties.color = this.resolveAciColor(ctx.aci);
    } else {
      newProperties.color = rgbToHex(ctx.rgb);
    }
    newProperties.font = ctx.fontFace as unknown as fonts.FontFace;
    return newProperties;
  }

  newBgProperties(aci: number | null, trueColor: number | null): Properties {
    const newProperties = copyProperties(this._properties);
    newProperties.color = this._renderCtx.currentLayoutProperties.backgroundColor;
    if (trueColor === null) {
      if (aci !== null) {
        newProperties.color = this.resolveAciColor(aci);
      }
      // else canvas background color
    } else {
      newProperties.color = rgbToHex(colors.int2rgb(trueColor));
    }
    return newProperties;
  }
}

function copyProperties(p: Properties): Properties {
  const clone = new Properties();
  Object.assign(clone, p);
  return clone;
}

function isClose(a: number, b: number, relTol = 1e-6): boolean {
  return Math.abs(a - b) <= relTol * Math.max(Math.abs(a), Math.abs(b));
}
