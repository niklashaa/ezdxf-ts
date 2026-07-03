//  Copyright (c) 2021-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/entities/boundary_paths.py — the HATCH/MPOLYGON boundary path
// container (`BoundaryPaths`) and the two path kinds: `PolylinePath` and
// `EdgePath` (with `LineEdge`, `ArcEdge`, `EllipseEdge`, `SplineEdge`). Includes
// the load/export tag machinery and the arc↔ellipse↔spline↔line edge
// conversions. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `EDGE_TYPE`/`type` — upstream keeps a deprecated `EDGE_TYPE` string plus the
//   `type` enum; only `type` is ported (the string alias is unused by tests).
// * `edge_to_polyline_paths` / `flatten_to_polyline_path` use the `path` module
//   (`fromHatchBoundaryPath` + `Path.flattening`).
// * `del tags[a:b]` → `Array.prototype.splice` on the Tags subclass.
// ============================================================================

import {
  Vec2,
  Vec3,
  bulgeToArc,
  ConstructionEllipse,
  ConstructionArc,
  BSpline,
  NonUniformScalingError,
  openUniformKnotVector,
  globalBsplineInterpolation,
  arcAngleSpanDeg,
  angleToParam,
  paramToAngle,
  Z_AXIS,
  OCS,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { OCSTransform } from "../math/index.js";
import type { Path } from "../path/path.js";
import {
  DXFValueError,
  DXFStructureError,
  BOUNDARY_PATH_EXTERNAL,
  BOUNDARY_PATH_OUTERMOST,
  BOUNDARY_PATH_DEFAULT,
  BOUNDARY_PATH_POLYLINE,
  HATCH_STYLE_NESTED,
  HATCH_STYLE_OUTERMOST,
  DXF2010,
} from "../lldxf/const.js";
import { Tags, groupTags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

function degrees(rad: number): number {
  return (rad * 180) / Math.PI;
}
function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}
const TAU = Math.PI * 2;

// PORT: upstream `flatten_to_polyline_path` does a function-local
// `import ezdxf.path` to avoid a cyclic import. `boundary_paths` is an early
// entities module (imported by hatch.ts), so a static top-level import of
// `path/converter.ts` — which pulls in Hatch/DXFPolygon — would initialize
// `Hatch` before `DXFPolygon` is defined. Instead `path/converter.ts` injects
// `fromHatchBoundaryPath` here at its own init via `_setBoundaryPathToPath`.
type FromHatchBoundaryPathFn = (
  boundary: AbstractBoundaryPath,
  ocs?: OCS | null,
  elevation?: number,
) => Path;

let _fromHatchBoundaryPath: FromHatchBoundaryPathFn | undefined;

export function _setBoundaryPathToPath(fn: FromHatchBoundaryPathFn): void {
  _fromHatchBoundaryPath = fn;
}

export enum BoundaryPathType {
  POLYLINE = 1,
  EDGE = 2,
}

export enum EdgeType {
  LINE = 1,
  ARC = 2,
  ELLIPSE = 3,
  SPLINE = 4,
}

/** Common interface of {@link PolylinePath} and {@link EdgePath}. */
export interface AbstractBoundaryPath {
  readonly type: BoundaryPathType;
  path_type_flags: number;
  source_boundary_objects: string[];
  clear(): void;
  exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void;
  transform(ocs: OCSTransform, elevation: number): void;
  isValid(): boolean;
  clone(): AbstractBoundaryPath;
}

/** Common interface of the four edge kinds. */
export interface AbstractEdge {
  readonly type: EdgeType;
  readonly startPoint: Vec2;
  readonly endPoint: Vec2;
  readonly realStartPoint: Vec2;
  readonly realEndPoint: Vec2;
  exportDxf(tagwriter: AbstractTagWriter): void;
  transform(ocs: OCSTransform, elevation: number): void;
  isValid(): boolean;
  clone(): AbstractEdge;
}

export class BoundaryPaths {
  paths: AbstractBoundaryPath[];

  constructor(paths?: AbstractBoundaryPath[]) {
    this.paths = paths ?? [];
  }

  /** PORT: `copy.deepcopy` — clones every boundary path. */
  clone(): BoundaryPaths {
    return new BoundaryPaths(this.paths.map((p) => p.clone()));
  }

  get length(): number {
    return this.paths.length;
  }

  at(item: number): AbstractBoundaryPath {
    // PORT: Python `self.paths[item]` — supports negative indices.
    const i = item < 0 ? this.paths.length + item : item;
    return this.paths[i]!;
  }

  [Symbol.iterator](): Iterator<AbstractBoundaryPath> {
    return this.paths[Symbol.iterator]();
  }

  isValid(): boolean {
    return this.paths.every((p) => p.isValid());
  }

  static loadTags(tags: Tags): BoundaryPaths {
    const paths: AbstractBoundaryPath[] = [];
    // assert tags[0].code == 92
    const groupedPathTags = groupTags(tags, 92);
    for (const pathTags of groupedPathTags) {
      const pathTypeFlags = pathTags[0]!.value as number;
      const isPolylinePath = Boolean(pathTypeFlags & 2);
      const path: AbstractBoundaryPath = isPolylinePath
        ? PolylinePath.loadTags(pathTags)
        : EdgePath.loadTags(pathTags);
      path.path_type_flags = pathTypeFlags;
      paths.push(path);
    }
    return new BoundaryPaths(paths);
  }

  get hasEdgePaths(): boolean {
    return this.paths.some((p) => p.type === BoundaryPathType.EDGE);
  }

  /** Remove all boundary paths. */
  clear(): void {
    this.paths = [];
  }

  /** Iterable of external paths, could be empty. */
  *externalPaths(): IterableIterator<AbstractBoundaryPath> {
    for (const b of this.paths) {
      if (b.path_type_flags & BOUNDARY_PATH_EXTERNAL) {
        yield b;
      }
    }
  }

  /** Iterable of outermost paths, could be empty. */
  *outermostPaths(): IterableIterator<AbstractBoundaryPath> {
    for (const b of this.paths) {
      if (b.path_type_flags & BOUNDARY_PATH_OUTERMOST) {
        yield b;
      }
    }
  }

  /** Iterable of default paths, could be empty. */
  *defaultPaths(): IterableIterator<AbstractBoundaryPath> {
    const notDefault = BOUNDARY_PATH_OUTERMOST + BOUNDARY_PATH_EXTERNAL;
    for (const b of this.paths) {
      if (Boolean(b.path_type_flags & notDefault) === false) {
        yield b;
      }
    }
  }

  /**
   * Iterable of paths to process for rendering, filters unused boundary paths
   * according to the given hatch style. Yields paths in order of EXTERNAL,
   * OUTERMOST and DEFAULT.
   */
  rendering_paths(
    hatchStyle: number = HATCH_STYLE_NESTED,
  ): IterableIterator<AbstractBoundaryPath> {
    const pathTypeEnum = (flags: number): number => {
      if (flags & BOUNDARY_PATH_EXTERNAL) return 0;
      if (flags & BOUNDARY_PATH_OUTERMOST) return 1;
      return 2;
    };
    const indexed: Array<[number, number, AbstractBoundaryPath]> =
      this.paths.map((p, i) => [pathTypeEnum(p.path_type_flags), i, p]);
    // sorted() by tuple order: (path_type, index)
    indexed.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let ignore = 1; // EXTERNAL only
    if (hatchStyle === HATCH_STYLE_NESTED) {
      ignore = 3;
    } else if (hatchStyle === HATCH_STYLE_OUTERMOST) {
      ignore = 2;
    }
    return (function* () {
      for (const [pathType, , p] of indexed) {
        if (pathType < ignore) yield p;
      }
    })();
  }

  /** Append a new boundary path. */
  append(path: AbstractBoundaryPath): void {
    this.paths.push(path);
  }

  /**
   * Create and add a new {@link PolylinePath} object.
   *
   * @param pathVertices iterable of polyline vertices as (x, y) or
   *   (x, y, bulge)-tuples.
   * @param isClosed 1 for a closed polyline else 0
   * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
   */
  addPolylinePath(
    pathVertices: Iterable<readonly number[]>,
    isClosed = true,
    flags = 1,
  ): PolylinePath {
    const newPath = PolylinePath.fromVertices(pathVertices, isClosed, flags);
    this.append(newPath);
    return newPath;
  }

  /**
   * Create and add a new {@link EdgePath} object.
   *
   * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
   */
  addEdgePath(flags = 1): EdgePath {
    const newPath = new EdgePath();
    newPath.path_type_flags = flags;
    this.append(newPath);
    return newPath;
  }

  exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void {
    tagwriter.writeTag2(91, this.paths.length);
    for (const path of this.paths) {
      path.exportDxf(tagwriter, dxftype);
    }
  }

  /**
   * Transform HATCH boundary paths. These paths are 2d elements, placed in the
   * OCS of the HATCH.
   */
  transform(ocs: OCSTransform, elevation = 0): void {
    if (!ocs.scaleUniform) {
      this.polylineToEdgePaths(true);
      this.arcEdgesToEllipseEdges();
    }
    for (const path of this.paths) {
      path.transform(ocs, elevation);
    }
  }

  /**
   * Convert polyline paths including bulge values to line- and arc edges.
   *
   * @param justWithBulge convert only polyline paths including bulge values if
   *   `true`
   */
  polylineToEdgePaths(justWithBulge = true): void {
    function* edges(
      points: Array<readonly [number, number, number]>,
    ): IterableIterator<LineEdge | ArcEdge> {
      let prevPoint: Vec3 | null = null;
      let prevBulge = 0.0;
      for (const [x, y, bulge] of points) {
        const point = new Vec3(x, y);
        if (prevPoint === null) {
          prevPoint = point;
          prevBulge = bulge;
          continue;
        }
        if (prevBulge !== 0.0) {
          const arc = new ArcEdge();
          // bulge_to_arc returns always counter-clockwise oriented start- and
          // end angles:
          const [center, startAngle, endAngle, radius] = bulgeToArc(
            prevPoint,
            point,
            prevBulge,
          );
          arc.center = center;
          arc.radius = radius;
          const chkPoint = arc.center.add(Vec2.fromAngle(startAngle, arc.radius));
          arc.ccw = chkPoint.isclose(prevPoint, 1e-9, 1e-9);
          arc.start_angle = ((degrees(startAngle) % 360.0) + 360.0) % 360.0;
          arc.end_angle = ((degrees(endAngle) % 360.0) + 360.0) % 360.0;
          if (
            isClose(arc.start_angle, arc.end_angle) &&
            isClose(arc.start_angle, 0)
          ) {
            arc.end_angle = 360.0;
          }
          yield arc;
        } else {
          const line = new LineEdge();
          line.start = new Vec2(prevPoint.x, prevPoint.y);
          line.end = new Vec2(point.x, point.y);
          yield line;
        }
        prevPoint = point;
        prevBulge = bulge;
      }
    }

    const toEdgePath = (polylinePath: PolylinePath): EdgePath => {
      const edgePath = new EdgePath();
      const vertices = [...polylinePath.vertices];
      if (polylinePath.is_closed) {
        vertices.push(vertices[0]!);
      }
      edgePath.edges = [...edges(vertices)];
      return edgePath;
    };

    for (let pathIndex = 0; pathIndex < this.paths.length; pathIndex++) {
      const path = this.paths[pathIndex]!;
      if (path instanceof PolylinePath) {
        if (justWithBulge && !path.hasBulge()) {
          continue;
        }
        this.paths[pathIndex] = toEdgePath(path);
      }
    }
  }

  /**
   * Convert all edge paths to simple polyline paths without bulges.
   *
   * @param distance maximum distance from the center of the curve to the
   *   center of the line segment between two approximation points to determine
   *   if a segment should be subdivided.
   * @param segments minimum segment count per curve
   */
  edgeToPolylinePaths(distance: number, segments = 16): void {
    const converted: AbstractBoundaryPath[] = [];
    for (let path of this.paths) {
      if (path.type === BoundaryPathType.EDGE) {
        path = flattenToPolylinePath(path, distance, segments);
      }
      converted.push(path);
    }
    this.paths = converted;
  }

  /** Convert all arc edges to ellipse edges. */
  arcEdgesToEllipseEdges(): void {
    const toEllipse = (arc: ArcEdge): EllipseEdge => {
      const ellipse = new EllipseEdge();
      ellipse.center = arc.center;
      ellipse.ratio = 1.0;
      ellipse.major_axis = new Vec2(arc.radius, 0.0);
      ellipse.start_angle = arc.start_angle;
      ellipse.end_angle = arc.end_angle;
      ellipse.ccw = arc.ccw;
      return ellipse;
    };

    for (const path of this.paths) {
      if (path instanceof EdgePath) {
        const edges = path.edges;
        for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
          const edge = edges[edgeIndex]!;
          if (edge instanceof ArcEdge) {
            edges[edgeIndex] = toEllipse(edge);
          }
        }
      }
    }
  }

  /**
   * Convert all ellipse edges to spline edges (approximation).
   *
   * @param num count of control points for a **full** ellipse, partial
   *   ellipses have proportional fewer control points but at least 3.
   */
  ellipseEdgesToSplineEdges(num = 32): void {
    const toSplineEdge = (e: EllipseEdge): SplineEdge => {
      // No OCS transformation needed, source ellipse and target spline reside
      // in the same OCS.
      const ellipse = new ConstructionEllipse(
        e.center,
        e.major_axis,
        Z_AXIS,
        e.ratio,
        e.startParam,
        e.endParam,
      );
      const count = Math.max(Math.trunc(num * (ellipse.paramSpan / TAU)), 3);
      let tool = BSpline.ellipseApproximation(ellipse, count);
      const spline = new SplineEdge();
      spline.degree = tool.degree;
      if (!e.ccw) {
        tool = tool.reverse();
      }
      spline.control_points = Vec2.list(tool.controlPoints);
      spline.knot_values = [...tool.knots()];
      spline.weights = [...tool.weights()];
      return spline;
    };

    for (let pathIndex = 0; pathIndex < this.paths.length; pathIndex++) {
      const path = this.paths[pathIndex]!;
      if (path instanceof EdgePath) {
        const edges = path.edges;
        for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
          const edge = edges[edgeIndex]!;
          if (edge instanceof EllipseEdge) {
            edges[edgeIndex] = toSplineEdge(edge);
          }
        }
      }
    }
  }

  /**
   * Convert all spline edges to line edges (approximation).
   *
   * @param factor count of approximation segments = count of control points x
   *   factor
   */
  splineEdgesToLineEdges(factor = 8): void {
    function* toLineEdges(splineEdge: SplineEdge): IterableIterator<LineEdge> {
      const weights = splineEdge.weights;
      let bspline: BSpline;
      if (splineEdge.control_points.length) {
        bspline = new BSpline(
          splineEdge.control_points,
          splineEdge.degree + 1,
          splineEdge.knot_values,
          weights.length ? weights : undefined,
        );
      } else if (splineEdge.fit_points.length) {
        bspline = BSpline.fromFitPoints(splineEdge.fit_points, splineEdge.degree);
      } else {
        throw new DXFStructureError(
          "SplineEdge() without control points or fit points.",
        );
      }
      const segmentCount = (Math.max(bspline.controlPoints.length, 3) - 1) * factor;
      const vertices = [...bspline.approximate(segmentCount)];
      for (let i = 0; i < vertices.length - 1; i++) {
        const edge = new LineEdge();
        edge.start = vertices[i]!.vec2;
        edge.end = vertices[i + 1]!.vec2;
        yield edge;
      }
    }

    for (const path of this.paths) {
      if (path instanceof EdgePath) {
        const newEdges: AbstractEdge[] = [];
        for (const edge of path.edges) {
          if (edge instanceof SplineEdge) {
            newEdges.push(...toLineEdges(edge));
          } else {
            newEdges.push(edge);
          }
        }
        path.edges = newEdges;
      }
    }
  }

  /**
   * Convert all ellipse edges to line edges (approximation).
   *
   * @param num count of control points for a **full** ellipse, partial
   *   ellipses have proportional fewer control points but at least 3.
   */
  ellipseEdgesToLineEdges(num = 64): void {
    function* toLineEdges(edge: EllipseEdge): IterableIterator<LineEdge> {
      // Start- and end params are always stored in counter clockwise order!
      const ellipse = new ConstructionEllipse(
        edge.center,
        edge.major_axis,
        Z_AXIS,
        edge.ratio,
        edge.startParam,
        edge.endParam,
      );
      const segmentCount = Math.max(Math.trunc(num * (ellipse.paramSpan / TAU)), 3);
      let params = [...ellipse.params(segmentCount + 1)];
      // Reverse path if necessary!
      if (!edge.ccw) {
        params = params.reverse();
      }
      const vertices = [...ellipse.vertices(params)];
      for (let i = 0; i < vertices.length - 1; i++) {
        const line = new LineEdge();
        line.start = vertices[i]!.vec2;
        line.end = vertices[i + 1]!.vec2;
        yield line;
      }
    }

    for (const path of this.paths) {
      if (path instanceof EdgePath) {
        const newEdges: AbstractEdge[] = [];
        for (const edge of path.edges) {
          if (edge instanceof EllipseEdge) {
            newEdges.push(...toLineEdges(edge));
          } else {
            newEdges.push(edge);
          }
        }
        path.edges = newEdges;
      }
    }
  }

  /**
   * Convert all bulge, arc and ellipse edges to spline edges (approximation).
   */
  allToSplineEdges(num = 64): void {
    this.polylineToEdgePaths(true);
    this.arcEdgesToEllipseEdges();
    this.ellipseEdgesToSplineEdges(num);
  }

  /**
   * Convert all bulge, arc and ellipse edges to spline edges and approximate
   * these splines by line edges.
   */
  allToLineEdges(num = 64, splineFactor = 8): void {
    this.polylineToEdgePaths(true);
    this.arcEdgesToEllipseEdges();
    this.ellipseEdgesToLineEdges(num);
    this.splineEdgesToLineEdges(splineFactor);
  }

  /**
   * Returns `true` if any boundary path has bulge values or arc edges or
   * ellipse edges.
   */
  hasCriticalElements(): boolean {
    for (const path of this.paths) {
      if (path instanceof PolylinePath) {
        return path.hasBulge();
      } else if (path instanceof EdgePath) {
        for (const edge of path.edges) {
          if (edge.type === EdgeType.ARC || edge.type === EdgeType.ELLIPSE) {
            return true;
          }
        }
      } else {
        throw new TypeError(String(path));
      }
    }
    return false;
  }
}

