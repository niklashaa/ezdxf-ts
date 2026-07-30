import { Matrix44, BoundingBox2d } from "../math/index.js";
export { leading } from "./text.js";
export declare const LOREM_IPSUM = "Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed\ndiam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed\ndiam voluptua. At vero eos et accusam et justo duo dolores et ea rebum. Stet\nclita kasd gubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet.\n";
export declare class LayoutError extends Error {
}
export declare enum Stacking {
    OVER = 0,
    LINE = 1,
    SLANTED = 2
}
export declare enum LayoutAlignment {
    TOP_LEFT = 1,
    TOP_CENTER = 2,
    TOP_RIGHT = 3,
    MIDDLE_LEFT = 4,
    MIDDLE_CENTER = 5,
    MIDDLE_RIGHT = 6,
    BOTTOM_LEFT = 7,
    BOTTOM_CENTER = 8,
    BOTTOM_RIGHT = 9
}
export declare enum CellAlignment {
    BOTTOM = 0,
    CENTER = 1,
    TOP = 2
}
export declare enum ParagraphAlignment {
    LEFT = 1,
    RIGHT = 2,
    CENTER = 3,
    JUSTIFIED = 4
}
export declare enum TabStopType {
    LEFT = 0,
    RIGHT = 1,
    CENTER = 2
}
/** Port of upstream `TabStop` NamedTuple (pos: float = 0.0, kind = LEFT). */
export declare class TabStop {
    readonly pos: number;
    readonly kind: TabStopType;
    constructor(pos?: number, kind?: TabStopType);
}
export declare function loremIpsum(count?: number): Generator<string>;
export declare abstract class ContentRenderer {
    /**
     * Render content into the given borders (lower left and upper right corners).
     */
    abstract render(left: number, bottom: number, right: number, top: number, m?: Matrix44): void;
    /** Draw a line from (x1, y1) to (x2, y2). */
    abstract line(x1: number, y1: number, x2: number, y2: number, m?: Matrix44): void;
}
export declare class DoNothingRenderer extends ContentRenderer {
    render(_left: number, _bottom: number, _right: number, _top: number, _m?: Matrix44): void;
    line(_x1: number, _y1: number, _x2: number, _y2: number, _m?: Matrix44): void;
}
export type Tuple4f = [number, number, number, number];
export type Tuple2f = [number, number];
/** Returns the box margins in CSS like order: top, right, bottom, left. */
export declare function resolveMargins(margins?: readonly number[] | null): Tuple4f;
/** Returns the left top corner adjusted to the given alignment. */
export declare function insertLocation(align: LayoutAlignment, width: number, height: number): Tuple2f;
export declare abstract class Box {
    abstract get totalWidth(): number;
    abstract get totalHeight(): number;
    /** (x, y) is the top/left corner */
    abstract place(x: number, y: number): void;
    /** Returns the final location as the top/left corner */
    abstract finalLocation(): [number, number];
    /** Render content at the final location. */
    abstract render(m?: Matrix44): void;
    /**
     * Returns the 2D bounding box of the container. If the cell is not placed the
     * top/left corner is (0, 0).
     */
    bbox(): BoundingBox2d;
}
export declare abstract class Cell extends Box {
    isVisible: boolean;
    place(_x: number, _y: number): void;
    finalLocation(): [number, number];
    render(_m?: Matrix44): void;
}
export declare abstract class Glue extends Cell {
    static readonly EMPTY: readonly [];
    protected _width: number;
    protected _minWidth: number;
    protected _maxWidth: number | null;
    constructor(width: number, minWidth?: number | null, maxWidth?: number | null);
    resize(width: number): void;
    get canShrink(): boolean;
    get canGrow(): boolean;
    get totalWidth(): number;
    get totalHeight(): number;
    toSpace(): Space;
}
export declare class Space extends Glue {
}
export declare class NonBreakingSpace extends Glue {
}
export declare class Tabulator extends Glue {
}
export declare abstract class ContentCell extends Cell {
    isVisible: boolean;
    protected _finalX: number | null;
    protected _finalY: number | null;
    protected _width: number;
    protected _height: number;
    valign: CellAlignment;
    renderer: ContentRenderer | null;
    constructor(width: number, height: number, valign?: CellAlignment, renderer?: ContentRenderer | null);
    setFinalLocation(x: number, y: number): void;
    finalLocation(): [number, number];
    get totalWidth(): number;
    get totalHeight(): number;
    /** (x, y) is the top/left corner */
    place(x: number, y: number): void;
}
/** Stroke bit values (flags), can be combined: UNDERLINE + OVERLINE. */
export declare const Stroke: {
    readonly NO_STROKE: 0;
    readonly UNDERLINE: 1;
    readonly STRIKE_THROUGH: 2;
    readonly OVERLINE: 4;
    readonly CONTINUE: 8;
};
export declare class Text extends ContentCell {
    stroke: number;
    constructor(width: number, height: number, valign?: CellAlignment, stroke?: number, renderer?: ContentRenderer | null);
    render(m?: Matrix44): void;
    renderStroke(extendLeft?: number, extendRight?: number, m?: Matrix44): void;
}
export declare function renderCells(cells: Iterable<Cell>, m?: Matrix44): void;
/** Render text cell strokes across glue cells. */
export declare function renderTextStrokes(cells: Cell[], m?: Matrix44): void;
export declare class Fraction extends ContentCell {
    static readonly HEIGHT_SCALE = 1.2;
    private _stacking;
    private _topContent;
    private _bottomContent;
    constructor(top: ContentCell, bottom: ContentCell, stacking?: Stacking, valign?: CellAlignment, renderer?: ContentRenderer | null);
    private _updateSize;
    /** (x, y) is the top/left corner */
    place(x: number, y: number): void;
    render(m?: Matrix44): void;
    private _renderLine;
}
export declare function normalizeCells(cellsInput: Iterable<Cell>): Cell[];
export declare abstract class Container extends Box {
    protected _finalX: number | null;
    protected _finalY: number | null;
    protected _contentWidth: number | null;
    protected _contentHeight: number | null;
    protected _margins: Tuple4f;
    renderer: ContentRenderer | null;
    constructor(width: number | null, height?: number | null, margins?: readonly number[] | null, renderer?: ContentRenderer | null);
    place(x: number, y: number): void;
    finalLocation(): [number, number];
    isPlaced(): boolean;
    abstract [Symbol.iterator](): Iterator<Box>;
    get topMargin(): number;
    get rightMargin(): number;
    get bottomMargin(): number;
    get leftMargin(): number;
    get contentWidth(): number;
    get totalWidth(): number;
    get contentHeight(): number;
    get hasFlexHeight(): boolean;
    get totalHeight(): number;
    render(m?: Matrix44): void;
    /** Place container content at the final location. */
    abstract placeContent(): void;
    /** Render content at the final location. */
    renderContent(m?: Matrix44): void;
    /** Render background at the final location. (x, y) is the top/left corner */
    renderBackground(m?: Matrix44): void;
}
/**
 * Structural type shared by {@link Paragraph} and {@link EmptyParagraph}. Upstream
 * relies on Python duck-typing: the {@link Column} stores either kind. Both expose
 * the members the column needs.
 */
