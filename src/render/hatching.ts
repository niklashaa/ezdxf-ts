// Copyright (c) 2022-2023, Manfred Moitzi
// License: MIT License
// TypeScript port of ezdxf/render/hatching.py — hatch pattern rendering.
import {
  Vec2,
  Vec3,
  Bezier3P,
  Bezier4P,
  intersectionRayCubicBezier2d,
  quadraticToCubicBezier,
  ZeroDivisionError,
} from "../math/index.js";
import { fsum, divmod, pyRound } from "../python.js";
import * as const_ from "../lldxf/const.js";
// Import path submodules directly (not the ../path/index.js barrel) to keep the
// hatching↔path↔entities init cycle from re-entering the path barrel.
import { Path } from "../path/path.js";
import { LineTo, MoveTo, Curve3To, Curve4To } from "../path/commands.js";
import { fromHatchBoundaryPath } from "../path/converter.js";
import type { DXFPolygon } from "../entities/polygon.js";

export const MIN_HATCH_LINE_DISTANCE = 1e-4; // ??? what's a good choice
export const NONE_VEC2 = new Vec2(NaN, NaN);
const KEY_NDIGITS = 4;
const SORT_NDIGITS = 10;

export enum IntersectionType {
  NONE = 0,
  REGULAR = 1,
  START = 2,
  END = 3,
  COLLINEAR = 4,
}

/** Base exception class of the `hatching` module. */
export class HatchingError extends Error {}

/** Hatching direction is undefined or a (0, 0) vector. */
export class HatchLineDirectionError extends HatchingError {}

/** Very small hatching distance which creates too many hatching lines. */
export class DenseHatchingLinesError extends HatchingError {}

export class Line {
  constructor(
    readonly start: Vec2,
    readonly end: Vec2,
    readonly distance: number, // normal distance to the hatch baseline
  ) {}
}

/** Represents an intersection. */
export class Intersection {
  constructor(
    readonly type: IntersectionType = IntersectionType.NONE,
    readonly p0: Vec2 = NONE_VEC2,
    readonly p1: Vec2 = NONE_VEC2,
  ) {}
}

export function sideOfLine(distance: number, absTol = 1e-12): number {
  if (Math.abs(distance) < absTol) {
    return 0;
  }
  if (distance > 0.0) {
    return +1;
  }
  return -1;
}

/**
 * Represents a single hatch line.
 *
 * Args:
 *   origin: the origin of the hatch line as `Vec2` instance
 *   direction: the hatch line direction as `Vec2` instance, must not (0, 0)
 *   distance: the normal distance to the base hatch line as float
 */
export class HatchLine {
  constructor(
    readonly origin: Vec2,
    readonly direction: Vec2,
    readonly distance: number,
  ) {}

  /**
   * Returns the `Intersection` of this hatch line and the line defined by the
   * points `a` and `b`. The arguments `distA` and `distB` are the signed
   * normal distances of the points `a` and `b` from the hatch baseline.
   */
  intersectLine(a: Vec2, b: Vec2, distA: number, distB: number): Intersection {
    // all distances are normal distances to the hatch baseline
    const lineDistance = this.distance;
    const sideA = sideOfLine(distA - lineDistance);
    const sideB = sideOfLine(distB - lineDistance);
    if (sideA === 0) {
      if (sideB === 0) {
        return new Intersection(IntersectionType.COLLINEAR, a, b);
      } else {
        return new Intersection(IntersectionType.START, a);
      }
    } else if (sideB === 0) {
      return new Intersection(IntersectionType.END, b);
    } else if (sideA !== sideB) {
      const factor = Math.abs((distA - lineDistance) / (distA - distB));
      return new Intersection(IntersectionType.REGULAR, a.lerp(b, factor));
    }
    return new Intersection(); // no intersection
  }

  /**
   * Returns 0 to 3 `Intersection` points of this hatch line with a cubic
   * Bézier curve.
   */
  intersectCubicBezierCurve(curve: Bezier4P): Intersection[] {
    return intersectionRayCubicBezier2d(
      this.origin,
      this.origin.add(this.direction),
      curve,
    ).map((p) => new Intersection(IntersectionType.REGULAR, p, NONE_VEC2));
  }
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
export class PatternRenderer {
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly pattern: readonly number[];
  readonly patternLength: number;

  constructor(hatchLine: HatchLine, pattern: readonly number[]) {
    this.origin = hatchLine.origin;
    this.direction = hatchLine.direction;
    this.pattern = pattern;
    this.patternLength = fsum(pattern.map((e) => Math.abs(e)));
  }

