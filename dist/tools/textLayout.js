// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// Port of upstream/src/ezdxf/tools/text_layout.py
//
// Text Layout Engine
// ==================
//
// The main goal of this text layout engine is to layout words as boxes in
// columns, paragraphs, and (bullet) lists.
//
// See the upstream module docstring for the full description of the content
// organization (containers vs. simple boxes, cells, glue, lines, ...). This is a
// faithful 1:1 port; behavior, including quirks, is preserved.
import { BoundingBox2d } from "../math/index.js";
import { leading } from "./text.js";
export { leading } from "./text.js";
export const LOREM_IPSUM = `Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed
diam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed
diam voluptua. At vero eos et accusam et justo duo dolores et ea rebum. Stet
clita kasd gubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet.
`;
export class LayoutError extends Error {
}
export var Stacking;
(function (Stacking) {
    Stacking[Stacking["OVER"] = 0] = "OVER";
    Stacking[Stacking["LINE"] = 1] = "LINE";
    Stacking[Stacking["SLANTED"] = 2] = "SLANTED";
})(Stacking || (Stacking = {}));
export var LayoutAlignment;
(function (LayoutAlignment) {
    LayoutAlignment[LayoutAlignment["TOP_LEFT"] = 1] = "TOP_LEFT";
    LayoutAlignment[LayoutAlignment["TOP_CENTER"] = 2] = "TOP_CENTER";
    LayoutAlignment[LayoutAlignment["TOP_RIGHT"] = 3] = "TOP_RIGHT";
    LayoutAlignment[LayoutAlignment["MIDDLE_LEFT"] = 4] = "MIDDLE_LEFT";
    LayoutAlignment[LayoutAlignment["MIDDLE_CENTER"] = 5] = "MIDDLE_CENTER";
    LayoutAlignment[LayoutAlignment["MIDDLE_RIGHT"] = 6] = "MIDDLE_RIGHT";
    LayoutAlignment[LayoutAlignment["BOTTOM_LEFT"] = 7] = "BOTTOM_LEFT";
    LayoutAlignment[LayoutAlignment["BOTTOM_CENTER"] = 8] = "BOTTOM_CENTER";
    LayoutAlignment[LayoutAlignment["BOTTOM_RIGHT"] = 9] = "BOTTOM_RIGHT";
})(LayoutAlignment || (LayoutAlignment = {}));
export var CellAlignment;
(function (CellAlignment) {
    CellAlignment[CellAlignment["BOTTOM"] = 0] = "BOTTOM";
    CellAlignment[CellAlignment["CENTER"] = 1] = "CENTER";
    CellAlignment[CellAlignment["TOP"] = 2] = "TOP";
})(CellAlignment || (CellAlignment = {}));
export var ParagraphAlignment;
(function (ParagraphAlignment) {
    ParagraphAlignment[ParagraphAlignment["LEFT"] = 1] = "LEFT";
    ParagraphAlignment[ParagraphAlignment["RIGHT"] = 2] = "RIGHT";
    ParagraphAlignment[ParagraphAlignment["CENTER"] = 3] = "CENTER";
    ParagraphAlignment[ParagraphAlignment["JUSTIFIED"] = 4] = "JUSTIFIED";
})(ParagraphAlignment || (ParagraphAlignment = {}));
export var TabStopType;
(function (TabStopType) {
    TabStopType[TabStopType["LEFT"] = 0] = "LEFT";
    TabStopType[TabStopType["RIGHT"] = 1] = "RIGHT";
    TabStopType[TabStopType["CENTER"] = 2] = "CENTER";
})(TabStopType || (TabStopType = {}));
/** Port of upstream `TabStop` NamedTuple (pos: float = 0.0, kind = LEFT). */
export class TabStop {
    pos;
    kind;
    constructor(pos = 0.0, kind = TabStopType.LEFT) {
        this.pos = pos;
        this.kind = kind;
    }
}
export function* loremIpsum(count = 100) {
    const words = LOREM_IPSUM.split(/\s+/).filter((w) => w.length > 0);
    let i = 0;
    let yielded = 0;
    while (yielded < count) {
        yield words[i % words.length];
        i += 1;
        yielded += 1;
    }
}
export class ContentRenderer {
}
export class DoNothingRenderer extends ContentRenderer {
    render(_left, _bottom, _right, _top, _m) { }
    line(_x1, _y1, _x2, _y2, _m) { }
}
/** Returns the box margins in CSS like order: top, right, bottom, left. */
export function resolveMargins(margins) {
    if (margins == null) {
        return [0, 0, 0, 0];
    }
    const count = margins.length;
    if (count === 4) {
        // CSS: top, right, bottom, left
        return [margins[0], margins[1], margins[2], margins[3]];
    }
    if (count === 3) {
        // CSS: top, right, bottom, left=right
        return [margins[0], margins[1], margins[2], margins[1]];
    }
    if (count === 2) {
        // CSS: top, right, bottom=top, left=right
        return [margins[0], margins[1], margins[0], margins[1]];
    }
    if (count === 1) {
        // CSS: top, right=top, bottom=top, left=top
        return [margins[0], margins[0], margins[0], margins[0]];
    }
    return [0, 0, 0, 0];
}
/** Returns the left top corner adjusted to the given alignment. */
export function insertLocation(align, width, height) {
    let left = 0.0;
    let top = 0.0;
    const center = width / 2.0;
    const middle = height / 2.0;
    if (align === LayoutAlignment.TOP_LEFT) {
        // pass
    }
    else if (align === LayoutAlignment.TOP_CENTER) {
        [left, top] = [-center, 0];
    }
    else if (align === LayoutAlignment.TOP_RIGHT) {
        [left, top] = [-width, 0];
    }
    else if (align === LayoutAlignment.MIDDLE_LEFT) {
        [left, top] = [0, middle];
    }
    else if (align === LayoutAlignment.MIDDLE_CENTER) {
        [left, top] = [-center, middle];
    }
    else if (align === LayoutAlignment.MIDDLE_RIGHT) {
        [left, top] = [-width, middle];
    }
    else if (align === LayoutAlignment.BOTTOM_LEFT) {
        [left, top] = [0, height];
    }
    else if (align === LayoutAlignment.BOTTOM_CENTER) {
        [left, top] = [-center, height];
    }
    else if (align === LayoutAlignment.BOTTOM_RIGHT) {
        [left, top] = [-width, height];
    }
    return [left, top];
}
export class Box {
    /**
     * Returns the 2D bounding box of the container. If the cell is not placed the
     * top/left corner is (0, 0).
     */
    bbox() {
        let x;
        let y;
        try {
            [x, y] = this.finalLocation();
            if (x == null || y == null) {
                x = 0;
                y = 0;
            }
        }
        catch (e) {
            if (e instanceof LayoutError || e instanceof TypeError) {
                x = 0;
                y = 0;
            }
            else {
                throw e;
            }
        }
        return new BoundingBox2d([
            [x, y],
            [x + this.totalWidth, y - this.totalHeight],
        ]);
    }
}
export class Cell extends Box {
    isVisible = false;
    place(_x, _y) {
        // Base cells do not render anything, therefore placing the content is
        // not necessary
    }
    finalLocation() {
        // Base cells do not render anything, therefore final location is not
        // important
        return [0, 0];
    }
    render(_m) { }
}
export class Glue extends Cell {
    static EMPTY = [];
    _width;
    _minWidth;
    _maxWidth;
    constructor(width, minWidth, maxWidth) {
        super();
        this._width = Number(width);
        this._minWidth = minWidth ? Number(minWidth) : this._width;
        this._maxWidth = maxWidth ?? null;
    }
    resize(width) {
        const maxWidth = this._maxWidth;
        if (maxWidth != null) {
            width = Math.min(maxWidth, width);
        }
        this._width = Math.max(width, this._minWidth);
    }
    get canShrink() {
        return this._minWidth < this._width;
    }
    get canGrow() {
        return this._maxWidth == null || this._width < this._maxWidth;
    }
    get totalWidth() {
        return this._width;
    }
    get totalHeight() {
        return 0;
    }
    toSpace() {
        return new Space(this._width, this._minWidth, this._maxWidth);
    }
}
export class Space extends Glue {
}
export class NonBreakingSpace extends Glue {
}
export class Tabulator extends Glue {
}
export class ContentCell extends Cell {
    isVisible = true;
    _finalX = null;
    _finalY = null;
    _width;
    _height;
    valign;
    renderer;
    constructor(width, height, valign = CellAlignment.BOTTOM, renderer = null) {
        super();
        this._width = Number(width);
        this._height = Number(height);
        this.valign = valign; // public attribute read/write
        this.renderer = renderer;
    }
    setFinalLocation(x, y) {
        this._finalX = x;
        this._finalY = y;
    }
    finalLocation() {
        return [this._finalX, this._finalY];
    }
    get totalWidth() {
        return this._width;
    }
    get totalHeight() {
        return this._height;
    }
    /** (x, y) is the top/left corner */
    place(x, y) {
        this._finalX = x;
        this._finalY = y;
    }
}
/** Stroke bit values (flags), can be combined: UNDERLINE + OVERLINE. */
export const Stroke = {
    NO_STROKE: 0,
    UNDERLINE: 1,
    STRIKE_THROUGH: 2,
    OVERLINE: 4,
    CONTINUE: 8, // continue stroke to following text cell
};
export class Text extends ContentCell {
    stroke;
    constructor(width, height, valign = CellAlignment.BOTTOM, stroke = Stroke.NO_STROKE, renderer = null) {
        super(width, height, valign, renderer);
        this.stroke = Math.trunc(stroke); // public attribute read/write
    }
    render(m) {
        const [left, top] = this.finalLocation();
        const height = this.totalHeight;
        const bottom = top - height;
        const right = left + this.totalWidth;
        this.renderer.render(left, bottom, right, top, m);
    }
    renderStroke(extendLeft = 0, extendRight = 0, m) {
        let [left, top] = this.finalLocation();
        left -= extendLeft;
        const height = this.totalHeight;
        const bottom = top - height;
        const right = left + this.totalWidth + extendRight;
        const renderer = this.renderer;
        if (renderer == null) {
            throw new Error("assert renderer is not None");
        }
        // render underline, strike through, overline
        const spacing = height / 5; // ???
        if (this.stroke & Stroke.UNDERLINE) {
            const y = bottom - spacing;
            renderer.line(left, y, right, y, m);
        }
        if (this.stroke & Stroke.STRIKE_THROUGH) {
            const y = (top + bottom) / 2;
            renderer.line(left, y, right, y, m);
        }
        if (this.stroke & Stroke.OVERLINE) {
            const y = top + spacing;
            renderer.line(left, y, right, y, m);
        }
    }
}
export function renderCells(cells, m) {
    for (const cell of cells) {
        if (cell.isVisible) {
            cell.render(m);
        }
    }
}
/** Render text cell strokes across glue cells. */
export function renderTextStrokes(cells, m) {
    // Should be called for container with horizontal arranged text cells
    // like HCellGroup to create underline, overline and strike through
    // features. Can not render strokes across line breaks!
    const strokeExtension = (index) => {
        let extend = 0;
        let i = index + 1;
        const count = cells.length;
        while (i < count) {
            const cell = cells[i];
            // extend stroke only across adjacent glue cells:
            if (cell instanceof Glue) {
                extend += cell.totalWidth;
            }
            else {
                break;
            }
            i += 1;
        }
        return extend;
    };
    for (let index = 0; index < cells.length; index++) {
        const cell = cells[index];
        if (cell instanceof Text && cell.stroke) {
            const extend = cell.stroke & Stroke.CONTINUE ? strokeExtension(index) : 0;
            cell.renderStroke(0, extend, m);
        }
    }
}
export class Fraction extends ContentCell {
    static HEIGHT_SCALE = 1.2;
    _stacking;
    _topContent;
    _bottomContent;
    constructor(top, bottom, stacking = Stacking.OVER, valign = CellAlignment.BOTTOM, renderer = null) {
        super(0, 0, valign, renderer);
        this._stacking = stacking;
        this._topContent = top;
        this._bottomContent = bottom;
        this._updateSize();
    }
    _updateSize() {
        const top = this._topContent;
        const bottom = this._bottomContent;
        if (this._stacking === Stacking.SLANTED) {
            this._height = top.totalHeight + bottom.totalHeight;
            this._width = top.totalWidth + bottom.totalWidth;
        }
        else {
            this._height =
                Fraction.HEIGHT_SCALE * (top.totalHeight + bottom.totalHeight);
            this._width = Math.max(top.totalWidth, bottom.totalWidth);
        }
    }
    /** (x, y) is the top/left corner */
    place(x, y) {
        this._finalX = x;
        this._finalY = y;
        const width = this.totalWidth;
        const height = this.totalHeight;
        const topContent = this._topContent;
        const bottomContent = this._bottomContent;
        if (topContent == null || bottomContent == null) {
            throw new LayoutError("no content set");
        }
        if (this._stacking === Stacking.SLANTED) {
            topContent.place(x, y); // left/top
            x += width - bottomContent.totalWidth;
            y -= height - bottomContent.totalHeight;
            bottomContent.place(x, y); // right/bottom
        }
        else {
            const center = x + width / 2;
            x = center - topContent.totalWidth / 2;
            topContent.place(x, y); // center/top
            x = center - bottomContent.totalWidth / 2;
            y -= height - bottomContent.totalHeight;
            bottomContent.place(x, y); // center/bottom
        }
    }
    render(m) {
        this._topContent.render(m);
        this._bottomContent.render(m);
        if (this._stacking !== Stacking.OVER) {
            this._renderLine(m);
        }
    }
    _renderLine(m) {
        const [x, y] = this.finalLocation();
        const tw = this.totalWidth;
        const th = this.totalHeight;
        let x1;
        let x2;
        let y1;
        let y2;
        if (this._stacking === Stacking.LINE) {
            x1 = x;
            x2 = x + tw;
            y1 = y2 = y - th / 2;
        }
        else {
            // SLANTED
            const delta = Math.min(tw, th) / 2;
            const cx = x + this._topContent.totalWidth;
            const cy = y - this._topContent.totalHeight;
            x1 = cx - delta;
            y1 = cy - delta;
            x2 = cx + delta;
            y2 = cy + delta;
        }
        this.renderer.line(x1, y1, x2, y2, m);
    }
}
// isinstance helpers (upstream `_content`, `_glue`, `_no_break` tuples):
function isContent(cell) {
    return cell instanceof Text || cell instanceof Fraction;
}
function isGlue(cell) {
    return (cell instanceof Space ||
        cell instanceof NonBreakingSpace ||
        cell instanceof Tabulator);
}
function isNoBreak(cell) {
    return cell instanceof Text || cell instanceof NonBreakingSpace;
}
export function normalizeCells(cellsInput) {
    const cells = [...cellsInput];
    const content = [];
    let prev = null;
    const replacePendingNbspBySpaces = () => {
        let index = content.length - 1;
        while (index >= 0) {
            const cell = content[index];
            if (cell instanceof NonBreakingSpace) {
                content[index] = cell.toSpace();
                index -= 1;
            }
            else {
                return;
            }
        }
    };
    const isUselessNbsp = (index) => {
        const peek = cells[index + 1];
        if (peek === undefined) {
            return true;
        }
        if (!(prev != null && isNoBreak(prev)) || !isNoBreak(peek)) {
            return true;
        }
        return false;
    };
    for (let index = 0; index < cells.length; index++) {
        let cell = cells[index];
        if (isContent(cell)) {
            if (prev != null && isContent(prev)) {
                throw new LayoutError("no glue between content cells");
            }
        }
        else if (cell instanceof NonBreakingSpace && isUselessNbsp(index)) {
            cell = cell.toSpace();
            replacePendingNbspBySpaces();
        }
        prev = cell;
        content.push(cell);
    }
    // remove pending glue:
    while (content.length && isGlue(content[content.length - 1])) {
        content.pop();
    }
    return content;
}
export class Container extends Box {
    _finalX = null;
    _finalY = null;
    _contentWidth;
    _contentHeight;
    _margins;
    renderer;
    constructor(width, height = null, margins, renderer = null) {
        super();
        // _contentWidth is None for: defined by content
        this._contentWidth = width;
        // _contentHeight is None for: defined by content
        this._contentHeight = height;
        // margins are always defined
        this._margins = resolveMargins(margins);
        // content renderer is optional:
        this.renderer = renderer;
    }
    place(x, y) {
        this._finalX = x;
        this._finalY = y;
        this.placeContent();
    }
    finalLocation() {
        if (!this.isPlaced()) {
            throw new LayoutError("Container is not placed.");
        }
        return [this._finalX, this._finalY];
    }
    isPlaced() {
        return this._finalX != null && this._finalY != null;
    }
    get topMargin() {
        return this._margins[0];
    }
    get rightMargin() {
        return this._margins[1];
    }
    get bottomMargin() {
        return this._margins[2];
    }
    get leftMargin() {
        return this._margins[3];
    }
    get contentWidth() {
        if (this._contentWidth == null) {
            return 0;
        }
        else {
            return this._contentWidth;
        }
    }
    get totalWidth() {
        return this.contentWidth + this.rightMargin + this.leftMargin;
    }
    get contentHeight() {
        if (this._contentHeight == null) {
            return 0;
        }
        else {
            return this._contentHeight;
        }
    }
    get hasFlexHeight() {
        return this._contentHeight == null;
    }
    get totalHeight() {
        return this.contentHeight + this.topMargin + this.bottomMargin;
    }
    render(m) {
        // (x, y) is the top/left corner
        if (!this.isPlaced()) {
            throw new LayoutError("Layout has to be placed before rendering");
        }
        if (this.renderer) {
            this.renderBackground(m);
        }
        this.renderContent(m);
    }
    /** Render content at the final location. */
    renderContent(m) {
        for (const entity of this) {
            entity.render(m);
        }
    }
    /** Render background at the final location. (x, y) is the top/left corner */
    renderBackground(m) {
        // Render content background inclusive margins!
        const [x, y] = this.finalLocation();
        if (this.renderer) {
            this.renderer.render(x, y - this.totalHeight, x + this.totalWidth, y, m);
        }
    }
}
/**
 * Spacer between two paragraphs, represents empty lines like in
 * "line1\n\nline2".
 */
