// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/solid.py — the SOLID (`Solid`), TRACE (`Trace`) and
// 3DFACE (`Face3d`) entities, all subclasses of `DXFGraphic` via the shared
// `_Base` mixin. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// Solid, Trace and Face3d are each registered with the factory at the bottom of
// this module (mirrors upstream's `@register_entity`); `_Base` is not.

import { isNotNullVector } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  mergeGroupCodeMappings,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER, VERTEXNAMES } from "../lldxf/const.js";
import { Matrix44, Z_AXIS, NULLVEC, Vec3 } from "../math/index.js";
import { OCSTransform } from "../math/transformtools.js";
import { DXFEntity, base_class, SubclassProcessor } from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  elevationToZAxis,
  acdb_entity_group_codes,
} from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import * as factory from "./factory.js";

export const acdb_trace: DefSubclass = new DefSubclass("AcDbTrace", {
  // IMPORTANT: all 4 vertices have to be present in the DXF file,
  // otherwise AutoCAD shows a DXF structure error and does not load the
  // file! (SOLID, TRACE and 3DFACE)
  // 1. corner Solid WCS; Trace OCS
  vtx0: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // 2. corner Solid WCS; Trace OCS
  vtx1: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
  // 3. corner Solid WCS; Trace OCS
  vtx2: new DXFAttr(12, { xtype: XType.point3d, default: NULLVEC }),
  // 4. corner Solid WCS; Trace OCS:
  // If only three corners are entered to define the SOLID, then the fourth
  // corner coordinate is the same as the third.
  vtx3: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
  // IMPORTANT: for TRACE and SOLID the last two vertices are in reversed
  // order: a square has the vertex order 0-1-3-2
  // Elevation is a legacy feature from R11 and prior, do not use this
  // attribute, store the entity elevation in the z-axis of the vertices.
  // ezdxf does not export the elevation attribute!
  elevation: new DXFAttr(38, { default: 0, optional: true }),
  // Thickness could be negative:
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
export const acdb_trace_group_codes: ReadonlyMap<number, string | string[]> =
  groupCodeMapping(acdb_trace);
export const merged_trace_group_codes: ReadonlyMap<number, string> =
  mergeGroupCodeMappings(
    acdb_entity_group_codes,
    acdb_trace_group_codes,
  ) as ReadonlyMap<number, string>;

/**
 * Shared base for SOLID/TRACE/3DFACE. Upstream `_Base` exposes item access
 * (`entity[num]` get/set of the numbered vertex).
 *
 * PORT: Python `__getitem__` / `__setitem__` → `get(num)` / `set(num, value)`
 * per the team-lead scope note.
 */
class _Base extends DXFGraphic {
  /** PORT: Python `__getitem__` — returns vertex `num` (group codes 10..13). */
  get(num: number): unknown {
    return this.dxf.get(VERTEXNAMES[num]!);
  }

  /** PORT: Python `__setitem__` — sets vertex `num` (group codes 10..13). */
  set(num: number, value: unknown): void {
    this.dxf.set(VERTEXNAMES[num]!, value);
  }
}

/** DXF SOLID entity. */
export class Solid extends _Base {
  static override DXFTYPE = "SOLID";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_trace,
  );

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_trace_group_codes);
      if (processor.r12) {
        // Transform elevation attribute from R11 to z-axis values:
        elevationToZAxis(dxf, VERTEXNAMES);
      }
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_trace.name as string);
    }
    if (!this.dxf.hasattr("vtx3")) {
      this.dxf.vtx3 = this.dxf.vtx2;
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "vtx0",
      "vtx1",
      "vtx2",
      "vtx3",
      "thickness",
      "extrusion",
    ]);
  }

  /** Transform the SOLID/TRACE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    // SOLID and TRACE are OCS entities.
    const dxf = this.dxf;
    const ocs = new OCSTransform(dxf.get("extrusion") as Vec3, m);
    for (const name of VERTEXNAMES) {
      if (dxf.hasattr(name)) {
        dxf.set(name, ocs.transformVertex(dxf.get(name) as Vec3));
      }
    }
    if (dxf.hasattr("thickness")) {
      dxf.set("thickness", ocs.transformThickness(dxf.get("thickness") as number));
    }
    dxf.set("extrusion", ocs.newExtrusion);
    this.postTransform(m);
    return this;
  }

  /**
   * Returns WCS vertices in correct order, if argument `close` is `true`, last
   * vertex == first vertex. Does **not** return the duplicated last vertex if
   * the entity represents a triangle.
   */
  wcsVertices(close = false): Vec3[] {
    const ocs = this.ocs();
    return [...ocs.pointsToWcs(this.vertices(close))];
  }

  /**
   * Returns OCS vertices in correct order, if argument `close` is `true`, last
   * vertex == first vertex. Does **not** return the duplicated last vertex if
   * the entity represents a triangle.
   */
  vertices(close = false): Vec3[] {
    const dxf = this.dxf;
    const vertices: Vec3[] = [dxf.vtx0, dxf.vtx1, dxf.vtx2];
    if (!(dxf.vtx3 as Vec3).isEqual(dxf.vtx2)) {
      // face is not a triangle
      vertices.push(dxf.vtx3);
    }

    // adjust weird vertex order of SOLID and TRACE:
    // PORT — upstream comment: "0, 1, 2, 3 -> 0, 1, 3, 2"
    if (vertices.length > 3) {
      [vertices[2], vertices[3]] = [vertices[3]!, vertices[2]!];
    }

    if (close && !vertices[0]!.isclose(vertices[vertices.length - 1]!)) {
      vertices.push(vertices[0]!);
    }
    return vertices;
  }
}