// PORT: `math.isclose(a, b)` default rel_tol=1e-9, abs_tol=0.0.
function isClose(a: number, b: number, relTol = 1e-9, absTol = 0.0): boolean {
  if (a === b) return true;
  const diff = Math.abs(b - a);
  return (
    diff <= Math.abs(relTol * b) ||
    diff <= Math.abs(relTol * a) ||
    diff <= absTol
  );
}

export function flattenToPolylinePath(
  path: AbstractBoundaryPath,
  distance: number,
  segments = 16,
): PolylinePath {
  if (_fromHatchBoundaryPath === undefined) {
    throw new Error(
      "path module not initialized: import 'path/converter.js' before " +
        "flattenToPolylinePath (it registers fromHatchBoundaryPath).",
    );
  }
  // keep path in original OCS!
  const ezPath = _fromHatchBoundaryPath(path, new OCS(), 0);
  const vertices: number[][] = [];
  for (const v of ezPath.flattening(distance, segments)) {
    vertices.push([v.x, v.y]);
  }
  return PolylinePath.fromVertices(vertices, true, path.path_type_flags);
}

export function popSourceBoundaryObjectsTags(pathTags: Tags): string[] {
  const sourceBoundaryObjectTags: string[] = [];
  while (pathTags.length) {
    const lastCode = pathTags[pathTags.length - 1]!.code;
    if (lastCode === 97 || lastCode === 330) {
      const lastTag = pathTags.pop()!;
      if (lastTag.code === 330) {
        sourceBoundaryObjectTags.push(lastTag.value as string);
      } else {
        // code == 97
        // result list does not contain the length tag!
        sourceBoundaryObjectTags.reverse();
        return sourceBoundaryObjectTags;
      }
    } else {
      break;
      // No source boundary objects found - entity is not valid for AutoCAD
    }
  }
  return [];
}

