// Ported from ezdxf/tests/test_05_tools/test_517_text_layout.py
//  Copyright (c) 2021-2023, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import * as tl from "../../src/tools/textLayout.js";
import type { Matrix44 } from "../../src/math/index.js";

// Format like Python f"{x:.1f}" (normalize -0 -> 0 to match CPython "0.0").
const f1 = (v: number): string => (v === 0 ? 0 : v).toFixed(1);

class Rect extends tl.ContentRenderer {
  result: string[];
  name: string;

  constructor(name: string, result: string[] | null = null) {
    super();
    this.result = result ?? [];
    this.name = name;
  }

  render(left: number, bottom: number, right: number, top: number, _m?: Matrix44): void {
    this.result.push(
      `${this.name}(${f1(left)}, ${f1(bottom)}, ${f1(right)}, ${f1(top)})`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number, _m?: Matrix44): void {
    this.result.push(`LINE(${f1(x1)}, ${f1(y1)})TO(${f1(x2)}, ${f1(y2)})`);
  }
}

describe("resolve_margins", () => {
  it.each([
    [null, [0, 0, 0, 0]],
    [[1], [1, 1, 1, 1]],
    [[1, 2], [1, 2, 1, 2]],
    [[1, 2, 3], [1, 2, 3, 2]],
    [[1, 2, 3, 4], [1, 2, 3, 4]],
  ])("resolves %s", (margins, expected) => {
    expect(tl.resolveMargins(margins as number[] | null)).toEqual(expected);
  });
});

describe("insert_location", () => {
  it.each([
    [tl.LayoutAlignment.TOP_LEFT, [0, 0]],
    [tl.LayoutAlignment.TOP_CENTER, [-2, 0]],
    [tl.LayoutAlignment.TOP_RIGHT, [-4, 0]],
    [tl.LayoutAlignment.MIDDLE_LEFT, [0, 3]],
    [tl.LayoutAlignment.MIDDLE_CENTER, [-2, 3]],
    [tl.LayoutAlignment.MIDDLE_RIGHT, [-4, 3]],
    [tl.LayoutAlignment.BOTTOM_LEFT, [0, 6]],
    [tl.LayoutAlignment.BOTTOM_CENTER, [-2, 6]],
    [tl.LayoutAlignment.BOTTOM_RIGHT, [-4, 6]],
  ])("align %s", (align, expected) => {
    expect(tl.insertLocation(align as tl.LayoutAlignment, 4, 6)).toEqual(expected);
  });
});

describe("TestTopLevelLayout", () => {
  const layout1 = (): tl.Layout =>
    new tl.Layout(10, null, [1, 1], new Rect("Layout1"));

  it("test_create_empty_layout_top_left", () => {
    const layout = layout1();
    layout.place(0, 0, tl.LayoutAlignment.TOP_LEFT);
    layout.render();
    const result = (layout.renderer as Rect).result;
    expect(result.length).toBe(1);
    expect(result[0]).toBe("Layout1(0.0, -2.0, 12.0, 0.0)");
  });

  it("test_create_empty_layout_middle_center", () => {
    const layout = layout1();
    layout.place(0, 0, tl.LayoutAlignment.MIDDLE_CENTER);
    layout.render();
    const result = (layout.renderer as Rect).result;
    expect(result.length).toBe(1);
    expect(result[0]).toBe("Layout1(-6.0, -1.0, 6.0, 1.0)");
  });

  it("test_add_one_column_by_reference_width", () => {
    const layout = layout1();
    const height = 17;
    const width = layout.contentWidth; // reference column width
    const result = (layout.renderer as Rect).result; // use same result container
    layout.appendColumn(undefined, height, 0, undefined, new Rect("Col1", result));

    expect(layout.totalWidth).toBe(width + 2);
    expect(layout.totalHeight).toBe(height + 2);

    layout.place(0, 0, tl.LayoutAlignment.BOTTOM_LEFT);
    layout.render();
    expect(result.length).toBe(2);
    expect(result[0]).toBe("Layout1(0.0, 0.0, 12.0, 19.0)");
    expect(result[1]).toBe("Col1(1.0, 1.0, 11.0, 18.0)");
  });

  it("test_add_two_equal_columns", () => {
    const layout = layout1();
    const margins = [1];
    layout.appendColumn(5, 10, 2, margins, new Rect("Col1"));
    layout.appendColumn(7, 20, 0, margins, new Rect("Col2"));
    // width1 + margins + gutter + width2 + margins
    expect(layout.contentWidth).toBe(5 + 2 + 2 + 7 + 2);
    // max(height) + margins
    expect(layout.contentHeight).toBe(20 + 2);
  });

  it("test_bounding_box_for_not_placed_layout", () => {
    const layout = layout1();
    layout.appendColumn(10, 10);
    const bbox = layout.bbox();
    expect([bbox.extmin.x, bbox.extmin.y]).toEqual([0, -12]);
    expect([bbox.extmax.x, bbox.extmax.y]).toEqual([12, 0]);
  });

  it("test_bounding_box_for_placed_layout", () => {
    const layout = layout1();
    layout.appendColumn(10, 10);
    layout.place(0, 0, tl.LayoutAlignment.MIDDLE_CENTER);
    const bbox = layout.bbox();
    expect([bbox.extmin.x, bbox.extmin.y]).toEqual([-6, -6]);
    expect([bbox.extmax.x, bbox.extmax.y]).toEqual([6, 6]);
  });

  it("test_next_existing_column", () => {
    const layout = layout1();
    layout.appendColumn(undefined, 10);
    layout.appendColumn(undefined, 10);
    expect(layout.length).toBe(2);
    expect(layout.currentColumnIndex).toBe(0);
    layout.nextColumn();
    expect(layout.currentColumnIndex).toBe(1);
  });

  it("test_next_column_creates_a_new_column", () => {
    const layout = layout1();
    layout.appendColumn(undefined, 10);
    expect(layout.length).toBe(1);
    expect(layout.currentColumnIndex).toBe(0);
    layout.nextColumn();
    expect(layout.currentColumnIndex).toBe(1);
    expect(layout.length).toBe(2); // a new column should be created
  });
});

describe("TestColumn", () => {
  const c1 = (): tl.Column =>
    // margins = top, right, bottom, left - same order as for CSS
    new tl.Column(5, 7, 0, [1, 2, 3, 4], new Rect("C1"));

  it("test_size_calculation", () => {
    const c = c1();
    c.place(0, 0);
    expect(c.contentWidth).toBe(5);
    expect(c.contentHeight).toBe(7);
    expect(c.totalWidth).toBe(2 + 5 + 4);
    expect(c.totalHeight).toBe(1 + 7 + 3);
  });

  it("test_render", () => {
    const c = c1();
    c.place(0, 0);
    c.render();
    const result = (c.renderer as Rect).result;
    expect(result[0]).toBe("C1(0.0, -11.0, 11.0, 0.0)");
  });
});

it("test_paragraph_available_line_content_space", () => {
  const par = new tl.Paragraph(12, undefined, [0.7, 0.5, 0.9]);
  expect(par.lineWidth(true)).toBe(12 - 0.7 - 0.9);
  expect(par.lineWidth(false)).toBe(12 - 0.5 - 0.9);
});

// str2cells: t=text, f=fraction, space=space, ~=nbsp, #=tabulator
function str2cells(
  s: string,
  content = 3,
  space = 0.5,
  tab = 0,
  result: string[] | null = null,
): tl.Cell[] {
  if (result === null) {
    result = [];
  }
  const cells: tl.Cell[] = [];
  for (const c of s.toLowerCase()) {
    if (c === "t") {
      cells.push(
        new tl.Text(content, 1, undefined, undefined, new Rect("Text", result)),
      );
    } else if (c === "f") {
      const cell = new tl.Text(content / 2, 1);
      cells.push(
        new tl.Fraction(
          cell,
          cell,
          tl.Stacking.SLANTED,
          undefined,
          new Rect("Fraction", result),
        ),
      );
    } else if (c === " ") {
      cells.push(new tl.Space(space));
    } else if (c === "~") {
      cells.push(new tl.NonBreakingSpace(space));
    } else if (c === "#") {
      cells.push(new tl.Tabulator(tab)); // Tabulators do not need a width
    } else {
      throw new Error(`unknown cell type "${c}"`); // ValueError
    }
  }
  return cells;
}

function cell2str(cell: unknown): string {
  if (cell instanceof tl.Text) return "t";
  if (cell instanceof tl.Fraction) return "f";
  if (cell instanceof tl.Space) return " ";
  if (cell instanceof tl.NonBreakingSpace) return "~";
  if (cell instanceof tl.Tabulator) return "#";
  throw new Error("KeyError"); // matches pytest.raises(KeyError)
}

function cells2str(cells: Iterable<unknown>): string {
  return [...cells].map(cell2str).join("");
}

function lines2str(lines: Iterable<unknown>): string[] {
  return [...lines].map((line) => cells2str(line as Iterable<unknown>));
}

describe("TestParagraphWithUnrestrictedHeight", () => {
  // column width = 10, content width = 3, space width = 0.5
  const par = (): tl.Paragraph => new tl.Paragraph(10, undefined, undefined, undefined, undefined, undefined, new Rect("PAR"));

  it("test_empty_paragraph_dimensions", () => {
    const p = par();
    expect(p.contentHeight).toBe(0);
    expect(p.contentWidth).toBe(10);
  });

  it("test_render_empty_paragraph", () => {
    const p = par();
    p.place(0, 0);
    p.render();
    const result = (p.renderer as Rect).result;
    expect(result.length).toBe(1);
    expect(result[0]).toBe("PAR(0.0, 0.0, 10.0, 0.0)");
  });

  it("test_distribute_invalid_content", () => {
    const p = par();
    p.appendContent(str2cells("ttt"));
    expect(() => p.distributeContent(null)).toThrow(tl.LayoutError);
  });

  it("test_distribute_common_case_without_nbsp", () => {
    const p = par();
    p.appendContent(str2cells("t t t t t t t t t"));
    p.distributeContent(null);
    expect(lines2str(p)).toEqual(["t t t", "t t t", "t t t"]);
  });

  it("test_distribute_with_nbsp", () => {
    const p = par();
    p.appendContent(str2cells("t t t~t t t"));
    p.distributeContent(null);
    expect(lines2str(p)).toEqual(["t t", "t~t t", "t"]);
  });

  it("test_distribute_too_long_lines", () => {
    const p = par();
    p.appendContent(str2cells("t t t", 12));
    p.distributeContent(null);
    expect(lines2str(p)).toEqual(["t", "t", "t"]);
  });

  it("test_distribute_too_long_lines_including_nbsp", () => {
    const p = par();
    p.appendContent(str2cells("t~t~t t~t t", 5));
    p.distributeContent(null);
    expect(lines2str(p)).toEqual(["t~t~t", "t~t", "t"]);
  });
});

describe("TestParagraphWithRestrictedHeight", () => {
  // cap height = 1, line spacing 3-on-5 by 100% = 1.667
  const THREE_LINE_SPACE = tl.leading(1, 1) * 2 + 1;
  const par = (): tl.Paragraph => new tl.Paragraph(10, undefined, undefined, undefined, undefined, undefined, new Rect("PAR"));

  it("test_distribute_with_exact_height_match", () => {
    const p = par();
    p.appendContent(str2cells("t t t t t t t t t"));
    p.distributeContent(THREE_LINE_SPACE);
    expect(lines2str(p)).toEqual(["t t t", "t t t", "t t t"]);
  });

  it("test_distribute_with_one_line_left_over", () => {
    const p = par();
    p.appendContent(str2cells("t t t t t t t t t"));
    const height = THREE_LINE_SPACE - 0.01;
    const leftover = p.distributeContent(height)!;
    expect(lines2str(p)).toEqual(["t t t", "t t t"]);
    leftover.distributeContent(1);
    expect(lines2str(leftover)).toEqual(["t t t"]);
  });

  it("test_distribute_with_all_lines_left_over", () => {
    const p = par();
    p.appendContent(str2cells("t t t~t t t t t t"));
    const leftover = p.distributeContent(0)!;
    expect(lines2str(p)).toEqual([]);
    leftover.distributeContent(null);
    expect(lines2str(leftover)).toEqual(["t t", "t~t t", "t t t", "t"]);
  });
});

function setParagraphContent(flow: tl.Paragraph): void {
  flow.appendContent(str2cells("t t t t t t t t t"));
  flow.distributeContent();
}

describe("TestParagraphLeftAlignment", () => {
  it("test_without_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.LEFT);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(0);
    }
  });

