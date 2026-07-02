// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/explode.py — explode a block reference (INSERT) or an entity
// with a `virtual_entities()` method into DXF primitives, and convert HATCH /
// MPOLYGON boundary paths into virtual LINE/ARC/ELLIPSE/SPLINE entities.
// See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Function-local imports in upstream (`from ezdxf.entities import Ellipse`,
//   etc., inside the functions to dodge circular imports) become top-level
//   imports from the concrete entity modules (never the barrel). This is safe
//   because the imported classes are only referenced at call time, not at
//   module init.
// * `hasattr(entity, "virtual_entities")` / `getattr(entity, "virtual_entities")`
//   → the base `DXFEntity` always defines `virtualEntities()` (proxy-graphic
//   fallback), mirroring upstream where `DXFEntity.virtual_entities` exists, so
//   the checks reduce to the `EXCLUDE_FROM_EXPLODE` membership test — kept
//   explicit for fidelity.
// * `hasattr(copy, "remove_association")` → duck-typed `typeof
//   copy.removeAssociation === "function"` (only HATCH/MPOLYGON have it).
// * Python `except NotImplementedError` → the base transform throws
//   `new Error("NotImplementedError")`; matched by message.
// * `cast("Dimension", entity).render()` — DIMENSION entity is not ported yet;
//   the `dxftype === "DIMENSION"` guard is never taken by the current tests, so
//   the call is duck-typed.
// * The `polyline()` closure of `virtual_boundary_path_entities` (PolylinePath
//   branch) calls `LWPolyline.append_formatted_vertices` in upstream, a method
//   that LWPolyline does not actually define (latent upstream bug, only
//   reachable via PolylinePath boundary paths — untested). Ported using
//   LWPolyline's real `appendPoints(vertices, "xyb")`, the semantically
//   intended behavior. See `// PORT:` at the site.
import { DXFStructureError, DXFTypeError } from "./lldxf/const.js";
import * as factory from "./entities/factory.js";
import {
  PolylinePath,
  EdgePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
} from "./entities/boundaryPaths.js";
import {
  OCS,
  Vec3,
  ABS_TOL,
  NonUniformScalingError,
  InsertTransformationError,
} from "./math/index.js";
import type { Matrix44 } from "./math/index.js";
import { EntityQuery } from "./query.js";
import { CopyNotSupported, default_copy } from "./entities/copy.js";
import type { CopyStrategy } from "./entities/copy.js";
import { Ellipse } from "./entities/ellipse.js";
import { LWPolyline } from "./entities/lwpolyline.js";
import { Line } from "./entities/line.js";
import { Arc } from "./entities/arc.js";
import { Spline } from "./entities/spline.js";

import type { DXFEntity } from "./entities/dxfentity.js";
import type { DXFGraphic } from "./entities/dxfgfx.js";
import type { Insert } from "./entities/insert.js";
import type { BaseAttrib } from "./entities/attrib.js";
import type { Text } from "./entities/text.js";
import type { DXFPolygon } from "./entities/polygon.js";

// The delete surface of the entity database (EntityDBLike in factory.ts only
// exposes add/discard/has).
interface EntityDBDeletes {
  deleteEntity(entity: DXFEntity): void;
}

// PORT NOTE — the structural layout surface `explode`/`virtual_entities` reach:
// iterate the block content, add/delete exploded entities, redraw-order access.
// Modelled here to avoid importing the concrete BaseLayout (circular).
interface LayoutLike extends Iterable<DXFGraphic> {
  addEntity(entity: DXFGraphic): void;
  deleteEntity(entity: DXFGraphic): void;
  entitiesInRedrawOrder(reverse?: boolean): Iterable<DXFGraphic>;
}

// PORT NOTE — a graphic entity with an explicit `virtual_entities()` generator.
// The base `virtualEntities()` (proxy graphic) is always present; entities that
// override it (INSERT, POLYLINE, LWPOLYLINE, HATCH, ...) yield real primitives.
interface HasVirtualEntities {
  virtualEntities(...args: unknown[]): IterableIterator<DXFGraphic>;
}

function isNotImplementedError(e: unknown): boolean {
  return e instanceof Error && e.message === "NotImplementedError";
}

function defaultLoggingCallback(_entity: DXFGraphic, _reason: string): void {
  // logger.debug(...) — logging is a no-op in the port, like other modules.
}

