// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/fileindex.py — a lightweight DXF file structure index.
// See CONVENTIONS.md.
//
// PORT: upstream `load()` opens a seekable binary file (`open(filename, "rb")`)
// and stores byte file offsets in `IndexEntry.location`. This port accepts the
// whole file content as a string instead; `location` is the character offset of
// the tag's group-code line within that string. The FileStructure / IndexEntry
// model is otherwise preserved.

import { DXFStructureError } from "./const.js";
import { toencoding } from "../tools/codepage.js";

export class IndexEntry {
  constructor(
    readonly code: number,
    readonly value: string,
    readonly location: number,
    readonly line: number,
  ) {}
}

/**
 * DXF file structure representation stored as file locations.
 *
 * Store all DXF structure tags and some other tags as {@link IndexEntry}:
 *
 *   - code: group code
 *   - value: tag value as string
 *   - location: file location (character offset — see module PORT note)
 *   - line: line number as int
 *
 * Indexed tags:
 *
 *   - structure tags, every tag with group code 0
 *   - section names, (2, name) tag following a (0, SECTION) tag
 *   - entity handle tags with group code 5, the DIMSTYLE handle group code 105
 *     is also stored as group code 5
 */
export class FileStructure {
  // stores the file system name of the DXF document.
  filename: string;
  // DXF version if header variable $ACADVER is present, default is DXFR12
  version = "AC1009";
  // Encoding required to read the DXF document as text.
  encoding = "cp1252";
  index: IndexEntry[] = [];

  constructor(filename: string) {
    this.filename = filename;
  }

  print(): void {
    console.log(`Filename: ${this.filename}`);
    console.log(`DXF Version: ${this.version}`);
    console.log(`encoding: ${this.encoding}`);
    for (const entry of this.index) {
      console.log(`Line: ${entry.line} - (${entry.code}, ${entry.value})`);
    }
  }

  /** Returns index of first entry matching `code` and `value`. */
  get(code: number, value: string, start = 0): number {
    const selfIndex = this.index;
    let index = start;
    const count = selfIndex.length;
    while (index < count) {
      const entry = selfIndex[index]!;
      if (entry.code === code && entry.value === value) {
        return index;
      }
      index += 1;
    }
    // PORT: Python ValueError raised outside DXF context → native Error.
    throw new Error(`No entry for tag (${code}, ${value}) found.`);
  }

  /**
   * Iterate over all specified entities, e.g. `fetchall(0, "LINE")` yields all
   * LINE entities.
   */
  *fetchall(code: number, value: string, start = 0): IterableIterator<IndexEntry> {
    for (const entry of this.index.slice(start)) {
      if (entry.code === code && entry.value === value) {
        yield entry;
      }
    }
  }
}

/** PORT: Python `int(line)` on a group-code line; raises on non-integer input. */
function parseGroupCode(s: string): number {
  const t = s.trim();
  if (!/^[+-]?[0-9]+$/.test(t)) {
    throw new Error("invalid group code");
  }
  return parseInt(t, 10);
}

/**
 * Load DXF file structure from the whole-file `content` string.
 *
 * @param content full DXF document text
 * @param filename optional file system name stored on the result
 * @throws DXFStructureError invalid or incomplete DXF file.
 */
export function load(content: string, filename = ""): FileStructure {
  const fileStructure = new FileStructure(filename);
  const lines = content.split("\n");
  // character offset at the start of each physical line
  const offsets: number[] = [];
  let acc = 0;
  for (const l of lines) {
    offsets.push(acc);
    acc += l.length + 1; // + 1 for the removed "\n"
  }

  let idx = 0; // index of the next physical line to read
  let line = 1;
  let eof = false;
  let header = false;
  const index: IndexEntry[] = [];
  let prevCode = -1;
  let prevValue = "";
  let structure: string | null = null; // the current structure tag

  function readLine(): string | null {
    if (idx >= lines.length) return null;
    return lines[idx++]!;
  }

  function loadTag(): [number, string] {
    const codeLine = readLine();
    let code: number;
    try {
      // PORT: at EOF readline() returns "" and int("") raises → DXFStructureError.
      code = parseGroupCode(codeLine ?? "");
    } catch {
      throw new DXFStructureError(`Invalid group code in line ${line}`);
    }
    if (code < 0 || code > 1071) {
      throw new DXFStructureError(`Invalid group code ${code} in line ${line}`);
    }
    const valueLine = readLine() ?? "";
    const value = valueLine.replace(/[\r\n]+$/, "");
    line += 2;
    return [code, value];
  }

  function loadHeaderVar(): string {
    const [, value] = loadTag();
    return value;
  }

  while (!eof) {
    const location = idx < offsets.length ? offsets[idx]! : content.length;
    const tagLine = line;
    let code: number;
    let value: string;
    [code, value] = loadTag();
    if (header && code === 9) {
      if (value === "$ACADVER") {
        fileStructure.version = loadHeaderVar();
      } else if (value === "$DWGCODEPAGE") {
        fileStructure.encoding = toencoding(loadHeaderVar());
      }
      continue;
    }

    if (code === 0) {
      // All structure tags have group code == 0, store file location
      structure = value;
      index.push(new IndexEntry(0, value, location, tagLine));
      eof = value === "EOF";
    } else if (code === 2 && prevCode === 0 && prevValue === "SECTION") {
      // Section name is the tag (2, name) following the (0, SECTION) tag.
      header = value === "HEADER";
      index.push(new IndexEntry(2, value, location, tagLine));
    } else if (code === 5 && structure !== "DIMSTYLE") {
      // Entity handles have always group code 5.
      index.push(new IndexEntry(5, value, location, tagLine));
    } else if (code === 105 && structure === "DIMSTYLE") {
      // Except the DIMSTYLE table entry has group code 105.
      index.push(new IndexEntry(5, value, location, tagLine));
    }

    prevCode = code;
    prevValue = value;
  }

  if (!eof) {
    throw new DXFStructureError("Unexpected end of file.");
  }

  if (fileStructure.version >= "AC1021") {
    // R2007 and later
    fileStructure.encoding = "utf-8";
  }
  fileStructure.index = index;
  return fileStructure;
}
