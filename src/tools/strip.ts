// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/strip.py — remove tags (by group code, default comments
// 999) and optionally the THUMBNAILIMAGE section from an ASCII DXF stream. See
// CONVENTIONS.md.
//
// PORT: upstream streams bytes through a `BinaryIO` and writes a temp file that
// then replaces the source on disk. The browser has no filesystem, so:
//   * `TagWriter` accumulates the output text in memory (`result` getter)
//     instead of wrapping a file object;
//   * the reader is a text `TextIO` (`readline` returns each line incl. its
//     trailing "\n", "" at EOF) instead of a byte stream;
//   * the disk-only `strip(filename, ...)` and `safe_rename(...)` are replaced
//     by `stripString(text, ...)`, which returns the stripped DXF text.
// The tag-selection and thumbnail-removal logic is ported faithfully.

import { DXFStructureError } from "../lldxf/const.js";
import { isDxfFile } from "../lldxf/validator.js";
import { StringIO } from "../lldxf/tagger.js";
import type { TextIO } from "../lldxf/tagger.js";

// PORT: `int(raw_code_str)` — Python int() strips surrounding whitespace.
function pyInt(s: string): number {
  const t = s.trim();
  if (!/^[+-]?[0-9]+$/.test(t)) {
    throw new RangeError(`invalid literal for int(): '${s}'`);
  }
  return parseInt(t, 10);
}

export class TagWriter {
  protected chunks: string[] = [];

  write(rawCodeStr: string, rawValueStr: string): void {
    this.chunks.push(rawCodeStr);
    this.chunks.push(rawValueStr);
  }

  /** PORT: the accumulated output text (replaces the wrapped file object). */
  get result(): string {
    return this.chunks.join("");
  }
}

export class ThumbnailRemover extends TagWriter {
  private startSection = false;
  private skipTags = false;
  private sectionCode: string | null = null;
  private sectionValue: string | null = null;
  removedThumbnailImage = false;

  override write(rawCodeStr: string, rawValueStr: string): void {
    const code = rawCodeStr.trim();
    const value = rawValueStr.trim();
    if (this.startSection) {
      this.startSection = false;
      if (code === "2" && value === "THUMBNAILIMAGE") {
        this.skipTags = true;
        this.removedThumbnailImage = true;
      } else {
        // write buffered section tag:
        super.write(this.sectionCode!, this.sectionValue!);
      }
    }

    if (code === "0") {
      if (value === "SECTION") {
        this.startSection = true;
        this.skipTags = false;
        // buffer section tag:
        this.sectionCode = rawCodeStr;
        this.sectionValue = rawValueStr;
        return;
      } else if (value === "ENDSEC") {
        const skip = this.skipTags;
        this.skipTags = false;
        if (skip) {
          // don't write ENDSEC
          return;
        }
      }
    }

    if (!this.skipTags) {
      super.write(rawCodeStr, rawValueStr);
    }
  }
}

/**
 * Removes every tag whose group code is in `codes` from the `infile` text
 * stream, writing the survivors to `tagwriter`. Returns the number of removed
 * tags.
 *
 * @throws DXFStructureError on an invalid group code or premature end of file.
 */
export function stripTags(
  infile: TextIO,
  tagwriter: TagWriter,
  codes: readonly number[],
  verbose = false,
  name = "<stream>",
): number {
  const searchCodes = new Set(codes);
  let lineNumber = 1;
  let removedTags = 0;
  for (;;) {
    const rawCodeStr = infile.readline();
    if (rawCodeStr === "") {
      // regular end of file
      return removedTags;
    }
    let code: number;
    try {
      code = pyInt(rawCodeStr);
    } catch {
      const codeStr = rawCodeStr.trim();
      throw new DXFStructureError(
        `CANCELED: "${name}" - found invalid group code "${codeStr}" at line ${lineNumber}`,
      );
    }

    const rawValueStr = infile.readline();
    if (rawValueStr === "") {
      throw new DXFStructureError(`CANCELED: "${name}" - premature end of file`);
    }
    lineNumber += 2;
    if (!searchCodes.has(code)) {
      tagwriter.write(rawCodeStr, rawValueStr);
    } else {
      if (verbose) {
        console.log(`removing tag: (${code}, "${rawValueStr.trim()}")`);
      }
      removedTags += 1;
    }
  }
}

export const DEFAULT_CODES: readonly number[] = [999];

/**
 * PORT: string-based replacement for the disk-based `strip()`. Removes the tags
 * with the given group `codes` (default: comments) and, if `thumbnail` is
 * `true`, the THUMBNAILIMAGE section from the DXF `text`, and returns the
 * resulting DXF text. Binary DXF files are not supported.
 *
 * @throws DXFStructureError on invalid DXF structure.
 */
export function stripString(
  text: string,
  {
    thumbnail = false,
    verbose = false,
    codes = DEFAULT_CODES,
    name = "<stream>",
  }: {
    thumbnail?: boolean;
    verbose?: boolean;
    codes?: readonly number[];
    name?: string;
  } = {},
): string {
  if (!isDxfFile(text)) {
    // PORT: upstream prints a message and returns None; here binary/non-DXF
    // input has no meaningful text result, so this signals an error.
    throw new DXFStructureError(
      `CANCELED: "${name}" is not a DXF file, binary DXF files are not supported`,
    );
  }
  const tagwriter: TagWriter = thumbnail ? new ThumbnailRemover() : new TagWriter();
  const infile = new StringIO(text.replace(/\r\n?/g, "\n"));
  stripTags(infile, tagwriter, codes, verbose, name);
  return tagwriter.result;
}
