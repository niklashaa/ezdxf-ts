import { MText } from "../entities/mtext.js";
import { Textstyle } from "../entities/textstyle.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import * as tl from "../tools/textLayout.js";
import { MTextContext, FontFace } from "../tools/text.js";
import { AbstractMTextRenderer } from "../render/abstractMtextRenderer.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type GenericLayoutType = CreatorInterface;
interface StyleTableLike {
    get(name: string): Textstyle | null;
    addEntry(entry: Textstyle): void;
}
interface DocLike {
    styles: StyleTableLike;
}
/**
 * Returns the `FontFace` defined by the associated text style. Returns the
 * default font face if the `entity` does not have or support the DXF attribute
 * "style".
 *
 * Pass a DXF document as argument `doc` to resolve text styles for virtual
 * entities which are not assigned to a DXF document. `doc` always overrides the
 * DXF document to which the `entity` is assigned.
 */
export declare function getFontFace(entity: DXFGraphic, doc?: DocLike | null): FontFace;
export declare function getColorAttribs(ctx: MTextContext): Record<string, unknown>;
export declare function makeBgRenderer(mtext: MText, layout: GenericLayoutType): tl.ContentRenderer;
export declare function getBaseAttribs(mtext: MText): Record<string, unknown>;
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
export declare class MTextExplode extends AbstractMTextRenderer {
    layout: GenericLayoutType;
    private _doc;
    private _spacingFactor;
    private _requiredTextStyles;
    currentBaseAttribs: Record<string, unknown>;
    constructor(layout: GenericLayoutType, doc?: DocLike | null, spacingFactor?: number);
    layoutEngine(mtext: MText): tl.Layout;
    word(text: string, ctx: MTextContext): tl.ContentCell;
    fraction(data: readonly [string, string, string], ctx: MTextContext): tl.ContentCell;
    getFontFace(mtext: MText): FontFace;
    makeBgRenderer(mtext: MText): tl.ContentRenderer;
    mtextExplodedTextStyle(fontFace: FontFace): string;
    getTextAttribs(ctx: MTextContext): Record<string, unknown>;
    /**
     * Explode `mtext` and destroy the source entity if argument `destroy` is
     * `true`.
     */
    explode(mtext: MText, destroy?: boolean): void;
    /**
     * Create required text styles. This method is called automatically if the
     * class is used as context manager. This method does not work with virtual
     * layouts if no document was assigned at initialization!
     */
    finalize(): void;
    makeRequiredStyleTableEntries(): Textstyle[];
}
export {};