export function exportSourceBoundaryObjects(
  tagwriter: AbstractTagWriter,
  handles: readonly string[],
): void {
  tagwriter.writeTag2(97, handles.length);
  for (const handle of handles) {
    tagwriter.writeTag2(330, handle);
  }
}

export class PolylinePath implements AbstractBoundaryPath {
  readonly type = BoundaryPathType.POLYLINE;
  path_type_flags: number = BOUNDARY_PATH_POLYLINE;
  is_closed = false;
  // list of 2D coordinates with bulge values (x, y, bulge); bulge default = 0.0
  vertices: Array<[number, number, number]> = [];
  // MPOLYGON does not support source boundary objects, the MPOLYGON is the
  // source object!
  source_boundary_objects: string[] = []; // (330, handle) tags

  /** PORT: `copy.deepcopy` — copies vertex and handle lists. */
  clone(): PolylinePath {
    const p = new PolylinePath();
    p.path_type_flags = this.path_type_flags;
    p.is_closed = this.is_closed;
    p.vertices = this.vertices.map((v) => [...v] as [number, number, number]);
    p.source_boundary_objects = [...this.source_boundary_objects];
    return p;
  }

  isValid(): boolean {
    return true;
  }

  /**
   * Create a new {@link PolylinePath} object from vertices.
   *
   * @param pathVertices iterable of polyline vertices as (x, y) or
   *   (x, y, bulge)-tuples.
   * @param isClosed 1 for a closed polyline else 0
   * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
   */
  static fromVertices(
    pathVertices: Iterable<readonly number[]>,
    isClosed = true,
    flags = 1,
  ): PolylinePath {
    const newPath = new PolylinePath();
    newPath.setVertices(pathVertices, isClosed);
    newPath.path_type_flags = flags | BOUNDARY_PATH_POLYLINE;
    return newPath;
  }

