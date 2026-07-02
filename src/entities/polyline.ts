// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/polyline.py — the POLYLINE entity family:
//   * `DXFVertex` (the VERTEX entity)
//   * `Polyline` (extends `LinkedEntities`)
//   * `Polyface` + `Polymesh` (casts of `Polyline`) plus the `FaceProxy`,
//     `PolyfaceBuilder` and `MeshVertexCache` helper classes.
//   * module helper `vertex_attribs`.
// See CONVENTIONS.md and docs/PLAN_ENTITIES.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `Polyline.vertices` (Python `@property` returning `self._sub_entities`) is a
//   TS getter returning the live `_sub_entities` array (cast to `DXFVertex[]`),
//   so `vertices.push` / `vertices.splice` mutate in place exactly like upstream
//   list slicing (`self.vertices[pos:pos] = ...`, `del self.vertices[i]`).
// * `__len__`→`length` getter, `__getitem__(pos)`→`at(pos)` (no slicing; the
//   ported tests slice the plain `vertices` array or the list from `points()`).
// * `virtual_entities` / `explode` need `render.polyline` / `explode` (phase 5)
//   → they throw `Error("PORT: needs render/explode, phase 5")`.
// * `cast()` is invoked by `factory.new` / `factory.load` (see factory.ts) to
//   upgrade a loaded/created POLYLINE into `Polyface` / `Polymesh`.
// * `Polyface.from_polyline` / `Polymesh.from_polyline` read the source's live
//   sub-entity array via the public `vertices` getter (the base `_sub_entities`
//   is `protected` on `LinkedEntities`; TS forbids reading it off a base-typed
//   reference from the subclass, so the getter is the seam).
// ============================================================================

import {
  isGreaterOrEqualZero,
  isOneOf,
  isNotNullVector,
} from "../lldxf/validator.js";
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
import {
  DXF12,
  SUBCLASS_MARKER,
  VERTEXNAMES,
  VERTEX_FLAGS,
  VTX_3D_POLYFACE_MESH_VERTEX,
  DXFIndexError,
} from "../lldxf/const.js";
import { pyRound } from "../python.js";
import {
  Vec3,
  Matrix44,
  Z_AXIS,
  NULLVEC,
  OCSTransform,
  NonUniformScalingError,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Auditor } from "../audit.js";
import { AuditError } from "../audit.js";
import {
  DXFEntity,
  base_class,
  SubclassProcessor,
} from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  acdb_entity_group_codes,
} from "./dxfgfx.js";
import { LinkedEntities } from "./subentity.js";
import { FORMAT_CODES } from "./lwpolyline.js";
import type { DXFNamespace } from "./dxfns.js";
import * as factory from "./factory.js";
import { virtualPolylineEntities } from "../render/polylineRenderer.js";
import { explodeEntity } from "../explode.js";
import type { EntityQuery } from "../query.js";

export {
  Polyline,
  Polyface,
  Polymesh,
  DXFVertex,
  FaceProxy,
  PolyfaceBuilder,
  MeshVertexCache,
  vertexAttribs,
  acdb_polyline,
  acdb_vertex,
};

// A single face is a sequence of (x, y, z) points (ezdxf `FaceType`).
type FaceType = Iterable<UVec>;

