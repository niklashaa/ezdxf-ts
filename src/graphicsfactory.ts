// Copyright (c) 2013-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/graphicsfactory.py — the `CreatorInterface`, the mix-in that
// gives layouts their `add_*` factory methods. See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W6).
//
// ============================================================================
// PORT SCOPE (per PLAN_DOCUMENT wave W6)
// ----------------------------------------------------------------------------
// This is a MINIMAL port: only `new_entity` / `add_entity` plus the `add_*`
// methods for entities already ported (LINE, POINT, CIRCLE, ARC, TEXT,
// SOLID/TRACE/3DFACE, SHAPE, LWPOLYLINE) are implemented faithfully. Every other
// `add_*` method (add_spline, add_insert, add_dimension, add_ellipse, …) throws
// `Error("PORT: needs <entity>, phase 5")` so unported call paths fail loudly.
// The dimension helpers, mtext-column helpers, blockref/attdef helpers and ACIS
// helpers are all in that deferred set.
//
// PORT — `Drawing`: the concrete `Drawing` document lands in the next wave; `doc`
// is typed against the structural `DrawingLike` interface defined and exported
// here. This is the single place other layout modules import `DrawingLike` from;
// the document agent builds `Drawing` to satisfy it.
// ============================================================================

import { DXFVersionError, DXF2000 } from "./lldxf/const.js";
import { Vec3 } from "./math/index.js";
import type { UVec } from "./math/index.js";
import * as factory from "./entities/factory.js";
import type { EntityDB } from "./entitydb.js";
import type {
  DXFGraphic,
  Point,
  Line,
  Circle,
  Arc,
  Text,
  Solid,
  Trace,
  Face3d,
  Shape,
  LWPolyline,
  BlockRecord,
  Dictionary,
} from "./entities/index.js";
import type { ObjectsSection } from "./sections/objects.js";
import type { HeaderSection } from "./sections/header.js";
import type { TablesSection } from "./sections/tables.js";
import type { BlockRecordTable } from "./sections/table.js";

// ---------------------------------------------------------------------------
// Structural `Drawing` surface (phase-4 W6). The real `Drawing` (document.ts,
// next wave) implements this interface. Only the members reached by the ported
// layout/graphics-factory code are listed. `blocks` is the not-yet-ported
// `BlocksSection` (W7) and is typed structurally.
// ---------------------------------------------------------------------------

/** PORT: structural view of a `BlockLayout` (layouts/blocklayout.ts). */
export interface BlockLayoutLike {
  blockRecord: BlockRecord;
  readonly blockRecordHandle: string | null;
}

/** PORT: structural view of the `BlocksSection` (sections/blocks.ts). */
export interface BlocksLike {
  // PORT: quoted so this is a method named "new", not a construct signature.
  "new"(
    name: string,
    basePoint?: UVec,
    dxfattribs?: Record<string, unknown>,
  ): BlockLayoutLike;
  get(name: string): BlockLayoutLike | null;
  /** PORT: Python `name in blocks`. */
  has(name: string): boolean;
  renameBlock(oldName: string, newName: string): void;
  deleteBlock(name: string, opts?: { safe?: boolean }): void;
}

/** Structural `Drawing` document surface used by the layout system. */
export interface DrawingLike {
  dxfversion: string;
  isLoading: boolean;
  entitydb: EntityDB;
  rootdict: Dictionary;
  objects: ObjectsSection;
  tables: TablesSection;
  block_records: BlockRecordTable;
  blocks: BlocksLike;
  header: HeaderSection;
}

export class CreatorInterface {
  doc: DrawingLike;

  constructor(doc: DrawingLike) {
    this.doc = doc;
  }

  get dxfversion(): string {
    return this.doc.dxfversion;
  }

  get isActivePaperspace(): boolean {
    return false;
  }

  /**
   * Create entity in drawing database and add entity to the entity space.
   *
   * @param type_ DXF type string, like "LINE", "CIRCLE" or "LWPOLYLINE"
   * @param dxfattribs DXF attributes for the new entity
   */
  newEntity(type_: string, dxfattribs: Record<string, unknown>): DXFGraphic {
    const entity = factory.createDbEntry(
      type_,
      dxfattribs,
      this.doc as unknown as factory.DrawingLike,
    );
    this.addEntity(entity as unknown as DXFGraphic);
    return entity as unknown as DXFGraphic;
  }

  addEntity(_entity: DXFGraphic): void {
    // abstract: overridden by BaseLayout / VirtualLayout
  }