  it("test_left_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.LEFT, [0.7, 0.5, 0]);
    setParagraphContent(par);
    par.place(0, 0);
    const lines = [...(par as Iterable<tl.AbstractLine>)];
    // first line:
    expect(par.lineWidth(true)).toBe(12 - 0.7);
    expect(lines[0]!.finalLocation()[0]).toBe(0.7);
    expect(lines[0]!.totalWidth).toBe(10);
    // remaining lines:
    for (const line of lines.slice(1)) {
      expect(par.lineWidth(false)).toBe(12 - 0.5);
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(0.5);
    }
  });

  it("test_move_tab_to_next_line_if_following_content_does_not_fit", () => {
    const result: string[] = [];
    const par = new tl.Paragraph(10, undefined, undefined, undefined, undefined, [new tl.TabStop(4)]);
    par.appendContent(str2cells("t#t", 6, 0.5, 0, result));
    par.distributeContent();
    par.place(0, 0);
    par.render();
    expect(result[0]).toBe("Text(0.0, -1.0, 6.0, 0.0)");
    expect(result[1]).toBe("Text(4.0, -2.7, 10.0, -1.7)"); // x1 has to be 4.0
  });

  it("test_tab_and_text_do_not_fit_into_line", () => {
    const result: string[] = [];
    const par = new tl.Paragraph(6, undefined, undefined, undefined, undefined, [new tl.TabStop(4)]);
    par.appendContent(str2cells("t#t", 6, 0.5, 0, result));
    par.distributeContent();
    par.place(0, 0);
    par.render();
    expect(result[0]).toBe("Text(0.0, -1.0, 6.0, 0.0)");
    expect(result[1]).toBe("Text(0.0, -2.7, 6.0, -1.7)"); // x1 has to be 0.0
  });
});