  static loadTags(tags: Tags): PolylinePath {
    const path = new PolylinePath();
    path.source_boundary_objects = popSourceBoundaryObjectsTags(tags);
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 10) {
        // vertex coordinates (x, y, bulge); bulge default = 0.0
        const v = value as readonly number[];
        path.vertices.push([v[0]!, v[1]!, 0.0]);
      } else if (code === 42) {
        // bulge value: last coordinates with new bulge value
        const [x, y] = path.vertices.pop()!;
        path.vertices.push([x, y, value as number]);
      } else if (code === 72) {
        // ignore this value
      } else if (code === 73) {
        path.is_closed = value as unknown as boolean;
      } else if (code === 92) {
        path.path_type_flags = value as number;
      } else if (code === 93) {
        // number of polyline vertices - ignore this value
      }
    }
    return path;
  }

  /**
   * Set new `vertices` as new polyline path, a vertex has to be a (x, y) or a
   * (x, y, bulge)-tuple.
   */
  setVertices(vertices: Iterable<readonly number[]>, isClosed = true): void {
    const newVertices: Array<[number, number, number]> = [];
    for (const vertex of vertices) {
      let x: number, y: number, bulge: number;
      if (vertex.length === 2) {
        [x, y] = vertex as [number, number];
        bulge = 0.0;
      } else if (vertex.length === 3) {
        [x, y, bulge] = vertex as [number, number, number];
      } else {
        throw new DXFValueError(
          "Invalid vertex format, expected (x, y) or (x, y, bulge)",
        );
      }
      newVertices.push([x, y, bulge]);
    }
    this.vertices = newVertices;
    this.is_closed = isClosed;
  }

  /**
   * Removes all vertices and all handles to associated DXF objects
   * (`source_boundary_objects`).
   */
  clear(): void {
    this.vertices = [];
    this.is_closed = false;
    this.source_boundary_objects = [];
  }

  hasBulge(): boolean {
    return this.vertices.some(([, , bulge]) => bulge);
  }

  exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void {
    const hasBulge = this.hasBulge();
    const writeTag = tagwriter.writeTag2.bind(tagwriter);

    writeTag(92, Math.trunc(this.path_type_flags));
    if (dxftype === "HATCH") {
      // great design :<
      writeTag(72, Number(hasBulge));
      writeTag(73, Number(this.is_closed));
    } else if (dxftype === "MPOLYGON") {
      writeTag(73, Number(this.is_closed));
      writeTag(72, Number(hasBulge));
    } else {
      throw new Error(`unsupported DXF type ${dxftype}`); // ValueError
    }
    writeTag(93, this.vertices.length);
    for (const [x, y, bulge] of this.vertices) {
      tagwriter.writeVertex(10, [x, y]);
      if (hasBulge) {
        writeTag(42, bulge);
      }
    }

    if (dxftype === "HATCH") {
      exportSourceBoundaryObjects(tagwriter, this.source_boundary_objects);
    }
  }

  /** Transform polyline path. */
  transform(ocs: OCSTransform, elevation: number): void {
    const hasNonUniformScaling = !ocs.scaleUniform;
    if (this.vertices.length) {
      const result: Array<[number, number, number]> = [];
      for (const [x, y, bulge] of this.vertices) {
        // PolylinePaths() with arcs should be converted to EdgePath (in
        // BoundaryPath.transform()).
        if (bulge && hasNonUniformScaling) {
          throw new NonUniformScalingError(
            "Polyline path with arcs does not support non-uniform scaling",
          );
        }
        const v = ocs.transformVertex(new Vec3(x, y, elevation));
        result.push([v.x, v.y, bulge]);
      }
      this.vertices = result;
    }
  }
}