  /** Add a `Point` entity at `location`. */
  addPoint(location: UVec, dxfattribs?: Record<string, unknown>): Point {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["location"] = new Vec3(location);
    return this.newEntity("POINT", attribs) as unknown as Point;
  }

  /** Add a `Line` entity from `start` to `end`. */
  addLine(
    start: UVec,
    end: UVec,
    dxfattribs?: Record<string, unknown>,
  ): Line {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["start"] = new Vec3(start);
    attribs["end"] = new Vec3(end);
    return this.newEntity("LINE", attribs) as unknown as Line;
  }

  /** Add a `Circle` entity. */
  addCircle(
    center: UVec,
    radius: number,
    dxfattribs?: Record<string, unknown>,
  ): Circle {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["center"] = new Vec3(center);
    attribs["radius"] = radius;
    return this.newEntity("CIRCLE", attribs) as unknown as Circle;
  }

  // PORT: add_ellipse needs the ELLIPSE entity (phase 5).
  addEllipse(
    _center: UVec,
    _majorAxis: UVec = [1, 0, 0],
    _ratio = 1,
    _startParam = 0,
    _endParam: number = Math.PI * 2,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs ELLIPSE, phase 5");
  }

  /**
   * Add an `Arc` entity. The arc goes from `startAngle` to `endAngle` in
   * counter-clockwise direction by default, set `isCounterClockwise` to `false`
   * for clockwise orientation.
   */
  addArc(
    center: UVec,
    radius: number,
    startAngle: number,
    endAngle: number,
    isCounterClockwise = true,
    dxfattribs?: Record<string, unknown>,
  ): Arc {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["center"] = new Vec3(center);
    attribs["radius"] = radius;
    if (isCounterClockwise) {
      attribs["start_angle"] = startAngle;
      attribs["end_angle"] = endAngle;
    } else {
      attribs["start_angle"] = endAngle;
      attribs["end_angle"] = startAngle;
    }
    return this.newEntity("ARC", attribs) as unknown as Arc;
  }

  /**
   * Add a `Solid` entity, `points` is an iterable of 3 or 4 points.
   *
   * The last two vertices are in reversed order: a square has the vertex order
   * 0-1-3-2.
   */
  addSolid(
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): Solid {
    return this._addQuadrilateral("SOLID", points, dxfattribs) as unknown as Solid;
  }

  /**
   * Add a `Trace` entity, `points` is an iterable of 3 or 4 points.
   *
   * The last two vertices are in reversed order: a square has the vertex order
   * 0-1-3-2.
   */
  addTrace(
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): Trace {
    return this._addQuadrilateral("TRACE", points, dxfattribs) as unknown as Trace;
  }

  /**
   * Add a `3DFace` entity, `points` is an iterable of 3 or 4 points.
   *
   * In contrast to SOLID and TRACE, the last two vertices are in regular order:
   * a square has the vertex order 0-1-2-3.
   */
  add3dface(
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): Face3d {
    return this._addQuadrilateral("3DFACE", points, dxfattribs) as unknown as Face3d;
  }

  /** Add a `Text` entity, see also `Textstyle`. */
  addText(
    text: string,
    opts: {
      height?: number;
      rotation?: number;
      dxfattribs?: Record<string, unknown>;
    } = {},
  ): Text {
    const attribs = { ...(opts.dxfattribs ?? {}) };
    attribs["text"] = String(text);
    if (opts.height != null) {
      attribs["height"] = opts.height;
    }
    if (opts.rotation != null) {
      attribs["rotation"] = opts.rotation;
    }
    if (!("insert" in attribs)) {
      attribs["insert"] = new Vec3();
    }
    return this.newEntity("TEXT", attribs) as unknown as Text;
  }

  // PORT: add_blockref needs the INSERT entity (phase 5).
  addBlockref(
    _name: string,
    _insert: UVec,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs INSERT, phase 5");
  }

  // PORT: add_auto_blockref needs INSERT/ATTRIB entities (phase 5).
  addAutoBlockref(
    _name: string,
    _insert: UVec,
    _values: Record<string, string>,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs INSERT/ATTRIB, phase 5");
  }

  // PORT: add_attdef needs the ATTDEF entity (phase 5).
  addAttdef(
    _tag: string,
    _insert: UVec = [0, 0],
    _text = "",
    _opts?: {
      height?: number;
      rotation?: number;
      dxfattribs?: Record<string, unknown>;
    },
  ): never {
    throw new Error("PORT: needs ATTDEF, phase 5");
  }