/** DXF TRACE entity. */
export class Trace extends Solid {
  static override DXFTYPE = "TRACE";
}

export const acdb_face: DefSubclass = new DefSubclass("AcDbFace", {
  // 1. corner WCS:
  vtx0: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // 2. corner WCS:
  vtx1: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
  // 3. corner WCS:
  vtx2: new DXFAttr(12, { xtype: XType.point3d, default: NULLVEC }),
  // 4. corner WCS:
  // If only three corners are entered to define the SOLID, then the fourth
  // corner coordinate is the same as the third.
  vtx3: new DXFAttr(13, { xtype: XType.point3d, default: NULLVEC }),
  // invisible:
  // 1 = First edge is invisible
  // 2 = Second edge is invisible
  // 4 = Third edge is invisible
  // 8 = Fourth edge is invisible
  invisible_edges: new DXFAttr(70, { default: 0, optional: true }),
});
export const acdb_face_group_codes: ReadonlyMap<number, string | string[]> =
  groupCodeMapping(acdb_face);
export const merged_face_group_codes: ReadonlyMap<number, string> =
  mergeGroupCodeMappings(
    acdb_entity_group_codes,
    acdb_face_group_codes,
  ) as ReadonlyMap<number, string>;

/** DXF 3DFACE entity. */
export class Face3d extends _Base {
  // IMPORTANT: for 3DFACE the last two vertices are in regular order:
  // a square has the vertex order 0-1-2-3

  static override DXFTYPE = "3DFACE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_face,
  );

  /** Returns `true` if edge `num` is an invisible edge. */
  isInvisibleEdge(num: number): boolean {
    if (num < 0 || num > 4) {
      throw new Error(`invalid edge: ${num}`);
    }
    return Boolean((this.dxf.invisible_edges as number) & (1 << num));
  }

  /**
   * Set visibility of edge `num`, status `true` for visible, status `false`
   * for invisible.
   */
  setEdgeVisibility(num: number, visible = false): void {
    if (num < 0 || num >= 4) {
      throw new Error(`invalid edge: ${num}`);
    }
    if (!visible) {
      this.dxf.invisible_edges = (this.dxf.invisible_edges as number) | (1 << num);
    } else {
      this.dxf.invisible_edges = (this.dxf.invisible_edges as number) & ~(1 << num);
    }
  }

  getEdgesVisibility(): boolean[] {
    // if the face is a triangle, a fourth visibility flag
    // may be present but is ignored
    const result: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      result.push(!this.isInvisibleEdge(i));
    }
    return result;
  }

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_face_group_codes);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_face.name as string);
    }
    if (!this.dxf.hasattr("vtx3")) {
      this.dxf.vtx3 = this.dxf.vtx2;
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "vtx0",
      "vtx1",
      "vtx2",
      "vtx3",
      "invisible_edges",
    ]);
  }

  /** Transform the 3DFACE entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    // 3DFACE is a real 3d entity
    const [v0, v1, v2, v3] = [
      ...m.transformVertices([dxf.vtx0, dxf.vtx1, dxf.vtx2, dxf.vtx3]),
    ];
    dxf.vtx0 = v0;
    dxf.vtx1 = v1;
    dxf.vtx2 = v2;
    dxf.vtx3 = v3;
    this.postTransform(m);
    return this;
  }

  /**
   * Returns WCS vertices, if argument `close` is `true`, the first vertex is
   * also returned as closing last vertex.
   *
   * Returns 4 vertices when `close` is `false` and 5 vertices when `close` is
   * `true`. Some edges may have zero-length. This is a compatibility interface
   * to SOLID and TRACE. The 3DFACE entity is already defined by WCS vertices.
   */
  wcsVertices(close = false): Vec3[] {
    const dxf = this.dxf;
    const vertices: Vec3[] = [dxf.vtx0, dxf.vtx1, dxf.vtx2];
    const vtx3 = dxf.get("vtx3");
    if (vtx3 instanceof Vec3 && !vtx3.isEqual(dxf.vtx2)) {
      // face is not a triangle
      vertices.push(vtx3);
    }
    if (close) {
      vertices.push(vertices[0]!);
    }
    return vertices;
  }
}

// PORT: `@register_entity` for Solid, Trace and Face3d (mirrors upstream solid.py).
factory.registerEntity(Solid as unknown as typeof DXFEntity);
factory.registerEntity(Trace as unknown as typeof DXFEntity);
factory.registerEntity(Face3d as unknown as typeof DXFEntity);