export class EmptyParagraph extends Cell {
    _height;
    _width;
    _lastLineSpacing;
    constructor(capHeight, lineSpacing = 1) {
        super();
        this._height = capHeight;
        this._width = 0;
        this._lastLineSpacing = leading(capHeight, lineSpacing) - capHeight;
    }
    get totalWidth() {
        return this._width;
    }
    get totalHeight() {
        return this._height;
    }
    setTotalWidth(width) {
        this._width = width;
    }
    distributeContent(_height) {
        return null;
    }
    get distanceToNextParagraph() {
        return this._lastLineSpacing;
    }
}
export class Paragraph extends Container {
    _align;
    _indentFirst;
    _indentLeft;
    _indentRight;
    _lineSpacing;
    _tabStops;
    _cells = [];
    _lines = [];
    _lastLineSpacing = 0.0;
    constructor(width = null, // defined by parent container
    align = ParagraphAlignment.LEFT, indent = [0, 0, 0], lineSpacing = 1, margins, tabStops, renderer = null) {
        super(width, null, margins, renderer);
        this._align = align;
        const [first, left, right] = indent;
        this._indentFirst = first;
        this._indentLeft = left;
        this._indentRight = right;
        this._lineSpacing = lineSpacing;
        this._tabStops = tabStops || [];
    }
    [Symbol.iterator]() {
        return this._lines[Symbol.iterator]();
    }
    get distanceToNextParagraph() {
        return this._lastLineSpacing;
    }
    setTotalWidth(width) {
        this._contentWidth = width - this.leftMargin - this.rightMargin;
        if (this._contentWidth < 1e-6) {
            throw new LayoutError("invalid width, no usable space left");
        }
    }
    appendContent(content) {
        this._cells.push(...content);
    }
    lineWidth(first) {
        let indent = this._indentRight;
        indent += first ? this._indentFirst : this._indentLeft;
        return this.contentWidth - indent;
    }
    placeContent() {
        let [x, y] = this.finalLocation();
        x += this.leftMargin;
        y -= this.topMargin;
        let first = true;
        const lines = this._lines;
        for (const line of lines) {
            const xFinal = this._leftBorder(x, first);
            line.place(xFinal, y);
            y -= leading(line.totalHeight, this._lineSpacing);
            first = false;
        }
    }
    /** Apply indentation and paragraph alignment */
    _leftBorder(x, first) {
        const leftIndent = first ? this._indentFirst : this._indentLeft;
        return x + leftIndent;
    }
    /** Returns the actual content height determined by the distributed lines. */
    _calculateContentHeight() {
        const lines = this._lines;
        const lineSpacing = this._lineSpacing;
        let height = 0.0;
        if (lines.length) {
            const lastLine = lines[lines.length - 1];
            height = lines
                .slice(0, -1)
                .reduce((acc, line) => acc + leading(line.totalHeight, lineSpacing), 0.0);
            // do not add line spacing after last line!
            const lastLineHeight = lastLine.totalHeight;
            this._lastLineSpacing = leading(lastLineHeight, lineSpacing) - lastLineHeight;
            height += lastLineHeight;
        }
        return height;
    }
    /**
     * Distribute the raw content into lines. Returns the cells which do not fit as
     * a new paragraph.
     *
     * @param height available total height (margins + content), `null` for
     *   unrestricted paragraph height
     */
    distributeContent(height = null) {
        const align = this._align;
        const newLine = (width, first) => {
            if (align === ParagraphAlignment.LEFT ||
                align === ParagraphAlignment.JUSTIFIED) {
                const indent = first ? this._indentFirst : this._indentLeft;
                const tabStops = shiftTabStops(this._tabStops, -indent, width);
                return align === ParagraphAlignment.LEFT
                    ? new LeftLine(width, tabStops)
                    : new JustifiedLine(width, tabStops);
            }
            else if (align === ParagraphAlignment.RIGHT) {
                return new RightLine(width);
            }
            else if (align === ParagraphAlignment.CENTER) {
                return new CenterLine(width);
            }
            else {
                throw new LayoutError(String(align));
            }
        };
        let cells = normalizeCells(this._cells);
        cells = groupNonBreakableCells(cells);
        // Delete raw content:
        this._cells = [];
        let index = 0; // index of current cell
        const count = cells.length;
        let first = true; // is current line the first line?
        // current paragraph height:
        let paragraphHeight = this.topMargin + this.bottomMargin;
        const FAIL = AppendType.FAIL;
        const SUCCESS = AppendType.SUCCESS;
        const FORCED = AppendType.FORCED;
        while (index < count) {
            // store index of first unprocessed cell to restore index,
            // if not enough space in line
            const undo = index;
            const line = newLine(this.lineWidth(first), first);
            const hasTabSupport = line.hasTabSupport;
            while (index < count) {
                // core loop of paragraph processing and the whole layout engine:
                const cell = cells[index];
                let appendState;
                if (cell instanceof Tabulator && hasTabSupport) {
                    appendState = line.appendWithTab(
                    // a tabulator cell has always a following cell,
                    // see normalize_cells()!
                    cells[index + 1], cell);
                    if (appendState === SUCCESS) {
                        index += 1; // consume tabulator
                    }
                    else if (!line.hasContent) {
                        // The tabulator and the following word do no fit into a
                        // line -> ignore the tabulator
                        index += 1;
                    }
                }
                else {
                    appendState = line.append(cell);
                }
                // state check order by probability:
                if (appendState === SUCCESS) {
                    index += 1; // consume current cell
                }
                else if (appendState === FAIL) {
                    break;
                }
                else if (appendState === FORCED) {
                    index += 1; // consume current cell
                    break;
                }
            }
            if (line.hasContent) {
                line.removeLineBreakingSpace();
                // remove line breaking space:
                if (index < count && cells[index] instanceof Space) {
                    index += 1;
                }
                const lineHeight = line.totalHeight;
                if (height != null && // restricted paragraph height
                    paragraphHeight + lineHeight > height) {
                    // Not enough space for the new line:
                    index = undo;
                    break;
                }
                else {
                    first = false;
                    this._lines.push(line);
                    paragraphHeight += leading(lineHeight, this._lineSpacing);
                }
            }
        }
        const notAllCellsProcessed = index < count;
        if (align === ParagraphAlignment.JUSTIFIED) {
            // distribute justified text across the line width,
            // except for the VERY last line:
            const end = notAllCellsProcessed ? this._lines.length : this._lines.length - 1;
            for (const line of this._lines.slice(0, end)) {
                line.distribute();
            }
        }
        // Update content height:
        this._contentHeight = this._calculateContentHeight();
        // If not all cells could be processed, put them into a new paragraph
        // and return it to the caller.
        if (notAllCellsProcessed) {
            return this._newParagraph(cells.slice(index), first);
        }
        else {
            return null;
        }
    }
    _newParagraph(cells, first) {
        // First line of the paragraph included?
        const indentFirst = first ? this._indentFirst : this._indentLeft;
        const indent = [
            indentFirst,
            this._indentLeft,
            this._indentRight,
        ];
        const paragraph = new Paragraph(this._contentWidth, this._align, indent, this._lineSpacing, this._margins, this._tabStops, this.renderer);
        paragraph.appendContent(cells);
        return paragraph;
    }
}
export class Column extends Container {
    _gutter;
    _paragraphs = [];
    constructor(width, height = null, gutter = 0, margins, renderer = null) {
        super(width, height, margins, renderer);
        // spacing between columns
        this._gutter = gutter;
    }
    cloneEmpty() {
        return new this.constructor(this.contentWidth, this.contentHeight, this.gutter, [this.topMargin, this.rightMargin, this.bottomMargin, this.leftMargin], this.renderer);
    }
    [Symbol.iterator]() {
        return this._paragraphs[Symbol.iterator]();
    }
    get length() {
        return this._paragraphs.length;
    }
    /**
     * Returns the current content height for flexible columns and the max. content
     * height otherwise.
     */
    get contentHeight() {
        const maxHeight = this.maxContentHeight;
        if (maxHeight == null) {
            return this.usedContentHeight();
        }
        else {
            return maxHeight;
        }
    }
    usedContentHeight() {
        const paragraphs = this._paragraphs;
        let height = 0.0;
        if (paragraphs.length) {
            height = paragraphs
                .slice(0, -1)
                .reduce((acc, p) => acc + p.totalHeight + p.distanceToNextParagraph, 0.0);
            height += paragraphs[paragraphs.length - 1].totalHeight;
        }
        return height;
    }
    get gutter() {
        return this._gutter;
    }
    get maxContentHeight() {
        return this._contentHeight;
    }
    get hasFreeSpace() {
        if (this.maxContentHeight == null) {
            // flexible height column
            return true;
        }
        return this.usedContentHeight() < this.maxContentHeight;
    }
    placeContent() {
        let [x, y] = this.finalLocation();
        x += this.leftMargin;
        y -= this.topMargin;
        for (const p of this._paragraphs) {
            p.place(x, y);
            y -= p.totalHeight + p.distanceToNextParagraph;
        }
    }
    appendParagraphs(paragraphs) {
        const remainder = [];
        for (const paragraph of paragraphs) {
            if (remainder.length) {
                remainder.push(paragraph);
                continue;
            }
            paragraph.setTotalWidth(this.contentWidth);
            let height;
            if (this.hasFlexHeight) {
                height = null;
            }
            else {
                height = this.maxContentHeight - this.usedContentHeight();
            }
            const rest = paragraph.distributeContent(height);
            this._paragraphs.push(paragraph);
            if (rest != null) {
                remainder.push(rest);
            }
        }
        return remainder;
    }
}
export class Layout extends Container {
    _referenceColumnWidth;
    _currentColumn = 0;
    _columns = [];
    constructor(width, height = null, margins, renderer = null) {
        super(width, height, margins, renderer);
        this._referenceColumnWidth = width;
    }
    [Symbol.iterator]() {
        return this._columns[Symbol.iterator]();
    }
    get length() {
        return this._columns.length;
    }
    get currentColumnIndex() {
        return this._currentColumn;
    }
    get contentWidth() {
        let width = this._contentWidth;
        if (this._columns.length) {
            width = this._calculateContentWidth();
        }
        return width;
    }
    _calculateContentWidth() {
        let width = this._columns
            .slice(0, -1)
            .reduce((acc, c) => acc + c.totalWidth + c.gutter, 0);
        if (this._columns.length) {
            width += this._columns[this._columns.length - 1].totalWidth;
        }
        return width;
    }
    get contentHeight() {
        let height = this._contentHeight;
        if (this._columns.length) {
            height = this._calculateContentHeight();
        }
        else if (height == null) {
            height = 0;
        }
        return height;
    }
    _calculateContentHeight() {
        return Math.max(...this._columns.map((c) => c.totalHeight));
    }
    /**
     * Place layout and all sub-entities at the final location, relative to the
     * insertion point (x, y) by the alignment defined by `align`.
     *
     * It is possible to add content after calling `place`, but `place` has to be
     * called again before calling `render`.
     */
    place(x = 0, y = 0, align = LayoutAlignment.TOP_LEFT) {
        const width = this.totalWidth;
        const height = this.totalHeight;
        const [left, top] = insertLocation(align, width, height);
        super.place(x + left, y + top);
    }
    /** Place content at the final location. */
    placeContent() {
        let [x, y] = this.finalLocation();
        x = x + this.leftMargin;
        y = y - this.topMargin;
        for (const column of this._columns) {
            column.place(x, y);
            x += column.totalWidth + column.gutter;
        }
    }
    /** Append a new column to the layout. */
    appendColumn(width, height = null, gutter = 0, margins, renderer = null) {
        if (!width) {
            width = this._referenceColumnWidth;
        }
        const column = new Column(width, height, gutter, margins, renderer);
        this._columns.push(column);
        return column;
    }
    appendParagraphs(paragraphs) {
        let remainder = [...paragraphs];
        // 1. fill existing columns:
        const columns = this._columns;
        while (this._currentColumn < columns.length) {
            const column = columns[this._currentColumn];
            remainder = column.appendParagraphs(remainder);
            if (remainder.length === 0) {
                return;
            }
            this._currentColumn += 1;
        }
        // 2. create additional columns
        while (remainder.length) {
            const column = this._newColumn();
            this._currentColumn = this._columns.length - 1;
            remainder = column.appendParagraphs(remainder);
            if (this._currentColumn > 100) {
                throw new LayoutError("Internal error - not enough space!?");
            }
        }
    }
    _newColumn() {
        if (this._columns.length === 0) {
            throw new LayoutError("no column exist");
        }
        const empty = this._columns[this._columns.length - 1].cloneEmpty();
        this._columns.push(empty);
        return empty;
    }
    nextColumn() {
        this._currentColumn += 1;
        if (this._currentColumn >= this._columns.length) {
            this._newColumn();
        }
    }
}
export function linearPlacing(cells, x, y) {
    for (const cell of cells) {
        cell.place(x, y);
        x += cell.totalWidth;
    }
}
export class RigidConnection extends ContentCell {
    _cells;
    constructor(cells, valign = CellAlignment.BOTTOM) {
        super(0, 0, valign);
        this._cells = cells ? [...cells] : [];
    }
    [Symbol.iterator]() {
        return this._cells[Symbol.iterator]();
    }
    get totalWidth() {
        return this._cells.reduce((acc, cell) => acc + cell.totalWidth, 0);
    }
    get totalHeight() {
        return Math.max(...this._cells.map((cell) => cell.totalHeight));
    }
    render(m) {
        renderCells(this._cells, m);
        renderTextStrokes(this._cells, m);
    }
    place(x, y) {
        super.place(x, y);
        linearPlacing(this._cells, x, y);
    }
    *growableGlue() {
        for (const cell of this._cells) {
            if (cell instanceof Glue && cell.canGrow) {
                yield cell;
            }
        }
    }
}
export function groupNonBreakableCells(cells) {
    const newCells = [];
    const appendRigidContent = (s, e) => {
        const rigidContent = cells.slice(s, e);
        if (rigidContent.length > 1) {
            newCells.push(new RigidConnection(rigidContent));
        }
        else {
            newCells.push(rigidContent[0]);
        }
    };
    let index = 0;
    const count = cells.length;
    while (index < count) {
        const cell = cells[index];
        if (isNoBreak(cell)) {
            const start = index;
            index += 1;
            while (index < count) {
                if (!isNoBreak(cells[index])) {
                    appendRigidContent(start, index);
                    break;
                }
                index += 1;
            }
            if (index === count) {
                appendRigidContent(start, index);
            }
            else {
                continue;
            }
        }
        else {
            newCells.push(cell);
        }
        index += 1;
    }
    return newCells;
}
export function verticalCellShift(cell, groupHeight) {
    let dy = 0.0;
    if (cell instanceof ContentCell && cell.valign !== CellAlignment.TOP) {
        dy = cell.totalHeight - groupHeight;
        if (cell.valign === CellAlignment.CENTER) {
            dy /= 2.0;
        }
    }
    return dy;
}
/** Port of upstream `LineCell` NamedTuple (cell, offset, locked). */
export class LineCell {
    cell;
    offset;
    locked;
    constructor(cell, offset, locked) {
        this.cell = cell;
        this.offset = offset;
        this.locked = locked;
    }
}
export var AppendType;
(function (AppendType) {
    AppendType[AppendType["FAIL"] = 0] = "FAIL";
    AppendType[AppendType["SUCCESS"] = 1] = "SUCCESS";
    AppendType[AppendType["FORCED"] = 2] = "FORCED";
})(AppendType || (AppendType = {}));
export class AbstractLine extends ContentCell {
    static hasTabSupport = false;
    get hasTabSupport() {
        return this.constructor.hasTabSupport;
    }
    _cells = [];
    _currentOffset = 0.0;
    constructor(width) {
        super(width, 0, CellAlignment.BOTTOM);
    }
    [Symbol.iterator]() {
        return this.flatten();
    }
    get hasContent() {
        return Boolean(this._cells.length);
    }
    place(x, y) {
        super.place(x, y);
        const groupHeight = this.totalHeight;
        for (const lineCell of this._cells) {
            const cell = lineCell.cell;
            const cx = x + lineCell.offset;
            const cy = y + verticalCellShift(cell, groupHeight);
            cell.place(cx, cy);
        }
    }
    get lineWidth() {
        return this._width;
    }
    get totalWidth() {
        let width = 0.0;
        if (this._cells.length) {
            const lastCell = this._cells[this._cells.length - 1];
            width = lastCell.offset + lastCell.cell.totalWidth;
        }
        return width;
    }
    get totalHeight() {
        if (this._cells.length) {
            return Math.max(...this._cells.map((c) => c.cell.totalHeight));
        }
        return 0.0;
    }
    /** Yield line content including RigidConnections. */
    cells() {
        return this._cells.map((c) => c.cell);
    }
    /** Yield line content with resolved RigidConnections. */
    *flatten() {
        for (const cell of this.cells()) {
            if (cell instanceof RigidConnection) {
                yield* cell;
            }
            else {
                yield cell;
            }
        }
    }
    render(m) {
        const cells = this.cells();
        renderCells(cells, m);
        renderTextStrokes(cells, m);
    }
    /**
     * Remove the last space in the line. Returns True if such a space was removed.
     */
    removeLineBreakingSpace() {
        const cells = this._cells;
        if (cells.length && cells[cells.length - 1].cell instanceof Space) {
            cells.pop();
            return true;
        }
        return false;
    }
}
export class LeftLine extends AbstractLine {
    static hasTabSupport = true;
    _tabStops;
    constructor(width, tabStops) {
        super(width);
        this._tabStops = tabStops || []; // tab stops relative to line start
    }
    _appendLineCell(cell, offset, locked = false) {
        this._cells.push(new LineCell(cell, offset, locked));
    }
    append(cell) {
        const width = cell.totalWidth;
        if (this._currentOffset + width <= this.lineWidth) {
            this._appendLineCell(cell, this._currentOffset);
            this._currentOffset += width;
            return AppendType.SUCCESS;
        }
        if (this._cells.length === 0) {
            // single cell is too wide for a line, forced rendering with oversize
            this._appendLineCell(cell, 0);
            return AppendType.FORCED;
        }
        return AppendType.FAIL;
    }
    appendWithTab(cell, tab) {
        const width = cell.totalWidth;
        const pos = this._currentOffset;
        // does content fit into line:
        if (pos + width > this.lineWidth) {
            return AppendType.FAIL;
        }
        // next possible tab stop location:
        const leftPos = pos;
        const centerPos = pos + width / 2;
        const rightPos = pos + width;
        const tabStop = this._nextTabStop(leftPos, centerPos, rightPos);
        if (tabStop == null) {
            // no tab stop found
            return this._appendUnlockedTab(tab, cell);
        }
        else {
            if (tabStop.kind === TabStopType.LEFT) {
                return this._appendLeft(cell, tabStop.pos);
            }
            else if (tabStop.kind === TabStopType.CENTER) {
                return this._appendCenter(cell, tabStop.pos);
            }
            else {
                return this._appendRight(cell, tabStop.pos);
            }
        }
    }
    _appendUnlockedTab(tab, cell) {
        const pos0 = this._currentOffset;
        const space = tab.toSpace(); // replace tabulator by space
        const pos1 = pos0 + space.totalWidth;
        const width = cell.totalWidth;
        if (pos1 + width <= this.lineWidth) {
            // The following cell is not locked and requires a space in front of it.
            this._appendLineCell(space, pos0);
            this._appendLineCell(cell, pos1);
            this._currentOffset = pos1 + width;
            return AppendType.SUCCESS;
        }
        return AppendType.FAIL;
    }
    _appendLeft(cell, pos) {
        const width = cell.totalWidth;
        if (pos + width <= this.lineWidth) {
            this._appendLineCell(cell, pos, true);
            this._currentOffset = pos + width;
            return AppendType.SUCCESS;
        }
        return AppendType.FAIL;
    }
    _appendCenter(cell, pos) {
        const width2 = cell.totalWidth / 2;
        if (this._currentOffset + width2 > pos) {
            return this.append(cell);
        }
        else if (pos + width2 <= this.lineWidth) {
            this._appendLineCell(cell, pos - width2, true);
            this._currentOffset = pos + width2;
            return AppendType.SUCCESS;
        }
        return AppendType.FAIL;
    }
    _appendRight(cell, pos) {
        const width = cell.totalWidth;
        const endOfCellPos = this._currentOffset + width;
        if (endOfCellPos > this.lineWidth) {
            return AppendType.FAIL;
        }
        if (endOfCellPos > pos) {
            return this.append(cell);
        }
        this._appendLineCell(cell, pos - width, true);
        this._currentOffset = pos;
        return AppendType.SUCCESS;
    }
    _nextTabStop(left, center, right) {
        for (const tab of this._tabStops) {
            if (tab.kind === TabStopType.LEFT && tab.pos > left) {
                return tab;
            }
            else if (tab.kind === TabStopType.CENTER && tab.pos > center) {
                return tab;
            }
            else if (tab.kind === TabStopType.RIGHT && tab.pos > right) {
                return tab;
            }
        }
        return null;
    }
}
export function contentWidth(cells) {
    let sum = 0;
    for (const cell of cells) {
        sum += cell.totalWidth;
    }
    return sum;
}
export function growableCells(cells) {
    const growable = [];
    for (const cell of cells) {
        if (cell instanceof Glue && cell.canGrow) {
            growable.push(cell);
        }
        else if (cell instanceof RigidConnection) {
            growable.push(...cell.growableGlue());
        }
    }
    return growable;
}
export function updateOffsets(cells, index) {
    const count = cells.length;
    if (count === 0 || index > count) {
        return;
    }
    const lastCell = cells[index - 1];
    let offset = lastCell.offset + lastCell.cell.totalWidth;
    while (index < count) {
        const cell = cells[index].cell;
        cells[index] = new LineCell(cell, offset, false);
        offset += cell.totalWidth;
        index += 1;
    }
}
export class JustifiedLine extends LeftLine {
    distribute() {
        let cells = this._cells;
        const lastLockedCell = this._lastLockedCell();
        if (lastLockedCell === cells.length) {
            return;
        }
        const availableSpace = this._availableSpace(lastLockedCell);
        const contentCells = cells.slice(lastLockedCell + 1).map((c) => c.cell);
        let modified = false;
        while (true) {
            const growable = growableCells(contentCells);
            if (growable.length === 0) {
                break;
            }
            const spaceToDistribute = availableSpace - contentWidth(contentCells);
            if (spaceToDistribute <= 1e-9) {
                break;
            }
            const delta = spaceToDistribute / growable.length;
            for (const cell of growable) {
                cell.resize(cell.totalWidth + delta);
            }
            modified = true;
        }
        if (modified) {
            updateOffsets(this._cells, lastLockedCell + 1);
        }
    }
    _endOffset(index) {
        const cell = this._cells[index];
        return cell.offset + cell.cell.totalWidth;
    }
    _availableSpace(index) {
        return this.lineWidth - this._endOffset(index);
    }
    _lastLockedCell() {
        const cells = this._cells;
        let index = cells.length - 1;
        while (index > 0) {
            if (cells[index].locked) {
                return index;
            }
            index -= 1;
        }
        return 0;
    }
}
/** Base class for lines without tab stop support! */
export class NoTabLine extends AbstractLine {
    static hasTabSupport = false;
    append(cell) {
        if (cell instanceof Tabulator) {
            cell = cell.toSpace();
        }
        const width = cell.totalWidth;
        if (this._currentOffset + width < this.lineWidth) {
            this._cells.push(new LineCell(cell, this._currentOffset, false));
            this._currentOffset += width;
            return AppendType.SUCCESS;
        }
        if (this._cells.length === 0) {
            // single cell is too wide for a line, forced rendering with oversize
            this._cells.push(new LineCell(cell, 0, false));
            return AppendType.FORCED;
        }
        return AppendType.FAIL;
    }
    /** No tabulator support! */
    appendWithTab(_cell, _tab) {
        throw new Error("NotImplementedError");
    }
    place(x, y) {
        // shift the line cell:
        super.place(x + this.startOffset(), y);
    }
}
/** Right aligned lines do not support tab stops! */
export class CenterLine extends NoTabLine {
    startOffset() {
        const realWidth = this._cells.reduce((acc, c) => acc + c.cell.totalWidth, 0);
        return (this.lineWidth - realWidth) / 2;
    }
}
/** Right aligned lines do not support tab stops! */
export class RightLine extends NoTabLine {
    startOffset() {
        const realWidth = this._cells.reduce((acc, c) => acc + c.cell.totalWidth, 0);
        return this.lineWidth - realWidth;
    }
}
export function shiftTabStops(tabStops, offset, rightBorder) {
    const result = [];
    for (const { pos, kind } of tabStops) {
        const tabStop = new TabStop(pos + offset, kind);
        if (0 < tabStop.pos && tabStop.pos <= rightBorder) {
            result.push(tabStop);
        }
    }
    return result;
}
