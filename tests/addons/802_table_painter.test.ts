// Port of upstream/tests/test_08_addons/test_802_table_painter.py
// Copyright (C) 2011-2012, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
// Side-effect import: registers all entity classes with the factory.
import "../../src/index.js";
import { new as ezdxfNew } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import {
  TablePainter,
  CustomCell,
  Cell,
  Grid,
  CellStyle,
  VisibilityMap,
  DEFAULT_BORDER_COLOR,
} from "../../src/addons/tablepainter.js";
import type { CreatorInterface } from "../../src/graphicsfactory.js";

let doc: Drawing;
beforeAll(() => {
  doc = ezdxfNew("R12");
});

// PORT: MockCell mirrors upstream's CustomCell subclass with a static counter.
class MockCell extends CustomCell {
  static counter = 0;
  override render(): void {
    MockCell.counter += 1;
  }
  static reset(): void {
    MockCell.counter = 0;
  }
}

it("init", () => {
  let table = new TablePainter([0, 0], 10, 10, { defaultGrid: false });
  // PORT: Python `bool(table) is True` — TablePainter has no __bool__/__len__.
  expect(Boolean(table)).toBe(true);
  let style = table.getCellStyle("default");
  expect(style.left.status).toBe(false);
  expect(style.right.status).toBe(false);
  expect(style.top.status).toBe(false);
  expect(style.bottom.status).toBe(false);

  table = new TablePainter([0, 0], 10, 10, { defaultGrid: true });
  style = table.getCellStyle("default");
  expect(style.left.status).toBe(true);
  expect(style.right.status).toBe(true);
  expect(style.top.status).toBe(true);
  expect(style.bottom.status).toBe(true);
});

it("setter methods", () => {
  const table = new TablePainter([0, 0], 10, 10);
  table.setColWidth(0, 3.0);
  expect(table.colWidths[0]).toBe(3.0);
  table.setRowHeight(0, 4.0);
  expect(table.rowHeights[0]).toBe(4.0);
});

it("cell index", () => {
  const table = new TablePainter([0, 0], 10, 10);
  expect(() => table.getCell(10, 10)).toThrow();
  expect(() => table.getCell(-1, 10)).toThrow();
});

it("default text cell", () => {
  const table = new TablePainter([0, 0], 10, 10);
  const textCell = table.textCell(0, 0, "test");
  expect(textCell.text).toBe("test");
  const cell = table.getCell(0, 0);
  expect(cell.span).toEqual([1, 1]);
  expect(cell.stylename).toBe("default");
});

it("text cell", () => {
  const table = new TablePainter([0, 0], 10, 10);
  const textCell = table.textCell(8, 8, "test88", {
    span: [2, 2],
    style: "extrastyle",
  });
  expect(textCell.text).toBe("test88");
  const cell = table.getCell(8, 8);
  expect(cell.span).toEqual([2, 2]);
  expect(cell.stylename).toBe("extrastyle");
});

it("block cell", () => {
  const block = doc.blocks.new("EMPTY_BLOCK");
  const table = new TablePainter([0, 0], 10, 10);
  const blockCell = table.blockCell(1, 1, block, { span: [3, 3] });
  expect(blockCell.blockName).toBe("EMPTY_BLOCK");

  const cell = table.getCell(1, 1);
  expect(cell.span).toEqual([3, 3]);
  expect(cell.stylename).toBe("default");
});

it("frame", () => {
  const table = new TablePainter([0, 0], 10, 10);
  const frame = table.frame(0, 0, { width: 10, height: 2 });
  expect(frame.pos).toEqual([0, 0]);
  expect(frame.span).toEqual([2, 10]);
});

it("cell style", () => {
  const table = new TablePainter([0, 0], 10, 10);
  table.newCellStyle("extra", { text_color: 199 });
  const style = table.getCellStyle("extra");
  expect(style.textColor).toBe(199);
  expect(() => table.getCellStyle("extraextra")).toThrow();
});

it("border style", () => {
  const borderStyle = TablePainter.newBorderStyle({
    color: 1,
    status: true,
    linetype: "DOT",
    priority: 99,
  });
  expect(borderStyle.color).toBe(1);
  expect(borderStyle.status).toBe(true);
  expect(borderStyle.linetype).toBe("DOT");
  expect(borderStyle.priority).toBe(99);
});

it("visibility map", () => {
  const table = new TablePainter([0, 0], 3, 3);
  const textCell = table.textCell(0, 0, "text", { span: [2, 2] });
  const vmap = new VisibilityMap(table);
  const empty = table.emptyCell;
  const expected: [number, number, Cell][] = [
    [0, 0, textCell],
    [0, 2, empty], // cell (0, 1) is covered by (0,0)
    [1, 2, empty], // cells (1, 0), (1, 2) are covered by cell (0, 0)
    [2, 0, empty],
    [2, 1, empty],
    [2, 2, empty],
  ];
  const got = [...table.iterVisibleCells(vmap)];
  for (let i = 0; i < expected.length; i++) {
    expect(got[i]![0]).toBe(expected[i]![0]); // row
    expect(got[i]![1]).toBe(expected[i]![1]); // col
    expect(got[i]![2]).toBe(expected[i]![2]); // cell
  }
});

