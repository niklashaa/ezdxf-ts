import { MTextEntityAlignment } from "../enums.js";
import { Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { BlockLayout } from "../layouts/index.js";
type GenericLayoutType = CreatorInterface;
export declare const DEFAULT_TABLE_BG_LAYER = "TABLEBACKGROUND";
export declare const DEFAULT_TABLE_FG_LAYER = "TABLECONTENT";
export declare const DEFAULT_TABLE_GRID_LAYER = "TABLEGRID";
export declare const DEFAULT_TEXT_STYLE = "STANDARD";
export declare const DEFAULT_CELL_HEIGHT = 1;
export declare const DEFAULT_CELL_WIDTH = 2.5;
export declare const DEFAULT_CELL_CHAR_HEIGHT = 0.7;
export declare const DEFAULT_CELL_LINE_SPACING = 1.5;
export declare const DEFAULT_CELL_X_SCALE = 1;
export declare const DEFAULT_CELL_Y_SCALE = 1;
export declare const DEFAULT_CELL_TEXTCOLOR = 256;
export declare const DEFAULT_CELL_BG_COLOR: number | null;
export declare const DEFAULT_CELL_X_MARGIN = 0.1;
export declare const DEFAULT_CELL_Y_MARGIN = 0.1;
export declare const DEFAULT_BORDER_COLOR = 5;
export declare const DEFAULT_BORDER_LINETYPE = "BYLAYER";
export declare const DEFAULT_BORDER_STATUS = true;
export declare const DEFAULT_BORDER_PRIORITY = 50;
type Span = readonly [number, number];
export declare class TablePainter {
    insert: Vec2;
    nrows: number;
    ncols: number;
    rowHeights: number[];
    colWidths: number[];
    bgLayerName: string;
    fgLayerName: string;
    gridLayerName: string;
    styles: Record<string, CellStyle>;
    private _cells;
    frames: Frame[];
    emptyCell: Cell;
    /**
     * @param insert insert location
     * @param nrows row count
     * @param ncols column count
     * @param opts.cellWidth default cell width in drawing units
     * @param opts.cellHeight default cell height in drawing units
     * @param opts.defaultGrid draw a grid of solid lines if `true` (priority 50)
     */
    constructor(insert: UVec, nrows: number, ncols: number, opts?: {
        cellWidth?: number;
        cellHeight?: number;
        defaultGrid?: boolean;
    });
    /** Set column width in drawing units of the given column index. */
    setColWidth(index: number, value: number): void;
    /** Set row height in drawing units of the given row index. */
    setRowHeight(index: number, value: number): void;
    /**
     * Factory method to create a new text cell at location (row, col), with
     * `text` as content; `text` can contain line breaks `"\n"`. The final cell
     * can spread over several cells defined by `opts.span`.
     */
    textCell(row: number, col: number, text: string, opts?: {
        span?: Span;
        style?: string;
    }): TextCell;
    /**
     * Factory method to create a new block cell at position (row, col).
     */
    blockCell(row: number, col: number, blockdef: BlockLayout, opts?: {
        span?: Span;
        attribs?: Record<string, string>;
        style?: string;
    }): BlockCell;
    /** Returns the total table width. */
    get tableWidth(): number;
    /** Returns the total table height. */
    get tableHeight(): number;
    /** Insert a cell at position (row, col). */
    setCell<T extends Cell>(row: number, col: number, cell: T): T;
    /** Get cell at location (row, col). */
    getCell(row: number, col: number): Cell;
    validateIndex(row: number, col: number): [number, number];
    /**
     * Creates a frame around the given cell area, starting at (row, col) and
     * covering `opts.width` columns and `opts.height` rows.
     */
    frame(row: number, col: number, opts?: {
        width?: number;
        height?: number;
        style?: string;
    }): Frame;
    /**
     * Factory method to create a new `CellStyle` object, overwrites an already
     * existing cell style.
     */
    newCellStyle(name: string, kwargs?: Record<string, unknown>): CellStyle;
    /** Factory method to create a new border style. */
    static newBorderStyle(opts?: {
        color?: number;
        status?: boolean;
        priority?: number;
        linetype?: string;
        lineweight?: number;
    }): BorderStyle;
    /** Get cell style by name. */
    getCellStyle(name: string): CellStyle;
    /** Iterate over all visible cells. */
    iterVisibleCells(visibilityMap: VisibilityMap): IterableIterator<[number, number, Cell]>;
    /** Render table to layout. */
    render(layout: GenericLayoutType, insert?: UVec): void;
}
/** Stores the visibility of the table cells. */
export declare class VisibilityMap {
    table: TablePainter;
    private _hiddenCells;
    /** Create the visibility map for table. */
    constructor(table: TablePainter);
    /** Set visibility for all existing cells. */
    private _createVisibilityMap;
    /**
     * Set the visibility of the given cell. The cell itself is visible, all
     * other cells in the span-range are invisible (covered by the main cell).
     */
    private _setSpanVisibility;
    /** Show cell (row, col). */
    show(row: number, col: number): void;
    /** Hide cell (row, col). */
    hide(row: number, col: number): void;
    /** Iterate over all cell indices, yields [row, col] tuples. */
    iterAllCells(): IterableIterator<[number, number]>;
    /** True if cell (row, col) is visible, else False. */
    isVisibleCell(row: number, col: number): boolean;
    /** Iterate over all visible cells. */
    [Symbol.iterator](): IterableIterator<[number, number]>;
}
/**
 * Cell style object.
 *
 * Always instantiate new styles by the factory method
 * `TablePainter.newCellStyle`.
 */
export declare class CellStyle {
    textStyle: string;
    charHeight: number;
    lineSpacing: number;
    scaleX: number;
    scaleY: number;
    textColor: number;
    rotation: number;
    stacked: boolean;
    align: MTextEntityAlignment;
    marginX: number;
    marginY: number;
    bgColor: number | null;
    left: BorderStyle;
    top: BorderStyle;
    right: BorderStyle;
    bottom: BorderStyle;
    constructor(data?: Record<string, unknown> | null);
    /** PORT: Python `__getitem__` — key is the snake_case attribute name. */
    get(k: string): unknown;
    /** PORT: Python `__setitem__` — key is the snake_case attribute name. */
    set(k: string, v: unknown): void;
    update(data: Record<string, unknown>): void;
    /** PORT: Python `copy.deepcopy` — deep-copies the four border styles. */
    clone(): CellStyle;
    /** Set status of all cell borders at once. */
    setBorderStatus(left?: boolean, right?: boolean, top?: boolean, bottom?: boolean): void;
    /** Set border styles of all cell borders at once. */
    setBorderStyle(style: BorderStyle, left?: boolean, right?: boolean, top?: boolean, bottom?: boolean): void;
    static getDefaultBorderStyle(): BorderStyle;
    getTextAlignFlags(): readonly [number, number];
}
/**
 * Border style class.
 *
 * Always instantiate new border styles by the factory method
 * `TablePainter.newBorderStyle`.
 */
export declare class BorderStyle {
    status: boolean;
    color: number;
    linetype: string;
    lineweight: number;
    priority: number;
    constructor(status?: boolean, color?: number, linetype?: string, lineweight?: number, priority?: number);
    clone(): BorderStyle;
}
/** Grid contains the graphical representation of the table. */
export declare class Grid {
    table: TablePainter;
    colPos: number[];
    rowPos: number[];
    private _xBorders;
    private _yBorders;
    noBorder: BorderStyle;
    constructor(table: TablePainter);
    /** Init the _xBorders with `xBorder` and _yBorders with `yBorder`. */
    private _initBorders;
    /** Calculate linear index for border arrays _xBorders and _yBorders. */
    private _borderIndex;
    /** Set `borderStyle` for the horizontal border element above (row, col). */
    setXBorder(row: number, col: number, borderStyle: BorderStyle): void;
    /** Set `borderStyle` for the vertical border element left of (row, col). */
    setYBorder(row: number, col: number, borderStyle: BorderStyle): void;
    private _setBorderStyle;
    /** Get the horizontal border element above (row, col). */
    getXBorder(row: number, col: number): BorderStyle;
    /** Get the vertical border element left of (row, col). */
    getYBorder(row: number, col: number): BorderStyle;
    private _getBorder;
    /** Calculate the x-axis coords of the grid lines between the columns. */
    private _calcColPos;
    /** Calculate the y-axis coords of the grid lines between the rows. */
    private _calcRowPos;
    /**
     * Get the coordinates of the cell (row, col) as absolute drawing units.
     * @returns [left, right, top, bottom]
     */
    cellCoords(row: number, col: number, span: Span): [number, number, number, number];
    /** Render the cell background for (row, col) as SOLID entity. */
    renderCellBackground(layout: GenericLayoutType, row: number, col: number, cell: Cell): void;
    /** Render the cell content for (row, col) into layout object. */
    renderCellContent(layout: GenericLayoutType, row: number, col: number, cell: Cell): void;
    /** Render all grid lines into layout object. */
    renderLines(layout: GenericLayoutType, vm: VisibilityMap): void;
    /** Set borders of the visible cells. */
    private _setBorders;
    /** Set `borderStyle` to the inner borders of the rectangle. */
    private _setInnerBorders;
    /** Set border `style` to the rectangle. */
    private _setRectBorders;
    /** Set borders for all defined frames. */
    private _setFrames;
    /** Render the grid lines as LINE entities into layout object. */
    private _renderBorders;
}
/** Represent a rectangle cell area enclosed by borderlines. */
export declare class Frame {
    table: TablePainter;
    pos: Span;
    span: Span;
    stylename: string;
    constructor(table: TablePainter, pos?: Span, span?: Span, style?: string);
    get style(): CellStyle;
}
/**
 * Base class for table cells.
 *
 * A cell doesn't know its own position in the data table, because a cell can
 * be used multiple times in the same or in different tables.
 */
export declare class Cell {
    table: TablePainter;
    stylename: string;
    private _span;
    constructor(table: TablePainter, style?: string, span?: Span);
    /** Get/set table span parameters. */
    get span(): Span;
    /** Ensures that span values are >= 1 in each direction. */
    set span(value: Span);
    /** Returns the associated `CellStyle`. */
    get style(): CellStyle;
    /** Renders the cell content into the given `layout`. */
    render(_layout: GenericLayoutType, _coords: readonly number[], _layer: string): void;
    /** Reduces the cell-coords about the marginX and marginY values. */
    getWorkspaceCoords(coords: readonly number[]): [number, number, number, number];
}
export declare const CustomCell: typeof Cell;
/**
 * Implements a cell type containing a multi-line text. Uses the
 * `MTextSurrogate` add-on to render the multi-line text, therefore the content
 * of these cells is compatible to DXF R12.
 */
export declare class TextCell extends Cell {
    text: string;
    constructor(table: TablePainter, text: string, style?: string, span?: Span);
    render(layout: GenericLayoutType, coords: readonly number[], layer: string): void;
}
/** Implements a cell type containing a block reference. */
export declare class BlockCell extends Cell {
    blockName: string;
    attribs: Record<string, string>;
    constructor(table: TablePainter, blockdef: BlockLayout, style?: string, attribs?: Record<string, string>, span?: Span);
    render(layout: GenericLayoutType, coords: readonly number[], layer: string): void;
}
/**
 * Adds step-by-step the fields-values, starting with `startValue`, and appends
 * the resulting values via `append`.
 */
export declare function sumFields(startValue: number, fields: readonly number[], append: (v: number) => void, sign?: number): void;
export {};