describe("TestParagraphAlignment (right)", () => {
  it("test_without_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.RIGHT);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(2);
    }
  });

  it("test_right_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.RIGHT, [0.5, 0.5, 0.5]);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(1.5); // 12 - 0.5 - 10
    }
  });
});

describe("TestParagraphCenterAlignment", () => {
  it("test_without_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.CENTER);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(1);
    }
  });

  it("test_left_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.CENTER, [0.5, 0.5, 0]);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(1.25); // 0.5 + (11.5 - 10) / 2
    }
  });

  it("test_right_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.CENTER, [0, 0, 0.5]);
    setParagraphContent(par);
    par.place(0, 0);
    for (const line of par as Iterable<tl.AbstractLine>) {
      expect(line.totalWidth).toBe(10);
      expect(line.finalLocation()[0]).toBe(0.75); // (11.5 - 10) / 2
    }
  });
});

describe("TestParagraphJustifiedAlignment", () => {
  it("test_without_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.JUSTIFIED);
    setParagraphContent(par);
    par.place(0, 0);
    const lines = [...(par as Iterable<tl.AbstractLine>)];
    for (const line of lines.slice(0, -1)) {
      expect(line.totalWidth).toBeCloseTo(12, 9); // expand across paragraph width
      expect(line.finalLocation()[0]).toBe(0);
    }
    const lastLine = lines[lines.length - 1]!;
    expect(lastLine.totalWidth).toBe(10);
    expect(lastLine.finalLocation()[0]).toBe(0);
  });

  it("test_with_indentation", () => {
    const par = new tl.Paragraph(12, tl.ParagraphAlignment.JUSTIFIED, [0.7, 0.5, 0.5]);
    setParagraphContent(par);
    par.place(0, 0);
    const lines = [...(par as Iterable<tl.AbstractLine>)];
    // first line:
    expect(lines[0]!.totalWidth).toBeCloseTo(10.8, 9); // 12 - (0.7 + 0.5)
    expect(lines[0]!.finalLocation()[0]).toBe(0.7);
    // remaining lines:
    for (const line of lines.slice(1, -1)) {
      expect(line.totalWidth).toBeCloseTo(11, 9); // 12 - (0.5 + 0.5)
      expect(line.finalLocation()[0]).toBe(0.5);
    }
    // last line is not expanded:
    expect(lines[lines.length - 1]!.totalWidth).toBe(10);
    expect(lines[lines.length - 1]!.finalLocation()[0]).toBe(0.5);
  });
});