export class EdgePath implements AbstractBoundaryPath {
  readonly type = BoundaryPathType.EDGE;
  path_type_flags: number = BOUNDARY_PATH_DEFAULT;
  edges: AbstractEdge[] = [];
  source_boundary_objects: string[] = [];

  [Symbol.iterator](): Iterator<AbstractEdge> {
    return this.edges[Symbol.iterator]();
  }

  /** PORT: `copy.deepcopy` — clones every edge and copies handle list. */
  clone(): EdgePath {
    const p = new EdgePath();
    p.path_type_flags = this.path_type_flags;
    p.edges = this.edges.map((e) => e.clone());
    p.source_boundary_objects = [...this.source_boundary_objects];
    return p;
  }

  isValid(): boolean {
    return this.edges.every((e) => e.isValid());
  }

  static loadTags(tags: Tags): EdgePath {
    const edgePath = new EdgePath();
    edgePath.source_boundary_objects = popSourceBoundaryObjectsTags(tags);
    for (const edgeTags of groupTags(tags, 72)) {
      if (edgeTags.length === 0) {
        continue;
      }
      const edgeType = edgeTags[0]!.value as number;
      if (edgeType > 0 && edgeType < 5) {
        const cls = EDGE_CLASSES[edgeType]!;
        edgePath.edges.push(cls.loadTags(new Tags(edgeTags.slice(1))));
      }
    }
    return edgePath;
  }

  /** Transform edge boundary paths. */
  transform(ocs: OCSTransform, elevation: number): void {
    for (const edge of this.edges) {
      edge.transform(ocs, elevation);
    }
  }

  /** Add a {@link LineEdge} from `start` to `end`. */
  addLine(start: UVec, end: UVec): LineEdge {
    const line = new LineEdge();
    line.start = new Vec2(start);
    line.end = new Vec2(end);
    this.edges.push(line);
    return line;
  }

  /**
   * Add an {@link ArcEdge}. Clockwise oriented arcs are represented in
   * counter-clockwise orientation with swapped angles and the `ccw` flag set to
   * `false`.
   */
  addArc(
    center: UVec,
    radius = 1.0,
    startAngle = 0.0,
    endAngle = 360.0,
    ccw = true,
  ): ArcEdge {
    const arc = new ArcEdge();
    arc.center = new Vec2(center);
    arc.radius = radius;
    // Start- and end angles always for counter-clockwise oriented arcs!
    arc.start_angle = startAngle;
    arc.end_angle = endAngle;
    // Flag to export the counter-clockwise oriented arc in correct clockwise
    // orientation:
    arc.ccw = Boolean(ccw);
    this.edges.push(arc);
    return arc;
  }

  /**
   * Add an {@link EllipseEdge}. Clockwise oriented ellipses are represented in
   * counter-clockwise orientation with swapped angles and the `ccw` flag set to
   * `false`.
   */
  addEllipse(
    center: UVec,
    majorAxis: UVec = [1.0, 0.0],
    ratio = 1.0,
    startAngle = 0.0,
    endAngle = 360.0,
    ccw = true,
  ): EllipseEdge {
    if (ratio > 1.0) {
      throw new DXFValueError("argument 'ratio' has to be <= 1.0");
    }
    const ellipse = new EllipseEdge();
    ellipse.center = new Vec2(center);
    ellipse.major_axis = new Vec2(majorAxis);
    ellipse.ratio = ratio;
    // Start- and end angles are always stored in counter-clockwise orientation!
    ellipse.start_angle = startAngle;
    ellipse.end_angle = endAngle;
    // Flag to export the counter-clockwise oriented ellipse in correct
    // clockwise orientation:
    ellipse.ccw = Boolean(ccw);
    this.edges.push(ellipse);
    return ellipse;
  }

  /** Add a {@link SplineEdge}. */
  addSpline(opts: {
    fitPoints?: Iterable<UVec>;
    controlPoints?: Iterable<UVec>;
    knotValues?: Iterable<number>;
    weights?: Iterable<number>;
    degree?: number;
    periodic?: number;
    startTangent?: UVec;
    endTangent?: UVec;
  } = {}): SplineEdge {
    const {
      fitPoints,
      controlPoints,
      knotValues,
      weights,
      degree = 3,
      periodic = 0,
      startTangent,
      endTangent,
    } = opts;
    const spline = new SplineEdge();
    if (fitPoints !== undefined) {
      spline.fit_points = Vec2.list(fitPoints);
    }
    if (controlPoints !== undefined) {
      spline.control_points = Vec2.list(controlPoints);
    }
    if (knotValues !== undefined) {
      spline.knot_values = [...knotValues];
    } else {
      spline.knot_values = [
        ...openUniformKnotVector(spline.control_points.length, degree + 1),
      ];
    }
    if (weights !== undefined) {
      spline.weights = [...weights];
    }
    spline.degree = degree;
    spline.rational = Number(Boolean(spline.weights.length));
    spline.periodic = Math.trunc(periodic);
    if (startTangent !== undefined) {
      spline.start_tangent = new Vec2(startTangent);
    }
    if (endTangent !== undefined) {
      spline.end_tangent = new Vec2(endTangent);
    }
    this.edges.push(spline);
    return spline;
  }

  addSplineControlFrame(
    fitPoints: Iterable<readonly [number, number]>,
    degree = 3,
    method = "distance",
  ): SplineEdge {
    const fitPointList = [...fitPoints];
    const bspline = globalBsplineInterpolation(
      fitPointList,
      degree,
      undefined,
      method,
    );
    return this.addSpline({
      fitPoints: fitPointList,
      controlPoints: bspline.controlPoints,
      knotValues: bspline.knots(),
    });
  }

