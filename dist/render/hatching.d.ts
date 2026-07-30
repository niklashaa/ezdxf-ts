import { Vec2, Vec3, Bezier4P } from "../math/index.js";
import { Path } from "../path/path.js";
import type { DXFPolygon } from "../entities/polygon.js";
export declare const MIN_HATCH_LINE_DISTANCE = 0.0001;
export declare const NONE_VEC2: Vec2;
export declare enum IntersectionType {
    NONE = 0,
    REGULAR = 1,
    START = 2,
    END = 3,
    COLLINEAR = 4
}
/** Base exception class of the `hatching` module. */
export declare class HatchingError extends Error {
}
/** Hatching direction is undefined or a (0, 0) vector. */
export declare class HatchLineDirectionError extends HatchingError {
}
/** Very small hatching distance which creates too many hatching lines. */
export declare class DenseHatchingLinesError extends HatchingError {
}
export declare class Line {
    readonly start: Vec2;
    readonly end: Vec2;
    readonly distance: number;
    constructor(start: Vec2, end: Vec2, distance: number);
}
/** Represents an intersection. */
export declare class Intersection {
    readonly type: IntersectionType;
    readonly p0: Vec2;
    readonly p1: Vec2;
    constructor(type?: IntersectionType, p0?: Vec2, p1?: Vec2);
}
export declare function sideOfLine(distance: number, absTol?: number): number;
/**
 * Represents a single hatch line.
 *
 * Args:
 *   origin: the origin of the hatch line as `Vec2` instance
 *   direction: the hatch line direction as `Vec2` instance, must not (0, 0)
 *   distance: the normal distance to the base hatch line as float
 */
export declare class HatchLine {
    readonly origin: Vec2;
    readonly direction: Vec2;
    readonly distance: number;
    constructor(origin: Vec2, direction: Vec2, distance: number);
    /**
     * Returns the `Intersection` of this hatch line and the line defined by the
     * points `a` and `b`. The arguments `distA` and `distB` are the signed
     * normal distances of the points `a` and `b` from the hatch baseline.
     */
    intersectLine(a: Vec2, b: Vec2, distA: number, distB: number): Intersection;
    /**
     * Returns 0 to 3 `Intersection` points of this hatch line with a cubic
     * Bézier curve.
     */
    intersectCubicBezierCurve(curve: Bezier4P): Intersection[];
}
/**
 * The hatch pattern of a DXF entity has one or more `HatchBaseLine` instances
 * with an origin, direction, offset and line pattern. The `PatternRenderer`
 * for a certain distance from the baseline has to be acquired from the
 * `HatchBaseLine` by the `patternRenderer()` method.
 *
 * **Line Pattern**
 *
 * The line pattern is a sequence of floats, where a value > 0.0 is a dash, a
 * value < 0.0 is a gap and value of 0.0 is a point.
 */
export declare class PatternRenderer {
    readonly origin: Vec2;
    readonly direction: Vec2;
    readonly pattern: readonly number[];
    readonly patternLength: number;
    constructor(hatchLine: HatchLine, pattern: readonly number[]);
    sequenceOrigin(index: number): Vec2;
    /**
     * Yields the pattern lines as pairs of `Vec2` instances from the start- to
     * the end point on the hatch line. For points the start- and end point are
     * the same `Vec2` instance and can be tested by reference equality.
     */
    render(start: Vec2, end: Vec2): IterableIterator<[Vec2, Vec2]>;
    renderFullPattern(index: number): IterableIterator<[Vec2, Vec2]>;
    renderOffsetToOffset(index: number, sOffset: number, eOffset: number): IterableIterator<[Vec2, Vec2]>;
}
/**
 * A hatch baseline defines the source line for hatching a geometry. A complete
 * hatch pattern of a DXF entity can consist of one or more hatch baselines.
 *
 * Raises:
 *   HatchLineDirectionError: hatch baseline has no direction, (0, 0) vector
 *   DenseHatchingLinesError: hatching lines are too narrow
 */
export declare class HatchBaseLine {
    readonly origin: Vec2;
    readonly direction: Vec2;
    readonly offset: Vec2;
    readonly normalDistance: number;
    readonly linePattern: number[];
    private readonly _end;
    constructor(origin: Vec2, direction: Vec2, offset: Vec2, linePattern?: number[] | null, minHatchLineDistance?: number);
    toString(): string;
    /** Returns the `HatchLine` at the given signed `distance`. */
    hatchLine(distance: number): HatchLine;
    /**
     * Returns the signed normal distance of the given `point` from this hatch
     * baseline.
     */
    signedDistance(point: Vec2 | Vec3): number;
    /** Returns the `PatternRenderer` for the given signed `distance`. */
    patternRenderer(distance: number): PatternRenderer;
}
/**
 * Returns all hatch line distances in the range of the given point distances.
 */
export declare function hatchLineDistances(pointDistances: readonly number[], normalDistance: number): number[];
/**
 * Yields all intersection points of the hatch defined by the `baseline` and
 * the given `polygon`, together with the normal-distance from the baseline.
 */
export declare function intersectPolygon(baseline: HatchBaseLine, polygon: readonly Vec2[]): IterableIterator<[Intersection, number]>;
/**
 * Yields all pattern lines for all hatch lines generated by the given
 * `HatchBaseLine`, intersecting the given 2D polygons as `Line` instances.
 */
export declare function hatchPolygons(baseline: HatchBaseLine, polygons: readonly (readonly Vec2[])[], terminate?: (() => boolean) | null): IterableIterator<Line>;
/**
 * Yields all intersection points of the hatch defined by the `baseline` and
 * the given single `path`, together with the normal-distance from the baseline.
 */
export declare function intersectPath(baseline: HatchBaseLine, path: Path): IterableIterator<[Intersection, number]>;
/**
 * Yields all pattern lines for all hatch lines generated by the given
 * `HatchBaseLine`, intersecting the given 2D `Path` instances as `Line`
 * instances. The paths are handled as projected into the xy-plane, the z-axis
 * of path vertices is ignored if present.
 */
export declare function hatchPaths(baseline: HatchBaseLine, paths: readonly Path[], terminate?: (() => boolean) | null): IterableIterator<Line>;
/**
 * Yields the hatch pattern of the given HATCH or MPOLYGON entity as 3D lines.
 * Each line is a pair of `Vec3` instances as start- and end vertex, points are
 * represented as lines of zero length.
 *
 * The function yields nothing if `polygon` has a solid- or gradient filling or
 * does not have a usable pattern assigned.
 */
export declare function hatchEntity(polygon: DXFPolygon, filterTextBoxes?: boolean, jiggleOrigin?: boolean): IterableIterator<[Vec3, Vec3]>;
/**
 * Returns the hatch boundary paths as `Path` instances of HATCH and MPOLYGON
 * entities. Ignores text boxes if argument `filterTextBoxes` is `true`.
 */
export declare function hatchBoundaryPaths(polygon: DXFPolygon, filterTextBoxes?: boolean): Path[];
/**
 * Yields the hatch pattern baselines of HATCH and MPOLYGON entities as
 * `HatchBaseLine` instances. Set `jiggleOrigin` to `true` to move pattern line
 * origins a small amount to avoid intersections in corner points which causes
 * errors in patterns.
 */
export declare function patternBaselines(polygon: DXFPolygon, minHatchLineDistance?: number, { jiggleOrigin }?: {
    jiggleOrigin?: boolean;
}): IterableIterator<HatchBaseLine>;