describe("TestVerticalCellAlignment", () => {
  const buildLine = (align: tl.CellAlignment): tl.LeftLine => {
    const line = new tl.LeftLine(7);
    const big0 = new tl.Text(3, 3);
    const small = new tl.Text(1, 1, align, undefined, new Rect("CELL"));
    const big1 = new tl.Text(3, 3);
    line.append(big0);
    line.append(small);
    line.append(big1);
    line.place(0, 0);
    return line;
  };

  it("test_line_properties", () => {
    const line = buildLine(tl.CellAlignment.BOTTOM);
    expect([...line].length).toBe(3);
    expect(line.totalWidth).toBe(7);
    expect(line.totalHeight).toBe(3);
  });

  it("test_bottom_alignment", () => {
    const line = buildLine(tl.CellAlignment.BOTTOM);
    const [big0, small, big1] = [...line] as tl.Text[];
    expect(big0!.finalLocation()).toEqual([0, 0]);
    expect(small!.finalLocation()).toEqual([3, -2]);
    expect(big1!.finalLocation()).toEqual([4, 0]);
    small!.render();
    const result = (small!.renderer as Rect).result;
    expect(result[0]).toBe("CELL(3.0, -3.0, 4.0, -2.0)");
  });

  it("test_center_alignment", () => {
    const line = buildLine(tl.CellAlignment.CENTER);
    const [big0, small, big1] = [...line] as tl.Text[];
    expect(big0!.finalLocation()).toEqual([0, 0]);
    expect(small!.finalLocation()).toEqual([3, -1]);
    expect(big1!.finalLocation()).toEqual([4, 0]);
    small!.render();
    const result = (small!.renderer as Rect).result;
    expect(result[0]).toBe("CELL(3.0, -2.0, 4.0, -1.0)");
  });

  it("test_top_alignment", () => {
    const line = buildLine(tl.CellAlignment.TOP);
    const [big0, small, big1] = [...line] as tl.Text[];
    expect(big0!.finalLocation()).toEqual([0, 0]);
    expect(small!.finalLocation()).toEqual([3, 0]);
    expect(big1!.finalLocation()).toEqual([4, 0]);
    small!.render();
    const result = (small!.renderer as Rect).result;
    expect(result[0]).toBe("CELL(3.0, -1.0, 4.0, 0.0)");
  });

  it("test_mixed_alignment", () => {
    const big0 = new tl.Text(3, 3);
    const bottom = new tl.Text(1, 1, tl.CellAlignment.BOTTOM);
    const center = new tl.Text(1, 1, tl.CellAlignment.CENTER);
    const top = new tl.Text(1, 1, tl.CellAlignment.TOP);
    const big1 = new tl.Text(3, 3);
    const line = new tl.LeftLine(9);
    for (const cell of [big0, top, center, bottom, big1]) {
      line.append(cell);
    }
    line.place(0, 0);
    expect(bottom.finalLocation()).toEqual([5, -2]);
    expect(center.finalLocation()).toEqual([4, -1]);
    expect(top.finalLocation()).toEqual([3, 0]);
  });
});