const acdb_polyline: DefSubclass = new DefSubclass("AcDbPolylineDummy", {
  // AcDbPolylineDummy is a temporary solution while loading
  // Group code 66 is obsolete - Vertices follow flag
  // Elevation is a "dummy" point. The x and y values are always 0,
  // and the Z value is the polyline elevation:
  elevation: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Polyline flags (bit-coded):
  // 1 = closed POLYLINE or a POLYMESH closed in the M direction
  // 2 = Curve-fit vertices have been added
  // 4 = Spline-fit vertices have been added
  // 8 = 3D POLYLINE
  // 16 = POLYMESH
  // 32 = POLYMESH is closed in the N direction
  // 64 = POLYFACE
  // 128 = linetype pattern is generated continuously around the vertices
  flags: new DXFAttr(70, { default: 0 }),
  default_start_width: new DXFAttr(40, { default: 0, optional: true }),
  default_end_width: new DXFAttr(41, { default: 0, optional: true }),
  m_count: new DXFAttr(71, {
    default: 0,
    optional: true,
    validator: isGreaterOrEqualZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  n_count: new DXFAttr(72, {
    default: 0,
    optional: true,
    validator: isGreaterOrEqualZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  m_smooth_density: new DXFAttr(73, { default: 0, optional: true }),
  n_smooth_density: new DXFAttr(74, { default: 0, optional: true }),
  // Curves and smooth surface type:
  // 0 = No smooth surface fitted
  // 5 = Quadratic B-spline surface
  // 6 = Cubic B-spline surface
  // 8 = Bezier surface
  smooth_type: new DXFAttr(75, {
    default: 0,
    optional: true,
    validator: isOneOf(new Set([0, 5, 6, 8])) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
const acdb_polyline_group_codes = groupCodeMapping(acdb_polyline, {
  ignore: [66],
});
const merged_polyline_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes as ReadonlyMap<number, string>,
  acdb_polyline_group_codes as ReadonlyMap<number, string>,
);

// Notes to SEQEND:
//
// A virtual POLYLINE does not need a SEQEND, because it can not be exported,
// therefore the SEQEND entity should not be created in the
// DXFEntity.postNewHook() method.
//
// A bounded POLYLINE needs a SEQEND to be valid at export, therefore the
// LinkedEntities.postBindHook() method creates a new SEQEND after binding the
// entity to a document if needed.

/**
 * DXF POLYLINE entity.
 *
 * The POLYLINE entity is hard owner of its VERTEX entities and the SEQEND
 * entity:
 *
 *   VERTEX.dxf.owner == POLYLINE.dxf.handle
 *   SEQEND.dxf.owner == POLYLINE.dxf.handle
 */
class Polyline extends LinkedEntities {
  static override DXFTYPE = "POLYLINE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_polyline,
  );

  // polyline flags (70)
  static CLOSED = 1;
  static MESH_CLOSED_M_DIRECTION = Polyline.CLOSED;
  static CURVE_FIT_VERTICES_ADDED = 2;
  static SPLINE_FIT_VERTICES_ADDED = 4;
  static POLYLINE_3D = 8;
  static POLYMESH = 16;
  static MESH_CLOSED_N_DIRECTION = 32;
  static POLYFACE = 64;
  static GENERATE_LINETYPE_PATTERN = 128;
  // polymesh smooth type (75)
  static NO_SMOOTH = 0;
  static QUADRATIC_BSPLINE = 5;
  static CUBIC_BSPLINE = 6;
  static BEZIER_SURFACE = 8;
  static ANY3D = Polyline.POLYLINE_3D | Polyline.POLYMESH | Polyline.POLYFACE;

  get vertices(): DXFVertex[] {
    return this._sub_entities as unknown as DXFVertex[];
  }

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_polyline_group_codes);
    }
    return dxf;
  }

  /** Export POLYLINE entity and all linked entities: VERTEX, SEQEND. */
  override exportDxf(tagwriter: AbstractTagWriter): void {
    super.exportDxf(tagwriter);
    // export sub-entities
    this.processSubEntities((e) => e.exportDxf(tagwriter));
  }

  /** Export POLYLINE specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, this.getMode());
    }

    tagwriter.writeTag2(66, 1); // Vertices follow
    this.dxf.exportDxfAttribs(tagwriter, [
      "elevation",
      "flags",
      "default_start_width",
      "default_end_width",
      "m_count",
      "n_count",
      "m_smooth_density",
      "n_smooth_density",
      "smooth_type",
      "thickness",
      "extrusion",
    ]);
  }

  /**
   * Event handler for layer change. Changes also the layer of all vertices.
   */
  onLayerChange(layer: string): void {
    for (const v of this.vertices) {
      v.dxf.layer = layer;
    }
  }

  /**
   * Event handler for linetype change. Changes also the linetype of all
   * vertices.
   */
  onLinetypeChange(linetype: string): void {
    for (const v of this.vertices) {
      v.dxf.linetype = linetype;
    }
  }

  getVertexFlags(): number {
    return VERTEX_FLAGS[this.getMode()]!;
  }

  /**
   * Returns POLYLINE type as string:
   * "AcDb2dPolyline", "AcDb3dPolyline", "AcDbPolygonMesh" or "AcDbPolyFaceMesh".
   */
  getMode(): string {
    if (this.is3dPolyline) {
      return "AcDb3dPolyline";
    } else if (this.isPolygonMesh) {
      return "AcDbPolygonMesh";
    } else if (this.isPolyFaceMesh) {
      return "AcDbPolyFaceMesh";
    } else {
      return "AcDb2dPolyline";
    }
  }

  /** `true` if POLYLINE is a 2D polyline. */
  get is2dPolyline(): boolean {
    return ((this.dxf.get("flags") as number) & Polyline.ANY3D) === 0;
  }

  /** `true` if POLYLINE is a 3D polyline. */
  get is3dPolyline(): boolean {
    return Boolean((this.dxf.get("flags") as number) & Polyline.POLYLINE_3D);
  }

  /** `true` if POLYLINE is a polygon mesh, see {@link Polymesh}. */
  get isPolygonMesh(): boolean {
    return Boolean((this.dxf.get("flags") as number) & Polyline.POLYMESH);
  }

  /** `true` if POLYLINE is a poly face mesh, see {@link Polyface}. */
  get isPolyFaceMesh(): boolean {
    return Boolean((this.dxf.get("flags") as number) & Polyline.POLYFACE);
  }

  /** `true` if POLYLINE is closed. */
  get isClosed(): boolean {
    return Boolean((this.dxf.get("flags") as number) & Polyline.CLOSED);
  }

  /** `true` if POLYLINE (as {@link Polymesh}) is closed in m direction. */
  get isMClosed(): boolean {
    return Boolean(
      (this.dxf.get("flags") as number) & Polyline.MESH_CLOSED_M_DIRECTION,
    );
  }

  /** `true` if POLYLINE (as {@link Polymesh}) is closed in n direction. */
  get isNClosed(): boolean {
    return Boolean(
      (this.dxf.get("flags") as number) & Polyline.MESH_CLOSED_N_DIRECTION,
    );
  }

  /** Returns `true` if 2D POLYLINE has an arc segment. */
  get hasArc(): boolean {
    if (this.is2dPolyline) {
      return this.vertices.some(
        (v) => v.dxf.hasattr("bulge") && Boolean(v.dxf.get("bulge")),
      );
    } else {
      return false;
    }
  }

  /**
   * Returns `true` if 2D POLYLINE has default width values or any segment with
   * width attributes.
   */
  get hasWidth(): boolean {
    if (this.is2dPolyline) {
      if (
        this.dxf.hasattr("default_start_width") &&
        Boolean(this.dxf.get("default_start_width"))
      ) {
        return true;
      }
      if (
        this.dxf.hasattr("default_end_width") &&
        Boolean(this.dxf.get("default_end_width"))
      ) {
        return true;
      }
      for (const v of this.vertices) {
        if (v.dxf.hasattr("start_width") && Boolean(v.dxf.get("start_width"))) {
          return true;
        }
        if (v.dxf.hasattr("end_width") && Boolean(v.dxf.get("end_width"))) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Close POLYMESH in m direction if `status` is `true` (also closes POLYLINE),
   * clears closed state if `status` is `false`.
   */
  mClose(status = true): void {
    this.setFlagState(Polyline.MESH_CLOSED_M_DIRECTION, status, "flags");
  }

  /**
   * Close POLYMESH in n direction if `status` is `true`, clears closed state if
   * `status` is `false`.
   */
  nClose(status = true): void {
    this.setFlagState(Polyline.MESH_CLOSED_N_DIRECTION, status, "flags");
  }

  /**
   * Set closed state of POLYMESH and POLYLINE in m direction and n direction.
   * `true` sets the closed flag, `false` clears the closed flag.
   */
  close(mClose = true, nClose = false): void {
    this.mClose(mClose);
    this.nClose(nClose);
  }

  /** Returns count of {@link DXFVertex} entities. */
  get length(): number {
    return this.vertices.length;
  }

  /** Get {@link DXFVertex} entity at position `pos`. */
  at(pos: number): DXFVertex {
    return this.vertices[pos]!;
  }

  /**
   * Returns all polyline points in OCS or WCS coordinates as {@link Vec3}.
   *
   * These are the raw location coordinates stored in the VERTEX entities. A
   * separately stored elevation value will not be applied. The points of 2D
   * polylines are OCS coordinates, other polyline types return WCS coordinates.
   */
  *points(): IterableIterator<Vec3> {
    for (const vertex of this.vertices) {
      yield vertex.dxf.get("location") as Vec3;
    }
  }

  /** Returns all polyline points in WCS coordinates as {@link Vec3}. */
  *pointsInWcs(): IterableIterator<Vec3> {
    if (!this.is2dPolyline) {
      yield* this.points();
      return;
    }

    let points: Iterable<Vec3> = this.points();
    const elevation: number = (this.dxf.elevation as Vec3).z;
    if (elevation) {
      points = mapIter(points, (p) => p.replace(undefined, undefined, elevation));
    }

    if (Z_AXIS.isclose(this.dxf.extrusion as UVec)) {
      // OCS == WCS
      yield* points;
      return;
    }

    const ocs = this.ocs();
    yield* ocs.pointsToWcs(points);
  }

  _appendVertex(vertex: DXFVertex): void {
    this.vertices.push(vertex);
  }

  /** Append multiple VERTEX entities at location `points`. */
  appendVertices(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): void {
    const attribs = { ...(dxfattribs ?? {}) };
    for (const vertex of this._buildDxfVertices(points, attribs)) {
      this._appendVertex(vertex);
    }
  }

  /**
   * Append multiple VERTEX entities at location `points`, using a user defined
   * point `format`.
   */
  appendFormattedVertices(
    points: Iterable<readonly unknown[]>,
    format = "xy",
    dxfattribs?: Record<string, unknown>,
  ): void {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["flags"] = ((attribs["flags"] as number) ?? 0) | this.getVertexFlags();

    // same DXF attributes for VERTEX entities as for POLYLINE
    attribs["owner"] = this.dxf.owner;
    attribs["layer"] = this.dxf.layer;
    if (this.dxf.hasattr("linetype")) {
      attribs["linetype"] = this.dxf.linetype;
    }

    for (const point of points) {
      const vertexAttr = { ...vertexAttribs(point, format), ...attribs };
      const vertex = this._newCompoundEntity("VERTEX", vertexAttr) as unknown as DXFVertex;
      this._appendVertex(vertex);
    }
  }

  /** Append a single VERTEX entity at location `point`. */
  appendVertex(point: UVec, dxfattribs?: Record<string, unknown>): void {
    const attribs = { ...(dxfattribs ?? {}) };
    for (const vertex of this._buildDxfVertices([point], attribs)) {
      this._appendVertex(vertex);
    }
  }

  /** Insert vertices `points` into the vertices list at insertion location `pos`. */
  insertVertices(
    pos: number,
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const attribs = { ...(dxfattribs ?? {}) };
    this.vertices.splice(pos, 0, ...this._buildDxfVertices(points, attribs));
  }

  /** Converts point (x, y, z) tuples into DXFVertex objects. */
  *_buildDxfVertices(
    points: Iterable<UVec>,
    dxfattribs: Record<string, unknown>,
  ): IterableIterator<DXFVertex> {
    dxfattribs["flags"] =
      ((dxfattribs["flags"] as number) ?? 0) | this.getVertexFlags();

    // same DXF attributes for VERTEX entities as for POLYLINE
    dxfattribs["owner"] = this.dxf.handle;
    dxfattribs["layer"] = this.dxf.layer;
    if (this.dxf.hasattr("linetype")) {
      dxfattribs["linetype"] = this.dxf.linetype;
    }
    for (const point of points) {
      dxfattribs["location"] = new Vec3(point);
      yield this._newCompoundEntity("VERTEX", dxfattribs) as unknown as DXFVertex;
    }
  }

  cast(): Polyline | Polymesh | Polyface {
    const mode = this.getMode();
    if (mode === "AcDbPolyFaceMesh") {
      return Polyface.fromPolyline(this);
    } else if (mode === "AcDbPolygonMesh") {
      return Polymesh.fromPolyline(this);
    } else {
      return this;
    }
  }

  /**
   * Transform the POLYLINE entity by transformation matrix `m` inplace.
   *
   * A non-uniform scaling is not supported if a 2D POLYLINE contains circular
   * arc segments (bulges).
   *
   * @throws {NonUniformScalingError} for non-uniform scaling of a 2D POLYLINE
   *   containing circular arc segments (bulges)
   */
  override transform(m: Matrix44): this {
    const _ocsLocations = (elevation: number | null): Vec3[] => {
      const result: Vec3[] = [];
      for (const vertex of this.vertices) {
        let location = vertex.dxf.get("location") as Vec3;
        if (elevation !== null) {
          // Older DXF versions may not have written the z-axis, so replace the
          // existing z-axis by the elevation value.
          location = location.replace(undefined, undefined, elevation);
        }
        result.push(location);
      }
      return result;
    };

    if (this.is2dPolyline) {
      const dxf = this.dxf;
      const ocs = new OCSTransform(this.dxf.extrusion as Vec3, m);
      if (!ocs.scaleUniform && this.hasArc) {
        throw new NonUniformScalingError(
          "2D POLYLINE containing arcs (bulges) does not support non uniform scaling",
        );
        // The caller function has to catch this exception and explode the
        // 2D POLYLINE into LINE and ELLIPSE entities.
      }
      let zAxis: number | null;
      if (dxf.hasattr("elevation")) {
        zAxis = (dxf.get("elevation") as Vec3).z;
      } else {
        zAxis = null;
      }
      const vertices = _ocsLocations(zAxis).map((location) =>
        ocs.transformVertex(location),
      );

      // All vertices of a 2D polyline must have the same z-axis, which is the
      // elevation of the polyline:
      if (vertices.length) {
        dxf.set("elevation", vertices[0]!.replace(0.0, 0.0));
      }

      const subVertices = this.vertices;
      for (let i = 0; i < subVertices.length && i < vertices.length; i++) {
        const vdxf = subVertices[i]!.dxf;
        vdxf.set("location", vertices[i]!);
        if (vdxf.hasattr("start_width")) {
          vdxf.set("start_width", ocs.transformWidth(vdxf.get("start_width") as number));
        }
        if (vdxf.hasattr("end_width")) {
          vdxf.set("end_width", ocs.transformWidth(vdxf.get("end_width") as number));
        }
      }

      if (dxf.hasattr("default_start_width")) {
        dxf.set(
          "default_start_width",
          ocs.transformWidth(dxf.get("default_start_width") as number),
        );
      }
      if (dxf.hasattr("default_end_width")) {
        dxf.set(
          "default_end_width",
          ocs.transformWidth(dxf.get("default_end_width") as number),
        );
      }
      if (dxf.hasattr("thickness")) {
        dxf.set("thickness", ocs.transformThickness(dxf.get("thickness") as number));
      }

      dxf.set("extrusion", ocs.newExtrusion);
    } else {
      for (const vertex of this.vertices) {
        vertex.transform(m);
      }
    }
    this.postTransform(m);
    return this;
  }

  /**
   * Explode the POLYLINE entity as DXF primitives (LINE, ARC or 3DFACE) into the
   * target layout.
   */
  explode(targetLayout?: unknown): EntityQuery {
    return explodeEntity(
      this as unknown as DXFGraphic,
      (targetLayout as never) ?? null,
    );
  }

  /**
   * Yields the graphical representation of POLYLINE as virtual DXF primitives
   * (LINE, ARC or 3DFACE).
   */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    for (const e of virtualPolylineEntities(this)) {
      (e as unknown as DXFGraphic).setSourceOfCopy(this);
      yield e as unknown as DXFGraphic;
    }
  }

  /** Audit and repair the POLYLINE entity. */
  override audit(auditor: Auditor): void {
    const doc = this.doc;
    const owner = this.dxf.handle;
    const layer = this.dxf.layer;

    const auditSubEntity = (entity: DXFEntity): void => {
      entity.doc = doc; // grant same document
      const dxf = entity.dxf;
      if (dxf.owner !== owner) {
        dxf.owner = owner;
      }
      if (dxf.layer !== layer) {
        dxf.layer = layer;
      }
    };

    for (const vertex of this.vertices) {
      auditSubEntity(vertex);
    }

    const seqend = this.seqend;
    if (seqend) {
      auditSubEntity(seqend);
    } else if (doc) {
      this.newSeqend();
      auditor.fixedError(
        AuditError.MISSING_REQUIRED_SEQEND,
        `Created required SEQEND entity for ${this.toString()}.`,
        this,
      );
    }
  }
}

/**
 * PolyFace structure:
 *
 *   POLYLINE
 *     AcDbEntity
 *     AcDbPolyFaceMesh
 *   VERTEX - Vertex
 *     AcDbEntity
 *     AcDbVertex
 *     AcDbPolyFaceMeshVertex
 *   VERTEX - Face
 *     AcDbEntity
 *     AcDbFaceRecord
 *   SEQEND
 *
 * Order of mesh_vertices and face_records is important (DXF R2010):
 *   1. mesh_vertices: the polyface mesh vertex locations
 *   2. face_records: indices of the face forming vertices
 */
class Polyface extends Polyline {
  static fromPolyline(polyline: Polyline): Polyface {
    const polyface = Polyface.shallowCopy(polyline) as unknown as Polyface;
    polyface._sub_entities = polyline.vertices as unknown as DXFGraphic[];
    polyface.seqend = polyline.seqend;
    // do not destroy polyline - all data would be lost
    return polyface;
  }

  /** Append a single face. A `face` is a sequence of (x, y, z) tuples. */
  appendFace(face: FaceType, dxfattribs?: Record<string, unknown>): void {
    this.appendFaces([face], dxfattribs);
  }

  /** Convert (x, y, z) tuples into DXFVertex objects. */
  _pointsToDxfVertices(
    points: Iterable<UVec>,
    dxfattribs: Record<string, unknown>,
  ): DXFVertex[] {
    dxfattribs["flags"] =
      ((dxfattribs["flags"] as number) ?? 0) | this.getVertexFlags();

    // All vertices have to be on the same layer as the POLYLINE entity:
    dxfattribs["layer"] = this.getDxfAttrib("layer", "0");
    const vertices: DXFVertex[] = [];
    for (const point of points) {
      dxfattribs["location"] = point;
      vertices.push(
        this._newCompoundEntity("VERTEX", dxfattribs) as unknown as DXFVertex,
      );
    }
    return vertices;
  }

  /**
   * Append multiple `faces`. `faces` is a list of single faces and a single
   * face is a sequence of (x, y, z) tuples.
   */
  appendFaces(faces: Iterable<FaceType>, dxfattribs?: Record<string, unknown>): void {
    const attribs = { ...(dxfattribs ?? {}) };

    const newFaceRecord = (): DXFVertex => {
      attribs["flags"] = VTX_3D_POLYFACE_MESH_VERTEX;
      // location of face record vertex is always (0, 0, 0)
      attribs["location"] = new Vec3();
      return this._newCompoundEntity("VERTEX", attribs) as unknown as DXFVertex;
    };

    const [existingVertices, existingFaces] = this.indexedFaces();
    const newFaces: FaceProxy[] = [];
    for (const face of faces) {
      const faceMeshVertices = this._pointsToDxfVertices(face, {});
      // Index of first new vertex
      const index = existingVertices.length;
      existingVertices.push(...faceMeshVertices);
      const faceRecord = new FaceProxy(newFaceRecord(), existingVertices);

      // Set VERTEX indices:
      faceRecord.indices = range(index, index + faceMeshVertices.length);
      newFaces.push(faceRecord);
    }
    this._rebuild(chain(existingFaces, newFaces));
  }

  /** Build a valid POLYFACE structure from `faces`. */
  _rebuild(faces: Iterable<FaceProxy>, precision = 6): void {
    const polyfaceBuilder = new PolyfaceBuilder(faces, precision);
    this._sub_entities = polyfaceBuilder.getVertices() as unknown as DXFGraphic[];
    this.updateCount(polyfaceBuilder.nvertices, polyfaceBuilder.nfaces);
  }

  updateCount(nvertices: number, nfaces: number): void {
    this.dxf.set("m_count", nvertices);
    this.dxf.set("n_count", nfaces);
  }

  /**
   * Rebuilds the {@link Polyface} by merging vertices with nearly same vertex
   * locations.
   */
  optimize(precision = 6): void {
    const [, faces] = this.indexedFaces();
    this._rebuild(faces, precision);
  }

  /**
   * Iterable of all faces, a face is a list of
   * `[vertex, vertex, vertex, [vertex,] face_record]`.
   */
  *faces(): IterableIterator<DXFVertex[]> {
    const [, faces] = this.indexedFaces();
    for (const face of faces) {
      const faceVertices = [...face];
      faceVertices.push(face.faceRecord);
      yield faceVertices;
    }
  }

  /** Returns a list of all vertices and a generator of FaceProxy() objects. */
  indexedFaces(): [DXFVertex[], IterableIterator<FaceProxy>] {
    const vertices: DXFVertex[] = [];
    const faceRecords: DXFVertex[] = [];
    for (const vertex of this.vertices) {
      (vertex.isPolyFaceMeshVertex ? vertices : faceRecords).push(vertex);
    }

    const faces = mapIter(faceRecords, (faceRecord) => new FaceProxy(faceRecord, vertices));
    return [vertices, faces];
  }
}

/**
 * Represents a single face of a polyface structure. (internal class)
 *
 * vertices: list of all polyface vertices.
 * faceRecord: the face forming vertex of type `AcDbFaceRecord`, contains the
 *   indices to the face building vertices. Indices of the DXF structure are
 *   1-based and a negative index indicates the beginning of an invisible edge.
 *   `faceRecord.dxf.color` determines the color of the face.
 * indices: indices to the face building vertices. These indices are 0-based and
 *   are used to get vertices from the list `vertices`.
 */
class FaceProxy {
  vertices: readonly DXFVertex[];
  faceRecord: DXFVertex;
  indices: readonly number[];

  constructor(faceRecord: DXFVertex, vertices: readonly DXFVertex[]) {
    this.vertices = vertices;
    this.faceRecord = faceRecord;
    this.indices = this._indices();
  }

  /** Returns count of face vertices (without faceRecord). */
  get length(): number {
    return this.indices.length;
  }

  /** Returns {@link DXFVertex} at position `pos` (0-based). */
  at(pos: number): DXFVertex {
    return this.vertices[this.indices[pos]!]!;
  }

  *[Symbol.iterator](): IterableIterator<DXFVertex> {
    for (const index of this.indices) {
      yield this.vertices[index]!;
    }
  }

  /** Returns iterable of all face vertex locations as (x, y, z) tuples. */
  *points(): IterableIterator<UVec> {
    for (const vertex of this) {
      yield vertex.dxf.get("location") as UVec;
    }
  }

  *_rawIndices(): IterableIterator<number> {
    for (const name of VERTEXNAMES) {
      yield this.faceRecord.getDxfAttrib(name, 0) as number;
    }
  }

  _indices(): number[] {
    const result: number[] = [];
    for (const index of this._rawIndices()) {
      if (index !== 0) {
        result.push(Math.abs(index) - 1);
      }
    }
    return result;
  }

  /** Returns `true` if the edge starting at vertex `pos` (0-based) is visible. */
  isEdgeVisible(pos: number): boolean {
    const name = VERTEXNAMES[pos]!;
    return (this.faceRecord.getDxfAttrib(name) as number) > 0;
  }
}

/** Optimized POLYFACE builder. (internal class) */
class PolyfaceBuilder {
  precision: number;
  faces: DXFVertex[];
  vertices: DXFVertex[];
  indexMapping: Map<string, number>;

  constructor(faces: Iterable<FaceProxy>, precision = 6) {
    this.precision = precision;
    this.faces = [];
    this.vertices = [];
    this.indexMapping = new Map();
    this.build(faces);
  }

  get nvertices(): number {
    return this.vertices.length;
  }

  get nfaces(): number {
    return this.faces.length;
  }

  getVertices(): DXFVertex[] {
    const vertices = this.vertices.slice();
    vertices.push(...this.faces);
    return vertices;
  }

  build(faces: Iterable<FaceProxy>): void {
    for (const face of faces) {
      const faceRecord = face.faceRecord;
      let i = 0;
      for (const vertex of face) {
        const name = VERTEXNAMES[i]!;
        const index = this.add(vertex);
        // preserve sign of old index value
        const sign = (faceRecord.dxf.get(name, 0) as number) < 0 ? -1 : 1;
        faceRecord.dxf.set(name, (index + 1) * sign);
        i += 1;
      }
      this.faces.push(faceRecord);
    }
  }

  add(vertex: DXFVertex): number {
    const location = vertex.dxf.get("location") as Vec3;
    const key = [location.x, location.y, location.z]
      .map((coord) => pyRound(coord, this.precision))
      .join(",");
    const existing = this.indexMapping.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const index = this.vertices.length;
    this.indexMapping.set(key, index);
    this.vertices.push(vertex);
    return index;
  }
}

/**
 * PolyMesh structure:
 *
 *   POLYLINE
 *     AcDbEntity
 *     AcDbPolygonMesh
 *   VERTEX
 *     AcDbEntity
 *     AcDbVertex
 *     AcDbPolygonMeshVertex
 */
class Polymesh extends Polyline {
  static fromPolyline(polyline: Polyline): Polymesh {
    const polymesh = Polymesh.shallowCopy(polyline) as unknown as Polymesh;
    polymesh._sub_entities = polyline.vertices as unknown as DXFGraphic[];
    polymesh.seqend = polyline.seqend;
    return polymesh;
  }

  /** Set location and DXF attributes of a single mesh vertex. */
  setMeshVertex(
    pos: readonly [number, number],
    point: UVec,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const attribs = { ...(dxfattribs ?? {}) };
    attribs["location"] = point;
    const vertex = this.getMeshVertex(pos);
    vertex.updateDxfAttribs(attribs);
  }

  /** Get a single mesh vertex. */
  getMeshVertex(pos: readonly [number, number]): DXFVertex {
    const mCount = this.dxf.get("m_count") as number;
    const nCount = this.dxf.get("n_count") as number;
    const [m, n] = pos;
    if (0 <= m && m < mCount && 0 <= n && n < nCount) {
      return this.vertices[m * nCount + n]!;
    } else {
      throw new DXFIndexError(`(${pos[0]}, ${pos[1]})`);
    }
  }

  /**
   * Get a {@link MeshVertexCache} object for this POLYMESH. The caching object
   * provides fast access to the `location` attribute of mesh vertices.
   */
  getMeshVertexCache(): MeshVertexCache {
    return new MeshVertexCache(this);
  }
}

/**
 * Cache mesh vertices in a dict, keys are 0-based (row, col) tuples.
 *
 * Writing to the cache doesn't change the DXF entity, except through the
 * location values returned/set on the referenced vertices.
 */
class MeshVertexCache {
  vertices: Map<string, DXFVertex>;

  constructor(mesh: Polyline) {
    this.vertices = this._setup(
      mesh,
      mesh.dxf.get("m_count") as number,
      mesh.dxf.get("n_count") as number,
    );
  }

  _setup(mesh: Polyline, mCount: number, nCount: number): Map<string, DXFVertex> {
    const cache = new Map<string, DXFVertex>();
    const vertices = mesh.vertices[Symbol.iterator]();
    for (let m = 0; m < mCount; m++) {
      for (let n = 0; n < nCount; n++) {
        cache.set(cacheKey(m, n), vertices.next().value as DXFVertex);
      }
    }
    return cache;
  }

  /** Get mesh vertex location as {@link Vec3}. */
  get(pos: readonly [number, number]): UVec {
    const vertex = this.vertices.get(cacheKey(pos[0], pos[1]));
    if (vertex === undefined) {
      throw new DXFIndexError(`(${pos[0]}, ${pos[1]})`);
    }
    return vertex.dxf.get("location") as UVec;
  }

  /** Set mesh vertex location. */
  set(pos: readonly [number, number], location: UVec): void {
    const vertex = this.vertices.get(cacheKey(pos[0], pos[1]));
    if (vertex === undefined) {
      throw new DXFIndexError(`(${pos[0]}, ${pos[1]})`);
    }
    vertex.dxf.set("location", location);
  }
}

function cacheKey(m: number, n: number): string {
  return `${m},${n}`;
}

const acdb_vertex: DefSubclass = new DefSubclass("AcDbVertex", {
  // last subclass index -1
  // Location point in OCS if 2D, and WCS if 3D
  location: new DXFAttr(10, { xtype: XType.point3d }),
  start_width: new DXFAttr(40, { default: 0, optional: true }),
  end_width: new DXFAttr(41, { default: 0, optional: true }),
  // Bulge (optional; default is 0). The bulge is the tangent of one fourth the
  // included angle for an arc segment, made negative if the arc goes clockwise
  // from the start point to the endpoint. A bulge of 0 indicates a straight
  // segment, and a bulge of 1 is a semicircle.
  bulge: new DXFAttr(42, { default: 0, optional: true }),
  flags: new DXFAttr(70, { default: 0 }),
  // Curve fit tangent direction (in degrees)
  tangent: new DXFAttr(50, { optional: true }),
  vtx0: new DXFAttr(71, { optional: true }),
  vtx1: new DXFAttr(72, { optional: true }),
  vtx2: new DXFAttr(73, { optional: true }),
  vtx3: new DXFAttr(74, { optional: true }),
  vertex_identifier: new DXFAttr(91, { optional: true }),
});
const acdb_vertex_group_codes = groupCodeMapping(acdb_vertex);
const merged_vertex_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes as ReadonlyMap<number, string>,
  acdb_vertex_group_codes as ReadonlyMap<number, string>,
);

/** DXF VERTEX entity. */
class DXFVertex extends DXFGraphic {
  static override DXFTYPE = "VERTEX";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_vertex,
  );

  // Extra vertex created by curve-fitting:
  static EXTRA_VERTEX_CREATED = 1;
  // Curve-fit tangent defined for this vertex. A curve-fit tangent direction of
  // 0 may be omitted from the DXF output, but is significant if this bit is set:
  static CURVE_FIT_TANGENT = 2;
  // 4 = unused, never set in dxf files
  // Spline vertex created by spline-fitting
  static SPLINE_VERTEX_CREATED = 8;
  static SPLINE_FRAME_CONTROL_POINT = 16;
  static POLYLINE_3D_VERTEX = 32;
  static POLYGON_MESH_VERTEX = 64;
  static POLYFACE_MESH_VERTEX = 128;
  static FACE_FLAGS = DXFVertex.POLYGON_MESH_VERTEX + DXFVertex.POLYFACE_MESH_VERTEX;
  static VTX3D =
    DXFVertex.POLYLINE_3D_VERTEX +
    DXFVertex.POLYGON_MESH_VERTEX +
    DXFVertex.POLYFACE_MESH_VERTEX;

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_vertex_group_codes);
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    // VERTEX can have 3 subclasses if representing a `face record` or 4
    // subclasses if representing a vertex location, just the last subclass
    // contains data.
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      if (this.isFaceRecord) {
        tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbFaceRecord");
      } else {
        tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbVertex");
        if (this.is3dPolylineVertex) {
          tagwriter.writeTag2(SUBCLASS_MARKER, "AcDb3dPolylineVertex");
        } else if (this.isPolyFaceMeshVertex) {
          tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbPolyFaceMeshVertex");
        } else if (this.isPolygonMeshVertex) {
          tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbPolygonMeshVertex");
        } else {
          tagwriter.writeTag2(SUBCLASS_MARKER, "AcDb2dVertex");
        }
      }
    }

    this.dxf.exportDxfAttribs(tagwriter, [
      "location",
      "start_width",
      "end_width",
      "bulge",
      "flags",
      "tangent",
      "vtx0",
      "vtx1",
      "vtx2",
      "vtx3",
      "vertex_identifier",
    ]);
  }

  get is2dPolylineVertex(): boolean {
    return ((this.dxf.get("flags") as number) & DXFVertex.VTX3D) === 0;
  }

  get is3dPolylineVertex(): boolean {
    return Boolean((this.dxf.get("flags") as number) & DXFVertex.POLYLINE_3D_VERTEX);
  }

  get isPolygonMeshVertex(): boolean {
    return Boolean((this.dxf.get("flags") as number) & DXFVertex.POLYGON_MESH_VERTEX);
  }

  get isPolyFaceMeshVertex(): boolean {
    return (
      ((this.dxf.get("flags") as number) & DXFVertex.FACE_FLAGS) ===
      DXFVertex.FACE_FLAGS
    );
  }

  get isFaceRecord(): boolean {
    return (
      ((this.dxf.get("flags") as number) & DXFVertex.FACE_FLAGS) ===
      DXFVertex.POLYFACE_MESH_VERTEX
    );
  }

  /** Transform the VERTEX entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    if (this.isFaceRecord) {
      return this;
    }
    this.dxf.set("location", m.transform(this.dxf.get("location") as UVec));
    return this;
  }

  /**
   * Return formatted vertex components as tuple.
   *
   * Format codes:
   *   `x` = x-coordinate, `y` = y-coordinate, `z` = z-coordinate,
   *   `s` = start width, `e` = end width, `b` = bulge value,
   *   `v` = (x, y, z) as tuple.
   */
  format(format = "xyz"): unknown[] {
    const dxf = this.dxf;
    const v = new Vec3(dxf.get("location") as UVec);
    const [x, y, z] = v.xyz;
    const b = dxf.get("bulge");
    const s = dxf.get("start_width");
    const e = dxf.get("end_width");
    const vars: Record<string, unknown> = { x, y, z, b, s, e, v };
    return [...format.toLowerCase()].map((code) => vars[code]);
  }
}