  // PORT: add_polyline2d needs the POLYLINE entity (phase 5).
  addPolyline2d(
    _points: Iterable<UVec>,
    _format?: string,
    _opts?: { close?: boolean; dxfattribs?: Record<string, unknown> },
  ): never {
    throw new Error("PORT: needs POLYLINE, phase 5");
  }

  // PORT: add_polyline3d needs the POLYLINE entity (phase 5).
  addPolyline3d(
    _points: Iterable<UVec>,
    _opts?: { close?: boolean; dxfattribs?: Record<string, unknown> },
  ): never {
    throw new Error("PORT: needs POLYLINE, phase 5");
  }

  // PORT: add_polymesh needs the POLYLINE entity (phase 5).
  addPolymesh(
    _size: readonly [number, number] = [3, 3],
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs POLYLINE, phase 5");
  }

  // PORT: add_polyface needs the POLYLINE entity (phase 5).
  addPolyface(_dxfattribs?: Record<string, unknown>): never {
    throw new Error("PORT: needs POLYLINE, phase 5");
  }

  protected _addQuadrilateral(
    type_: string,
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): DXFGraphic {
    const attribs = { ...(dxfattribs ?? {}) };
    const entity = this.newEntity(type_, attribs);
    let x = 0;
    for (const point of CreatorInterface._fourPoints(points)) {
      (entity as unknown as { set(num: number, value: Vec3): void }).set(
        x,
        new Vec3(point),
      );
      x += 1;
    }
    return entity;
  }

  protected static *_fourPoints(points: Iterable<UVec>): Iterable<UVec> {
    const vertices = [...points];
    if (vertices.length !== 3 && vertices.length !== 4) {
      throw new DXFVersionError("3 or 4 points required.");
    }
    for (const vertex of vertices) {
      yield vertex;
    }
    if (vertices.length === 3) {
      yield vertices[vertices.length - 1]!; // last again
    }
  }

  /** Add a `Shape` reference to an external stored shape. */
  addShape(
    name: string,
    insert: UVec = [0, 0],
    size = 1.0,
    dxfattribs?: Record<string, unknown>,
  ): Shape {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["name"] = String(name);
    attribs["insert"] = new Vec3(insert);
    attribs["size"] = size;
    return this.newEntity("SHAPE", attribs) as unknown as Shape;
  }

  // new entities in DXF AC1015 (R2000)

  /**
   * Add a 2D polyline as `LWPolyline` entity. Points are defined as
   * (x, y, [start_width, [end_width, [bulge]]]) tuples, order can be redefined
   * by `format`. (requires DXF R2000)
   */
  addLwpolyline(
    points: Iterable<UVec>,
    format = "xyseb",
    opts: { close?: boolean; dxfattribs?: Record<string, unknown> } = {},
  ): LWPolyline {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("LWPOLYLINE requires DXF R2000");
    }
    const attribs = { ...(opts.dxfattribs ?? {}) };
    const close = opts.close ?? false;
    const lwpolyline = this.newEntity(
      "LWPOLYLINE",
      attribs,
    ) as unknown as LWPolyline;
    lwpolyline.setPoints(points as Iterable<readonly number[]>, format);
    lwpolyline.closed = close;
    return lwpolyline;
  }

  // PORT: add_mtext and the mtext-column helpers need the MTEXT entity (phase 5).
  addMtext(_text: string, _dxfattribs?: Record<string, unknown>): never {
    throw new Error("PORT: needs MTEXT, phase 5");
  }

  // PORT: add_ray needs the RAY entity (phase 5).
  addRay(
    _start: UVec,
    _unitVector: UVec,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs RAY, phase 5");
  }

  // PORT: add_xline needs the XLINE entity (phase 5).
  addXline(
    _start: UVec,
    _unitVector: UVec,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs XLINE, phase 5");
  }

  // PORT: add_spline and the spline helpers need the SPLINE entity (phase 5).
  addSpline(
    _fitPoints?: Iterable<UVec> | null,
    _degree = 3,
    _dxfattribs?: Record<string, unknown>,
  ): never {
    throw new Error("PORT: needs SPLINE, phase 5");
  }

  // PORT: add_hatch needs the HATCH entity (phase 5).
  addHatch(_color = 7, _dxfattribs?: Record<string, unknown>): never {
    throw new Error("PORT: needs HATCH, phase 5");
  }

  // PORT: add_mesh needs the MESH entity (phase 5).
  addMesh(_dxfattribs?: Record<string, unknown>): never {
    throw new Error("PORT: needs MESH, phase 5");
  }
}
