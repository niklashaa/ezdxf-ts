// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/trace.py — width-rendering of polylines: `AbstractTrace`,
// `LinearTrace`, `CurvedTrace` and the `TraceBuilder` sequence that turns a
// LWPOLYLINE / 2D POLYLINE with start-/end-width (and bulges) into banded faces
// (SOLID / TRACE / 3DFACE quadrilaterals). See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `namedtuple`s `LinearStation` / `CurveStation` → small classes with the same
//   named fields (camelCase per CONVENTIONS: start_width → startWidth).
// * `np.linspace(a, b, num)` → the local `linspace` helper (endpoint=True),
//   matching the `arc.ts` / `ellipse.ts` port precedent.
// * `TraceBuilder(Sequence)` / `LinearTrace.__getitem__` / `__len__` →
//   `[Symbol.iterator]`, `at(i)` and a `length` getter.
// * The `polyline` argument of `from_polyline` is typed structurally
//   (LWPOLYLINE / 2D POLYLINE surface) to avoid an entity import cycle.

import {
  Vec2,
  Vec3,
  BSpline,
  ConstructionRay,
  OCS,
  ParallelRaysError,
  bulgeToArc,
  ConstructionArc,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import {
  VTX_EXTRA_VERTEX_CREATED,
  VTX_SPLINE_FRAME_CONTROL_POINT,
} from "../lldxf/const.js";
import * as factory from "../entities/factory.js";
import type { DrawingLike } from "../entities/factory.js";
import type { DXFGraphic } from "../entities/index.js";

// PORT: `math.degrees` / `np.linspace(endpoint=True)`.
function degrees(radians: number): number {
  return (radians * 180) / Math.PI;
}

function linspace(start: number, stop: number, num: number): number[] {
  if (num === 1) {
    return [start];
  }
  const result: number[] = [];
  const step = (stop - start) / (num - 1);
  for (let i = 0; i < num; i++) {
    result.push(start + step * i);
  }
  // Ensure the exact endpoint (guards against float drift).
  result[num - 1] = stop;
  return result;
}

/** A trace station (like a vertex) of a {@link LinearTrace}. */
export class LinearStation {
  constructor(
    readonly vertex: Vec2,
    readonly startWidth: number,
    readonly endWidth: number,
  ) {}
}

/** A trace station of a {@link CurvedTrace} (two offset vertices). */
export class CurveStation {
  constructor(
    readonly vertex0: Vec2,
    readonly vertex1: Vec2,
  ) {}
}

export type Face = readonly [Vec2, Vec2, Vec2, Vec2];
export type Polygon = readonly Vec2[];

// PORT: `Quadrilateral = Union["Solid", "Trace", "Face3d"]` — the SOLID/TRACE/
// 3DFACE entities produced by `virtual_entities`; typed structurally as
// DXFGraphic here (concrete classes are read through the factory).
export type Quadrilateral = DXFGraphic;

export abstract class AbstractTrace {
  // vertex order: up1, down1, down2, up2
  // faces connections:
  // up2 -> next up1
  // down2 -> next down1
  abstract faces(): Iterable<Face>;

  polygon(): Polygon {
    function* merge(vertices: readonly Vec2[]): Iterable<Vec2> {
      if (!vertices.length) {
        return;
      }
      const it = vertices[Symbol.iterator]();
      let prev = it.next().value as Vec2;
      yield prev;
      for (let r = it.next(); !r.done; r = it.next()) {
        const vertex = r.value;
        if (!prev.isclose(vertex)) {
          yield vertex;
          prev = vertex;
        }
      }
    }

    const forwardContour: Vec2[] = [];
    const backwardContour: Vec2[] = [];
    for (const [up1, down1, down2, up2] of this.faces()) {
      forwardContour.push(down1, down2);
      backwardContour.push(up1, up2);
    }

    const contour = [...merge(forwardContour)];
    contour.push(...[...merge(backwardContour)].reverse());
    return contour;
  }

  /**
   * Yields faces as SOLID, TRACE or 3DFACE entities with DXF attributes given in
   * `dxfattribs`.
   *
   * If a document is given, the doc attribute of the new entities will be set
   * and the new entities will be automatically added to the entity database of
   * that document.
   */
  *virtualEntities(
    dxftype = "TRACE",
    dxfattribs?: Record<string, unknown> | null,
    doc?: DrawingLike | null,
  ): Iterable<Quadrilateral> {
    if (!new Set(["SOLID", "TRACE", "3DFACE"]).has(dxftype)) {
      throw new TypeError(`Invalid dxftype ${dxftype}.`);
    }
    const attribs = { ...(dxfattribs ?? {}) };
    for (const face of this.faces()) {
      for (let i = 0; i < 4; i++) {
        attribs[`vtx${i}`] = face[i];
      }
      if (dxftype !== "3DFACE") {
        // weird vertex order for SOLID and TRACE
        attribs["vtx2"] = face[3];
        attribs["vtx3"] = face[2];
      }
      const entity = factory.new(dxftype, attribs, doc ?? null);
      if (doc) {
        doc.entitydb.add(entity);
      }
      yield entity as unknown as Quadrilateral;
    }
  }
}

/**
 * Linear 2D banded lines like polylines with start- and end width.
 *
 * Accepts 3D input, but z-axis is ignored.
 */
export class LinearTrace extends AbstractTrace {
  private _stations: LinearStation[] = [];
  absTol = 1e-12;

  /** PORT: `__len__`. */
  get length(): number {
    return this._stations.length;
  }

  /** PORT: `__getitem__`. */
  at(item: number): LinearStation {
    return this._stations[item]!;
  }

  /** PORT: `__iter__`. */
  *[Symbol.iterator](): IterableIterator<LinearStation> {
    yield* this._stations;
  }

  /** `true` if at least one station exist. */
  get isStarted(): boolean {
    return this._stations.length > 0;
  }

  /**
   * Add a trace station (like a vertex) at location `point`, `startWidth` is the
   * width of the next segment starting at this station, `endWidth` is the end
   * width of the next segment.
   *
   * Adding the last location again replaces the actual last location, e.g.
   * adding lines (a, b), (b, c) creates only 3 stations (a, b, c) — very
   * important to connect to/from splines.
   */
  addStation(point: UVec, startWidth: number, endWidth?: number): void {
    if (endWidth === undefined) {
      endWidth = startWidth;
    }
    const _point = new Vec2(point);
    const stations = this._stations;
    if (stations.length && stations[stations.length - 1]!.vertex.isclose(_point, 1e-9, this.absTol)) {
      // replace last station
      stations.pop();
    }
    stations.push(new LinearStation(_point, Number(startWidth), Number(endWidth)));
  }

  /**
   * Yields all faces as 4-tuples of {@link Vec2} objects.
   *
   * First and last miter is 90 degrees if the path is not closed, otherwise the
   * intersection of first and last segment is taken into account; a closed path
   * has to have explicit the same last and first vertex.
   */
  *faces(): IterableIterator<Face> {
    const stations = this._stations;
    const count = stations.length;
    if (count < 2) {
      // Two or more stations required to create faces
      return;
    }

    // Each segment has 4 offset vertices normal to the line.
    const segments: Face[] = [];
    for (let station = 0; station < count - 1; station++) {
      const startVertex = stations[station]!.vertex;
      const startWidth = stations[station]!.startWidth;
      const endWidth = stations[station]!.endWidth;
      const endVertex = stations[station + 1]!.vertex;
      // Start- and end vertex are never too close together, close stations are
      // merged in addStation().
      segments.push(_normalOffsetPoints(startVertex, endVertex, startWidth, endWidth));
    }

    const offsetRays = (segment: number): [ConstructionRay, ConstructionRay] => {
      const ray = (v1: Vec2, v2: Vec2): ConstructionRay => {
        if (v1.isclose(v2)) {
          // vertices too close to define a ray, offset ray is parallel to segment:
          const angle = stations[segment]!.vertex.sub(stations[segment + 1]!.vertex).angle;
          return new ConstructionRay(v1, null, angle);
        } else {
          return new ConstructionRay(v1, v2);
        }
      };
      const [left1, left2, right1, right2] = segments[segment]!;
      return [ray(left1, left2), ray(right1, right2)];
    };

    const intersect = (
      ray1: ConstructionRay,
      ray2: ConstructionRay,
      def: Vec2,
    ): Vec2 => {
      // check for nearly parallel rays pi/100 ~1.8 degrees
      const angle = Math.abs(ray1.direction.angleBetween(ray2.direction));
      if (angle < 0.031415 || Math.abs(Math.PI - angle) < 0.031415) {
        return def;
      }
      try {
        return ray1.intersect(ray2);
      } catch (e) {
        if (e instanceof ParallelRaysError) {
          return def;
        }
        throw e;
      }
    };

    // Path has to be explicit closed by vertices:
    const isClosed = stations[0]!.vertex.isclose(stations[count - 1]!.vertex);

    // offset rays: 1 is the upper or left of line, 2 is the lower or right
    let [offsetRay1, offsetRay2] = offsetRays(0);
    let prevOffsetRay1: ConstructionRay | null = null;
    let prevOffsetRay2: ConstructionRay | null = null;

    // Store last vertices explicit, they get modified for closed paths.
    const lastSeg = segments[segments.length - 1]!;
    let lastUp2: Vec2 = lastSeg[1];
    let lastDown2: Vec2 = lastSeg[3];

    for (let i = 0; i < segments.length; i++) {
      const [up1, up2, down1, down2] = segments[i]!;
      let vtx0: Vec2;
      let vtx1: Vec2;
      if (i === 0) {
        // Set first vertices of the first face.
        if (isClosed) {
          // Compute first two vertices as intersection of first and last segment
          const [lastOffsetRay1, lastOffsetRay2] = offsetRays(segments.length - 1);
          vtx0 = intersect(lastOffsetRay1, offsetRay1, up1);
          vtx1 = intersect(lastOffsetRay2, offsetRay2, down1);
          // Store last vertices for the closing face.
          lastUp2 = vtx0;
          lastDown2 = vtx1;
        } else {
          // Set first two vertices of the first face for an open path.
          vtx0 = up1;
          vtx1 = down1;
        }
        prevOffsetRay1 = offsetRay1;
        prevOffsetRay2 = offsetRay2;
      } else {
        // Compute first two vertices for the actual face.
        vtx0 = intersect(prevOffsetRay1!, offsetRay1, up1);
        vtx1 = intersect(prevOffsetRay2!, offsetRay2, down1);
      }

      let vtx2: Vec2;
      let vtx3: Vec2;
      if (i < segments.length - 1) {
        // Compute last two vertices for the actual face.
        const [nextOffsetRay1, nextOffsetRay2] = offsetRays(i + 1);
        vtx2 = intersect(nextOffsetRay2, offsetRay2, down2);
        vtx3 = intersect(nextOffsetRay1, offsetRay1, up2);
        prevOffsetRay1 = offsetRay1;
        prevOffsetRay2 = offsetRay2;
        offsetRay1 = nextOffsetRay1;
        offsetRay2 = nextOffsetRay2;
      } else {
        // Pickup last two vertices for the last face.
        vtx2 = lastDown2;
        vtx3 = lastUp2;
      }
      yield [vtx0, vtx1, vtx2, vtx3];
    }
  }
}

function _normalOffsetPoints(
  start: Vec2,
  end: Vec2,
  startWidth: number,
  endWidth: number,
): Face {
  const dirVector = end.sub(start).normalize();
  const ortho = dirVector.orthogonal(true);
  const offsetStart = ortho.normalize(startWidth / 2);
  const offsetEnd = ortho.normalize(endWidth / 2);
  return [
    start.add(offsetStart),
    end.add(offsetEnd),
    start.sub(offsetStart),
    end.sub(offsetEnd),
  ];
}

const _NULLVEC2 = new Vec2(0, 0);

/**
 * 2D banded curves like arcs or splines with start- and end width.
 *
 * Represents always only one curved entity and all miter of curve segments are
 * perpendicular to curve tangents.
 *
 * Accepts 3D input, but z-axis is ignored.
 */
export class CurvedTrace extends AbstractTrace {
  private _stations: CurveStation[] = [];

  /** PORT: `__len__`. */
  get length(): number {
    return this._stations.length;
  }

  /** PORT: `__getitem__`. */
  at(item: number): CurveStation {
    return this._stations[item]!;
  }

  /** PORT: `__iter__`. */
  *[Symbol.iterator](): IterableIterator<CurveStation> {
    yield* this._stations;
  }

  /** Create curved trace from a B-spline. */
  static fromSpline(
    spline: BSpline,
    startWidth: number,
    endWidth: number,
    segments: number,
  ): CurvedTrace {
    const curveTrace = new CurvedTrace();
    const count = segments + 1;
    const t = linspace(0, spline.maxT, count);
    const widths = linspace(startWidth, endWidth, count);
    let i = 0;
    for (const derivatives of spline.derivatives(t, 1)) {
      const point = derivatives[0]!;
      const derivative = derivatives[1]!;
      const normal = new Vec2(derivative).orthogonal(true);
      curveTrace._append(new Vec2(point), normal, widths[i]!);
      i++;
    }
    return curveTrace;
  }

  /**
   * Create curved trace from an arc.
   *
   * @param segments count of segments for full circle (360 degree) approximation,
   *   partial arcs have proportional less segments, but at least 3
   */
  static fromArc(
    arc: ConstructionArc,
    startWidth: number,
    endWidth: number,
    segments = 64,
  ): CurvedTrace {
    if (arc.radius <= 0) {
      throw new Error(`Invalid radius: ${arc.radius}.`);
    }
    const curveTrace = new CurvedTrace();
    const count = Math.max(Math.ceil((arc.angleSpan / 360.0) * segments), 3) + 1;
    const center = new Vec2(arc.center);
    const widths = linspace(startWidth, endWidth, count);
    let i = 0;
    for (const point of arc.vertices(arc.angles(count))) {
      curveTrace._append(point, point.sub(center), widths[i]!);
      i++;
    }
    return curveTrace;
  }

  private _append(point: Vec2, normal: Vec2, width: number): void {
    let _normal = normal;
    if (_NULLVEC2.isclose(_normal)) {
      _normal = _NULLVEC2;
    } else {
      _normal = _normal.normalize(width / 2);
    }
    this._stations.push(new CurveStation(point.add(_normal), point.sub(_normal)));
  }

  /** Yields all faces as 4-tuples of {@link Vec2} objects. */
  *faces(): IterableIterator<Face> {
    const count = this._stations.length;
    if (count < 2) {
      // Two or more stations required to create faces
      return;
    }
    let vtx0: Vec2 | null = null;
    let vtx1: Vec2 | null = null;
    for (const station of this._stations) {
      const vtx2 = station.vertex0;
      const vtx3 = station.vertex1;
      if (vtx0 === null) {
        vtx0 = vtx3;
        vtx1 = vtx2;
        continue;
      }
      yield [vtx0, vtx1!, vtx2, vtx3];
      vtx0 = vtx3;
      vtx1 = vtx2;
    }
  }
}

/**
 * Determine if a vertex should be included in rendering based on its flags.
 *
 * According to the DXF specification:
 * - Flag 0: Straight-segment vertex (include)
 * - Flag 1: Extra curve-fit vertex (exclude - auto-generated)
 * - Flag 2: Curve-fit tangent vertex (include - carries tangent info)
 * - Flag 8: Spline-vertex (fit-point) for 2D spline (include)
 * - Flag 16: Spline-frame control point (exclude - internal calculation only)
 */
export function shouldIncludeVertexForRendering(vertexFlags: number): boolean {
  // Exclude extra vertices created by curve-fitting (flag 1)
  if (vertexFlags & VTX_EXTRA_VERTEX_CREATED) {
    return false;
  }
  // Exclude spline frame control points (flag 16)
  if (vertexFlags & VTX_SPLINE_FRAME_CONTROL_POINT) {
    return false;
  }
  // Include all other vertex types:
  // - Flag 0: Regular straight-segment vertices
  // - Flag 2: Curve-fit tangent vertices (carry tangent direction)
  // - Flag 8: Spline fit-points
  return true;
}

// PORT: structural LWPOLYLINE / 2D POLYLINE surfaces used by `from_polyline`.
interface LWPolylineLike {
  dxftype(): string;
  lwpoints: Iterable<readonly [number, number, number, number, number]>;
  closed: boolean;
  dxf: { const_width: number };
}
interface PolylineVertexLike {
  dxf: {
    get(key: string, def?: unknown): unknown;
    hasattr(key: string): boolean;
    location: UVec;
    start_width: number;
    end_width: number;
    bulge: number;
  };
}
interface PolylineLike {
  dxftype(): string;
  is2dPolyline: boolean;
  isClosed: boolean;
  vertices: PolylineVertexLike[];
  dxf: { default_start_width: number; default_end_width: number };
}

/**
 * Sequence of 2D banded lines like polylines with start- and end width or curves
 * with start- and end width.
 *
 * Accepts 3D input, but z-axis is ignored. The {@link TraceBuilder} is a 2D only
 * object and uses only the OCS coordinates.
 */
export class TraceBuilder {
  private _traces: AbstractTrace[] = [];
  absTol = 1e-12;

  /** PORT: `__len__`. */
  get length(): number {
    return this._traces.length;
  }

  /** PORT: `__getitem__`. */
  at(item: number): AbstractTrace {
    return this._traces[item]!;
  }

  /** PORT: `__iter__`. */
  *[Symbol.iterator](): IterableIterator<AbstractTrace> {
    yield* this._traces;
  }

  /** Append a new trace. */
  append(trace: AbstractTrace): void {
    this._traces.push(trace);
  }

  /** Yields all faces as 4-tuples of {@link Vec2} objects in OCS. */
  *faces(): IterableIterator<Face> {
    for (const trace of this._traces) {
      yield* trace.faces();
    }
  }

  /** Yields all faces as 4-tuples of {@link Vec3} objects in WCS. */
  *facesWcs(ocs: OCS, elevation: number): IterableIterator<Vec3[]> {
    for (const face of this.faces()) {
      yield [...ocs.pointsToWcs(face.map((v) => new Vec3(v.x, v.y, elevation)))];
    }
  }

  /** Yields for each sub-trace a single polygon as sequence of {@link Vec2} in OCS. */
  *polygons(): IterableIterator<Polygon> {
    for (const trace of this._traces) {
      yield trace.polygon();
    }
  }

  /** Yields for each sub-trace a single polygon as sequence of {@link Vec3} in WCS. */
  *polygonsWcs(ocs: OCS, elevation: number): IterableIterator<Vec3[]> {
    for (const trace of this._traces) {
      yield [...ocs.pointsToWcs(trace.polygon().map((v) => new Vec3(v.x, v.y, elevation)))];
    }
  }

  /**
   * Yields faces as SOLID, TRACE or 3DFACE entities with DXF attributes given in
   * `dxfattribs`.
   *
   * The {@link TraceBuilder} is a 2D only object and uses only the OCS coordinates.
   */
  *virtualEntities(
    dxftype = "TRACE",
    dxfattribs?: Record<string, unknown> | null,
    doc?: DrawingLike | null,
  ): Iterable<Quadrilateral> {
    for (const trace of this._traces) {
      yield* trace.virtualEntities(dxftype, dxfattribs, doc);
    }
  }

  /** Close multi traces by merging first and last trace, if linear traces. */
  close(): void {
    const traces = this._traces;
    if (traces.length < 2) {
      return;
    }
    if (traces[0] instanceof LinearTrace && traces[traces.length - 1] instanceof LinearTrace) {
      const first = traces.shift() as LinearTrace;
      const last = traces[traces.length - 1] as LinearTrace;
      for (const station of first) {
        last.addStation(station.vertex, station.startWidth, station.endWidth);
      }
    }
  }

  /**
   * Create a complete trace from a LWPOLYLINE or a 2D POLYLINE entity; the trace
   * consists of multiple sub-traces if bulge values are present. Uses only the
   * OCS coordinates.
   *
   * @param segments count of segments for bulge approximation (for a full circle),
   *   partial arcs have proportional less segments, but at least 3
   */
  static fromPolyline(polyline: DXFGraphic, segments = 64): TraceBuilder {
    const dxftype = (polyline as unknown as { dxftype(): string }).dxftype();
    // points: [location: Vec2, startWidth, endWidth, bulge]
    const points: [Vec2, number, number, number][] = [];
    let closed: boolean;

    if (dxftype === "LWPOLYLINE") {
      const lw = polyline as unknown as LWPolylineLike;
      const constWidth = lw.dxf.const_width;
      for (const [x, y, sw, ew, bulge] of lw.lwpoints) {
        const location = new Vec2(x, y);
        let startWidth = sw;
        let endWidth = ew;
        if (constWidth) {
          // This is AutoCAD behavior, BricsCAD uses const width only for missing
          // width values.
          startWidth = constWidth;
          endWidth = constWidth;
        }
        points.push([location, startWidth, endWidth, bulge]);
      }
      closed = lw.closed;
    } else if (dxftype === "POLYLINE") {
      const pl = polyline as unknown as PolylineLike;
      if (!pl.is2dPolyline) {
        throw new TypeError("2D POLYLINE required");
      }
      closed = pl.isClosed;
      const defaultStartWidth = pl.dxf.default_start_width;
      const defaultEndWidth = pl.dxf.default_end_width;

      const filteredVertices = pl.vertices.filter((vertex) =>
        shouldIncludeVertexForRendering((vertex.dxf.get("flags", 0) as number) ?? 0),
      );
      for (const vertex of filteredVertices) {
        const location = new Vec2(vertex.dxf.location);
        const startWidth = vertex.dxf.hasattr("start_width")
          ? vertex.dxf.start_width
          : defaultStartWidth;
        const endWidth = vertex.dxf.hasattr("end_width")
          ? vertex.dxf.end_width
          : defaultEndWidth;
        const bulge = vertex.dxf.bulge;
        points.push([location, startWidth, endWidth, bulge]);
      }
    } else {
      throw new TypeError(`Invalid DXF type ${dxftype}`);
    }

    if (closed && !points[0]![0].isclose(points[points.length - 1]![0])) {
      // close polyline explicit
      points.push(points[0]!);
    }

    const trace = new TraceBuilder();
    let storeBulge = 0.0;
    let storeStartWidth = 0.0;
    let storeEndWidth = 0.0;
    let storePoint: Vec2 | null = null;

    let linearTrace = new LinearTrace();
    for (const [point, startWidth, endWidth, bulge] of points) {
      if (storeBulge !== 0.0) {
        const [center, startAngle, endAngle, radius] = bulgeToArc(
          storePoint!,
          point,
          storeBulge,
        );
        if (radius > 0) {
          const arc = new ConstructionArc(
            center,
            radius,
            degrees(startAngle),
            degrees(endAngle),
            true,
          );
          let sw: number;
          let ew: number;
          if (arc.startPoint.isclose(point)) {
            sw = storeEndWidth;
            ew = storeStartWidth;
          } else {
            ew = storeEndWidth;
            sw = storeStartWidth;
          }
          trace.append(CurvedTrace.fromArc(arc, sw, ew, segments));
        }
        storeBulge = 0.0;
      }

      if (bulge !== 0.0) {
        // arc from prev_point to point
        if (linearTrace.isStarted) {
          linearTrace.addStation(point, startWidth, endWidth);
          trace.append(linearTrace);
          linearTrace = new LinearTrace();
        }
        storeBulge = bulge;
        storeStartWidth = startWidth;
        storeEndWidth = endWidth;
        storePoint = point;
        continue;
      }

      linearTrace.addStation(point, startWidth, endWidth);
    }
    if (linearTrace.isStarted) {
      trace.append(linearTrace);
    }

    if (closed && trace.length > 1) {
      // This is required for traces with multiple paths to create the correct
      // miter at the closing point. (only linear to linear trace).
      trace.close();
    }
    return trace;
  }
}
