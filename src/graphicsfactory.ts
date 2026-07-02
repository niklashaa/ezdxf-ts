// Copyright (c) 2013-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/graphicsfactory.py — the `CreatorInterface`, the mix-in that
// gives layouts their `add_*` factory methods. See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W6).
//
// ============================================================================
// PORT SCOPE (per PLAN_DOCUMENT wave W6, extended through phase-5 GF-1)
// ----------------------------------------------------------------------------
// All `add_*` methods for entities ported so far are implemented faithfully:
// LINE, POINT, CIRCLE, ARC, ELLIPSE, TEXT, SOLID/TRACE/3DFACE, SHAPE,
// LWPOLYLINE, INSERT (blockref + auto_blockref), ATTDEF, POLYLINE family
// (2d/3d/polymesh/polyface), MTEXT (+ all three column variants), SPLINE (+ the
// control-frame / open / rational / cad helpers), HATCH, MPOLYGON, RAY, XLINE,
// IMAGE, WIPEOUT and MESH. The dimension helpers, multileader/leader/mline
// helpers, underlay and ACIS helpers remain unported (later waves).
//
// PORT — `Drawing`: the concrete `Drawing` document lands in the next wave; `doc`
// is typed against the structural `DrawingLike` interface defined and exported
// here. This is the single place other layout modules import `DrawingLike` from;
// the document agent builds `Drawing` to satisfy it.
// ============================================================================

import {
  DXFVersionError,
  DXFValueError,
  DXF2000,
  DXF2018,
  BYLAYER,
  HATCH_TYPE_PREDEFINED,
  POLYLINE_3D_POLYLINE,
  POLYLINE_3D_POLYMESH,
  POLYLINE_POLYFACE,
} from "./lldxf/const.js";
import { Vec3, globalBsplineInterpolation, fitPointsToCadCv } from "./math/index.js";
import type { UVec } from "./math/index.js";
import * as factory from "./entities/factory.js";
import { ARROWS } from "./render/arrows.js";
import {
  MultiLeaderMTextBuilder,
  MultiLeaderBlockBuilder,
} from "./render/mleaderRenderer.js";
import type { MultiLeader } from "./entities/mleader.js";
import type { EntityDB } from "./entitydb.js";
import type {
  DXFGraphic,
  Point,
  Line,
  Circle,
  Arc,
  Text,
  Insert,
  AttDef,
  Solid,
  Trace,
  Face3d,
  Shape,
  LWPolyline,
  Polyline,
  Polyface,
  Polymesh,
  MText,
  Image,
  ImageDef,
  Wipeout,
  Ellipse,
  Spline,
  BlockRecord,
  Dictionary,
  Hatch,
  MPolygon,
  Ray,
  XLine,
  Mesh,
  MLine,
  Underlay,
  UnderlayDefinition,
  Leader,
  Dimension,
} from "./entities/index.js";
import { DimStyleOverride } from "./entities/dimstyleoverride.js";
import {
  makeStaticColumnsR2000,
  makeStaticColumnsR2018,
  makeDynamicAutoHeightColumnsR2000,
  makeDynamicAutoHeightColumnsR2018,
  makeDynamicManualHeightColumnsR2000,
  makeDynamicManualHeightColumnsR2018,
} from "./entities/mtext_columns.js";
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

/** PORT: structural view of an `AttDef` entity (entities/attrib.ts). */
export interface AttDefLike {
  dxfattribs(drop?: Set<string>): Record<string, unknown>;
}

/** PORT: structural view of a `BlockLayout` (layouts/blocklayout.ts). */
export interface BlockLayoutLike {
  blockRecord: BlockRecord;
  readonly blockRecordHandle: string | null;
  readonly name: string;
  addBlockref(
    name: string,
    insert: UVec,
    dxfattribs?: Record<string, unknown>,
  ): Insert;
  attdefs(): IterableIterator<AttDefLike>;
}

/** PORT: structural view of the `BlocksSection` (sections/blocks.ts). */
export interface BlocksLike {
  // PORT: quoted so this is a method named "new", not a construct signature.
  "new"(
    name: string,
    basePoint?: UVec,
    dxfattribs?: Record<string, unknown>,
  ): BlockLayoutLike;
  newAnonymousBlock(typeChar?: string, basePoint?: UVec): BlockLayoutLike;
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

