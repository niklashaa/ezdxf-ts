// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/pattern.py — the HATCH/MPOLYGON pattern fill
// definition (`Pattern` and `PatternLine`).

import { Tags, groupTags } from "../lldxf/tags.js";
import { Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { scalePattern } from "../tools/pattern.js";
import type { HatchPatternType } from "../tools/pattern.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export class Pattern {
  lines: PatternLine[];

  constructor(lines?: Iterable<PatternLine>) {
    this.lines = lines ? [...lines] : [];
  }

  /** PORT: `copy.deepcopy` — deep-copies each pattern line. */
  clone(): Pattern {
    return new Pattern(this.lines.map((line) => line.clone()));
  }

  static loadTags(tags: Tags): Pattern {
    const groupedLineTags = groupTags(tags, 53);
    const lines: PatternLine[] = [];
    for (const lineTags of groupedLineTags) {
      lines.push(PatternLine.loadTags(lineTags));
    }
    return new Pattern(lines);
  }

  /** Delete all pattern definition lines. */
  clear(): void {
    this.lines = [];
  }

  /**
   * Create a new pattern definition line and add the line to the
   * {@link Pattern.lines} attribute.
   */
  addLine(
    angle = 0,
    basePoint: UVec = [0, 0],
    offset: UVec = [0, 0],
    dashLengthItems?: Iterable<number>,
  ): void {
    if (dashLengthItems === undefined) {
      throw new Error("argument 'dash_length_items' is None");
    }
    this.lines.push(new PatternLine(angle, basePoint, offset, dashLengthItems));
  }

  exportDxf(tagwriter: AbstractTagWriter, force = false): void {
    if (this.lines.length || force) {
      tagwriter.writeTag2(78, this.lines.length);
      for (const line of this.lines) {
        line.exportDxf(tagwriter);
      }
    }
  }

  toString(): string {
    return "[" + this.lines.map((line) => line.toString()).join(",") + "]";
  }

  asList(): Array<[number, Vec2, Vec2, number[]]> {
    return this.lines.map((line) => line.asList());
  }

  /**
   * Scale and rotate pattern.
   *
   * Be careful, this changes the base pattern definition, maybe better use
   * {@link DXFPolygon.setPatternScale} or {@link DXFPolygon.setPatternAngle}.
   *
   * @param factor scaling factor
   * @param angle rotation angle in degrees
   */
  scale(factor = 1, angle = 0): void {
    const scaledPattern = scalePattern(
      this.asList() as unknown as HatchPatternType,
      factor,
      angle,
    );
    this.clear();
    for (const line of scaledPattern) {
      this.addLine(line[0], line[1], line[2], line[3]);
    }
  }
}

export class PatternLine {
  angle: number; // in degrees
  base_point: Vec2;
  offset: Vec2;
  dash_length_items: number[];

  constructor(
    angle = 0,
    basePoint: UVec = [0, 0],
    offset: UVec = [0, 0],
    dashLengthItems?: Iterable<number>,
  ) {
    this.angle = Number(angle);
    this.base_point = new Vec2(basePoint);
    this.offset = new Vec2(offset);
    // dash_length_items = [item0, item1, ...]
    // item > 0 is line, < 0 is gap, 0.0 = dot;
    this.dash_length_items =
      dashLengthItems === undefined ? [] : [...dashLengthItems];
  }

  /** PORT: `copy.deepcopy` — Vec2 is immutable; the dash list is copied. */
  clone(): PatternLine {
    return new PatternLine(this.angle, this.base_point, this.offset, [
      ...this.dash_length_items,
    ]);
  }

  static loadTags(tags: Tags): PatternLine {
    const p: Record<number, number> = { 53: 0, 43: 0, 44: 0, 45: 0, 46: 0 };
    const dashLengthItems: number[] = [];
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 49) {
        dashLengthItems.push(value as number);
      } else {
        p[code] = value as number;
      }
    }
    return new PatternLine(
      p[53]!,
      [p[43]!, p[44]!],
      [p[45]!, p[46]!],
      dashLengthItems,
    );
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag = tagwriter.writeTag2.bind(tagwriter);
    writeTag(53, this.angle);
    writeTag(43, this.base_point.x);
    writeTag(44, this.base_point.y);
    writeTag(45, this.offset.x);
    writeTag(46, this.offset.y);
    writeTag(79, this.dash_length_items.length);
    for (const item of this.dash_length_items) {
      writeTag(49, item);
    }
  }

  toString(): string {
    return `[${this.angle}, ${this.base_point.toString()}, ${this.offset.toString()}, ${JSON.stringify(this.dash_length_items)}]`;
  }

  asList(): [number, Vec2, Vec2, number[]] {
    return [this.angle, this.base_point, this.offset, this.dash_length_items];
  }
}