  sequenceOrigin(index: number): Vec2 {
    return this.origin.add(this.direction.mul(this.patternLength * index));
  }

  /**
   * Yields the pattern lines as pairs of `Vec2` instances from the start- to
   * the end point on the hatch line. For points the start- and end point are
   * the same `Vec2` instance and can be tested by reference equality.
   */
  *render(start: Vec2, end: Vec2): IterableIterator<[Vec2, Vec2]> {
    if (start.isclose(end)) {
      return;
    }
    const length = this.patternLength;
    if (length < 1e-9) {
      yield [start, end];
      return;
    }

    const direction = this.direction;
    if (direction.dot(end.sub(start)) < 0.0) {
      // Line direction is reversed to the pattern line direction!
      [start, end] = [end, start];
    }
    const origin = this.origin;
    const sDist = direction.dot(start.sub(origin));
    const eDist = direction.dot(end.sub(origin));
    let [sIndex, sOffset] = divmod(sDist, length);
    const [eIndex, eOffset] = divmod(eDist, length);

    if (sIndex === eIndex) {
      yield* this.renderOffsetToOffset(sIndex, sOffset, eOffset);
      return;
    }
    // line crosses pattern border
    if (sOffset > 0.0) {
      yield* this.renderOffsetToOffset(sIndex, sOffset, length);
      sIndex += 1;
    }

    while (sIndex < eIndex) {
      yield* this.renderFullPattern(sIndex);
      sIndex += 1;
    }

    if (eOffset > 0.0) {
      yield* this.renderOffsetToOffset(sIndex, 0.0, eOffset);
    }
  }

  *renderFullPattern(index: number): IterableIterator<[Vec2, Vec2]> {
    // fast pattern rendering
    const direction = this.direction;
    let startPoint = this.sequenceOrigin(index);
    for (const dash of this.pattern) {
      if (dash === 0.0) {
        yield [startPoint, startPoint];
      } else {
        const endPoint = startPoint.add(direction.mul(Math.abs(dash)));
        if (dash > 0.0) {
          yield [startPoint, endPoint];
        }
        startPoint = endPoint;
      }
    }
  }

  *renderOffsetToOffset(
    index: number,
    sOffset: number,
    eOffset: number,
  ): IterableIterator<[Vec2, Vec2]> {
    const direction = this.direction;
    const origin = this.sequenceOrigin(index);
    let startPoint = origin.add(direction.mul(sOffset));
    let distance = 0.0;
    for (const dash of this.pattern) {
      distance += Math.abs(dash);
      if (distance < sOffset) {
        continue;
      }
      if (dash === 0.0) {
        yield [startPoint, startPoint];
      } else {
        const endPoint = origin.add(direction.mul(Math.min(distance, eOffset)));
        if (dash > 0.0) {
          yield [startPoint, endPoint];
        }
        if (distance >= eOffset) {
          return;
        }
        startPoint = endPoint;
      }
    }
  }
}

/**
 * A hatch baseline defines the source line for hatching a geometry. A complete
 * hatch pattern of a DXF entity can consist of one or more hatch baselines.
 *
 * Raises:
 *   HatchLineDirectionError: hatch baseline has no direction, (0, 0) vector
 *   DenseHatchingLinesError: hatching lines are too narrow
 */
export class HatchBaseLine {
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly offset: Vec2;
  readonly normalDistance: number;
  readonly linePattern: number[];
  private readonly _end: Vec2;

  constructor(
    origin: Vec2,
    direction: Vec2,
    offset: Vec2,
    linePattern: number[] | null = null,
    minHatchLineDistance = MIN_HATCH_LINE_DISTANCE,
  ) {
    this.origin = origin;
    try {
      this.direction = direction.normalize();
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        throw new HatchLineDirectionError("hatch baseline has no direction");
      }
      throw e;
    }
    this.offset = offset;
    this.normalDistance = offset.negate().det(this.direction.sub(offset));
    if (Math.abs(this.normalDistance) < minHatchLineDistance) {
      throw new DenseHatchingLinesError("hatching lines are too narrow");
    }
    this._end = this.origin.add(this.direction);
    this.linePattern = linePattern ? linePattern : [];
  }

  toString(): string {
    return `HatchBaseLine(origin=${this.origin.toString()}, direction=${this.direction.toString()}, offset=${this.offset.toString()})`;
  }