/**
 * Explode a block reference into DXF primitives.
 *
 * Transforms the block entities into the required WCS location by applying the
 * block reference attributes `insert`, `extrusion`, `rotation` and the scaling
 * values `xscale`, `yscale` and `zscale`.
 *
 * Returns an EntityQuery() container with all exploded DXF entities.
 *
 * Attached ATTRIB entities are converted to TEXT entities, this is the behavior
 * of the BURST command of the AutoCAD Express Tools.
 *
 * (internal API)
 */
export function explodeBlockReference(
  blockRef: Insert,
  targetLayout: LayoutLike,
  opts: { redrawOrder?: boolean; copyStrategy?: CopyStrategy } = {},
): EntityQuery {
  const { redrawOrder = false, copyStrategy = default_copy } = opts;

  if (targetLayout == null) {
    throw new DXFStructureError("Target layout is None.");
  }

  if (blockRef.doc == null) {
    throw new DXFStructureError(
      "Block reference has to be assigned to a DXF document.",
    );
  }

  const entities: DXFGraphic[] = [];

  const explodeSingleBlockRef = (singleBlockRef: Insert): void => {
    for (const entity of virtualBlockReferenceEntities(singleBlockRef, {
      redrawOrder,
      copyStrategy,
    })) {
      const dxftype = entity.dxftype();
      targetLayout.addEntity(entity);
      if (dxftype === "DIMENSION") {
        // Render a graphical representation for each exploded DIMENSION entity
        // as anonymous block.
        (entity as unknown as { render(): void }).render();
      }
      entities.push(entity);
    }

    // Convert attached ATTRIB entities to TEXT entities:
    // This is the behavior of the BURST command of the AutoCAD Express Tools.
    for (const attrib of singleBlockRef.attribs) {
      // Attached ATTRIB entities are already located in the WCS.
      const text = attribToText(attrib);
      targetLayout.addEntity(text as unknown as DXFGraphic);
      entities.push(text as unknown as DXFGraphic);
    }
  };

  const entitydb = blockRef.doc.entitydb;
  console.assert(
    entitydb != null,
    "Exploding a block reference requires an entity database.",
  );

  if (blockRef.mcount > 1) {
    for (const virtualInsert of blockRef.multiInsert()) {
      explodeSingleBlockRef(virtualInsert);
    }
  } else {
    explodeSingleBlockRef(blockRef);
  }

  const sourceLayout = blockRef.getLayout();
  if (sourceLayout != null) {
    // Remove and destroy exploded INSERT if assigned to a layout.
    sourceLayout.deleteEntity(blockRef);
  } else {
    (entitydb as unknown as EntityDBDeletes).deleteEntity(blockRef);
  }
  return new EntityQuery(entities);
}

const IGNORE_FROM_ATTRIB = new Set<string>([
  "version",
  "prompt",
  "tag",
  "flags",
  "field_length",
  "lock_position",
  "attribute_type",
]);

export function attribToText(attrib: BaseAttrib): Text {
  const dxfattribs = attrib.dxfattribs(IGNORE_FROM_ATTRIB);
  // ATTRIB has same owner as INSERT but does not reside in any EntitySpace()
  // and must not be deleted from any layout. New TEXT entity has same handle as
  // the replaced ATTRIB entity and replaces the ATTRIB entity in the database.
  const text = factory.new("TEXT", dxfattribs);
  if (attrib.doc) {
    factory.bind(text, attrib.doc);
  }
  return text as unknown as Text;
}

/**
 * Yields 'virtual' parts of block reference `blockRef`.
 *
 * These entities are located at the 'exploded' positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 *
 * (internal API)
 */
