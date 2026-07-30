import { Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
export type LineSegment = readonly [Vec3, Vec3];
/**
 * Renders a line segment as multiple short segments according to the given line
 * pattern.
 *
 * In contrast to the DXF line pattern this pattern is simplified and follows the
 * rule line-gap-line-gap-...; a line of length 0 is a point. The pattern should
 * end with a gap (even count) and the dash length is in drawing units.
 */
export declare class LineTypeRendererImpl {
    protected _dashes: readonly number[];
    protected _dashCount: number;
    isSolid: boolean;
    protected _currentDash: number;
    protected _currentDashLength: number;
    protected _isDash: boolean;
    constructor(dashes: readonly number[]);
    /**
     * Yields the line from `start` to `end` according to the stored line pattern
     * as short segments. Yields only the lines and points, not the gaps.
     */
    lineSegment(start: UVec, end: UVec): IterableIterator<LineSegment>;
    protected _renderDashes(length: number): IterableIterator<readonly [boolean, number]>;
    protected _cycleDashes(): void;
}