  /** Delete all edges. */
  clear(): void {
    this.edges = [];
  }

  exportDxf(tagwriter: AbstractTagWriter, _dxftype: string): void {
    tagwriter.writeTag2(92, Math.trunc(this.path_type_flags));
    tagwriter.writeTag2(93, this.edges.length);
    for (const edge of this.edges) {
      edge.exportDxf(tagwriter);
    }
    exportSourceBoundaryObjects(tagwriter, this.source_boundary_objects);
  }

  /**
   * Insert line-edges between the existing edges if the gap between these edges
   * is bigger than `lenTol`.
   */
  closeGaps(lenTol: number): void {
    if (this.edges.length < 2) {
      return;
    }
    const currentEdges = [...this.edges];
    const firstEdge = currentEdges.shift()!;
    currentEdges.push(firstEdge);

    const newEdges: AbstractEdge[] = [firstEdge];
    let endPoint = firstEdge.realEndPoint;
    for (const edge of currentEdges) {
      const startPoint = edge.realStartPoint;
      if (endPoint.distance(startPoint) > lenTol) {
        const lineEdge = new LineEdge();
        lineEdge.start = endPoint;
        lineEdge.end = startPoint;
        newEdges.push(lineEdge);
      }
      if (edge !== firstEdge) {
        newEdges.push(edge);
      }
      endPoint = edge.realEndPoint;
    }
    this.edges = newEdges;
  }
}

export class LineEdge implements AbstractEdge {
  readonly type = EdgeType.LINE;
  start = new Vec2(0, 0); // OCS!
  end = new Vec2(0, 0); // OCS!

  /** PORT: `copy.deepcopy` — Vec2 is immutable. */
  clone(): LineEdge {
    const e = new LineEdge();
    e.start = this.start;
    e.end = this.end;
    return e;
  }

  isValid(): boolean {
    return true;
  }

  get startPoint(): Vec2 {
    return this.start;
  }

  get endPoint(): Vec2 {
    return this.end;
  }

  get realStartPoint(): Vec2 {
    return this.startPoint;
  }

  get realEndPoint(): Vec2 {
    return this.endPoint;
  }

  static loadTags(tags: Tags): LineEdge {
    const edge = new LineEdge();
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 10) {
        edge.start = new Vec2(value as UVec);
      } else if (code === 11) {
        edge.end = new Vec2(value as UVec);
      }
    }
    return edge;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(72, 1); // edge type
    tagwriter.writeTag2(10, this.start.x);
    tagwriter.writeTag2(20, this.start.y);
    tagwriter.writeTag2(11, this.end.x);
    tagwriter.writeTag2(21, this.end.y);
  }

  transform(ocs: OCSTransform, elevation: number): void {
    this.start = ocs.transform2dVertex(this.start, elevation);
    this.end = ocs.transform2dVertex(this.end, elevation);
  }
}

export class ArcEdge implements AbstractEdge {
  readonly type = EdgeType.ARC;
  center = new Vec2(0.0, 0.0);
  radius = 1.0;
  // Start- and end angles are always stored in counter-clockwise order!
  start_angle = 0.0;
  end_angle = 360.0;
  // Flag to preserve the required orientation for DXF export:
  ccw = true;

  /** PORT: `copy.deepcopy` — Vec2 is immutable. */
  clone(): ArcEdge {
    const e = new ArcEdge();
    e.center = this.center;
    e.radius = this.radius;
    e.start_angle = this.start_angle;
    e.end_angle = this.end_angle;
    e.ccw = this.ccw;
    return e;
  }

  isValid(): boolean {
    return true;
  }

  get startPoint(): Vec2 {
    return this.constructionTool().startPoint;
  }

  get realStartPoint(): Vec2 {
    if (this.ccw) return this.startPoint;
    return this.endPoint;
  }

  get endPoint(): Vec2 {
    return this.constructionTool().endPoint;
  }

  get realEndPoint(): Vec2 {
    if (this.ccw) return this.endPoint;
    return this.startPoint;
  }

  static loadTags(tags: Tags): ArcEdge {
    const edge = new ArcEdge();
    let start = 0.0;
    let end = 0.0;
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 10) {
        edge.center = new Vec2(value as UVec);
      } else if (code === 40) {
        edge.radius = value as number;
      } else if (code === 50) {
        start = value as number;
      } else if (code === 51) {
        end = value as number;
      } else if (code === 73) {
        edge.ccw = Boolean(value);
      }
    }

    // The DXF format stores the clockwise oriented start- and end angles for
    // HATCH arc- and ellipse edges as complementary angle (360-angle). This is
    // a problem in many ways for processing clockwise oriented angles correct,
    // especially rotation transformation won't work. Solution: convert
    // clockwise angles into counter-clockwise angles and swap start- and end
    // angle at loading and exporting, the ccw flag preserves the required
    // orientation of the arc:
    if (edge.ccw) {
      edge.start_angle = start;
      edge.end_angle = end;
    } else {
      edge.start_angle = 360.0 - end;
      edge.end_angle = 360.0 - start;
    }
    return edge;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(72, 2); // edge type
    let start: number, end: number;
    if (this.ccw) {
      start = this.start_angle;
      end = this.end_angle;
    } else {
      // swap and convert to complementary angles: see ArcEdge.loadTags() for
      // explanation
      start = 360.0 - this.end_angle;
      end = 360.0 - this.start_angle;
    }
    tagwriter.writeTag2(10, this.center.x);
    tagwriter.writeTag2(20, this.center.y);
    tagwriter.writeTag2(40, this.radius);
    tagwriter.writeTag2(50, start);
    tagwriter.writeTag2(51, end);
    tagwriter.writeTag2(73, Number(this.ccw));
  }

  transform(ocs: OCSTransform, elevation: number): void {
    this.center = ocs.transform2dVertex(this.center, elevation);
    this.radius = ocs.transformLength(new Vec3(this.radius, 0, 0));
    if (!isClose(arcAngleSpanDeg(this.start_angle, this.end_angle), 360.0)) {
      // open arc
      // The transformation of the ccw flag is not necessary for the current
      // implementation of OCS transformations. The arc angles have always a
      // counter clockwise orientation around the extrusion vector and this
      // orientation is preserved even for mirroring, which flips the extrusion
      // vector to (0, 0, -1) for entities in the xy-plane.
      this.start_angle = ocs.transformDegAngle(this.start_angle);
      this.end_angle = ocs.transformDegAngle(this.end_angle);
    } else {
      // full circle
      // Transform only start point to preserve the connection point to
      // adjacent edges:
      this.start_angle = ocs.transformDegAngle(this.start_angle);
      // ArcEdge is represented in counter-clockwise orientation:
      this.end_angle = this.start_angle + 360.0;
    }
  }

  /** Returns ConstructionArc() for the OCS representation. */
  constructionTool(): ConstructionArc {
    return new ConstructionArc(
      this.center,
      this.radius,
      this.start_angle,
      this.end_angle,
    );
  }
}