  /** Returns the `HatchLine` at the given signed `distance`. */
  hatchLine(distance: number): HatchLine {
    const factor = distance / this.normalDistance;
    return new HatchLine(
      this.origin.add(this.offset.mul(factor)),
      this.direction,
      distance,
    );
  }

  /**
   * Returns the signed normal distance of the given `point` from this hatch
   * baseline.
   */
  signedDistance(point: Vec2 | Vec3): number {
    // denominator (_end - origin).magnitude is 1.0 !!!
    return this.origin.sub(point).det(this._end.sub(point));
  }

  /** Returns the `PatternRenderer` for the given signed `distance`. */
  patternRenderer(distance: number): PatternRenderer {
    return new PatternRenderer(this.hatchLine(distance), this.linePattern);
  }
}

/**
 * Returns all hatch line distances in the range of the given point distances.
 */
export function hatchLineDistances(
  pointDistances: readonly number[],
  normalDistance: number,
): number[] {
  if (normalDistance === 0.0) {
    throw new Error("assert normal_distance != 0.0");
  }
  const normalFactors = pointDistances.map((d) => d / normalDistance);
  const maxLineNumber = Math.ceil(Math.max(...normalFactors));
  const minLineNumber = Math.ceil(Math.min(...normalFactors));
  const result: number[] = [];
  for (let num = minLineNumber; num < maxLineNumber; num++) {
    result.push(normalDistance * num);
  }
  return result;
}

/**
 * Yields all intersection points of the hatch defined by the `baseline` and
 * the given `polygon`, together with the normal-distance from the baseline.
 */
export function* intersectPolygon(
  baseline: HatchBaseLine,
  polygon: readonly Vec2[],
): IterableIterator<[Intersection, number]> {
  let count = polygon.length;
  if (count < 3) {
    return;
  }
  if (polygon[0]!.isclose(polygon[polygon.length - 1]!)) {
    count -= 1;
    if (count < 3) {
      return;
    }
  }

  let prevPoint = polygon[count - 1]!; // last point
  let distPrev = baseline.signedDistance(prevPoint);
  for (let index = 0; index < count; index++) {
    const point = polygon[index]!;
    const distPoint = baseline.signedDistance(point);
    for (const hatchLineDistance of hatchLineDistances(
      [distPrev, distPoint],
      baseline.normalDistance,
    )) {
      const hatchLine = baseline.hatchLine(hatchLineDistance);
      const ip = hatchLine.intersectLine(prevPoint, point, distPrev, distPoint);
      if (
        ip.type !== IntersectionType.NONE &&
        ip.type !== IntersectionType.COLLINEAR
      ) {
        yield [ip, hatchLineDistance];
      }
    }

    prevPoint = point;
    distPrev = distPoint;
  }
}

/**
 * Yields all pattern lines for all hatch lines generated by the given
 * `HatchBaseLine`, intersecting the given 2D polygons as `Line` instances.
 */
export function* hatchPolygons(
  baseline: HatchBaseLine,
  polygons: readonly (readonly Vec2[])[],
  terminate?: (() => boolean) | null,
): IterableIterator<Line> {
  yield* hatchGeometry(baseline, polygons, intersectPolygon, terminate);
}

/**
 * Yields all intersection points of the hatch defined by the `baseline` and
 * the given single `path`, together with the normal-distance from the baseline.
 */
export function* intersectPath(
  baseline: HatchBaseLine,
  path: Path,
): IterableIterator<[Intersection, number]> {
  for (const pathElement of pathElements(path)) {
    if (pathElement instanceof Bezier4P) {
      const distances = pathElement.controlPoints.map((p) =>
        baseline.signedDistance(p),
      );
      for (const hatchLineDistance of hatchLineDistances(
        distances,
        baseline.normalDistance,
      )) {
        const hatchLine = baseline.hatchLine(hatchLineDistance);
        for (const ip of hatchLine.intersectCubicBezierCurve(pathElement)) {
          yield [ip, hatchLineDistance];
        }
      }
    } else {
      // line
      const [a, b] = Vec2.list(pathElement);
      const distA = baseline.signedDistance(a!);
      const distB = baseline.signedDistance(b!);
      for (const hatchLineDistance of hatchLineDistances(
        [distA, distB],
        baseline.normalDistance,
      )) {
        const hatchLine = baseline.hatchLine(hatchLineDistance);
        const ip = hatchLine.intersectLine(a!, b!, distA, distB);
        if (
          ip.type !== IntersectionType.NONE &&
          ip.type !== IntersectionType.COLLINEAR
        ) {
          yield [ip, hatchLineDistance];
        }
      }
    }
  }
}

