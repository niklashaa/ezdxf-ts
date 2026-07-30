import { MText } from "../../entities/index.js";
import { Matrix44, Vec3, type UVec } from "../../math/index.js";
import { AbstractMTextRenderer } from "../../render/abstractMtextRenderer.js";
import * as tl from "../../tools/textLayout.js";
import type { MTextContext, FontFace as MTextFontFace } from "../../tools/text.js";
import { Properties, RenderContext } from "./properties.js";
import type { Color } from "./typeHints.js";
/** The subset of the pipeline used by the complex MTEXT renderer. */
export interface DrawInterface {
    drawLine(start: UVec, end: UVec, properties: Properties): void;
    drawFilledPolygon(points: Iterable<UVec>, properties: Properties): void;
    drawText(text: string, transform: Matrix44, properties: Properties, capHeight: number, dxftype?: string): void;
}
export declare class FrameRenderer extends tl.ContentRenderer {
    protected properties: Properties;
    protected backend: DrawInterface;
    constructor(properties: Properties, backend: DrawInterface);
    render(left: number, bottom: number, right: number, top: number, m?: Matrix44): void;
    protected _renderOutline(vertices: Vec3[]): void;
    line(x1: number, y1: number, x2: number, y2: number, m?: Matrix44): void;
}
export declare class ColumnBackgroundRenderer extends FrameRenderer {
    private bgProperties;
    private offset;
    private hasTextFrame;
    constructor(properties: Properties, backend: DrawInterface, bgProperties?: Properties | null, offset?: number, hasTextFrame?: boolean);
    render(left: number, bottom: number, right: number, top: number, m?: Matrix44): void;
}
export declare class TextRenderer extends FrameRenderer {
    private text;
    private capHeight;
    private widthFactor;
    private oblique;
    constructor(text: string, capHeight: number, widthFactor: number, oblique: number, // angle in degrees
    properties: Properties, backend: DrawInterface);
    render(left: number, bottom: number, _right: number, _top: number, m?: Matrix44): void;
}
export declare function complexMtextRenderer(ctx: RenderContext, backend: DrawInterface, mtext: MText, properties: Properties): void;
export declare class ComplexMTextRenderer extends AbstractMTextRenderer {
    private _renderCtx;
    private _backend;
    private _properties;
    constructor(ctx: RenderContext, backend: DrawInterface, properties: Properties);
    word(text: string, ctx: MTextContext): tl.ContentCell;
    fraction(data: readonly [string, string, string], ctx: MTextContext): tl.ContentCell;
    getFontFace(_mtext: MText): MTextFontFace;
    makeBgRenderer(mtext: MText): tl.ContentRenderer;
    get backend(): DrawInterface;
    resolveAciColor(aci: number): Color;
    newTextProperties(properties: Properties, ctx: MTextContext): Properties;
    newBgProperties(aci: number | null, trueColor: number | null): Properties;
}
