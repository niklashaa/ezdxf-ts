// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// PORT of ezdxf/addons/tablepainter.py — renders tables built from DXF
// primitives. snake_case methods/attributes → camelCase per CONVENTIONS.md;
// Python `CellStyle.__getitem__/__setitem__` (string keyed by the snake_case
// attribute name) map to `get(key)`/`set(key, value)`, which translate the
// upstream snake_case keys to the camelCase fields.

import * as const_ from "../lldxf/const.js";
import {
  MTextEntityAlignment,
  MAP_MTEXT_ALIGN_TO_FLAGS,
} from "../enums.js";
import { MTextSurrogate } from "./mtextsurrogate.js";
import { Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { BlockLayout } from "../layouts/index.js";

// PORT: `GenericLayoutType` is the layout target (`CreatorInterface`, the
// mix-in implemented by model space, paper space and block layouts).
type GenericLayoutType = CreatorInterface;

export const DEFAULT_TABLE_BG_LAYER = "TABLEBACKGROUND";
export const DEFAULT_TABLE_FG_LAYER = "TABLECONTENT";
export const DEFAULT_TABLE_GRID_LAYER = "TABLEGRID";
export const DEFAULT_TEXT_STYLE = "STANDARD";
export const DEFAULT_CELL_HEIGHT = 1.0;
export const DEFAULT_CELL_WIDTH = 2.5;
export const DEFAULT_CELL_CHAR_HEIGHT = 0.7;
export const DEFAULT_CELL_LINE_SPACING = 1.5;
export const DEFAULT_CELL_X_SCALE = 1.0;
export const DEFAULT_CELL_Y_SCALE = 1.0;
export const DEFAULT_CELL_TEXTCOLOR = const_.BYLAYER;
export const DEFAULT_CELL_BG_COLOR: number | null = null;
export const DEFAULT_CELL_X_MARGIN = 0.1;
export const DEFAULT_CELL_Y_MARGIN = 0.1;
export const DEFAULT_BORDER_COLOR = 5;
export const DEFAULT_BORDER_LINETYPE = "BYLAYER";
export const DEFAULT_BORDER_STATUS = true;
export const DEFAULT_BORDER_PRIORITY = 50;

type Span = readonly [number, number];

export class TablePainter {
  insert: Vec2;
  nrows: number;
  ncols: number;
  rowHeights: number[];
  colWidths: number[];
  bgLayerName: string;
  fgLayerName: string;
  gridLayerName: string;
  styles: Record<string, CellStyle>;
  private _cells: Map<string, Cell>; // data cells
  frames: Frame[]; // border frame objects
  emptyCell: Cell; // represents all empty cells

  /**
   * @param insert insert location
   * @param nrows row count
   * @param ncols column count
   * @param opts.cellWidth default cell width in drawing units
   * @param opts.cellHeight default cell height in drawing units
   * @param opts.defaultGrid draw a grid of solid lines if `true` (priority 50)
   */
  constructor(
    insert: UVec,
    nrows: number,
    ncols: number,
    opts: {
      cellWidth?: number;
      cellHeight?: number;
      defaultGrid?: boolean;
    } = {},
  ) {
    const cellWidth = opts.cellWidth ?? DEFAULT_CELL_WIDTH;
    const cellHeight = opts.cellHeight ?? DEFAULT_CELL_HEIGHT;
    const defaultGrid = opts.defaultGrid ?? true;
    this.insert = new Vec2(insert);
    this.nrows = nrows;
    this.ncols = ncols;
    this.rowHeights = new Array<number>(nrows).fill(cellHeight);
    this.colWidths = new Array<number>(ncols).fill(cellWidth);
    this.bgLayerName = DEFAULT_TABLE_BG_LAYER;
    this.fgLayerName = DEFAULT_TABLE_FG_LAYER;
    this.gridLayerName = DEFAULT_TABLE_GRID_LAYER;
    this.styles = { default: new CellStyle() };
    if (!defaultGrid) {
      const defaultStyle = this.getCellStyle("default");
      defaultStyle.setBorderStatus(false, false, false, false);
    }

    this._cells = new Map<string, Cell>();
    this.frames = [];
    this.emptyCell = new Cell(this); // represents all empty cells
  }

  /** Set column width in drawing units of the given column index. */
  setColWidth(index: number, value: number): void {
    this.colWidths[index] = Number(value);
  }

  /** Set row height in drawing units of the given row index. */
  setRowHeight(index: number, value: number): void {
    this.rowHeights[index] = Number(value);
  }

  /**
   * Factory method to create a new text cell at location (row, col), with
   * `text` as content; `text` can contain line breaks `"\n"`. The final cell
   * can spread over several cells defined by `opts.span`.
   */
  textCell(
    row: number,
    col: number,
    text: string,
    opts: { span?: Span; style?: string } = {},
  ): TextCell {
    const cell = new TextCell(this, text, opts.style ?? "default", opts.span);
    return this.setCell(row, col, cell);
  }

  /**
   * Factory method to create a new block cell at position (row, col).
   */
  blockCell(
    row: number,
    col: number,
    blockdef: BlockLayout,
    opts: {
      span?: Span;
      attribs?: Record<string, string>;
      style?: string;
    } = {},
  ): BlockCell {
    const cell = new BlockCell(
      this,
      blockdef,
      opts.style ?? "default",
      opts.attribs ?? {},
      opts.span,
    );
    return this.setCell(row, col, cell);
  }

  /** Returns the total table width. */
  get tableWidth(): number {
    return this.colWidths.reduce((a, b) => a + b, 0);
  }

  /** Returns the total table height. */
  get tableHeight(): number {
    return this.rowHeights.reduce((a, b) => a + b, 0);
  }

  /** Insert a cell at position (row, col). */
  setCell<T extends Cell>(row: number, col: number, cell: T): T {
    [row, col] = this.validateIndex(row, col);
    this._cells.set(`${row},${col}`, cell);
    return cell;
  }

  /** Get cell at location (row, col). */
  getCell(row: number, col: number): Cell {
    [row, col] = this.validateIndex(row, col);
    const cell = this._cells.get(`${row},${col}`);
    if (cell === undefined) {
      return this.emptyCell; // empty cell with default style
    }
    return cell;
  }

  validateIndex(row: number, col: number): [number, number] {
    row = Math.trunc(row);
    col = Math.trunc(col);
    if (row < 0 || row >= this.nrows || col < 0 || col >= this.ncols) {
      throw new RangeError("cell index out of range");
    }
    return [row, col];
  }

  /**
   * Creates a frame around the given cell area, starting at (row, col) and
   * covering `opts.width` columns and `opts.height` rows.
   */
  frame(
    row: number,
    col: number,
    opts: { width?: number; height?: number; style?: string } = {},
  ): Frame {
    const width = opts.width ?? 1;
    const height = opts.height ?? 1;
    const frame = new Frame(this, [row, col], [height, width], opts.style ?? "default");
    this.frames.push(frame);
    return frame;
  }

  /**
   * Factory method to create a new `CellStyle` object, overwrites an already
   * existing cell style.
   */
  newCellStyle(name: string, kwargs: Record<string, unknown> = {}): CellStyle {
    if (typeof name !== "string" || name === "") {
      throw new Error("name has to be a non-empty string");
    }
    const style = this.getCellStyle("default").clone();
    style.update(kwargs);
    this.styles[name] = style;
    return style;
  }

  /** Factory method to create a new border style. */
  static newBorderStyle(
    opts: {
      color?: number;
      status?: boolean;
      priority?: number;
      linetype?: string;
      lineweight?: number;
    } = {},
  ): BorderStyle {
    const borderStyle = new BorderStyle();
    borderStyle.color = opts.color ?? const_.BYLAYER;
    borderStyle.linetype = opts.linetype ?? "BYLAYER";
    borderStyle.lineweight = opts.lineweight ?? const_.LINEWEIGHT_BYLAYER;
    borderStyle.status = opts.status ?? true;
    borderStyle.priority = opts.priority ?? 100;
    return borderStyle;
  }

  /** Get cell style by name. */
  getCellStyle(name: string): CellStyle {
    const style = this.styles[name];
    if (style === undefined) {
      throw new Error(`KeyError: ${name}`);
    }
    return style;
  }

  /** Iterate over all visible cells. */
  *iterVisibleCells(
    visibilityMap: VisibilityMap,
  ): IterableIterator<[number, number, Cell]> {
    for (const [row, col] of visibilityMap) {
      yield [row, col, this.getCell(row, col)];
    }
  }

  /** Render table to layout. */
  render(layout: GenericLayoutType, insert?: UVec): void {
    const insertBackup = this.insert;
    if (insert !== undefined) {
      this.insert = new Vec2(insert);
    }
    const visibilityMap = new VisibilityMap(this);
    const grid = new Grid(this);
    for (const [row, col, cell] of this.iterVisibleCells(visibilityMap)) {
      grid.renderCellBackground(layout, row, col, cell);
      grid.renderCellContent(layout, row, col, cell);
    }
    grid.renderLines(layout, visibilityMap);
    this.insert = insertBackup;
  }
}

/** Stores the visibility of the table cells. */
export class VisibilityMap {
  table: TablePainter;
  private _hiddenCells: Set<string>;

  /** Create the visibility map for table. */
  constructor(table: TablePainter) {
    this.table = table;
    this._hiddenCells = new Set<string>();
    this._createVisibilityMap();
  }

  /** Set visibility for all existing cells. */
  private _createVisibilityMap(): void {
    for (const [row, col] of this) {
      const cell = this.table.getCell(row, col);
      this._setSpanVisibility(row, col, cell.span);
    }
  }

  /**
   * Set the visibility of the given cell. The cell itself is visible, all
   * other cells in the span-range are invisible (covered by the main cell).
   */
  private _setSpanVisibility(row: number, col: number, span: Span): void {
    if (!(span[0] === 1 && span[1] === 1)) {
      const [nrows, ncols] = span;
      for (let rowx = 0; rowx < nrows; rowx++) {
        for (let colx = 0; colx < ncols; colx++) {
          // switch all cells in span range to invisible
          this.hide(row + rowx, col + colx);
        }
      }
    }
    // switch content cell visible
    this.show(row, col);
  }

  /** Show cell (row, col). */
  show(row: number, col: number): void {
    this._hiddenCells.delete(`${row},${col}`);
  }

  /** Hide cell (row, col). */
  hide(row: number, col: number): void {
    this._hiddenCells.add(`${row},${col}`);
  }

  /** Iterate over all cell indices, yields [row, col] tuples. */
  *iterAllCells(): IterableIterator<[number, number]> {
    for (let row = 0; row < this.table.nrows; row++) {
      for (let col = 0; col < this.table.ncols; col++) {
        yield [row, col];
      }
    }
  }

  /** True if cell (row, col) is visible, else False. */
  isVisibleCell(row: number, col: number): boolean {
    return !this._hiddenCells.has(`${row},${col}`);
  }

  /** Iterate over all visible cells. */
  *[Symbol.iterator](): IterableIterator<[number, number]> {
    for (const [row, col] of this.iterAllCells()) {
      if (this.isVisibleCell(row, col)) {
        yield [row, col];
      }
    }
  }
}

// PORT: `CellStyle.__getitem__/__setitem__` accept the upstream snake_case
// attribute name; map them to the camelCase fields here.
const CELL_STYLE_KEYS: Record<string, keyof CellStyle> = {
  text_style: "textStyle",
  char_height: "charHeight",
  line_spacing: "lineSpacing",
  scale_x: "scaleX",
  scale_y: "scaleY",
  text_color: "textColor",
  rotation: "rotation",
  stacked: "stacked",
  align: "align",
  margin_x: "marginX",
  margin_y: "marginY",
  bg_color: "bgColor",
  left: "left",
  top: "top",
  right: "right",
  bottom: "bottom",
};

/**
 * Cell style object.
 *
 * Always instantiate new styles by the factory method
 * `TablePainter.newCellStyle`.
 */
export class CellStyle {
  // text style is ignored by block cells
  textStyle = "STANDARD";
  // text height in drawing units, ignored by block cells
  charHeight = DEFAULT_CELL_CHAR_HEIGHT;
  // line spacing in percent = char_height * line_spacing, ignored by block cells
  lineSpacing = DEFAULT_CELL_LINE_SPACING;
  // text stretching factor (width factor) or block reference x-scaling factor
  scaleX = DEFAULT_CELL_X_SCALE;
  // block reference y-axis scaling factor, ignored by text cells
  scaleY = DEFAULT_CELL_Y_SCALE;
  // dxf color index, ignored by block cells
  textColor: number = DEFAULT_CELL_TEXTCOLOR;
  // text or block rotation in degrees
  rotation = 0.0;
  // Letters are stacked top-to-bottom, but not rotated
  stacked = false;
  // text and block alignment, see MTextEntityAlignment
  align: MTextEntityAlignment = MTextEntityAlignment.TOP_CENTER;
  // left and right cell margin in drawing units
  marginX = DEFAULT_CELL_X_MARGIN;
  // top and bottom cell margin in drawing units
  marginY = DEFAULT_CELL_Y_MARGIN;
  // background color, dxf color index, ignored by block cells
  bgColor: number | null = DEFAULT_CELL_BG_COLOR;
  // left border style
  left = new BorderStyle();
  // top border style
  top = new BorderStyle();
  // right border style
  right = new BorderStyle();
  // bottom border style
  bottom = new BorderStyle();

  constructor(data: Record<string, unknown> | null = null) {
    if (data) {
      this.update(data);
    }
  }

  /** PORT: Python `__getitem__` — key is the snake_case attribute name. */
  get(k: string): unknown {
    const field = CELL_STYLE_KEYS[k];
    if (field === undefined) {
      throw new Error(`KeyError: ${k}`);
    }
    return this[field];
  }

  /** PORT: Python `__setitem__` — key is the snake_case attribute name. */
  set(k: string, v: unknown): void {
    const field = CELL_STYLE_KEYS[k];
    if (field === undefined) {
      throw new Error(`invalid attribute name: ${k}`);
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (this as any)[field] = v;
  }

  update(data: Record<string, unknown>): void {
    for (const [k, v] of Object.entries(data)) {
      this.set(k, v);
    }
    if (typeof this.align !== "number") {
      throw new Error(
        "enum MTextEntityAlignment for text alignments required",
      );
    }
  }

  /** PORT: Python `copy.deepcopy` — deep-copies the four border styles. */
  clone(): CellStyle {
    const copy = new CellStyle();
    copy.textStyle = this.textStyle;
    copy.charHeight = this.charHeight;
    copy.lineSpacing = this.lineSpacing;
    copy.scaleX = this.scaleX;
    copy.scaleY = this.scaleY;
    copy.textColor = this.textColor;
    copy.rotation = this.rotation;
    copy.stacked = this.stacked;
    copy.align = this.align;
    copy.marginX = this.marginX;
    copy.marginY = this.marginY;
    copy.bgColor = this.bgColor;
    copy.left = this.left.clone();
    copy.top = this.top.clone();
    copy.right = this.right.clone();
    copy.bottom = this.bottom.clone();
    return copy;
  }

  /** Set status of all cell borders at once. */
  setBorderStatus(left = true, right = true, top = true, bottom = true): void {
    this.left.status = left;
    this.right.status = right;
    this.top.status = top;
    this.bottom.status = bottom;
  }

  /** Set border styles of all cell borders at once. */
  setBorderStyle(
    style: BorderStyle,
    left = true,
    right = true,
    top = true,
    bottom = true,
  ): void {
    const entries: [keyof CellStyle, boolean][] = [
      ["left", left],
      ["right", right],
      ["top", top],
      ["bottom", bottom],
    ];
    for (const [border, status] of entries) {
      if (status) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (this as any)[border] = style;
      }
    }
  }

  static getDefaultBorderStyle(): BorderStyle {
    return new BorderStyle();
  }

  getTextAlignFlags(): readonly [number, number] {
    return MAP_MTEXT_ALIGN_TO_FLAGS.get(this.align)!;
  }
}

/**
 * Border style class.
 *
 * Always instantiate new border styles by the factory method
 * `TablePainter.newBorderStyle`.
 */
export class BorderStyle {
  // border status, true for visible, false for hidden
  status: boolean;
  // ACI
  color: number;
  // linetype name, BYLAYER if None
  linetype: string;
  // lineweight
  lineweight: number;
  // drawing priority, higher values cover lower values
  priority: number;

  constructor(
    status: boolean = DEFAULT_BORDER_STATUS,
    color: number = DEFAULT_BORDER_COLOR,
    linetype: string = DEFAULT_BORDER_LINETYPE,
    lineweight: number = const_.LINEWEIGHT_BYLAYER,
    priority: number = DEFAULT_BORDER_PRIORITY,
  ) {
    this.status = status;
    this.color = color;
    this.linetype = linetype;
    this.lineweight = lineweight;
    this.priority = priority;
  }

  clone(): BorderStyle {
    return new BorderStyle(
      this.status,
      this.color,
      this.linetype,
      this.lineweight,
      this.priority,
    );
  }
}

/** Grid contains the graphical representation of the table. */
export class Grid {
  table: TablePainter;
  // x-axis coords of the grid lines between the data columns
  colPos: number[];
  // y-axis coords of the grid lines between the data rows
  rowPos: number[];
  // horizontal border elements (created in _initBorders)
  private _xBorders: BorderStyle[];
  // vertical border elements (created in _initBorders)
  private _yBorders: BorderStyle[];
  // border style to delete borders inside of merged cells
  noBorder: BorderStyle;

  constructor(table: TablePainter) {
    this.table = table;
    this.colPos = this._calcColPos();
    this.rowPos = this._calcRowPos();
    this._xBorders = [];
    this._yBorders = [];
    this.noBorder = new BorderStyle(false, 0, "BYLAYER", const_.LINEWEIGHT_BYLAYER, 999);
  }

  /** Init the _xBorders with `xBorder` and _yBorders with `yBorder`. */
  private _initBorders(xBorder: BorderStyle, yBorder: BorderStyle): void {
    const borderCount = (this.table.nrows + 1) * (this.table.ncols + 1);
    this._xBorders = new Array<BorderStyle>(borderCount).fill(xBorder);
    this._yBorders = new Array<BorderStyle>(borderCount).fill(yBorder);
  }

  /** Calculate linear index for border arrays _xBorders and _yBorders. */
  private _borderIndex(row: number, col: number): number {
    return row * (this.table.ncols + 1) + col;
  }

  /** Set `borderStyle` for the horizontal border element above (row, col). */
  setXBorder(row: number, col: number, borderStyle: BorderStyle): void {
    this._setBorderStyle(this._xBorders, row, col, borderStyle);
  }

  /** Set `borderStyle` for the vertical border element left of (row, col). */
  setYBorder(row: number, col: number, borderStyle: BorderStyle): void {
    this._setBorderStyle(this._yBorders, row, col, borderStyle);
  }

  private _setBorderStyle(
    borders: BorderStyle[],
    row: number,
    col: number,
    borderStyle: BorderStyle,
  ): void {
    const borderIndex = this._borderIndex(row, col);
    const actualBorderstyle = borders[borderIndex]!;
    if (borderStyle.priority >= actualBorderstyle.priority) {
      borders[borderIndex] = borderStyle;
    }
  }

  /** Get the horizontal border element above (row, col). */
  getXBorder(row: number, col: number): BorderStyle {
    return this._getBorder(this._xBorders, row, col);
  }

  /** Get the vertical border element left of (row, col). */
  getYBorder(row: number, col: number): BorderStyle {
    return this._getBorder(this._yBorders, row, col);
  }

  private _getBorder(
    borders: BorderStyle[],
    row: number,
    col: number,
  ): BorderStyle {
    return borders[this._borderIndex(row, col)]!;
  }

  /** Calculate the x-axis coords of the grid lines between the columns. */
  private _calcColPos(): number[] {
    const colPos: number[] = [];
    const startX = this.table.insert.x;
    sumFields(startX, this.table.colWidths, (v) => colPos.push(v));
    return colPos;
  }

  /** Calculate the y-axis coords of the grid lines between the rows. */
  private _calcRowPos(): number[] {
    const rowPos: number[] = [];
    const startY = this.table.insert.y;
    sumFields(startY, this.table.rowHeights, (v) => rowPos.push(v), -1.0);
    return rowPos;
  }

  /**
   * Get the coordinates of the cell (row, col) as absolute drawing units.
   * @returns [left, right, top, bottom]
   */
  cellCoords(
    row: number,
    col: number,
    span: Span,
  ): [number, number, number, number] {
    // PORT: Python list indexing raises IndexError when a cell span reaches
    // beyond the grid — replicate with an explicit bounds check.
    const at = (arr: readonly number[], i: number): number => {
      if (i < 0 || i >= arr.length) {
        throw new RangeError("list index out of range");
      }
      return arr[i]!;
    };
    const top = at(this.rowPos, row);
    const bottom = at(this.rowPos, row + span[0]);
    const left = at(this.colPos, col);
    const right = at(this.colPos, col + span[1]);
    return [left, right, top, bottom];
  }

  /** Render the cell background for (row, col) as SOLID entity. */
  renderCellBackground(
    layout: GenericLayoutType,
    row: number,
    col: number,
    cell: Cell,
  ): void {
    const style = cell.style;
    if (style.bgColor === null) {
      return;
    }
    const [left, right, top, bottom] = this.cellCoords(row, col, cell.span);
    layout.addSolid(
      [
        [left, top],
        [left, bottom],
        [right, top],
        [right, bottom],
      ],
      {
        color: style.bgColor,
        layer: this.table.bgLayerName,
      },
    );
  }

  /** Render the cell content for (row, col) into layout object. */
  renderCellContent(
    layout: GenericLayoutType,
    row: number,
    col: number,
    cell: Cell,
  ): void {
    const coords = this.cellCoords(row, col, cell.span);
    cell.render(layout, coords, this.table.fgLayerName);
  }

  /** Render all grid lines into layout object. */
  renderLines(layout: GenericLayoutType, vm: VisibilityMap): void {
    // Init borders with default_style top- and left border.
    const defaultStyle = this.table.getCellStyle("default");
    const xBorder = defaultStyle.top;
    const yBorder = defaultStyle.left;
    this._initBorders(xBorder, yBorder);
    this._setFrames(this.table.frames);
    this._setBorders(this.table.iterVisibleCells(vm));
    this._renderBorders(layout, this.table);
  }

  /** Set borders of the visible cells. */
  private _setBorders(
    visibleCells: Iterable<[number, number, Cell]>,
  ): void {
    for (const [row, col, cell] of visibleCells) {
      const bottomRow = row + cell.span[0];
      const rightCol = col + cell.span[1];
      this._setRectBorders(row, bottomRow, col, rightCol, cell.style);
      this._setInnerBorders(row, bottomRow, col, rightCol, this.noBorder);
    }
  }

  /** Set `borderStyle` to the inner borders of the rectangle. */
  private _setInnerBorders(
    topRow: number,
    bottomRow: number,
    leftCol: number,
    rightCol: number,
    borderStyle: BorderStyle,
  ): void {
    if (bottomRow - topRow > 1) {
      for (let col = leftCol; col < rightCol; col++) {
        for (let row = topRow + 1; row < bottomRow; row++) {
          this.setXBorder(row, col, borderStyle);
        }
      }
    }
    if (rightCol - leftCol > 1) {
      for (let row = topRow; row < bottomRow; row++) {
        for (let col = leftCol + 1; col < rightCol; col++) {
          this.setYBorder(row, col, borderStyle);
        }
      }
    }
  }

  /** Set border `style` to the rectangle. */
  private _setRectBorders(
    topRow: number,
    bottomRow: number,
    leftCol: number,
    rightCol: number,
    style: CellStyle,
  ): void {
    for (let col = leftCol; col < rightCol; col++) {
      this.setXBorder(topRow, col, style.top);
      this.setXBorder(bottomRow, col, style.bottom);
    }
    for (let row = topRow; row < bottomRow; row++) {
      this.setYBorder(row, leftCol, style.left);
      this.setYBorder(row, rightCol, style.right);
    }
  }

  /** Set borders for all defined frames. */
  private _setFrames(frames: Iterable<Frame>): void {
    for (const frame of frames) {
      const topRow = frame.pos[0];
      const leftCol = frame.pos[1];
      const bottomRow = topRow + frame.span[0];
      const rightCol = leftCol + frame.span[1];
      this._setRectBorders(topRow, bottomRow, leftCol, rightCol, frame.style);
    }
  }

  /** Render the grid lines as LINE entities into layout object. */
  private _renderBorders(
    layout: GenericLayoutType,
    table: TablePainter,
  ): void {
    const layer = table.gridLayerName;

    const renderLine = (start: Vec2, end: Vec2, style: BorderStyle): void => {
      if (style.status) {
        layout.addLine(start, end, {
          layer,
          color: style.color,
          linetype: style.linetype,
          lineweight: style.lineweight,
        });
      }
    };

    const renderXBorders = (): void => {
      for (let row = 0; row < table.nrows + 1; row++) {
        const y = this.rowPos[row]!;
        for (let col = 0; col < table.ncols; col++) {
          const left = this.colPos[col]!;
          const right = this.colPos[col + 1]!;
          const style = this.getXBorder(row, col);
          renderLine(new Vec2(left, y), new Vec2(right, y), style);
        }
      }
    };

    const renderYBorders = (): void => {
      for (let col = 0; col < table.ncols + 1; col++) {
        const x = this.colPos[col]!;
        for (let row = 0; row < table.nrows; row++) {
          const top = this.rowPos[row]!;
          const bottom = this.rowPos[row + 1]!;
          const style = this.getYBorder(row, col);
          renderLine(new Vec2(x, top), new Vec2(x, bottom), style);
        }
      }
    };

    renderXBorders();
    renderYBorders();
  }
}

/** Represent a rectangle cell area enclosed by borderlines. */
export class Frame {
  table: TablePainter;
  pos: Span;
  span: Span;
  stylename: string;

  constructor(
    table: TablePainter,
    pos: Span = [0, 0],
    span: Span = [1, 1],
    style = "default",
  ) {
    this.table = table;
    this.pos = pos;
    this.span = span;
    this.stylename = style;
  }

  get style(): CellStyle {
    return this.table.getCellStyle(this.stylename);
  }
}

/**
 * Base class for table cells.
 *
 * A cell doesn't know its own position in the data table, because a cell can
 * be used multiple times in the same or in different tables.
 */
export class Cell {
  table: TablePainter;
  stylename: string;
  private _span!: Span;

  constructor(table: TablePainter, style = "default", span: Span = [1, 1]) {
    this.table = table;
    this.stylename = style;
    // span values has to be >= 1
    this.span = span;
  }

  /** Get/set table span parameters. */
  get span(): Span {
    return this._span;
  }

  /** Ensures that span values are >= 1 in each direction. */
  set span(value: Span) {
    this._span = [Math.max(1, value[0]), Math.max(1, value[1])];
  }

  /** Returns the associated `CellStyle`. */
  get style(): CellStyle {
    return this.table.getCellStyle(this.stylename);
  }

  /** Renders the cell content into the given `layout`. */
  render(
    _layout: GenericLayoutType,
    _coords: readonly number[],
    _layer: string,
  ): void {
    // no-op
  }

  /** Reduces the cell-coords about the marginX and marginY values. */
  getWorkspaceCoords(
    coords: readonly number[],
  ): [number, number, number, number] {
    const marginX = this.style.marginX;
    const marginY = this.style.marginY;
    return [
      coords[0]! + marginX, // left
      coords[1]! - marginX, // right
      coords[2]! - marginY, // top
      coords[3]! + marginY, // bottom
    ];
  }
}

export const CustomCell = Cell;

/**
 * Implements a cell type containing a multi-line text. Uses the
 * `MTextSurrogate` add-on to render the multi-line text, therefore the content
 * of these cells is compatible to DXF R12.
 */
export class TextCell extends Cell {
  text: string;

  constructor(
    table: TablePainter,
    text: string,
    style = "default",
    span: Span = [1, 1],
  ) {
    super(table, style, span);
    this.text = text;
  }

  override render(
    layout: GenericLayoutType,
    coords: readonly number[],
    layer: string,
  ): void {
    if (this.text.length === 0) {
      return;
    }

    const [left, right, top, bottom] = this.getWorkspaceCoords(coords);
    const style = this.style;
    const [hAlign, vAlign] = style.getTextAlignFlags();
    let rotated = this.style.rotation;
    let text = this.text;
    if (style.stacked) {
      rotated = 0.0;
      text = this.text
        .replace(/\n/g, " ")
        .split("")
        .join("\n");
    }
    const xpos = [left, (left + right) / 2.0, right][hAlign]!;
    const ypos = [bottom, (bottom + top) / 2.0, top][vAlign - 1]!;
    const mtext = new MTextSurrogate(text, [xpos, ypos], {
      line_spacing: this.style.lineSpacing,
      style: this.style.textStyle,
      char_height: this.style.charHeight,
      rotation: rotated,
      width_factor: this.style.scaleX,
      align: style.align,
      color: this.style.textColor,
      layer,
    });
    mtext.render(layout);
  }
}

/** Implements a cell type containing a block reference. */
export class BlockCell extends Cell {
  blockName: string;
  attribs: Record<string, string>;

  constructor(
    table: TablePainter,
    blockdef: BlockLayout,
    style = "default",
    attribs: Record<string, string> = {},
    span: Span = [1, 1],
  ) {
    super(table, style, span);
    this.blockName = blockdef.name; // dxf block name!
    this.attribs = attribs;
  }

  override render(
    layout: GenericLayoutType,
    coords: readonly number[],
    layer: string,
  ): void {
    const [left, right, top, bottom] = this.getWorkspaceCoords(coords);
    const style = this.style;
    const [hAlign, vAlign] = style.getTextAlignFlags();
    const xpos = [left, (left + right) / 2.0, right][hAlign]!;
    const ypos = [bottom, (bottom + top) / 2.0, top][vAlign - 1]!;
    layout.addAutoBlockref(this.blockName, [xpos, ypos], this.attribs, {
      xscale: style.scaleX,
      yscale: style.scaleY,
      rotation: style.rotation,
      layer,
    });
  }
}

/**
 * Adds step-by-step the fields-values, starting with `startValue`, and appends
 * the resulting values via `append`.
 */
export function sumFields(
  startValue: number,
  fields: readonly number[],
  append: (v: number) => void,
  sign = 1.0,
): void {
  let position = startValue;
  append(position);
  for (const element of fields) {
    position += element * sign;
    append(position);
  }
}
