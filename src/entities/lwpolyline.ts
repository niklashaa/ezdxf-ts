// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/lwpolyline.py — the `LWPolyline` DXF entity and its
// packed vertex store `LWPolylinePoints`. See CONVENTIONS.md and
// docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Packed vertex storage — `LWPolylinePoints` extends `VertexArray` with
//   `VERTEX_SIZE = 5`; each row is `[x, y, start_width, end_width, bulge]`
//   (VertexArray stores rows as `number[][]`, see packedtags.ts).
// * The `count` DXFAttr (group code 90) is a callback attribute
//   (`xtype = XType.callback`, `getter = "__len__"`). Reading `entity.dxf.count`
//   routes through DXFNamespace's callback path, which invokes `entity.__len__()`
//   — so `__len__()` is kept as a real callable method (in addition to the
//   CONVENTIONS `length` getter used for the `len()` protocol). `count` has no
//   setter, so assigning `entity.dxf.count = x` raises DXFAttributeError
//   ("invalid setter"), matching upstream (count is read-only).
// * Sequence protocol per CONVENTIONS: `__len__`→`length` getter, `__iter__`→
//   `[Symbol.iterator]`, `__getitem__`→`at`, `__setitem__`→`setItem`,
//   `__delitem__`→`delItem`.
// * `points()` is a Python `@contextmanager`; TS has no `with`, so it is ported
//   as a callback-taking method (mirrors the xdata.ts context-manager ports).
// * virtual_entities / explode need render/explode (phase 5) → they throw.
// ============================================================================

import { Vec3, Matrix44, Z_AXIS, OCSTransform, NonUniformScalingError } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { isNotNullVector } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import {
  SUBCLASS_MARKER,
  DXF2000,
  LWPOLYLINE_CLOSED,
  DXFStructureError,
} from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag, DXFVertex } from "../lldxf/types.js";
import { VertexArray } from "../lldxf/packedtags.js";
import { Slice } from "../tools/indexing.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, base_class, SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import * as factory from "./factory.js";
import { virtualLwpolylineEntities } from "../render/polylineRenderer.js";
import { explodeEntity } from "../explode.js";
import type { EntityQuery } from "../query.js";

export { LWPolyline, FORMAT_CODES };

/** A point tuple `(x, y, start_width, end_width, bulge)`. */
export type LWPointType = readonly [number, number, number, number, number];

const FORMAT_CODES: ReadonlySet<string> = new Set("xysebv");
const DEFAULT_FORMAT = "xyseb";
const LWPOINTCODES: ReadonlySet<number> = new Set([10, 20, 40, 41, 42]);

