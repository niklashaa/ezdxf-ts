// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/_linetypes.py (the pure-Python `_LineTypeRenderer`).
import { Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { isClose } from "../python.js";

export type LineSegment = readonly [Vec3, Vec3];

/**
 * Renders a line segment as multiple short segments according to the given line
 * pattern.
 *
 * In contrast to the DXF line pattern this pattern is simplified and follows the
 * rule line-gap-line-gap-...; a line of length 0 is a point. The pattern should
 * end with a gap (even count) and the dash length is in drawing units.
 */
export class LineTypeRendererImpl {
  protected _dashes: readonly number[];
  protected _dashCount: number;
  isSolid = true;
  protected _currentDash = 0;
  protected _currentDashLength = 0.0;
  protected _isDash = true;

  // Get the simplified line pattern by LineType.simplified_line_pattern()
  constructor(dashes: readonly number[]) {
    this._dashes = dashes;
    this._dashCount = dashes.length;
    if (this._dashCount > 1) {
      this.isSolid = false;
      this._currentDashLength = this._dashes[0]!;
      this._isDash = true;
    }
  }

  /**
   * Yields the line from `start` to `end` according to the stored line pattern
   * as short segments. Yields only the lines and points, not the gaps.
   */
  *lineSegment(start: UVec, end: UVec): IterableIterator<LineSegment> {
    let _start = new Vec3(start);
    let _end = new Vec3(end);
    if (this.isSolid || _start.isclose(_end)) {
      yield [_start, _end];
      return;
    }

    const segmentVec = _end.sub(_start);
    const segmentLength = segmentVec.magnitude;
    const segmentDir = segmentVec.div(segmentLength); // normalize

    for (const [isDash, dashLength] of this._renderDashes(segmentLength)) {
      _end = _start.add(segmentDir.mul(dashLength));
      if (isDash) {
        yield [_start, _end];
      }
      _start = _end;
    }
  }

  protected *_renderDashes(
    length: number,
  ): IterableIterator<readonly [boolean, number]> {
    if (length <= this._currentDashLength) {
      this._currentDashLength -= length;
      yield [this._isDash, length];
      if (isClose(this._currentDashLength, 0.0)) {
        this._cycleDashes();
      }
    } else {
      // Avoid deep recursions!
      while (length > this._currentDashLength) {
        length -= this._currentDashLength;
        yield* this._renderDashes(this._currentDashLength);
      }
      if (length > 0.0) {
        yield* this._renderDashes(length);
      }
    }
  }

  protected _cycleDashes(): void {
    this._currentDash = (this._currentDash + 1) % this._dashCount;
    this._currentDashLength = this._dashes[this._currentDash]!;
    this._isDash = !this._isDash;
  }
}