it("rendering", () => {
  MockCell.reset();
  const layout = doc.blocks.new("test_rendering") as unknown as CreatorInterface;
  const table = new TablePainter([0, 0], 3, 3);
  const indices: [number, number][] = [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ];
  const cell = new MockCell(table, "default", [1, 1]);
  for (const [row, col] of indices) {
    table.setCell(row, col, cell);
  }
  table.render(layout);
  expect(cell.constructor === MockCell).toBe(true);
  expect(MockCell.counter).toBe(9);
});

it("dxf creation span", () => {
  MockCell.reset();
  const layout = doc.blocks.new(
    "test_dxf_creation_span",
  ) as unknown as CreatorInterface;
  const table = new TablePainter([0, 0], 3, 3);
  const indices: [number, number][] = [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 0],
    [1, 1],
    [1, 2],
    [2, 0],
    [2, 1],
    [2, 2],
  ];
  const cell = new MockCell(table, "default", [1, 1]);
  for (const [row, col] of indices) {
    table.setCell(row, col, cell);
  }
  const spancell = new MockCell(table, "default", [2, 2]); // hides 3 cells
  table.setCell(0, 0, spancell);
  table.render(layout);
  expect(MockCell.counter).toBe(6);
});

it("span beyond table borders", () => {
  const layout = doc.blocks.new(
    "test_span_beyond_table_borders",
  ) as unknown as CreatorInterface;
  let table = new TablePainter([0, 0], 3, 3);
  table.textCell(0, 2, "ERROR", { span: [1, 2] });
  expect(() => table.render(layout)).toThrow();
  table = new TablePainter([0, 0], 3, 3);
  table.textCell(2, 0, "ERROR", { span: [2, 1] });
  expect(() => table.render(layout)).toThrow();
});

describe("grid", () => {
  const makeTable = () => {
    const table = new TablePainter([0, 0], 3, 3);
    for (let x = 0; x < 3; x++) {
      table.setColWidth(x, 3.0);
      table.setRowHeight(x, 3.0);
    }
    return table;
  };

  it("grid coords", () => {
    const grid = new Grid(makeTable());
    const [left, right, top, bottom] = grid.cellCoords(1, 1, [1, 1]);
    expect(left).toBe(3.0);
    expect(right).toBe(6.0);
    expect(top).toBe(-3.0);
    expect(bottom).toBe(-6.0);
  });

  it("grid coords span", () => {
    const grid = new Grid(makeTable());
    const [left, right, top, bottom] = grid.cellCoords(0, 0, [2, 2]);
    expect(left).toBe(0.0);
    expect(right).toBe(6.0);
    expect(top).toBe(0.0);
    expect(bottom).toBe(-6.0);
  });

  it("draw cell background", () => {
    const table = makeTable();
    const grid = new Grid(table);
    const layout = doc.blocks.new("test_draw_cell_background");
    table.newCellStyle("fill", { bg_color: 17 });
    const cell = table.getCell(0, 0);
    cell.stylename = "fill";
    grid.renderCellBackground(
      layout as unknown as CreatorInterface,
      0,
      0,
      cell,
    );
    const solid = [...layout][0];
    expect(solid!.dxftype()).toBe("SOLID");
  });
});

it("set border status", () => {
  const style = new CellStyle();
  style.setBorderStatus(false, true, false, true);
  expect(style.left.status).toBe(false);
  expect(style.right.status).toBe(true);
  expect(style.top.status).toBe(false);
  expect(style.bottom.status).toBe(true);
});

it("set border style", () => {
  const style = new CellStyle();
  const borderStyle = CellStyle.getDefaultBorderStyle();
  borderStyle.color = 17;

  style.setBorderStyle(borderStyle, false, true, false, true);
  expect(style.left.color).toBe(DEFAULT_BORDER_COLOR);
  expect(style.right.color).toBe(17);
  expect(style.top.color).toBe(DEFAULT_BORDER_COLOR);
  expect(style.bottom.color).toBe(17);
});

describe("TestStyle", () => {
  it("init default style", () => {
    const style = new CellStyle();
    expect(style.textStyle).toBe("STANDARD");
  });

  it("init custom style", () => {
    const style = new CellStyle({ text_style: "Arial" });
    expect(style.textStyle).toBe("Arial");
  });

  it("get attribute index operator", () => {
    const style = new CellStyle();
    expect(style.get("text_style")).toBe(style.textStyle);
  });

  it("invalid attribute name raises key error", () => {
    const style = new CellStyle();
    expect(() => style.get("xxx")).toThrow(); // get
    expect(() => style.set("xxx", "xxx")).toThrow(); // set
  });
});