export function* virtualBlockReferenceEntities(
  blockRef: Insert,
  opts: {
    skippedEntityCallback?: (entity: DXFGraphic, reason: string) => void;
    redrawOrder?: boolean;
    copyStrategy?: CopyStrategy;
  } = {},
): IterableIterator<DXFGraphic> {
  console.assert(blockRef.dxftype() === "INSERT");
  const { redrawOrder = false, copyStrategy = default_copy } = opts;
  const skippedEntityCallback =
    opts.skippedEntityCallback ?? defaultLoggingCallback;

  function* disassemble(layout: LayoutLike): IterableIterator<DXFGraphic> {
    const source = redrawOrder ? layout.entitiesInRedrawOrder() : layout;
    for (const entity of source as Iterable<DXFGraphic>) {
      // Do not explode ATTDEF entities. Already available in Insert.attribs.
      if (entity.dxftype() === "ATTDEF") {
        continue;
      }
      let copy: DXFGraphic;
      try {
        copy = entity.copy(copyStrategy) as unknown as DXFGraphic;
      } catch (e) {
        if (e instanceof CopyNotSupported) {
          if (typeof (entity as Partial<HasVirtualEntities>).virtualEntities === "function") {
            yield* (entity as unknown as HasVirtualEntities).virtualEntities();
          } else {
            skippedEntityCallback(entity, "non copyable");
          }
          continue;
        }
        throw e;
      }
      if (typeof (copy as unknown as { removeAssociation?: unknown }).removeAssociation === "function") {
        (copy as unknown as { removeAssociation(): void }).removeAssociation();
      }
      yield copy;
    }
  }

  function* transform(
    entities: Iterable<DXFGraphic>,
  ): IterableIterator<DXFGraphic> {
    for (const entity of entities) {
      try {
        entity.transform(m);
      } catch (e) {
        if (isNotImplementedError(e)) {
          skippedEntityCallback(entity, "non transformable");
        } else if (e instanceof NonUniformScalingError) {
          const dxftype = entity.dxftype();
          if (dxftype === "ARC" || dxftype === "CIRCLE") {
            if (Math.abs(entity.dxf.get("radius") as number) > ABS_TOL) {
              yield Ellipse.fromArc(entity).transform(m) as unknown as DXFGraphic;
            } else {
              skippedEntityCallback(
                entity,
                `Invalid radius in entity ${entity.toString()}.`,
              );
            }
          } else if (dxftype === "LWPOLYLINE" || dxftype === "POLYLINE") {
            // has arcs
            yield* transform(
              (entity as unknown as HasVirtualEntities).virtualEntities(),
            );
          } else {
            skippedEntityCallback(entity, "unsupported non-uniform scaling");
          }
        } else if (e instanceof InsertTransformationError) {
          // INSERT entity can not be represented in the target coordinate
          // system defined by transformation matrix `m`.
          // Yield transformed sub-entities of the INSERT entity:
          yield* transform(
            virtualBlockReferenceEntities(entity as unknown as Insert, {
              skippedEntityCallback,
            }),
          );
        } else {
          throw e;
        }
        continue;
      }
      yield entity;
    }
  }

  const m = blockRef.matrix44();
  const blockLayout = blockRef.block();
  if (blockLayout == null) {
    throw new DXFStructureError(
      `Required block definition for "${blockRef.dxf.get("name")}" does not exist.`,
    );
  }

  yield* transform(disassemble(blockLayout as unknown as LayoutLike));
}

const EXCLUDE_FROM_EXPLODE = new Set<string>(["POINT"]);

/**
 * Explode parts of an entity as primitives into `targetLayout`; if `targetLayout`
 * is undefined, the target layout is the layout of the source entity.
 *
 * Returns an EntityQuery container with all DXF parts.
 *
 * (internal API)
 */
export function explodeEntity(
  entity: DXFGraphic,
  targetLayout: LayoutLike | null = null,
): EntityQuery {
  const dxftype = entity.dxftype();
  const virtualEntities = (entity as Partial<HasVirtualEntities>).virtualEntities;
  if (virtualEntities == null || EXCLUDE_FROM_EXPLODE.has(dxftype)) {
    throw new DXFTypeError(`Can not explode entity ${dxftype}.`);
  }

  if (entity.doc == null) {
    throw new DXFStructureError(`${dxftype} has to be assigned to a DXF document.`);
  }

  const entitydb = entity.doc.entitydb;
  if (entitydb == null) {
    throw new DXFStructureError(`Exploding ${dxftype} requires an entity database.`);
  }

  if (targetLayout == null) {
    targetLayout = entity.getLayout() as unknown as LayoutLike | null;
    if (targetLayout == null) {
      throw new DXFStructureError(
        `${dxftype} without layout assignment, specify target layout.`,
      );
    }
  }

  const entities: DXFGraphic[] = [];
  for (const e of (entity as unknown as HasVirtualEntities).virtualEntities()) {
    targetLayout.addEntity(e);
    entities.push(e);
  }

  const sourceLayout = entity.getLayout();
  if (sourceLayout != null) {
    sourceLayout.deleteEntity(entity);
  } else {
    (entitydb as unknown as EntityDBDeletes).deleteEntity(entity);
  }
  return new EntityQuery(entities);
}

