// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/mtext_columns.py — the MTEXT column factory helpers
// used by graphicsfactory `add_mtext_*_columns`. See CONVENTIONS.md.

import { MText, MTextColumns } from "./mtext.js";

const COLUMN_BREAK = "\\N";

function* addColumnBreaks(content: Iterable<string>): IterableIterator<string> {
  const list = [...content];
  for (const c of list.slice(0, -1)) {
    if (!c.endsWith(COLUMN_BREAK)) {
      yield c + COLUMN_BREAK;
    } else {
      yield c;
    }
  }
  yield list[list.length - 1]!; // last column without a column break
}

export function makeStaticColumnsR2000(
  content: readonly string[],
  width: number,
  gutterWidth: number,
  height: number,
  dxfattribs?: Record<string, unknown> | null,
): MText {
  if (content.length < 1) {
    throw new Error("no content");
  }
  const columns = MTextColumns.newStaticColumns(
    content.length,
    width,
    gutterWidth,
    height,
  );
  const mtext = MText.new({ dxfattribs }) as MText;
  mtext.setupColumns(columns, true);
  const list = [...addColumnBreaks(content)];
  mtext.text = list[0]!;
  const linked = columns.linked_columns;
  for (let i = 0; i < linked.length && i + 1 < list.length; i++) {
    linked[i]!.text = list[i + 1]!;
  }
  return mtext;
}

export function makeDynamicAutoHeightColumnsR2000(
  content: string,
  width: number,
  gutterWidth: number,
  height: number,
  count = 1,
  dxfattribs?: Record<string, unknown> | null,
): MText {
  if (!content) {
    throw new Error("no content");
  }
  const mtext = MText.new({ dxfattribs }) as MText;
  mtext.dxf.width = width;
  const columns = MTextColumns.newDynamicAutoHeightColumns(
    count,
    width,
    gutterWidth,
    height,
  );
  setDynamicColumnsContent(content, mtext, columns);
  return mtext;
}

export function makeDynamicManualHeightColumnsR2000(
  content: string,
  width: number,
  gutterWidth: number,
  heights: readonly number[],
  dxfattribs?: Record<string, unknown> | null,
): MText {
  if (!content) {
    throw new Error("no content");
  }
  const mtext = MText.new({ dxfattribs }) as MText;
  mtext.dxf.width = width;
  const columns = MTextColumns.newDynamicManualHeightColumns(
    width,
    gutterWidth,
    heights,
  );
  setDynamicColumnsContent(content, mtext, columns);
  return mtext;
}

function setDynamicColumnsContent(
  content: string,
  mtext: MText,
  columns: MTextColumns,
): MText {
  mtext.setupColumns(columns, true);
  // temp. hack: assign whole content to the main column
  mtext.text = content;
  return mtext;
}

// DXF version R2018

export function makeStaticColumnsR2018(
  content: readonly string[],
  width: number,
  gutterWidth: number,
  height: number,
  dxfattribs?: Record<string, unknown> | null,
): MText {
  if (content.length < 1) {
    throw new Error("no content");
  }
  const columns = MTextColumns.newStaticColumns(
    content.length,
    width,
    gutterWidth,
    height,
  );
  const mtext = MText.new({ dxfattribs }) as MText;
  mtext.setupColumns(columns, false);
  mtext.text = [...addColumnBreaks(content)].join("");
  return mtext;
}

export function makeDynamicAutoHeightColumnsR2018(
  content: string,
  width: number,
  gutterWidth: number,
  height: number,
  count: number,
  dxfattribs?: Record<string, unknown> | null,
): MText {
  const columns = MTextColumns.newDynamicAutoHeightColumns(
    count,
    width,
    gutterWidth,
    height,
  );
  return _makeDynamicColumnsR2018(content, columns, dxfattribs ?? {});
}

export function makeDynamicManualHeightColumnsR2018(
  content: string,
  width: number,
  gutterWidth: number,
  heights: readonly number[],
  dxfattribs?: Record<string, unknown> | null,
): MText {
  const columns = MTextColumns.newDynamicManualHeightColumns(
    width,
    gutterWidth,
    heights,
  );
  return _makeDynamicColumnsR2018(content, columns, dxfattribs ?? {});
}

function _makeDynamicColumnsR2018(
  content: string,
  columns: MTextColumns,
  dxfattribs: Record<string, unknown>,
): MText {
  if (!content) {
    // column count is not required for DXF R2018
    throw new Error("no content");
  }
  const mtext = MText.new({ dxfattribs }) as MText;
  mtext.setupColumns(columns, false);
  mtext.text = content;
  return mtext;
}