function* pathElements(
  path: Path,
): IterableIterator<Bezier4P | readonly [Vec3, Vec3]> {
  if (path.length === 0) {
    return;
  }
  const startVertex = path.start;
  let pathStart = startVertex;
  let start = startVertex;
  for (const command of path.commands()) {
    const end = command.end;
    if (command instanceof MoveTo) {
      if (!pathStart.isclose(start)) {
        yield [start, pathStart]; // close sub-path
      }
      pathStart = end as Vec3;
    } else if (command instanceof LineTo && !start.isclose(end)) {
      yield [start, end as Vec3];
    } else if (command instanceof Curve4To) {
      yield new Bezier4P<Vec3>([
        start,
        command.ctrl1 as Vec3,
        command.ctrl2 as Vec3,
        end as Vec3,
      ]);
    } else if (command instanceof Curve3To) {
      const curve3 = new Bezier3P<Vec3>([start, command.ctrl as Vec3, end as Vec3]);
      yield quadraticToCubicBezier(curve3);
    }
    start = end as Vec3;
  }

  if (!pathStart.isclose(start)) {
    // close path
    yield [start, pathStart];
  }
}

/**
 * Yields all pattern lines for all hatch lines generated by the given
 * `HatchBaseLine`, intersecting the given 2D `Path` instances as `Line`
 * instances. The paths are handled as projected into the xy-plane, the z-axis
 * of path vertices is ignored if present.
 */
export function* hatchPaths(
  baseline: HatchBaseLine,
  paths: readonly Path[],
  terminate?: (() => boolean) | null,
): IterableIterator<Line> {
  yield* hatchGeometry(baseline, paths, intersectPath, terminate);
}

type IFuncType<T> = (
  baseline: HatchBaseLine,
  geometry: T,
) => IterableIterator<[Intersection, number]>;

/**
 * Returns all pattern lines intersecting the given geometries.
 *
 * The intersectionFunc() should yield all intersection points between a
 * HatchBaseLine() and a given geometry.
 *
 * The terminate function should return `true` to terminate execution.
 */
function* hatchGeometry<T>(
  baseline: HatchBaseLine,
  geometries: readonly T[],
  intersectionFunc: IFuncType<T>,
  terminate?: (() => boolean) | null,
): IterableIterator<Line> {
  const points = new Map<number, Intersection[]>();
  for (const geometry of geometries) {
    if (terminate && terminate()) {
      return;
    }
    for (const [ip, distance] of intersectionFunc(baseline, geometry)) {
      // assert ip.type != IntersectionType.NONE
      const key = pyRound(distance, KEY_NDIGITS);
      let bucket = points.get(key);
      if (bucket === undefined) {
        bucket = [];
        points.set(key, bucket);
      }
      bucket.push(ip);
    }
  }

  for (const [distance, vertices] of points) {
    if (terminate && terminate()) {
      return;
    }
    let start = NONE_VEC2;
    let end = NONE_VEC2;
    for (const line of lineSegments(vertices, distance)) {
      if (start === NONE_VEC2) {
        start = line.start;
        end = line.end;
        continue;
      }
      if (line.start.isclose(end)) {
        end = line.end;
      } else {
        yield new Line(start, end, distance);
        start = line.start;
        end = line.end;
      }
    }

    if (start !== NONE_VEC2) {
      yield new Line(start, end, distance);
    }
  }
}

function* lineSegments(
  vertices: Intersection[],
  distance: number,
): IterableIterator<Line> {
  if (vertices.length < 2) {
    return;
  }
  // vertices.sort(key=lambda p: p.p0.round(SORT_NDIGITS))
  const keyed = vertices.map(
    (ip) => [ip.p0.round(SORT_NDIGITS), ip] as [Vec2, Intersection],
  );
  keyed.sort((a, b) => (a[0].lt(b[0]) ? -1 : b[0].lt(a[0]) ? 1 : 0));
  for (let i = 0; i < vertices.length; i++) {
    vertices[i] = keyed[i]![1];
  }

  let inside = false;
  let prevPoint = NONE_VEC2;
  for (const ip of vertices) {
    if (
      ip.type === IntersectionType.NONE ||
      ip.type === IntersectionType.COLLINEAR
    ) {
      continue;
    }
    // REGULAR, START, END
    const point = ip.p0;
    if (prevPoint === NONE_VEC2) {
      inside = true;
      prevPoint = point;
      continue;
    }
    if (inside) {
      yield new Line(prevPoint, point, distance);
    }

    inside = !inside;
    prevPoint = point;
  }
}