/**
 * Converts the boundary paths of a HATCH/MPOLYGON into virtual DXF primitives,
 * one list per path.
 */
export function virtualBoundaryPathEntities(
  polygon: DXFPolygon,
): DXFGraphic[][] {
  const graphicAttribs = polygon.graphicProperties();
  const elevation = (polygon.dxf.get("elevation") as Vec3).z;
  const ocs = polygon.ocs();

  const polyline = (path: PolylinePath): LWPolyline => {
    const p = LWPolyline.new({ dxfattribs: { ...graphicAttribs } }) as unknown as LWPolyline;
    // PORT: upstream calls `p.append_formatted_vertices(path.vertices,
    // format="xyb")`, but LWPolyline has no such method — using its real
    // packed-point API instead (see module PORT NOTES).
    p.appendPoints(path.vertices as unknown as Iterable<readonly number[]>, "xyb");
    p.dxf.set("extrusion", ocs.uz);
    p.dxf.set("elevation", elevation);
    p.closed = path.is_closed;
    return p;
  };

  const entities: DXFGraphic[][] = [];
  for (const path of polygon.paths) {
    if (path instanceof PolylinePath) {
      entities.push([polyline(path) as unknown as DXFGraphic]);
    } else if (path instanceof EdgePath) {
      entities.push(
        virtualEdgePath(path, { ...graphicAttribs }, ocs, elevation),
      );
    }
  }
  return entities;
}

function virtualEdgePath(
  path: EdgePath,
  dxfattribs: Record<string, unknown>,
  ocs: OCS,
  elevation: number,
): DXFGraphic[] {
  const pntToWcs = (v: unknown): Vec3 =>
    ocs.toWcs(new Vec3(v as Vec3).replace(undefined, undefined, elevation));

  const dirToWcs = (v: unknown): Vec3 => ocs.toWcs(v as Vec3);

  const edges: DXFGraphic[] = [];
  for (const edge of path.edges) {
    const attribs: Record<string, unknown> = { ...dxfattribs };
    if (edge instanceof LineEdge) {
      attribs["start"] = pntToWcs(edge.start);
      attribs["end"] = pntToWcs(edge.end);
      edges.push(Line.new({ dxfattribs: attribs }) as unknown as DXFGraphic);
    } else if (edge instanceof ArcEdge) {
      attribs["center"] = edge.center;
      attribs["radius"] = edge.radius;
      attribs["elevation"] = elevation;
      // Arc angles are always stored in counter-clockwise orientation around
      // the extrusion vector!
      attribs["start_angle"] = edge.start_angle;
      attribs["end_angle"] = edge.end_angle;
      attribs["extrusion"] = ocs.uz;
      edges.push(Arc.new({ dxfattribs: attribs }) as unknown as DXFGraphic);
    } else if (edge instanceof EllipseEdge) {
      attribs["center"] = pntToWcs(edge.center);
      attribs["major_axis"] = dirToWcs(edge.major_axis);
      attribs["ratio"] = edge.ratio;
      // Ellipse angles are always stored in counter-clockwise orientation
      // around the extrusion vector!
      attribs["start_param"] = edge.startParam;
      attribs["end_param"] = edge.endParam;
      attribs["extrusion"] = ocs.uz;
      edges.push(Ellipse.new({ dxfattribs: attribs }) as unknown as DXFGraphic);
    } else if (edge instanceof SplineEdge) {
      const spline = Spline.new({ dxfattribs: attribs }) as unknown as Spline;
      spline.dxf.set("degree", edge.degree);
      spline.knots = edge.knot_values;
      spline.controlPoints = edge.control_points.map((v) => pntToWcs(v));
      if (edge.weights.length) {
        spline.weights = edge.weights;
      }
      if (edge.fit_points.length) {
        spline.fitPoints = edge.fit_points.map((v) => pntToWcs(v));
      }
      if (edge.start_tangent !== undefined) {
        spline.dxf.set("start_tangent", dirToWcs(edge.start_tangent));
      }
      if (edge.end_tangent !== undefined) {
        spline.dxf.set("end_tangent", dirToWcs(edge.end_tangent));
      }
      edges.push(spline as unknown as DXFGraphic);
    }
  }
  return edges;
}