class StrokeRender extends Rect {
  override line(x1: number, y1: number, x2: number, _y2: number, _m?: Matrix44): void {
    const length = x2 - x1;
    let location: string;
    if (y1 < -1) {
      location = "UNDERLINE";
    } else if (y1 > 0) {
      location = "OVERLINE";
    } else {
      location = "STRIKE_THROUGH";
    }
    this.result.push(`${this.name}(${location}, ${f1(length)})`);
  }
}

describe("TestTextStrokeRendering", () => {
  const renderText = (stroke: number, result: string[]): void => {
    const text = new tl.Text(3, 1, undefined, stroke, new StrokeRender("STROKE", result));
    text.place(0, 0);
    tl.renderTextStrokes([text]);
  };

  it.each([
    [tl.Stroke.UNDERLINE, "STROKE(UNDERLINE, 3.0)"],
    [tl.Stroke.OVERLINE, "STROKE(OVERLINE, 3.0)"],
    [tl.Stroke.STRIKE_THROUGH, "STROKE(STRIKE_THROUGH, 3.0)"],
  ])("test_simple_stroke %s", (stroke, expected) => {
    const result: string[] = [];
    renderText(stroke, result);
    expect(result[0]).toBe(expected);
  });
});

describe("TestTextContinueStroke", () => {
  const makeText = (stroke: number, result: string[]): tl.Text => {
    const text = new tl.Text(3, 1, undefined, stroke, new StrokeRender("STROKE", result));
    text.place(0, 0);
    return text;
  };

  it("test_continue_stroke_across_one_space", () => {
    const result: string[] = [];
    const word = makeText(tl.Stroke.UNDERLINE + tl.Stroke.CONTINUE, result);
    const space = new tl.Space(0.5);
    tl.renderTextStrokes([word, space, word]);
    expect(result.length).toBe(2);
    expect(result[0]).toBe("STROKE(UNDERLINE, 3.5)"); // space should be included
    expect(result[1]).toBe("STROKE(UNDERLINE, 3.0)"); // no following space
  });

  it("test_continue_stroke_across_multiple_spaces", () => {
    const result: string[] = [];
    const word = makeText(tl.Stroke.UNDERLINE + tl.Stroke.CONTINUE, result);
    const space = new tl.Space(0.5);
    const nbsp = new tl.NonBreakingSpace(0.5);
    tl.renderTextStrokes([word, space, nbsp, space, word]);
    expect(result.length).toBe(2);
    expect(result[0]).toBe("STROKE(UNDERLINE, 4.5)"); // 3 spaces should be included
    expect(result[1]).toBe("STROKE(UNDERLINE, 3.0)"); // no following spaces
  });

  it("test_do_not_continue_stroke_automatically", () => {
    const result: string[] = [];
    const word = makeText(tl.Stroke.UNDERLINE, result);
    const space = new tl.Space(0.5);
    tl.renderTextStrokes([word, space, word]);
    expect(result.length).toBe(2);
    expect(result[0]).toBe("STROKE(UNDERLINE, 3.0)"); // do not continue stroke
  });
});