// Order does matter:
// If tag 90 is not the first TAG, AutoCAD does not close the polyline, when the
// `close` flag is set.
export const acdb_lwpolyline: DefSubclass = new DefSubclass("AcDbPolyline", {
  // Count always returns the actual length:
  count: new DXFAttr(90, { xtype: XType.callback, getter: "__len__" }),
  // Elevation: OCS z-axis value for all vertices:
  elevation: new DXFAttr(38, { default: 0, optional: true }),
  // Thickness can be negative!
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  // Flags:
  // 1 = Closed
  // 128 = Plinegen
  flags: new DXFAttr(70, { default: 0 }),
  // Const width: DXF reference error - AutoCAD uses just const width if not 0,
  // for all line segments.
  const_width: new DXFAttr(43, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 10, 20 : Vertex x, y
  // 91: vertex identifier ???
  // 40, 41, 42: start width, end width, bulge
});

const acdb_lwpolyline_group_codes = groupCodeMapping(acdb_lwpolyline);

/** DXF LWPOLYLINE entity. */
class LWPolyline extends DXFGraphic {
  static override DXFTYPE = "LWPOLYLINE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_lwpolyline);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  lwpoints: LWPolylinePoints;

  constructor() {
    super();
    this.lwpoints = new LWPolylinePoints();
  }

  /** Copy lwpoints. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity.lwpoints = this.lwpoints.clone() as LWPolylinePoints;
  }

  /**
   * Adds subclass processing for AcDbPolyline, requires previous base class
   * and AcDbEntity processing by parent class.
   */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      let tags = processor.subclassByIndex(2);
      if (tags) {
        tags = this.loadVertices(tags);
        processor.fastLoadDxfattribs(dxf, acdb_lwpolyline_group_codes, tags, {
          recover: true,
        });
      } else {
        throw new DXFStructureError(
          `missing 'AcDbPolyline' subclass in LWPOLYLINE(#${dxf.handle})`,
        );
      }
    }
    return dxf;
  }

  loadVertices(tags: Tags): Tags {
    const [points, unprocessedTags] = LWPolylinePoints.fromTags(tags);
    this.lwpoints = points;
    return unprocessedTags;
  }

  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    // Returns True if entity should be exported
    // Do not export polylines without vertices
    return this.lwpoints.length > 0;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_lwpolyline.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "count",
      "flags",
      "const_width",
      "elevation",
      "thickness",
    ]);
    tagwriter.writeTags(new Tags(this.lwpoints.dxftags()));
    this.dxf.exportDxfAttribs(tagwriter, "extrusion");
  }

  /**
   * Get/set closed state of polyline. A closed polyline has a connection
   * segment from the last vertex to the first vertex.
   */
  get closed(): boolean {
    return this.getFlagState(LWPOLYLINE_CLOSED);
  }

  set closed(status: boolean) {
    this.setFlagState(LWPOLYLINE_CLOSED, status);
  }

  /**
   * Get closed state of LWPOLYLINE. Compatibility interface to `Polyline`.
   */
  get isClosed(): boolean {
    return this.getFlagState(LWPOLYLINE_CLOSED);
  }

  /** Set closed state of LWPOLYLINE. Compatibility interface to `Polyline`. */
  close(state = true): void {
    this.closed = state;
  }

  /** Returns `true` if LWPOLYLINE has an arc segment. */
  get hasArc(): boolean {
    for (const [, , , , b] of this.lwpoints) {
      if (b) {
        return true;
      }
    }
    return false;
  }

  /**
   * Returns `true` if LWPOLYLINE has any segment with width attributes or the
   * DXF attribute const_width is not 0.
   */
  get hasWidth(): boolean {
    if (this.dxf.hasattr("const_width")) {
      // 'const_width' overrides all individual start- or end width settings.
      // The DXF reference claims the opposite, but that is simply not true.
      return (this.dxf.const_width as number) !== 0.0;
    }
    for (const [, , s, e] of this.lwpoints) {
      if (s || e) {
        return true;
      }
    }
    return false;
  }

  /** Returns count of polyline points. */
  get length(): number {
    return this.lwpoints.length;
  }

  /**
   * PORT: Python `__len__`. Kept as a callable because the `count` callback
   * DXFAttr's getter is the string "__len__".
   */
  __len__(): number {
    return this.lwpoints.length;
  }

  /** Returns iterable of tuples (x, y, start_width, end_width, bulge). */
  *[Symbol.iterator](): IterableIterator<LWPointType> {
    for (const p of this.lwpoints) {
      yield p as unknown as LWPointType;
    }
  }

  /**
   * Returns point at position `index` as (x, y, start_width, end_width, bulge)
   * tuple. start_width, end_width and bulge is 0 if not present. Point format is
   * fixed as "xyseb". All coordinates in OCS.
   */
  at(index: number): LWPointType {
    return this.lwpoints.at(index) as unknown as LWPointType;
  }

  /**
   * Set point at position `index` as (x, y, [start_width, [end_width, [bulge]]])
   * tuple. If start_width or end_width is 0 or left off the default width value
   * is used. If the bulge value is left off, bulge is 0 by default (straight
   * line). Point format is fixed as "xyseb". All coordinates in OCS.
   */
  setItem(index: number, value: readonly number[]): void {
    this.lwpoints.setItem(index, compileArray(value));
  }

  /** Delete point at position `index`, supports extended slicing. */
  delItem(index: number | Slice): void {
    this.lwpoints.delItem(index);
  }

  /**
   * Returns iterable of all polyline points as (x, y) tuples in OCS
   * (`dxf.elevation` is the z-axis value).
   */
  *vertices(): IterableIterator<readonly [number, number]> {
    for (const point of this) {
      yield [point[0], point[1]];
    }
  }

  /** Returns iterable of all polyline points as Vec3(x, y, z) in WCS. */
  *verticesInWcs(): IterableIterator<Vec3> {
    const ocs = this.ocs();
    const elevation = this.getDxfAttrib("elevation", 0.0) as number;
    for (const [x, y] of this.vertices()) {
      yield ocs.toWcs(new Vec3(x, y, elevation));
    }
  }

  /** Returns iterable of all polyline points as Vec3(x, y, z) in OCS. */
  *verticesInOcs(): IterableIterator<Vec3> {
    const elevation = this.getDxfAttrib("elevation", 0.0) as number;
    for (const [x, y] of this.vertices()) {
      yield new Vec3(x, y, elevation);
    }
  }

  /**
   * Append `point` to polyline, `format` specifies a user defined point format.
   * All coordinates in OCS.
   */
  append(point: readonly number[], format: string = DEFAULT_FORMAT): void {
    this.lwpoints.append(point, format);
  }

  /**
   * Insert new point in front of position `pos`, `format` specifies a user
   * defined point format. All coordinates in OCS.
   */
  insert(pos: number, point: readonly number[], format: string = DEFAULT_FORMAT): void {
    const data = compileArray(point, format);
    this.lwpoints.insert(pos, data);
  }

  /**
   * Append new `points` to polyline, `format` specifies a user defined point
   * format. All coordinates in OCS.
   */
  appendPoints(points: Iterable<readonly number[]>, format: string = DEFAULT_FORMAT): void {
    for (const point of points) {
      this.lwpoints.append(point, format);
    }
  }

  /**
   * PORT: Python `@contextmanager points(format)`. Runs `callback` with a plain
   * list of points (per the format string), then writes the (possibly mutated)
   * list back via {@link setPoints}. All coordinates in OCS.
   */
  points(callback: (points: number[][]) => void, format: string = DEFAULT_FORMAT): void {
    const points = this.getPoints(format);
    callback(points);
    this.setPoints(points, format);
  }

  /**
   * Returns all points as list of tuples, `format` specifies a user defined
   * point format. All points in OCS (`dxf.elevation` is the z-axis value).
   */
  getPoints(format: string = DEFAULT_FORMAT): number[][] {
    const result: number[][] = [];
    for (const p of this.lwpoints) {
      result.push(formatPoint(p, format));
    }
    return result;
  }

  /** Remove all points and append new `points`. All coordinates in OCS. */
  setPoints(points: Iterable<readonly number[]>, format: string = DEFAULT_FORMAT): void {
    this.lwpoints.clear();
    this.appendPoints(points, format);
  }

  /** Remove all points. */
  clear(): void {
    this.lwpoints.clear();
  }

  /**
   * Transform the LWPOLYLINE entity by transformation matrix `m` inplace.
   *
   * A non-uniform scaling is not supported if the entity contains circular arc
   * segments (bulges).
   *
   * @throws {NonUniformScalingError} for non-uniform scaling of entity
   *   containing circular arc segments (bulges)
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const ocs = new OCSTransform(this.dxf.extrusion as Vec3, m);
    if (!ocs.scaleUniform && this.hasArc) {
      throw new NonUniformScalingError(
        "LWPOLYLINE containing arcs (bulges) does not support non uniform scaling",
      );
      // The caller function has to catch this exception and explode the
      // LWPOLYLINE into LINE and ELLIPSE entities.
    }
    const vertices: Vec3[] = [];
    for (const v of this.verticesInOcs()) {
      vertices.push(ocs.transformVertex(v));
    }
    const lwpoints: number[][] = [];
    let i = 0;
    for (const p of this.lwpoints) {
      const v = vertices[i++]!;
      // assume a uniform scaling!
      const startWidth = ocs.transformWidth(p[2]!);
      const endWidth = ocs.transformWidth(p[3]!);
      const bulge = p[4]!;
      lwpoints.push([v.x, v.y, startWidth, endWidth, bulge]);
    }
    this.setPoints(lwpoints);

    // All new OCS vertices must have the same z-axis, which is the elevation of
    // the polyline:
    if (vertices.length) {
      dxf.elevation = vertices[0]!.z;
    }

    if (dxf.hasattr("const_width")) {
      // assume a uniform scaling!
      dxf.const_width = ocs.transformWidth(dxf.const_width as number);
    }

    if (dxf.hasattr("thickness")) {
      dxf.thickness = ocs.transformThickness(dxf.thickness as number);
    }
    dxf.extrusion = ocs.newExtrusion;
    this.postTransform(m);
    return this;
  }

  /**
   * Yields the graphical representation of LWPOLYLINE as virtual DXF primitives
   * (LINE or ARC).
   */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    for (const e of virtualLwpolylineEntities(this)) {
      (e as unknown as DXFGraphic).setSourceOfCopy(this);
      yield e as unknown as DXFGraphic;
    }
  }

  /**
   * Explode the LWPOLYLINE entity as DXF primitives (LINE or ARC) into the
   * target layout, if the target layout is undefined, the target layout is the
   * layout of the source entity. This method destroys the source entity.
   */
  explode(targetLayout?: unknown): EntityQuery {
    return explodeEntity(
      this as unknown as DXFGraphic,
      (targetLayout as never) ?? null,
    );
  }
}