/**
 * Create VERTEX attributes from input data.
 *
 * Format codes:
 *   `x` = x-coordinate, `y` = y-coordinate, `s` = start width, `e` = end width,
 *   `b` = bulge value, `v` = (x, y [,z]) tuple (z-axis is ignored).
 *
 * Returns an object with keys: `location`, `bulge`, `start_width`, `end_width`.
 */
function vertexAttribs(data: readonly unknown[], format = "xyseb"): Record<string, unknown> {
  const attribs: Record<string, unknown> = {};
  const codes = [...format.toLowerCase()].filter((code) => FORMAT_CODES.has(code));
  let location = new Vec3();
  const n = Math.min(codes.length, data.length);
  for (let i = 0; i < n; i++) {
    const code = codes[i]!;
    const value = data[i];
    if (!FORMAT_CODES.has(code)) {
      continue;
    }
    if (code === "v") {
      location = new Vec3(value as UVec);
    } else if (code === "b") {
      attribs["bulge"] = Number(value);
    } else if (code === "s") {
      attribs["start_width"] = Number(value);
    } else if (code === "e") {
      attribs["end_width"] = Number(value);
    } else if (code === "x") {
      location = location.replace(Number(value));
    } else if (code === "y") {
      location = location.replace(undefined, Number(value));
    }
  }
  attribs["location"] = location;
  return attribs;
}

// PORT: small iterator helpers mirroring Python generator expressions and
// `itertools.chain` / `range` used above.
function* mapIter<T, U>(items: Iterable<T>, fn: (item: T) => U): IterableIterator<U> {
  for (const item of items) {
    yield fn(item);
  }
}

function* chain<T>(...iterables: Iterable<T>[]): IterableIterator<T> {
  for (const iterable of iterables) {
    yield* iterable;
  }
}

function range(start: number, stop: number): number[] {
  const result: number[] = [];
  for (let i = start; i < stop; i++) {
    result.push(i);
  }
  return result;
}

// PORT: `@factory.register_entity` for Polyline and DXFVertex (mirrors upstream
// polyline.py). Polyface / Polymesh are casts of Polyline and are NOT registered.
factory.registerEntity(Polyline as unknown as typeof DXFEntity);
factory.registerEntity(DXFVertex as unknown as typeof DXFEntity);