export class EllipseEdge implements AbstractEdge {
  readonly type = EdgeType.ELLIPSE;
  center = new Vec2(0.0, 0.0);
  // Endpoint of major axis relative to center point (in OCS)
  major_axis = new Vec2(1.0, 0.0);
  ratio = 1.0;
  // Start- and end angles are always stored in counter-clockwise order!
  start_angle = 0.0; // start param, not a real angle
  end_angle = 360.0; // end param, not a real angle
  // Flag to preserve the required orientation for DXF export:
  ccw = true;

  /** PORT: `copy.deepcopy` — Vec2 is immutable. */
  clone(): EllipseEdge {
    const e = new EllipseEdge();
    e.center = this.center;
    e.major_axis = this.major_axis;
    e.ratio = this.ratio;
    e.start_angle = this.start_angle;
    e.end_angle = this.end_angle;
    e.ccw = this.ccw;
    return e;
  }

  isValid(): boolean {
    return true;
  }

  get startPoint(): Vec2 {
    return this.constructionTool().startPoint.vec2;
  }

  get endPoint(): Vec2 {
    return this.constructionTool().endPoint.vec2;
  }

  get realStartPoint(): Vec2 {
    if (this.ccw) return this.startPoint;
    return this.endPoint;
  }

  get realEndPoint(): Vec2 {
    if (this.ccw) return this.endPoint;
    return this.startPoint;
  }

  get startParam(): number {
    return angleToParam(this.ratio, radians(this.start_angle));
  }

  set startParam(param: number) {
    this.start_angle = degrees(paramToAngle(this.ratio, param));
  }

  get endParam(): number {
    return angleToParam(this.ratio, radians(this.end_angle));
  }

  set endParam(param: number) {
    this.end_angle = degrees(paramToAngle(this.ratio, param));
  }

  static loadTags(tags: Tags): EllipseEdge {
    const edge = new EllipseEdge();
    let start = 0.0;
    let end = 0.0;
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 10) {
        edge.center = new Vec2(value as UVec);
      } else if (code === 11) {
        edge.major_axis = new Vec2(value as UVec);
      } else if (code === 40) {
        edge.ratio = value as number;
      } else if (code === 50) {
        start = value as number;
      } else if (code === 51) {
        end = value as number;
      } else if (code === 73) {
        edge.ccw = Boolean(value);
      }
    }

    if (edge.ccw) {
      edge.start_angle = start;
      edge.end_angle = end;
    } else {
      // The DXF format stores the clockwise oriented start- and end angles for
      // HATCH arc- and ellipse edges as complementary angle (360-angle); see
      // ArcEdge.loadTags() for the explanation. Convert to counter-clockwise
      // and swap; the ccw flag preserves the required orientation.
      edge.start_angle = 360.0 - end;
      edge.end_angle = 360.0 - start;
    }
    return edge;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(72, 3); // edge type
    tagwriter.writeTag2(10, this.center.x);
    tagwriter.writeTag2(20, this.center.y);
    tagwriter.writeTag2(11, this.major_axis.x);
    tagwriter.writeTag2(21, this.major_axis.y);
    tagwriter.writeTag2(40, this.ratio);
    let start: number, end: number;
    if (this.ccw) {
      start = this.start_angle;
      end = this.end_angle;
    } else {
      // swap and convert to complementary angles: see EllipseEdge.loadTags()
      start = 360.0 - this.end_angle;
      end = 360.0 - this.start_angle;
    }
    tagwriter.writeTag2(50, start);
    tagwriter.writeTag2(51, end);
    tagwriter.writeTag2(73, Number(this.ccw));
  }

  /** Returns ConstructionEllipse() for the OCS representation. */
  constructionTool(): ConstructionEllipse {
    return new ConstructionEllipse(
      new Vec3(this.center),
      new Vec3(this.major_axis),
      new Vec3(0, 0, 1),
      this.ratio,
      // 1. ConstructionEllipse() is always in ccw orientation
      // 2. Start- and end params are always stored in ccw orientation
      this.startParam,
      this.endParam,
    );
  }

  transform(ocs: OCSTransform, elevation: number): void {
    const e = this.constructionTool();

    // Transform old OCS representation to WCS
    const ocsToWcs = (v: Vec3): Vec3 => ocs.oldOcs.toWcs(v);
    e.center = ocsToWcs(e.center.replace(undefined, undefined, elevation));
    e.majorAxis = ocsToWcs(e.majorAxis);
    e.extrusion = ocs.oldExtrusion;

    // Apply matrix transformation
    e.transform(ocs.m);

    // Transform WCS representation to new OCS
    const wcsToOcs = (v: Vec3): Vec3 => ocs.newOcs.fromWcs(v);
    this.center = wcsToOcs(e.center).vec2;
    this.major_axis = wcsToOcs(e.majorAxis).vec2;
    this.ratio = e.ratio;

    // ConstructionEllipse() is always in ccw orientation; start- and end params
    // are always stored in ccw orientation.
    this.startParam = e.startParam;
    this.endParam = e.endParam;

    // The transformation of the ccw flag is not necessary for the current
    // implementation of OCS transformations. An ellipse as boundary edge is an
    // OCS entity! The ellipse angles have always a counter clockwise
    // orientation around the extrusion vector and this orientation is preserved
    // even for mirroring, which flips the extrusion vector to (0, 0, -1) for
    // entities in the xy-plane.

    // normalize angles in range 0 to 360 degrees
    this.start_angle = ((this.start_angle % 360.0) + 360.0) % 360.0;
    this.end_angle = ((this.end_angle % 360.0) + 360.0) % 360.0;
    if (isClose(this.end_angle, 0)) {
      this.end_angle = 360.0;
    }
  }
}