/**
 * Yields the hatch pattern of the given HATCH or MPOLYGON entity as 3D lines.
 * Each line is a pair of `Vec3` instances as start- and end vertex, points are
 * represented as lines of zero length.
 *
 * The function yields nothing if `polygon` has a solid- or gradient filling or
 * does not have a usable pattern assigned.
 */
export function* hatchEntity(
  polygon: DXFPolygon,
  filterTextBoxes = true,
  jiggleOrigin = true,
): IterableIterator<[Vec3, Vec3]> {
  if (polygon.pattern === undefined || (polygon.dxf.solid_fill as number)) {
    return;
  }
  if (polygon.pattern.lines.length === 0) {
    return;
  }
  const ocs = polygon.ocs();
  const elevation = (polygon.dxf.elevation as Vec3).z;
  const paths = hatchBoundaryPaths(polygon, filterTextBoxes);
  // todo: MPOLYGON offset
  // All paths in OCS!
  for (const baseline of patternBaselines(polygon, MIN_HATCH_LINE_DISTANCE, {
    jiggleOrigin,
  })) {
    for (const line of hatchPaths(baseline, paths)) {
      const linePattern = baseline.patternRenderer(line.distance);
      for (const [s, e] of linePattern.render(line.start, line.end)) {
        if (ocs.transform) {
          yield [
            ocs.toWcs([s.x, s.y, elevation]),
            ocs.toWcs([e.x, e.y, elevation]),
          ];
        }
        yield [new Vec3(s), new Vec3(e)];
      }
    }
  }
}

/**
 * Returns the hatch boundary paths as `Path` instances of HATCH and MPOLYGON
 * entities. Ignores text boxes if argument `filterTextBoxes` is `true`.
 */
export function hatchBoundaryPaths(
  polygon: DXFPolygon,
  filterTextBoxes = true,
): Path[] {
  const loops: Path[] = [];
  for (const boundary of polygon.paths.rendering_paths(
    polygon.dxf.hatch_style as number,
  )) {
    if (
      filterTextBoxes &&
      boundary.path_type_flags & const_.BOUNDARY_PATH_TEXTBOX
    ) {
      continue;
    }
    const path = fromHatchBoundaryPath(boundary);
    for (const subPath of path.subPaths()) {
      if (subPath.length) {
        subPath.close();
        loops.push(subPath);
      }
    }
  }
  return loops;
}

function jiggleFactor(): number {
  // range 0.0003 .. 0.0010
  return Math.random() * 0.0007 + 0.0003;
}

/**
 * Yields the hatch pattern baselines of HATCH and MPOLYGON entities as
 * `HatchBaseLine` instances. Set `jiggleOrigin` to `true` to move pattern line
 * origins a small amount to avoid intersections in corner points which causes
 * errors in patterns.
 */
export function* patternBaselines(
  polygon: DXFPolygon,
  minHatchLineDistance: number = MIN_HATCH_LINE_DISTANCE,
  { jiggleOrigin = false }: { jiggleOrigin?: boolean } = {},
): IterableIterator<HatchBaseLine> {
  const pattern = polygon.pattern;
  if (!pattern) {
    return;
  }
  // The hatch pattern parameters are already scaled and rotated for direct
  // usage! The stored scale and angle is just for reconstructing the base
  // pattern when applying a new scaling or rotation.

  let jiggleOffset = new Vec2();
  if (jiggleOrigin) {
    // move origin of base pattern lines a small amount to avoid intersections
    // with boundary corner points
    const offsets = pattern.lines.map((line) => line.offset.magnitude);
    if (offsets.length) {
      // calculate the same random jiggle offset for all pattern base lines
      const mean = offsets.reduce((a, b) => a + b, 0) / offsets.length;
      const x = jiggleFactor() * mean;
      const y = jiggleFactor() * mean;
      jiggleOffset = new Vec2(x, y);
    }
  }

  for (const line of pattern.lines) {
    const direction = Vec2.fromDegAngle(line.angle);
    yield new HatchBaseLine(
      line.base_point.add(jiggleOffset),
      direction,
      line.offset,
      line.dash_length_items,
      minHatchLineDistance,
    );
  }
}