export interface ParagraphLike extends Box {
    setTotalWidth(width: number): void;
    distributeContent(height?: number | null): Paragraph | null;
    get distanceToNextParagraph(): number;
}
/**
 * Spacer between two paragraphs, represents empty lines like in
 * "line1\n\nline2".
 */
export declare class EmptyParagraph extends Cell implements ParagraphLike {
    private _height;
    private _width;
    private _lastLineSpacing;
    constructor(capHeight: number, lineSpacing?: number);
    get totalWidth(): number;
    get totalHeight(): number;
    setTotalWidth(width: number): void;
    distributeContent(_height?: number | null): Paragraph | null;
    get distanceToNextParagraph(): number;
}
export declare class Paragraph extends Container implements ParagraphLike {
    private _align;
    private _indentFirst;
    private _indentLeft;
    private _indentRight;
    private _lineSpacing;
    private _tabStops;
    private _cells;
    private _lines;
    private _lastLineSpacing;
    constructor(width?: number | null, // defined by parent container
    align?: ParagraphAlignment, indent?: [number, number, number], lineSpacing?: number, margins?: readonly number[] | null, tabStops?: readonly TabStop[] | null, renderer?: ContentRenderer | null);
    [Symbol.iterator](): Iterator<Box>;
    get distanceToNextParagraph(): number;
    setTotalWidth(width: number): void;
    appendContent(content: Iterable<Cell>): void;
    lineWidth(first: boolean): number;
    placeContent(): void;
    /** Apply indentation and paragraph alignment */
    private _leftBorder;
    /** Returns the actual content height determined by the distributed lines. */
    private _calculateContentHeight;
    /**
     * Distribute the raw content into lines. Returns the cells which do not fit as
     * a new paragraph.
     *
     * @param height available total height (margins + content), `null` for
     *   unrestricted paragraph height
     */
    distributeContent(height?: number | null): Paragraph | null;
    private _newParagraph;
}
export declare class Column extends Container {
    private _gutter;
    private _paragraphs;
    constructor(width: number, height?: number | null, gutter?: number, margins?: readonly number[] | null, renderer?: ContentRenderer | null);
    cloneEmpty(): Column;
    [Symbol.iterator](): Iterator<Box>;
    get length(): number;
    /**
     * Returns the current content height for flexible columns and the max. content
     * height otherwise.
     */
    get contentHeight(): number;
    usedContentHeight(): number;
    get gutter(): number;
    get maxContentHeight(): number | null;
    get hasFreeSpace(): boolean;
    placeContent(): void;
    appendParagraphs(paragraphs: Iterable<ParagraphLike>): ParagraphLike[];
}
export declare class Layout extends Container {
    private _referenceColumnWidth;
    private _currentColumn;
    private _columns;
    constructor(width: number, height?: number | null, margins?: readonly number[] | null, renderer?: ContentRenderer | null);
    [Symbol.iterator](): Iterator<Box>;
    get length(): number;
    get currentColumnIndex(): number;
    get contentWidth(): number;
    private _calculateContentWidth;
    get contentHeight(): number;
    private _calculateContentHeight;
    /**
     * Place layout and all sub-entities at the final location, relative to the
     * insertion point (x, y) by the alignment defined by `align`.
     *
     * It is possible to add content after calling `place`, but `place` has to be
     * called again before calling `render`.
     */
    place(x?: number, y?: number, align?: LayoutAlignment): void;
    /** Place content at the final location. */
    placeContent(): void;
    /** Append a new column to the layout. */
    appendColumn(width?: number | null, height?: number | null, gutter?: number, margins?: readonly number[] | null, renderer?: ContentRenderer | null): Column;
    appendParagraphs(paragraphs: Iterable<ParagraphLike>): void;
    private _newColumn;
    nextColumn(): void;
}
export declare function linearPlacing(cells: readonly Cell[], x: number, y: number): void;
export declare class RigidConnection extends ContentCell {
    private _cells;
    constructor(cells?: Iterable<Cell> | null, valign?: CellAlignment);
    [Symbol.iterator](): Iterator<Cell>;
    get totalWidth(): number;
    get totalHeight(): number;
    render(m?: Matrix44): void;
    place(x: number, y: number): void;
    growableGlue(): Iterable<Glue>;
}
export declare function groupNonBreakableCells(cells: Cell[]): Cell[];
export declare function verticalCellShift(cell: Cell, groupHeight: number): number;
/** Port of upstream `LineCell` NamedTuple (cell, offset, locked). */
export declare class LineCell {
    readonly cell: Cell;
    readonly offset: number;
    readonly locked: boolean;
    constructor(cell: Cell, offset: number, locked: boolean);
}
export declare enum AppendType {
    FAIL = 0,
    SUCCESS = 1,
    FORCED = 2
}
export declare abstract class AbstractLine extends ContentCell {
    static readonly hasTabSupport: boolean;
    get hasTabSupport(): boolean;
    protected _cells: LineCell[];
    protected _currentOffset: number;
    constructor(width: number);
    [Symbol.iterator](): Iterator<Cell>;
    /** Append cell to the line content and report SUCCESS or FAIL. */
    abstract append(cell: Cell): AppendType;
    /**
     * Append cell with preceding tabulator cell to the line content and report
     * SUCCESS or FAIL.
     */
    abstract appendWithTab(cell: Cell, tab: Tabulator): AppendType;
    get hasContent(): boolean;
    place(x: number, y: number): void;
    get lineWidth(): number;
    get totalWidth(): number;
    get totalHeight(): number;
    /** Yield line content including RigidConnections. */
    cells(): Cell[];
    /** Yield line content with resolved RigidConnections. */
    flatten(): Generator<Cell>;
    render(m?: Matrix44): void;
    /**
     * Remove the last space in the line. Returns True if such a space was removed.
     */
    removeLineBreakingSpace(): boolean;
}
export declare class LeftLine extends AbstractLine {
    static readonly hasTabSupport = true;
    protected _tabStops: readonly TabStop[];
    constructor(width: number, tabStops?: readonly TabStop[] | null);
    protected _appendLineCell(cell: Cell, offset: number, locked?: boolean): void;
    append(cell: Cell): AppendType;
    appendWithTab(cell: Cell, tab: Tabulator): AppendType;
    private _appendUnlockedTab;
    private _appendLeft;
    private _appendCenter;
    private _appendRight;
    private _nextTabStop;
}
export declare function contentWidth(cells: Iterable<Cell>): number;
export declare function growableCells(cells: Iterable<Cell>): Glue[];
export declare function updateOffsets(cells: LineCell[], index: number): void;
export declare class JustifiedLine extends LeftLine {
    distribute(): void;
    private _endOffset;
    private _availableSpace;
    private _lastLockedCell;
}
/** Base class for lines without tab stop support! */
export declare abstract class NoTabLine extends AbstractLine {
    static readonly hasTabSupport = false;
    append(cell: Cell): AppendType;
    /** No tabulator support! */
    appendWithTab(_cell: Cell, _tab: Tabulator): AppendType;
    place(x: number, y: number): void;
    abstract startOffset(): number;
}
/** Right aligned lines do not support tab stops! */
export declare class CenterLine extends NoTabLine {
    startOffset(): number;
}
/** Right aligned lines do not support tab stops! */
export declare class RightLine extends NoTabLine {
    startOffset(): number;
}
export declare function shiftTabStops(tabStops: Iterable<TabStop>, offset: number, rightBorder: number): TabStop[];