export class SplineEdge implements AbstractEdge {
  readonly type = EdgeType.SPLINE;
  degree = 3; // code = 94
  rational = 0; // code = 73
  periodic = 0; // code = 74
  knot_values: number[] = [];
  control_points: Vec2[] = [];
  fit_points: Vec2[] = [];
  weights: number[] = [];
  // do not set tangents by default to (0, 0)
  start_tangent: Vec2 | undefined = undefined;
  end_tangent: Vec2 | undefined = undefined;

  /** PORT: `copy.deepcopy` — copies the numeric/point lists; Vec2 is immutable. */
  clone(): SplineEdge {
    const e = new SplineEdge();
    e.degree = this.degree;
    e.rational = this.rational;
    e.periodic = this.periodic;
    e.knot_values = [...this.knot_values];
    e.control_points = [...this.control_points];
    e.fit_points = [...this.fit_points];
    e.weights = [...this.weights];
    e.start_tangent = this.start_tangent;
    e.end_tangent = this.end_tangent;
    return e;
  }

  isValid(): boolean {
    if (this.control_points.length) {
      const order = this.degree + 1;
      const count = this.control_points.length;
      if (order > count) {
        return false;
      }
      const requiredKnotCount = count + order;
      if (this.knot_values.length !== requiredKnotCount) {
        return false;
      }
    } else if (this.fit_points.length < 2) {
      return false;
    }
    return true;
  }

  get startPoint(): Vec2 {
    return this.control_points[0]!;
  }

  get endPoint(): Vec2 {
    return this.control_points[this.control_points.length - 1]!;
  }

  // PORT: SplineEdge has no meaningful realStart/realEndPoint override; upstream
  // inherits AbstractEdge's default (== start/end). closeGaps never runs on a
  // spline-only edge path in the ported tests, but keep the surface complete.
  get realStartPoint(): Vec2 {
    return this.startPoint;
  }

  get realEndPoint(): Vec2 {
    return this.endPoint;
  }

  static loadTags(tags: Tags): SplineEdge {
    const edge = new SplineEdge();
    for (const tag of tags) {
      const { code, value } = tag;
      if (code === 94) {
        edge.degree = value as number;
      } else if (code === 73) {
        edge.rational = value as number;
      } else if (code === 74) {
        edge.periodic = value as number;
      } else if (code === 40) {
        edge.knot_values.push(value as number);
      } else if (code === 42) {
        edge.weights.push(value as number);
      } else if (code === 10) {
        edge.control_points.push(new Vec2(value as UVec));
      } else if (code === 11) {
        edge.fit_points.push(new Vec2(value as UVec));
      } else if (code === 12) {
        edge.start_tangent = new Vec2(value as UVec);
      } else if (code === 13) {
        edge.end_tangent = new Vec2(value as UVec);
      }
    }
    return edge;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const setRequiredTangents = (points: Vec2[]): void => {
      if (points.length > 1) {
        if (this.start_tangent === undefined) {
          this.start_tangent = points[1]!.sub(points[0]!);
        }
        if (this.end_tangent === undefined) {
          this.end_tangent = points[points.length - 1]!.sub(
            points[points.length - 2]!,
          );
        }
      }
    };

    if (this.weights.length) {
      if (this.weights.length === this.control_points.length) {
        this.rational = 1;
      } else {
        throw new DXFValueError(
          "SplineEdge: count of control points and count of weights mismatch",
        );
      }
    } else {
      this.rational = 0;
    }

    const writeTag = tagwriter.writeTag2.bind(tagwriter);
    writeTag(72, 4); // edge type
    writeTag(94, Math.trunc(this.degree));
    writeTag(73, Math.trunc(this.rational));
    writeTag(74, Math.trunc(this.periodic));
    writeTag(95, this.knot_values.length); // number of knots
    writeTag(96, this.control_points.length); // number of control points
    // build knot values list; knot values have to be present and valid,
    // otherwise AutoCAD crashes
    if (this.knot_values.length) {
      for (const value of this.knot_values) {
        writeTag(40, value);
      }
    } else {
      throw new DXFValueError("SplineEdge: missing required knot values");
    }

    // build control points; control points have to be present and valid,
    // otherwise AutoCAD crashes
    const cp = Vec2.list(this.control_points);
    if (this.rational) {
      for (let i = 0; i < cp.length; i++) {
        writeTag(10, cp[i]!.x);
        writeTag(20, cp[i]!.y);
        writeTag(42, this.weights[i]!);
      }
    } else {
      for (const point of cp) {
        writeTag(10, point.x);
        writeTag(20, point.y);
      }
    }

    // build optional fit points
    if (this.fit_points.length > 0) {
      setRequiredTangents(cp);
      writeTag(97, this.fit_points.length);
      for (const point of this.fit_points) {
        writeTag(11, point.x);
        writeTag(21, point.y);
      }
    } else if (tagwriter.dxfversion >= DXF2010) {
      // (97, 0) len tag required by AutoCAD 2010+
      writeTag(97, 0);
    }

    if (this.start_tangent !== undefined) {
      writeTag(12, this.start_tangent.x);
      writeTag(22, this.start_tangent.y);
    }

    if (this.end_tangent !== undefined) {
      writeTag(13, this.end_tangent.x);
      writeTag(23, this.end_tangent.y);
    }
  }

  transform(ocs: OCSTransform, elevation: number): void {
    this.control_points = this.control_points.map((v) =>
      ocs.transform2dVertex(v, elevation),
    );
    this.fit_points = this.fit_points.map((v) =>
      ocs.transform2dVertex(v, elevation),
    );
    if (this.start_tangent !== undefined) {
      const t = new Vec3(this.start_tangent).replace(undefined, undefined, elevation);
      this.start_tangent = ocs.transformDirection(t).vec2;
    }
    if (this.end_tangent !== undefined) {
      const t = new Vec3(this.end_tangent).replace(undefined, undefined, elevation);
      this.end_tangent = ocs.transformDirection(t).vec2;
    }
  }

  /** Returns BSpline() for the OCS representation. */
  constructionTool(): BSpline {
    return new BSpline(
      this.control_points,
      this.degree + 1,
      this.knot_values,
      this.weights,
    );
  }
}

const EDGE_CLASSES: Array<
  { loadTags(tags: Tags): AbstractEdge } | null
> = [null, LineEdge, ArcEdge, EllipseEdge, SplineEdge];
