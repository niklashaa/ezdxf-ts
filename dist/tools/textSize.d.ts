import { Matrix44, Vec2 } from "../math/index.js";
import { Text, MText } from "../entities/index.js";
import * as tl from "./textLayout.js";
import { MTextContext, FontFace } from "./text.js";
import { AbstractMTextRenderer, estimateMtextExtents } from "../render/abstractMtextRenderer.js";
export { estimateMtextExtents };
export declare class TextSize {
    readonly width: number;
    readonly capHeight: number;
    readonly totalHeight: number;
    constructor(width: number, capHeight: number, // height of "X" without descender
    totalHeight: number);
}
export declare class MTextSize {
    readonly totalWidth: number;
    readonly totalHeight: number;
    readonly columnWidth: number;
    readonly gutterWidth: number;
    readonly columnHeights: readonly number[];
    constructor(totalWidth: number, totalHeight: number, columnWidth: number, gutterWidth: number, columnHeights: readonly number[]);
    get columnCount(): number;
}
/**
 * Returns the measured text width, the font cap-height and the font total-height
 * for a `Text` entity.
 *
 * PORT: without the real fonts module the `MonospaceFont` is used and the
 * measurements are very inaccurate (matches upstream's fallback path).
 */
export declare function textSize(text: Text): TextSize;
/**
 * Returns the total-width, -height and columns information for an `MText` entity.
 *
 * Attention: The required full layout calculation is slow!
 */
export declare function mtextSize(mtext: MText, tool?: MTextSizeDetector): MTextSize;
export declare class MTextSizeDetector extends AbstractMTextRenderer {
    doNothing: tl.DoNothingRenderer;
    renderer: tl.ContentRenderer;
    constructor();
    reset(): void;
    word(text: string, ctx: MTextContext): tl.ContentCell;
    fraction(data: readonly [string, string, string], ctx: MTextContext): tl.ContentCell;
    getFontFace(_mtext: MText): FontFace;
    makeBgRenderer(_mtext: MText): tl.ContentRenderer;
    measure(mtext: MText): tl.Layout;
}
/**
 * Collects word sizes as tuples of the lower left corner and the upper right
 * corner as Vec2 objects, ignores lines.
 */
export declare class WordSizeCollector extends tl.DoNothingRenderer {
    wordBoxes: [Vec2, Vec2][];
    render(left: number, bottom: number, right: number, top: number, _m?: Matrix44): void;
}
export declare class WordSizeDetector extends MTextSizeDetector {
    reset(): void;
    measure(mtext: MText): tl.Layout;
    wordBoxes(): [Vec2, Vec2][];
}