describe("TestFractionCell", () => {
  const fraction = (stacking: tl.Stacking, x: number, y: number): string[] => {
    const result: string[] = [];
    const a = new tl.Text(1, 1, undefined, undefined, new Rect("A", result));
    const b = new tl.Text(1, 1, undefined, undefined, new Rect("B", result));
    const fr = new tl.Fraction(a, b, stacking, undefined, new Rect("Fraction", result));
    fr.place(x, y);
    fr.render();
    return result;
  };

  it("test_a_over_b", () => {
    const result = fraction(tl.Stacking.OVER, 0, 2 * tl.Fraction.HEIGHT_SCALE);
    expect(result.length).toBe(2);
    expect(result[0]).toBe("A(0.0, 1.4, 1.0, 2.4)");
    expect(result[1]).toBe("B(0.0, 0.0, 1.0, 1.0)");
  });

  it("test_a_over_line_b", () => {
    const result = fraction(tl.Stacking.LINE, 0, 2 * tl.Fraction.HEIGHT_SCALE);
    expect(result.length).toBe(3);
    expect(result[0]).toBe("A(0.0, 1.4, 1.0, 2.4)");
    expect(result[1]).toBe("B(0.0, 0.0, 1.0, 1.0)");
    expect(result[2]).toBe("LINE(0.0, 1.2)TO(1.0, 1.2)");
  });

  it("test_a_slanted_b", () => {
    const result = fraction(tl.Stacking.SLANTED, 0, 2);
    expect(result.length).toBe(3);
    expect(result[0]).toBe("A(0.0, 1.0, 1.0, 2.0)");
    expect(result[1]).toBe("B(1.0, 0.0, 2.0, 1.0)");
    expect(result[2]).toBe("LINE(0.0, 0.0)TO(2.0, 2.0)");
  });
});

it("test_cell_converter", () => {
  expect(cells2str(str2cells("tf ~#"))).toBe("tf ~#");
  expect(() => str2cells("x")).toThrow();
  expect(() => cells2str([0])).toThrow();
});

describe("TestNormalizeCells", () => {
  it.each(["tt", "tf", "ft", "ff"])(
    "test_no_glue_between_content_raises_value_error %s",
    (content) => {
      const cells = str2cells(content);
      expect(() => tl.normalizeCells(cells)).toThrow(tl.LayoutError);
    },
  );

  it.each(["t~f", "f~f", "f~t"])(
    "test_ignore_non_breaking_space_between_text_and_fraction %s",
    (content) => {
      const cells = str2cells(content);
      const result = tl.normalizeCells(cells);
      expect(result.length).toBe(3);
    },
  );

  it("test_ignore_pending_non_breaking_space", () => {
    const cells = str2cells("t~t~");
    const result = tl.normalizeCells(cells);
    expect(result.length).toBe(3);
  });

  it.each(["t~t", "t~~t", "t~~~t"])("test_preserve_multiple_nbsp %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    expect(cells2str(cells)).toBe(content);
  });

  it.each([
    "t~ t",
    "t ~t",
    "t~~ t",
    "t ~~t",
    "~t",
    "~~t",
    "t#~t",
    "t~#t",
    "t~#~t",
  ])("test_replace_useless_nbsp_by_spaces %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    expect(cells2str(cells)).toBe(content.replace(/~/g, " "));
  });

  it.each(["t t", "t  t", "t   t"])("test_preserve_multiple_spaces %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    expect(cells2str(cells)).toBe(content);
  });

  it("test_remove_pending_glue", () => {
    const permutations = <T>(arr: T[]): T[][] => {
      if (arr.length <= 1) return [arr];
      const out: T[][] = [];
      for (let i = 0; i < arr.length; i++) {
        const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
        for (const p of permutations(rest)) out.push([arr[i]!, ...p]);
      }
      return out;
    };
    for (const glue of permutations([" ", "~", " ", "#"])) {
      const content = "t" + glue.join("");
      const cells = tl.normalizeCells(str2cells(content));
      expect(cells2str(cells)).toBe("t");
    }
  });

  it.each([" t", "  t", "   t"])("test_preserve_prepending_space %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    expect(cells2str(cells)).toBe(content);
  });
});