// PORT: `LWPolylinePoints.from_tags` has an incompatible signature (returns a
// `[points, unprocessed_tags]` tuple, not a bare VertexArray); upstream marks it
// with `# type: ignore`. TS reports the static-side mismatch on the class
// declaration, so the suppression lives here.
// @ts-expect-error incompatible static `fromTags` override (mirrors upstream).
export class LWPolylinePoints extends VertexArray {
  static override VERTEX_SIZE = 5;
  static VERTEX_CODE = 10;
  static START_WIDTH_CODE = 40;
  static END_WIDTH_CODE = 41;
  static BULGE_CODE = 42;

  /** Setup point array from tags. */
  static override fromTags(tags: Iterable<DXFTag>): [LWPolylinePoints, Tags] {
    const startWidthCode = LWPolylinePoints.START_WIDTH_CODE;
    const endWidthCode = LWPolylinePoints.END_WIDTH_CODE;
    const bulgeCode = LWPolylinePoints.BULGE_CODE;

    const buildVertex = (point: number[], attribs: Map<number, number>): number[] => {
      point.push(attribs.get(startWidthCode) ?? 0);
      point.push(attribs.get(endWidthCode) ?? 0);
      point.push(attribs.get(bulgeCode) ?? 0);
      return point;
    };

    const unprocessedTags = new Tags();
    const vertices: number[][] = [];
    let point: number[] | null = null;
    let attribs = new Map<number, number>();
    for (const tag of tags) {
      if (LWPOINTCODES.has(tag.code)) {
        if (tag.code === 10) {
          if (point !== null) {
            vertices.push(buildVertex(point, attribs));
          }
          // just use x- and y-axis
          point = (tag.value as readonly number[]).slice(0, 2);
          attribs = new Map();
        } else {
          attribs.set(tag.code, tag.value as number);
        }
      } else {
        unprocessedTags.push(tag);
      }
    }
    if (point !== null) {
      vertices.push(buildVertex(point, attribs));
    }
    return [new LWPolylinePoints(vertices), unprocessedTags];
  }

