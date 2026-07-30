// Copyright (c) 2021-2026, Manfred Moitzi
// License: MIT License
//
// Port of upstream/src/ezdxf/tools/text_size.py
import { Vec2 } from "../math/index.js";
import { getFontName } from "../entities/dxfgfx.js";
import { MonospaceFont, makeFont, } from "../fonts/fonts.js";
import * as tl from "./textLayout.js";
import { validTextHeight, FontFace } from "./text.js";
import { AbstractMTextRenderer, estimateMtextExtents, } from "../render/abstractMtextRenderer.js";
// estimate_mtext_extents() belongs also to the topic of this module, users may
// look here first.
export { estimateMtextExtents };
export class TextSize {
    width;
    capHeight;
    totalHeight;
    constructor(width, 
    // The text entity has a fixed font:
    capHeight, // height of "X" without descender
    totalHeight) {
        this.width = width;
        this.capHeight = capHeight;
        this.totalHeight = totalHeight;
    }
}
export class MTextSize {
    totalWidth;
    totalHeight;
    columnWidth;
    gutterWidth;
    columnHeights;
    constructor(totalWidth, totalHeight, columnWidth, gutterWidth, columnHeights) {
        this.totalWidth = totalWidth;
        this.totalHeight = totalHeight;
        this.columnWidth = columnWidth;
        this.gutterWidth = gutterWidth;
        this.columnHeights = columnHeights;
    }
    // Storing additional font metrics like "cap_height" makes no sense, because the
    // font metrics can be variable by using inline codes to vary the text height or
    // the width factor or even changing the used font at all.
    get columnCount() {
        return this.columnHeights.length;
    }
}
/**
 * Returns the measured text width, the font cap-height and the font total-height
 * for a `Text` entity.
 *
 * PORT: without the real fonts module the `MonospaceFont` is used and the
 * measurements are very inaccurate (matches upstream's fallback path).
 */
export function textSize(text) {
    const widthFactor = text.dxf.getDefault("width");
    let textWidth = 0.0;
    const capHeight = validTextHeight(text.dxf.getDefault("height"));
    let font = new MonospaceFont(capHeight, widthFactor);
    if (text.doc != null) {
        const fontName = getFontName(text);
        font = makeFont(fontName, capHeight, widthFactor);
    }
    const totalHeight = font.measurements.totalHeight;
    const content = text.plainText();
    if (content) {
        textWidth = font.textWidth(content);
    }
    return new TextSize(textWidth, capHeight, totalHeight);
}
/**
 * Returns the total-width, -height and columns information for an `MText` entity.
 *
 * Attention: The required full layout calculation is slow!
 */
export function mtextSize(mtext, tool) {
    tool = tool ?? new MTextSizeDetector();
    let columnHeights = [0.0];
    let gutterWidth = 0.0;
    let columnWidth = 0.0;
    if (mtext.text) {
        const columns = [...tool.measure(mtext)];
        if (columns.length) {
            const firstColumn = columns[0];
            // same values for all columns
            columnWidth = firstColumn.totalWidth;
            gutterWidth = firstColumn.gutter;
            columnHeights = columns.map((column) => column.totalHeight);
        }
    }
    const count = columnHeights.length;
    return new MTextSize(columnWidth * count + gutterWidth * (count - 1), Math.max(...columnHeights), columnWidth, gutterWidth, [...columnHeights]);
}
export class MTextSizeDetector extends AbstractMTextRenderer {
    doNothing;
    renderer;
    constructor() {
        super();
        this.doNothing = new tl.DoNothingRenderer();
        this.renderer = this.doNothing;
    }
    reset() { }
    word(text, ctx) {
        return new tl.Text(
        // The first call to getFont() is very slow!
        this.getFont(ctx).textWidth(text), ctx.capHeight, ctx.align, tl.Stroke.NO_STROKE, this.renderer);
    }
    fraction(data, ctx) {
        const [upr, lwr, type_] = data;
        if (type_) {
            return new tl.Fraction(this.word(upr, ctx), this.word(lwr, ctx), this.getStacking(type_), tl.CellAlignment.BOTTOM, this.renderer);
        }
        else {
            return this.word(upr, ctx);
        }
    }
    getFontFace(_mtext) {
        // PORT: `fonts.get_entity_font_face` is deferred; the font face does not
        // affect MonospaceFont measurement, so the default face is sufficient.
        return new FontFace();
    }
    makeBgRenderer(_mtext) {
        return this.doNothing;
    }
    measure(mtext) {
        this.reset();
        const layout = this.layoutEngine(mtext);
        layout.place();
        return layout;
    }
}
/**
 * Collects word sizes as tuples of the lower left corner and the upper right
 * corner as Vec2 objects, ignores lines.
 */
export class WordSizeCollector extends tl.DoNothingRenderer {
    wordBoxes = [];
    render(left, bottom, right, top, _m) {
        this.wordBoxes.push([new Vec2(left, bottom), new Vec2(right, top)]);
    }
}
export class WordSizeDetector extends MTextSizeDetector {
    reset() {
        this.renderer = new WordSizeCollector();
    }
    measure(mtext) {
        const layout = super.measure(mtext);
        layout.render();
        return layout;
    }
    wordBoxes() {
        return this.renderer.wordBoxes;
    }
}