describe("TestSpace", () => {
  it("test_shrink_space", () => {
    const space = new tl.Space(1, 0.1);
    space.resize(0.5);
    expect(space.totalWidth).toBe(0.5);
    space.resize(0);
    expect(space.totalWidth).toBe(0.1);
  });

  it("test_default_min_width", () => {
    const space = new tl.Space(1);
    space.resize(0.5);
    expect(space.totalWidth).toBe(1.0);
  });

  it("test_expand_restricted_space", () => {
    const space = new tl.Space(1, undefined, 2);
    space.resize(1.5);
    expect(space.totalWidth).toBe(1.5);
    space.resize(3);
    expect(space.totalWidth).toBe(2);
  });

  it("test_expand_unrestricted_space", () => {
    const space = new tl.Space(1);
    space.resize(1.5);
    expect(space.totalWidth).toBe(1.5);
    space.resize(30);
    expect(space.totalWidth).toBe(30);
  });

  it("test_total_height_is_zero", () => {
    expect(new tl.Space(1).totalHeight).toBe(0);
  });

  it("test_non_breaking_space_to_space", () => {
    const space = new tl.NonBreakingSpace(1).toSpace();
    expect(space.constructor).toBe(tl.Space);
  });

  it("test_can_shrink", () => {
    expect(new tl.Space(1).canShrink).toBe(false);
    expect(new tl.Space(1, 0.5).canShrink).toBe(true);
  });

  it("test_can_grow", () => {
    expect(new tl.Space(1).canGrow).toBe(true);
    expect(new tl.Space(1, undefined, 1.0).canGrow).toBe(false);
  });
});

describe("TestRigidConnection", () => {
  it("test_rigid_connection", () => {
    const cells = tl.normalizeCells(str2cells("t~t t t"));
    const result = tl.groupNonBreakableCells(cells);
    expect(result[0]).toBeInstanceOf(tl.RigidConnection);
    expect(result[1]).toBeInstanceOf(tl.Space);
    expect(result[2]).toBeInstanceOf(tl.Text);
    expect(result[3]).toBeInstanceOf(tl.Space);
    expect(result[4]).toBeInstanceOf(tl.Text);
  });

  it.each(["t~t", "t~t~t"])("test_create_one_connection %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    const result = tl.groupNonBreakableCells(cells);
    expect(result.length).toBe(1);
  });

  it.each(["t~t t~t", "t~t~t t~t~t"])("test_create_two_connections %s", (content) => {
    const cells = tl.normalizeCells(str2cells(content));
    const result = tl.groupNonBreakableCells(cells);
    expect(result.length).toBe(3);
    expect(result[1]).toBeInstanceOf(tl.Space);
  });

  it("test_ignore_pending_non_breaking_space", () => {
    const cells = tl.normalizeCells(str2cells("t~t~"));
    const result = tl.groupNonBreakableCells(cells);
    expect(result.length).toBe(1);
  });
});

function renderLineWithTabs(line: tl.AbstractLine, cells: tl.Cell[]): string[] {
  const result: string[] = [];
  let tab: tl.Tabulator | null = null;
  const tabRenderer = new Rect("TAB-TEXT", result);
  const textRenderer = new Rect("TEXT", result);
  for (const cell of cells) {
    (cell as tl.ContentCell).renderer = textRenderer;
    if (tab !== null) {
      (cell as tl.ContentCell).renderer = tabRenderer;
      line.appendWithTab(cell, tab);
      tab = null;
      continue;
    }
    if (cell instanceof tl.Tabulator) {
      tab = cell;
    } else {
      tab = null;
      line.append(cell);
    }
  }
  line.place(0, 0);
  line.render();
  return result;
}