  override append(point: readonly number[], format: string = DEFAULT_FORMAT): void {
    super.append(compileArray(point, format));
  }

  *dxftags(): IterableIterator<DXFTag> {
    const ctor = this.constructor as typeof LWPolylinePoints;
    for (const point of this) {
      const [x, y, startWidth, endWidth, bulge] = point;
      yield new DXFVertex(ctor.VERTEX_CODE, [x!, y!]);
      if (startWidth || endWidth) {
        // Export always start- and end width together,
        // required for BricsCAD but not AutoCAD!
        yield new DXFTag(ctor.START_WIDTH_CODE, startWidth);
        yield new DXFTag(ctor.END_WIDTH_CODE, endWidth);
      }
      if (bulge) {
        yield new DXFTag(ctor.BULGE_CODE, bulge);
      }
    }
  }
}

/**
 * Reformat point components.
 *
 * Format codes:
 *   - `x` = x-coordinate
 *   - `y` = y-coordinate
 *   - `s` = start width
 *   - `e` = end width
 *   - `b` = bulge value
 *   - `v` = (x, y) as tuple
 */
export function formatPoint(
  point: readonly number[],
  format = "xyseb",
): number[] {
  const [x, y, s, e, b] = point;
  const v: [number, number] = [x!, y!];
  const vars: Record<string, number | readonly number[]> = {
    x: x!,
    y: y!,
    s: s!,
    e: e!,
    b: b!,
    v,
  };
  const result: (number | readonly number[])[] = [];
  for (const code of format.toLowerCase()) {
    if (FORMAT_CODES.has(code)) {
      result.push(vars[code]!);
    }
  }
  // PORT: the 'v' format code yields a nested (x, y) tuple; callers using the
  // default "xyseb" get a flat number[].
  return result as number[];
}

/**
 * Gather point components from input data.
 *
 * Format codes:
 *   - `x` = x-coordinate
 *   - `y` = y-coordinate
 *   - `s` = start width
 *   - `e` = end width
 *   - `b` = bulge value
 *   - `v` = (x, y [,z]) tuple (z-axis is ignored)
 *
 * Returns `[x, y, start_width, end_width, bulge]`.
 */
export function compileArray(
  data: readonly (number | readonly number[])[],
  format = "xyseb",
): number[] {
  const a = [0, 0, 0, 0, 0];
  const codes = [...format.toLowerCase()].filter((code) => FORMAT_CODES.has(code));
  const n = Math.min(codes.length, data.length);
  for (let i = 0; i < n; i++) {
    const code = codes[i]!;
    const value = data[i]!;
    if (code === "v") {
      const vertex = new Vec3(value as UVec);
      a[0] = vertex.x;
      a[1] = vertex.y;
    } else {
      a["xyseb".indexOf(code)] = value as number;
    }
  }
  return a;
}

// PORT: `@register_entity` (mirrors upstream lwpolyline.py). See the module-end
// registration pattern in dxfgfx.ts (SeqEnd).
factory.registerEntity(LWPolyline as unknown as typeof DXFEntity);
