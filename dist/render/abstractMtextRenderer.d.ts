import { MText, MTextColumns } from "../entities/mtext.js";
import { type AbstractFont } from "../fonts/fonts.js";
import * as tl from "../tools/textLayout.js";
import { MTextContext, FontFace, type TabStop as MTextTabStop } from "../tools/text.js";
export declare function makeDefaultTabStops(capHeight: number, width: number): tl.TabStop[];
export declare function appendDefaultTabStops(tabStops: tl.TabStop[], defaultStops: readonly tl.TabStop[]): void;
export declare function makeTabStops(capHeight: number, width: number, tabStops: readonly MTextTabStop[], defaultStops: readonly tl.TabStop[]): tl.TabStop[];
export declare function getStroke(ctx: MTextContext): number;
export declare function newParagraph(cells: tl.Cell[], ctx: MTextContext, capHeight: number, lineSpacing?: number, width?: number, defaultStops?: readonly tl.TabStop[] | null): tl.ParagraphLike;
export declare function superGlue(): tl.NonBreakingSpace;
export declare function estimateMtextExtents(mtext: MText): [number, number];
export declare function definedWidth(mtext: MText): number;
export declare function columnHeights(columns: MTextColumns): (number | null)[];
export declare abstract class AbstractMTextRenderer {
    protected _fontCache: Map<string, AbstractFont>;
    abstract word(text: string, ctx: MTextContext): tl.ContentCell;
    abstract fraction(data: readonly [string, string, string], ctx: MTextContext): tl.ContentCell;
    abstract getFontFace(mtext: MText): FontFace;
    abstract makeBgRenderer(mtext: MText): tl.ContentRenderer;
    makeMtextContext(mtext: MText): MTextContext;
    getFont(ctx: MTextContext): AbstractFont;
    getStroke(ctx: MTextContext): number;
    getStacking(type_: string): tl.Stacking;
    spaceWidth(ctx: MTextContext): number;
    space(ctx: MTextContext): tl.Space;
    tabulator(ctx: MTextContext): tl.Tabulator;
    nonBreakingSpace(ctx: MTextContext): tl.NonBreakingSpace;
    layoutEngine(mtext: MText): tl.Layout;
}