describe("TestLeftLine", () => {
  it("test_setup", () => {
    const line = new tl.LeftLine(10);
    expect(line.lineWidth).toBe(10);
    expect(line.totalWidth).toBe(0);
  });

  it("test_line_height_is_defined_by_max_content_height", () => {
    const line = new tl.LeftLine(10);
    line.append(new tl.Text(1, 1));
    expect(line.totalHeight).toBe(1);
    line.append(new tl.Text(1, 2));
    expect(line.totalHeight).toBe(2);
    line.append(new tl.Text(1, 3));
    expect(line.totalHeight).toBe(3);
  });

  it("test_line_total_width_is_defined_by_content", () => {
    const line = new tl.LeftLine(10);
    line.append(new tl.Text(1, 1));
    expect(line.totalWidth).toBe(1);
    line.append(new tl.Text(1, 1));
    expect(line.totalWidth).toBe(2);
    line.append(new tl.Text(1, 1));
    expect(line.totalWidth).toBe(3);
  });

  it("test_fill_until_line_is_full", () => {
    const line = new tl.LeftLine(10);
    expect(line.append(new tl.Text(5, 1))).toBe(tl.AppendType.SUCCESS);
    expect(line.append(new tl.Text(5, 1))).toBe(tl.AppendType.SUCCESS);
    expect(line.append(new tl.Text(5, 1))).toBe(tl.AppendType.FAIL);
    expect(line.totalWidth).toBeLessThanOrEqual(line.lineWidth);
  });

  it("test_left_tab", () => {
    const line = new tl.LeftLine(20, [
      new tl.TabStop(6, tl.TabStopType.LEFT),
      new tl.TabStop(12, tl.TabStopType.LEFT),
    ]);
    const cells = str2cells("t#t#t t", 2, 0.5);
    const result = renderLineWithTabs(line, cells);
    expect(result[0]).toBe("TEXT(0.0, -1.0, 2.0, 0.0)");
    expect(result[1]).toBe("TAB-TEXT(6.0, -1.0, 8.0, 0.0)");
    expect(result[2]).toBe("TAB-TEXT(12.0, -1.0, 14.0, 0.0)");
    expect(result[3]).toBe("TEXT(14.5, -1.0, 16.5, 0.0)");
  });

  it("test_left_tab_without_tab_stops", () => {
    const line = new tl.LeftLine(20);
    const cells = str2cells("t#t", 2, 0.5, 0.5);
    const result = renderLineWithTabs(line, cells);
    expect(result[0]).toBe("TEXT(0.0, -1.0, 2.0, 0.0)");
    expect(result[1]).toBe("TAB-TEXT(2.5, -1.0, 4.5, 0.0)");
  });

  it("test_center_tab", () => {
    const line = new tl.LeftLine(20, [
      new tl.TabStop(6, tl.TabStopType.CENTER),
      new tl.TabStop(12, tl.TabStopType.CENTER),
    ]);
    const cells = str2cells("t#t#t t", 2, 0.5);
    const result = renderLineWithTabs(line, cells);
    expect(result[0]).toBe("TEXT(0.0, -1.0, 2.0, 0.0)");
    expect(result[1]).toBe("TAB-TEXT(5.0, -1.0, 7.0, 0.0)");
    expect(result[2]).toBe("TAB-TEXT(11.0, -1.0, 13.0, 0.0)");
    expect(result[3]).toBe("TEXT(13.5, -1.0, 15.5, 0.0)");
  });

  it("test_right_tab", () => {
    const line = new tl.LeftLine(20, [
      new tl.TabStop(6, tl.TabStopType.RIGHT),
      new tl.TabStop(12, tl.TabStopType.RIGHT),
    ]);
    const cells = str2cells("t#t#t t", 2, 0.5);
    const result = renderLineWithTabs(line, cells);
    expect(result[0]).toBe("TEXT(0.0, -1.0, 2.0, 0.0)");
    expect(result[1]).toBe("TAB-TEXT(4.0, -1.0, 6.0, 0.0)");
    expect(result[2]).toBe("TAB-TEXT(10.0, -1.0, 12.0, 0.0)");
    expect(result[3]).toBe("TEXT(12.5, -1.0, 14.5, 0.0)");
  });
});

const tabStops = (...values: number[]): tl.TabStop[] => values.map((v) => new tl.TabStop(v));

it("test_shift_tab_stop_left_in_range", () => {
  const result = tl.shiftTabStops(tabStops(4, 8), -2, 10);
  expect(result[0]!.pos).toBe(2);
  expect(result[1]!.pos).toBe(6);
});

it("test_shift_tab_stops_beyond_left_border", () => {
  const result = tl.shiftTabStops(tabStops(4, 8), -4, 10);
  expect(result.length).toBe(1); // tab stop at pos=0 should be removed
  expect(result[0]!.pos).toBe(4);
});

it("test_shift_tab_stops_beyond_right_border", () => {
  const result = tl.shiftTabStops(tabStops(4, 8), 4, 8);
  expect(result.length).toBe(1);
  expect(result[0]!.pos).toBe(8); // tab stop at the right border should be preserved
});

it("test_empty_paragraph", () => {
  const capHeight = 2;
  const p = new tl.EmptyParagraph(capHeight, 1);
  expect(p.totalWidth).toBe(0);
  expect(p.totalHeight).toBe(capHeight);
  expect(p.distanceToNextParagraph).toBeGreaterThan(capHeight / 2);
});