  /**
   * Add an {@link Ellipse} entity, `ratio` is the ratio of minor axis to major
   * axis, `startParam` and `endParam` define start and end point of the
   * ellipse, a full ellipse goes from 0 to 2π. The ellipse goes from start to
   * end param in counter-clockwise direction. (requires DXF R2000)
   *
   * @param center center of ellipse as 2D/3D point in WCS
   * @param majorAxis major axis as vector (x, y, z)
   * @param ratio ratio of minor axis to major axis in range +/-[1e-6, 1.0]
   * @param startParam start of ellipse curve
   * @param endParam end param of ellipse curve
   * @param dxfattribs additional DXF attributes
   */
  addEllipse(
    center: UVec,
    majorAxis: UVec = [1, 0, 0],
    ratio = 1,
    startParam = 0,
    endParam: number = Math.PI * 2,
    dxfattribs?: Record<string, unknown>,
  ): Ellipse {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("ELLIPSE requires DXF R2000");
    }
    ratio = Number(ratio);
    if (Math.abs(ratio) > 1.0) {
      // not valid for AutoCAD
      throw new DXFValueError("invalid axis ratio > 1.0");
    }
    const majorAxisVec = new Vec3(majorAxis);
    if (majorAxisVec.isNull) {
      // not valid for AutoCAD
      throw new DXFValueError("invalid major axis: (0, 0, 0)");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["center"] = new Vec3(center);
    attribs["major_axis"] = majorAxisVec;
    attribs["ratio"] = ratio;
    attribs["start_param"] = Number(startParam);
    attribs["end_param"] = Number(endParam);
    return this.newEntity("ELLIPSE", attribs) as unknown as Ellipse;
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

  /**
   * Add an `Insert` (block reference) entity.
   *
   * @param name block name as string
   * @param insert insert location as 2D/3D point in WCS
   * @param dxfattribs additional DXF attributes
   */
  addBlockref(
    name: string,
    insert: UVec,
    dxfattribs?: Record<string, unknown>,
  ): Insert {
    if (typeof name !== "string") {
      throw new DXFValueError("Block name as string required.");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["name"] = name;
    attribs["insert"] = new Vec3(insert);
    return this.newEntity("INSERT", attribs) as unknown as Insert;
  }

  /**
   * Add an {@link Insert} entity. This method adds for each {@link AttDef}
   * entity, defined in the block definition, automatically an `Attrib` entity
   * to the block reference and set (tag, value) DXF attributes of the ATTRIB
   * entities by the (key, value) pairs (both as strings) of the `values` dict.
   *
   * The Attrib entities are placed relative to the insert point, which is equal
   * to the block base point.
   *
   * This method wraps the INSERT and all the ATTRIB entities into an anonymous
   * block, which produces the best visual results, especially for non-uniform
   * scaled block references, because the transformation and scaling is done by
   * the CAD application.
   *
   * @param name block name
   * @param insert insert location as 2D/3D point in WCS
   * @param values `Attrib` tag values as (tag, value) pairs
   * @param dxfattribs additional DXF attributes
   */
  addAutoBlockref(
    name: string,
    insert: UVec,
    values: Record<string, string>,
    dxfattribs?: Record<string, unknown>,
  ): Insert {
    if (typeof name !== "string") {
      throw new DXFValueError("Block name as string required.");
    }

    const unpack = (
      attdefAttribs: Record<string, unknown>,
    ): [string, string, UVec] => {
      const tag = attdefAttribs["tag"] as string;
      delete attdefAttribs["tag"];
      const text = values[tag] ?? "";
      const location = attdefAttribs["insert"] as UVec;
      delete attdefAttribs["insert"];
      return [tag, text, location];
    };

    const attribs = { ...(dxfattribs ?? {}) };
    const autoblock = this.doc.blocks.newAnonymousBlock();
    const blockref = autoblock.addBlockref(name, [0, 0]);
    const blockdef = this.doc.blocks.get(name)!;
    // ATTRIBs are placed relative to the base point
    for (const attdef of blockdef.attdefs()) {
      const attdefAttribs = attdef.dxfattribs(new Set(["prompt", "handle"]));
      const [tag, text, location] = unpack(attdefAttribs);
      blockref.addAttrib(tag, text, location, attdefAttribs);
    }
    return this.addBlockref(autoblock.name, insert, attribs);
  }

  /**
   * Add an `AttDef` as stand alone DXF entity.
   *
   * @param tag tag name as string
   * @param insert insert location as 2D/3D point in WCS
   * @param text tag value as string
   */
  addAttdef(
    tag: string,
    insert: UVec = [0, 0],
    text = "",
    opts?: {
      height?: number;
      rotation?: number;
      dxfattribs?: Record<string, unknown>;
    },
  ): AttDef {
    const attribs = { ...(opts?.dxfattribs ?? {}) };
    attribs["tag"] = String(tag);
    attribs["insert"] = new Vec3(insert);
    attribs["text"] = String(text);
    if (opts?.height != null) {
      attribs["height"] = Number(opts.height);
    }
    if (opts?.rotation != null) {
      attribs["rotation"] = Number(opts.rotation);
    }
    return this.newEntity("ATTDEF", attribs) as unknown as AttDef;
  }

  /**
   * Add a 2D `Polyline` entity.
   *
   * @param points iterable of 2D points in WCS
   * @param format user defined point format like `addLwpolyline`, default is
   *   `null` (append the raw points)
   * @param opts.close `true` for a closed polyline
   * @param opts.dxfattribs additional DXF attributes
   */
  addPolyline2d(
    points: Iterable<UVec>,
    format: string | null = null,
    opts: { close?: boolean; dxfattribs?: Record<string, unknown> } = {},
  ): Polyline {
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    // PORT: upstream also honors the deprecated `closed` dxfattribs key with a
    // DeprecationWarning; the flag is popped either way.
    let close = opts.close ?? false;
    if ("closed" in dxfattribs) {
      close = dxfattribs["closed"] as boolean;
      delete dxfattribs["closed"];
    }
    const polyline = this.newEntity("POLYLINE", dxfattribs) as unknown as Polyline;
    polyline.close(close);
    if (format !== null) {
      polyline.appendFormattedVertices(
        points as Iterable<readonly unknown[]>,
        format,
      );
    } else {
      polyline.appendVertices(points);
    }
    if (this.doc) {
      polyline.addSubEntitiesToEntitydb(this.doc.entitydb);
    }
    return polyline;
  }

  /**
   * Add a 3D `Polyline` entity.
   *
   * @param points iterable of 3D points in WCS
   * @param opts.close `true` for a closed polyline
   * @param opts.dxfattribs additional DXF attributes
   */
  addPolyline3d(
    points: Iterable<UVec>,
    opts: { close?: boolean; dxfattribs?: Record<string, unknown> } = {},
  ): Polyline {
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    dxfattribs["flags"] =
      ((dxfattribs["flags"] as number) ?? 0) | POLYLINE_3D_POLYLINE;
    return this.addPolyline2d(points, null, {
      close: opts.close ?? false,
      dxfattribs,
    });
  }

  /**
   * Add a `Polymesh` entity, a wrapper class for the POLYLINE entity. A polymesh
   * is a grid of `mcount` x `ncount` vertices and every vertex has its own
   * (x, y, z) coordinates.
   *
   * @param size 2-tuple (`mcount`, `ncount`)
   * @param dxfattribs additional DXF attributes
   */
  addPolymesh(
    size: readonly [number, number] = [3, 3],
    dxfattribs?: Record<string, unknown>,
  ): Polymesh {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["flags"] = ((attribs["flags"] as number) ?? 0) | POLYLINE_3D_POLYMESH;
    const mSize = Math.max(size[0], 2);
    const nSize = Math.max(size[1], 2);
    attribs["m_count"] = mSize;
    attribs["n_count"] = nSize;
    const mClose = (attribs["m_close"] as boolean) ?? false;
    const nClose = (attribs["n_close"] as boolean) ?? false;
    delete attribs["m_close"];
    delete attribs["n_close"];
    const polymesh = this.newEntity("POLYLINE", attribs) as unknown as Polymesh;

    const points: UVec[] = Array.from({ length: mSize * nSize }, () => [0, 0, 0]);
    polymesh.appendVertices(points); // init mesh vertices
    polymesh.close(mClose, nClose);
    if (this.doc) {
      polymesh.addSubEntitiesToEntitydb(this.doc.entitydb);
    }

    return polymesh;
  }

  /**
   * Add a `Polyface` entity, a wrapper class for the POLYLINE entity.
   *
   * @param dxfattribs additional DXF attributes for the `Polyline` entity
   */
  addPolyface(dxfattribs?: Record<string, unknown>): Polyface {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["flags"] = ((attribs["flags"] as number) ?? 0) | POLYLINE_POLYFACE;
    const mClose = (attribs["m_close"] as boolean) ?? false;
    const nClose = (attribs["n_close"] as boolean) ?? false;
    delete attribs["m_close"];
    delete attribs["n_close"];
    const polyface = this.newEntity("POLYLINE", attribs) as unknown as Polyface;
    polyface.close(mClose, nClose);
    if (this.doc) {
      polyface.addSubEntitiesToEntitydb(this.doc.entitydb);
    }

    return polyface;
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

  /**
   * Add a multiline text entity with automatic text wrapping at boundaries as
   * `MText` entity. (requires DXF R2000)
   */
  addMtext(text: string, dxfattribs?: Record<string, unknown>): MText {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("MTEXT requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    const mtext = this.newEntity("MTEXT", attribs) as unknown as MText;
    mtext.text = String(text);
    return mtext;
  }

  /**
   * Add a multiline text entity with static columns as `MText` entity. The
   * content is spread across the columns, the count of content strings
   * determines the count of columns.
   *
   * This factory method adds automatically a column break `"\\N"` at the end of
   * each column text to force a new column. (requires DXF R2000)
   */
  addMtextStaticColumns(
    content: Iterable<string>,
    width: number,
    gutterWidth: number,
    height: number,
    dxfattribs?: Record<string, unknown>,
  ): MText {
    const dxfversion = this.dxfversion;
    if (dxfversion < DXF2000) {
      throw new DXFVersionError("MTEXT requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    const contentList = [...content];
    let mtext: MText;
    if (dxfversion < DXF2018) {
      mtext = makeStaticColumnsR2000(contentList, width, gutterWidth, height, attribs);
    } else {
      mtext = makeStaticColumnsR2018(contentList, width, gutterWidth, height, attribs);
    }
    if (this.doc) {
      this.doc.entitydb.add(mtext as unknown as DXFGraphic);
    }
    this.addEntity(mtext as unknown as DXFGraphic);
    return mtext;
  }

  /**
   * Add a multiline text entity with as many columns as needed for the given
   * common fixed `height`. The content is spread across the columns
   * automatically by the CAD application. (requires DXF R2000)
   */
  addMtextDynamicAutoHeightColumns(
    content: string,
    width: number,
    gutterWidth: number,
    height: number,
    count: number,
    dxfattribs?: Record<string, unknown>,
  ): MText {
    const dxfversion = this.dxfversion;
    if (dxfversion < DXF2000) {
      throw new DXFVersionError("MTEXT requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    let mtext: MText;
    if (dxfversion < DXF2018) {
      mtext = makeDynamicAutoHeightColumnsR2000(content, width, gutterWidth, height, count, attribs);
    } else {
      mtext = makeDynamicAutoHeightColumnsR2018(content, width, gutterWidth, height, count, attribs);
    }
    if (this.doc) {
      this.doc.entitydb.add(mtext as unknown as DXFGraphic);
    }
    this.addEntity(mtext as unknown as DXFGraphic);
    return mtext;
  }

  /**
   * Add a multiline text entity with dynamic columns as `MText` entity. The
   * content is spread across the columns automatically by the CAD application.
   * The `heights` sequence determines the height of the columns, except for the
   * last column, which always takes the remaining content. (requires DXF R2000)
   */
  addMtextDynamicManualHeightColumns(
    content: string,
    width: number,
    gutterWidth: number,
    heights: readonly number[],
    dxfattribs?: Record<string, unknown>,
  ): MText {
    const dxfversion = this.dxfversion;
    if (dxfversion < DXF2000) {
      throw new DXFVersionError("MTEXT requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    let mtext: MText;
    if (dxfversion < DXF2018) {
      mtext = makeDynamicManualHeightColumnsR2000(content, width, gutterWidth, heights, attribs);
    } else {
      mtext = makeDynamicManualHeightColumnsR2018(content, width, gutterWidth, heights, attribs);
    }
    if (this.doc) {
      this.doc.entitydb.add(mtext as unknown as DXFGraphic);
    }
    this.addEntity(mtext as unknown as DXFGraphic);
    return mtext;
  }

  /**
   * Add a {@link Ray} that begins at `start` point and continues to infinity
   * (construction line). (requires DXF R2000)
   *
   * @param start location 3D point in WCS
   * @param unitVector 3D vector (x, y, z)
   * @param dxfattribs additional DXF attributes
   */
  addRay(
    start: UVec,
    unitVector: UVec,
    dxfattribs?: Record<string, unknown>,
  ): Ray {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("RAY requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["start"] = new Vec3(start);
    attribs["unit_vector"] = new Vec3(unitVector).normalize();
    return this.newEntity("RAY", attribs) as unknown as Ray;
  }

  /**
   * Add an infinity {@link XLine} (construction line). (requires DXF R2000)
   *
   * @param start location 3D point in WCS
   * @param unitVector 3D vector (x, y, z)
   * @param dxfattribs additional DXF attributes
   */
  addXline(
    start: UVec,
    unitVector: UVec,
    dxfattribs?: Record<string, unknown>,
  ): XLine {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("XLINE requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["start"] = new Vec3(start);
    attribs["unit_vector"] = new Vec3(unitVector).normalize();
    return this.newEntity("XLINE", attribs) as unknown as XLine;
  }

  /**
   * Add a B-spline ({@link Spline} entity) defined by the given `fitPoints` -
   * the control points and knot values are created by the CAD application,
   * therefore it is not predictable how the rendered spline will look like.
   *
   * If `fitPoints` is `null`/`undefined`, an "empty" spline will be created, all
   * data has to be set by the user. The SPLINE entity requires DXF R2000.
   *
   * @param fitPoints iterable of fit points as (x, y[, z]) in WCS, creates an
   *   empty {@link Spline} if `null`
   * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
   * @param dxfattribs additional DXF attributes
   */
  addSpline(
    fitPoints?: Iterable<UVec> | null,
    degree = 3,
    dxfattribs?: Record<string, unknown>,
  ): Spline {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("SPLINE requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["degree"] = Math.trunc(degree);
    const spline = this.newEntity("SPLINE", attribs) as unknown as Spline;
    if (fitPoints != null) {
      spline.fitPoints = [...Vec3.generate(fitPoints)];
    }
    return spline;
  }

  /**
   * Add a {@link Spline} entity passing through the given `fitPoints`, the
   * control points are calculated by a global curve interpolation without
   * start- and end tangent constraints. The new SPLINE is defined by control
   * points and not by the fit points.
   *
   * @param fitPoints iterable of fit points as (x, y[, z]) in WCS
   * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
   * @param method calculation method for parameter vector t
   * @param dxfattribs additional DXF attributes
   */
  addSplineControlFrame(
    fitPoints: Iterable<UVec>,
    degree = 3,
    method = "chord",
    dxfattribs?: Record<string, unknown>,
  ): Spline {
    const bspline = globalBsplineInterpolation(fitPoints, degree, undefined, method);
    return this.addOpenSpline(
      bspline.controlPoints,
      bspline.degree,
      bspline.knots(),
      dxfattribs,
    );
  }

  /**
   * Add a {@link Spline} entity passing through the given fit points. This
   * method creates the same control points as CAD applications.
   *
   * @param fitPoints iterable of fit points as (x, y[, z]) in WCS
   * @param tangents start- and end tangent, default is autodetect
   * @param dxfattribs additional DXF attributes
   */
  addCadSplineControlFrame(
    fitPoints: Iterable<UVec>,
    tangents?: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): Spline {
    const s = fitPointsToCadCv(fitPoints, tangents);
    const spline = this.addSpline(undefined, 3, dxfattribs);
    spline.applyConstructionTool(s);
    return spline;
  }

  /**
   * Add an open uniform {@link Spline} defined by `controlPoints`.
   * (requires DXF R2000). Open uniform B-splines start and end at your first and
   * last control point.
   *
   * @param controlPoints iterable of 3D points in WCS
   * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
   * @param knots knot values as iterable of floats
   * @param dxfattribs additional DXF attributes
   */
  addOpenSpline(
    controlPoints: Iterable<UVec>,
    degree = 3,
    knots?: Iterable<number>,
    dxfattribs?: Record<string, unknown>,
  ): Spline {
    const spline = this.addSpline(undefined, 3, dxfattribs);
    spline.setOpenUniform([...controlPoints], degree);
    if (knots != null) {
      spline.knots = knots;
    }
    return spline;
  }

  /**
   * Add an open rational uniform {@link Spline} defined by `controlPoints`.
   * (requires DXF R2000). `weights` defines the influence of the associated
   * control point to the shape of the B-spline, one weight value per control
   * point. Open rational uniform B-splines start and end at the first and last
   * control point.
   *
   * @param controlPoints iterable of 3D points in WCS
   * @param weights weight values as iterable of floats
   * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
   * @param knots knot values as iterable of floats
   * @param dxfattribs additional DXF attributes
   */
  addRationalSpline(
    controlPoints: Iterable<UVec>,
    weights: readonly number[],
    degree = 3,
    knots?: Iterable<number>,
    dxfattribs?: Record<string, unknown>,
  ): Spline {
    const spline = this.addSpline(undefined, 3, dxfattribs);
    spline.setOpenRational([...controlPoints], weights, degree);
    if (knots != null) {
      spline.knots = knots;
    }
    return spline;
  }

  /** Add a {@link Hatch} entity. (requires DXF R2000) */
  addHatch(color = 7, dxfattribs?: Record<string, unknown>): Hatch {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("HATCH requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["solid_fill"] = 1;
    attribs["color"] = Math.trunc(color);
    attribs["pattern_name"] = "SOLID";
    return this.newEntity("HATCH", attribs) as unknown as Hatch;
  }

  /**
   * Add an {@link MPolygon} entity. (requires DXF R2000)
   *
   * The MPOLYGON entity is not a core DXF entity and is not supported by every
   * CAD application or DXF library. DXF R2004+ is required to use a fill color
   * different from BYLAYER; for R2000 the fill color is always BYLAYER, set any
   * ACI value to create a filled MPOLYGON entity.
   */
  addMpolygon(
    color: number = BYLAYER,
    fillColor: number | null = null,
    dxfattribs?: Record<string, unknown>,
  ): MPolygon {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("MPOLYGON requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    if (fillColor === null) {
      attribs["solid_fill"] = 0;
    } else {
      attribs["solid_fill"] = 1;
      attribs["fill_color"] = fillColor;
    }
    attribs["pattern_name"] = "SOLID";
    attribs["pattern_type"] = HATCH_TYPE_PREDEFINED;
    attribs["color"] = Math.trunc(color);
    return this.newEntity("MPOLYGON", attribs) as unknown as MPolygon;
  }

  /** Add a {@link Mesh} entity. (requires DXF R2000) */
  addMesh(dxfattribs?: Record<string, unknown>): Mesh {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("MESH requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    return this.newEntity("MESH", attribs) as unknown as Mesh;
  }

  /**
   * Add a {@link MultiLeader} entity but return a
   * {@link MultiLeaderMTextBuilder}.
   */
  addMultileaderMtext(
    style = "Standard",
    dxfattribs?: Record<string, unknown>,
  ): MultiLeaderMTextBuilder {
    const multileader = this._makeMultileader(style, dxfattribs);
    return new MultiLeaderMTextBuilder(multileader);
  }

  /**
   * Add a {@link MultiLeader} entity but return a
   * {@link MultiLeaderBlockBuilder}.
   */
  addMultileaderBlock(
    style = "Standard",
    dxfattribs?: Record<string, unknown>,
  ): MultiLeaderBlockBuilder {
    const multileader = this._makeMultileader(style, dxfattribs);
    return new MultiLeaderBlockBuilder(multileader);
  }

  private _makeMultileader(
    style: string,
    dxfattribs?: Record<string, unknown>,
  ): MultiLeader {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("MULTILEADER requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    const mleaderStyle = (
      this.doc as unknown as {
        mleader_styles: { get(name: string): { dxf: { handle: string } } | null };
      }
    ).mleader_styles.get(style);
    if (mleaderStyle == null) {
      throw new DXFValueError(`MLEADERSTYLE '${style}' does not exist`);
    }
    attribs["style_handle"] = mleaderStyle.dxf.handle;
    return this.newEntity("MULTILEADER", attribs) as unknown as MultiLeader;
  }

  /**
   * Add an {@link MLine} entity. (requires DXF R2000)
   *
   * @param vertices MLINE vertices (in WCS)
   * @param close `true` to add a closed MLINE
   * @param dxfattribs additional DXF attributes
   */
  addMline(
    vertices?: Iterable<UVec>,
    { close = false, dxfattribs }: { close?: boolean; dxfattribs?: Record<string, unknown> } = {},
  ): MLine {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("MLine requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    const styleName = (attribs["style_name"] as string) ?? "Standard";
    delete attribs["style_name"];
    const mline = this.newEntity("MLINE", attribs) as unknown as MLine;
    // close() regenerates geometry!
    mline.setFlagState(mline.CLOSED, close);
    mline.setStyle(styleName);
    if (vertices) {
      mline.extend(vertices);
    }
    return mline;
  }

  /**
   * Add an {@link Image} entity, requires an {@link ImageDef} entity.
   * (requires DXF R2000)
   *
   * @param imageDef required image definition
   * @param insert insertion point as 3D point in WCS
   * @param sizeInUnits size as (x, y) tuple in drawing units
   * @param rotation rotation angle around the extrusion axis (z-axis), in degrees
   * @param dxfattribs additional DXF attributes
   */
  addImage(
    imageDef: ImageDef,
    insert: UVec,
    sizeInUnits: readonly [number, number],
    rotation = 0.0,
    dxfattribs?: Record<string, unknown>,
  ): Image {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("IMAGE requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    const imageSize = imageDef.dxf.get("image_size") as Vec3;
    const xPixels = imageSize.x;
    const yPixels = imageSize.y;
    const [xUnits, yUnits] = sizeInUnits;
    const xUnitsPerPixel = xUnits / xPixels;
    const yUnitsPerPixel = yUnits / yPixels;
    const xAngleRad = (rotation * Math.PI) / 180;
    const yAngleRad = xAngleRad + Math.PI / 2.0;

    attribs["insert"] = new Vec3(insert);
    attribs["u_pixel"] = Vec3.fromAngle(xAngleRad, xUnitsPerPixel);
    attribs["v_pixel"] = Vec3.fromAngle(yAngleRad, yUnitsPerPixel);
    attribs["image_def"] = imageDef; // is not a real DXF attrib
    return this.newEntity("IMAGE", attribs) as unknown as Image;
  }

  /**
   * Add a {@link Wipeout} entity, the masking area is defined by WCS `vertices`.
   *
   * This method creates only a 2D entity in the xy-plane of the layout, the
   * z-axis of the input vertices is ignored.
   */
  addWipeout(vertices: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Wipeout {
    const attribs = { ...(dxfattribs ?? {}) };
    const wipeout = this.newEntity("WIPEOUT", attribs) as unknown as Wipeout;
    wipeout.setMaskingArea(vertices);
    const doc = this.doc as DrawingLike | null;
    // PORT: upstream calls `doc.set_wipeout_variables(frame=0)`, which delegates
    // to `objects.set_wipeout_variables`; called directly here (behaviorally
    // identical) because `DrawingLike` exposes `objects`, not the Drawing method.
    if (doc && !doc.rootdict.has("ACAD_WIPEOUT_VARS")) {
      doc.objects.setWipeoutVariables(0);
    }
    return wipeout;
  }

  /**
   * Render an arrow as basic DXF entities into the layout, returns the
   * connection point as `Vec3`.
   */
  addArrow(
    name: string,
    insert: UVec,
    size = 1.0,
    rotation = 0,
    dxfattribs?: Record<string, unknown>,
  ): Vec3 {
    return ARROWS.renderArrow(this, name, insert, size, rotation, dxfattribs).vec3;
  }

  /**
   * Insert an arrow as a block reference into the layout, returns the
   * connection point as `Vec3`.
   */
  addArrowBlockref(
    name: string,
    insert: UVec,
    size = 1.0,
    rotation = 0,
    dxfattribs?: Record<string, unknown>,
  ): Vec3 {
    return ARROWS.insertArrow(this, name, insert, size, rotation, dxfattribs).vec3;
  }

  /**
   * Add an {@link Underlay} entity, requires an {@link UnderlayDefinition}
   * entity. (requires DXF R2000)
   *
   * @param underlayDef required underlay definition
   * @param insert insertion point as 3D point in WCS
   * @param scale underlay scaling factor as (x, y, z) tuple or a single value for
   *   uniform scaling
   * @param rotation rotation angle around the extrusion axis (z-axis) in degrees
   * @param dxfattribs additional DXF attributes
   */
  addUnderlay(
    underlayDef: UnderlayDefinition,
    insert: UVec = [0, 0, 0],
    scale: number | readonly [number, number, number] = [1, 1, 1],
    rotation = 0.0,
    dxfattribs?: Record<string, unknown>,
  ): Underlay {
    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("UNDERLAY requires DXF R2000");
    }
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["insert"] = new Vec3(insert);
    attribs["underlay_def_handle"] = underlayDef.dxf.handle;
    attribs["rotation"] = Number(rotation);

    const underlay = this.newEntity(
      underlayDef.entityName,
      attribs,
    ) as unknown as Underlay;
    underlay.scaling = scale;
    underlay.setUnderlayDef(underlayDef);
    return underlay;
  }

  // PORT: LEADER shares its DIMSTYLE infrastructure with DIMENSION but supports
  // only a subset of DIMSTYLE attributes (see upstream graphicsfactory.py).
  private _safeDimstyle(name: string): string {
    if (this.doc && this.doc.tables.dimstyles.hasEntry(name)) {
      return name;
    }
    // Replacing undefined DIMSTYLE by "Standard" DIMSTYLE.
    return "Standard";
  }

  /**
   * Add a {@link Leader} entity — an arrow made up of one or more vertices (or
   * spline fit points) and an arrowhead. The label or other content is stored as
   * a separate entity, not part of the LEADER. (requires DXF R2000)
   *
   * LEADER shares its styling infrastructure with {@link Dimension}. By default a
   * LEADER without any annotation is created.
   *
   * @param vertices leader vertices (in WCS)
   * @param dimstyle dimension style name (default "EZDXF")
   * @param override override DimStyleOverride attributes
   * @param dxfattribs additional DXF attributes
   */
  addLeader(
    vertices: Iterable<UVec>,
    dimstyle = "EZDXF",
    override?: Record<string, unknown> | null,
    dxfattribs?: Record<string, unknown>,
  ): Leader {
    const filterUnsupportedDimstyleAttributes = (
      attribs: Record<string, unknown>,
    ): Record<string, unknown> => {
      const result: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(attribs)) {
        if (!LEADER_UNSUPPORTED_DIMSTYLE_ATTRIBS.has(k)) {
          result[k] = v;
        }
      }
      return result;
    };

    if (this.dxfversion < DXF2000) {
      throw new DXFVersionError("LEADER requires DXF R2000");
    }

    const attribs = { ...(dxfattribs ?? {}) };
    attribs["dimstyle"] = this._safeDimstyle(dimstyle);
    if (!("annotation_type" in attribs)) {
      attribs["annotation_type"] = 3;
    }
    const leader = this.newEntity("LEADER", attribs) as unknown as Leader;
    leader.setVertices(vertices);
    if (override) {
      const _override = filterUnsupportedDimstyleAttributes(override);
      if ("dimldrblk" in _override) {
        (this.doc as unknown as { acquireArrow(name: string): void }).acquireArrow(
          _override["dimldrblk"] as string,
        );
      }
      // Class Leader() supports the required OverrideMixin() interface.
      new DimStyleOverride(
        leader as unknown as Dimension,
        new Map(Object.entries(_override)),
      ).commit();
    }
    return leader;
  }
}

// PORT: DIMSTYLE attributes not supported by the LEADER entity.
const LEADER_UNSUPPORTED_DIMSTYLE_ATTRIBS: ReadonlySet<string> = new Set([
  "dimblk",
  "dimblk1",
  "dimblk2",
]);
