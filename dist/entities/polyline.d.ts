import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Vec3, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Auditor } from "../audit.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { LinkedEntities } from "./subentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { EntityQuery } from "../query.js";
export { Polyline, Polyface, Polymesh, DXFVertex, FaceProxy, PolyfaceBuilder, MeshVertexCache, vertexAttribs, acdb_polyline, acdb_vertex, };
type FaceType = Iterable<UVec>;
declare const acdb_polyline: DefSubclass;
/**
 * DXF POLYLINE entity.
 *
 * The POLYLINE entity is hard owner of its VERTEX entities and the SEQEND
 * entity:
 *
 *   VERTEX.dxf.owner == POLYLINE.dxf.handle
 *   SEQEND.dxf.owner == POLYLINE.dxf.handle
 */
declare class Polyline extends LinkedEntities {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static CLOSED: number;
    static MESH_CLOSED_M_DIRECTION: number;
    static CURVE_FIT_VERTICES_ADDED: number;
    static SPLINE_FIT_VERTICES_ADDED: number;
    static POLYLINE_3D: number;
    static POLYMESH: number;
    static MESH_CLOSED_N_DIRECTION: number;
    static POLYFACE: number;
    static GENERATE_LINETYPE_PATTERN: number;
    static NO_SMOOTH: number;
    static QUADRATIC_BSPLINE: number;
    static CUBIC_BSPLINE: number;
    static BEZIER_SURFACE: number;
    static ANY3D: number;
    get vertices(): DXFVertex[];
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export POLYLINE entity and all linked entities: VERTEX, SEQEND. */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /** Export POLYLINE specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Event handler for layer change. Changes also the layer of all vertices.
     */
    onLayerChange(layer: string): void;
    /**
     * Event handler for linetype change. Changes also the linetype of all
     * vertices.
     */
    onLinetypeChange(linetype: string): void;
    getVertexFlags(): number;
    /**
     * Returns POLYLINE type as string:
     * "AcDb2dPolyline", "AcDb3dPolyline", "AcDbPolygonMesh" or "AcDbPolyFaceMesh".
     */
    getMode(): string;
    /** `true` if POLYLINE is a 2D polyline. */
    get is2dPolyline(): boolean;
    /** `true` if POLYLINE is a 3D polyline. */
    get is3dPolyline(): boolean;
    /** `true` if POLYLINE is a polygon mesh, see {@link Polymesh}. */
    get isPolygonMesh(): boolean;
    /** `true` if POLYLINE is a poly face mesh, see {@link Polyface}. */
    get isPolyFaceMesh(): boolean;
    /** `true` if POLYLINE is closed. */
    get isClosed(): boolean;
    /** `true` if POLYLINE (as {@link Polymesh}) is closed in m direction. */
    get isMClosed(): boolean;
    /** `true` if POLYLINE (as {@link Polymesh}) is closed in n direction. */
    get isNClosed(): boolean;
    /** Returns `true` if 2D POLYLINE has an arc segment. */
    get hasArc(): boolean;
    /**
     * Returns `true` if 2D POLYLINE has default width values or any segment with
     * width attributes.
     */
    get hasWidth(): boolean;
    /**
     * Close POLYMESH in m direction if `status` is `true` (also closes POLYLINE),
     * clears closed state if `status` is `false`.
     */
    mClose(status?: boolean): void;
    /**
     * Close POLYMESH in n direction if `status` is `true`, clears closed state if
     * `status` is `false`.
     */
    nClose(status?: boolean): void;
    /**
     * Set closed state of POLYMESH and POLYLINE in m direction and n direction.
     * `true` sets the closed flag, `false` clears the closed flag.
     */
    close(mClose?: boolean, nClose?: boolean): void;
    /** Returns count of {@link DXFVertex} entities. */
    get length(): number;
    /** Get {@link DXFVertex} entity at position `pos`. */
    at(pos: number): DXFVertex;
    /**
     * Returns all polyline points in OCS or WCS coordinates as {@link Vec3}.
     *
     * These are the raw location coordinates stored in the VERTEX entities. A
     * separately stored elevation value will not be applied. The points of 2D
     * polylines are OCS coordinates, other polyline types return WCS coordinates.
     */
    points(): IterableIterator<Vec3>;
    /** Returns all polyline points in WCS coordinates as {@link Vec3}. */
    pointsInWcs(): IterableIterator<Vec3>;
    _appendVertex(vertex: DXFVertex): void;
    /** Append multiple VERTEX entities at location `points`. */
    appendVertices(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): void;
    /**
     * Append multiple VERTEX entities at location `points`, using a user defined
     * point `format`.
     */
    appendFormattedVertices(points: Iterable<readonly unknown[]>, format?: string, dxfattribs?: Record<string, unknown>): void;
    /** Append a single VERTEX entity at location `point`. */
    appendVertex(point: UVec, dxfattribs?: Record<string, unknown>): void;
    /** Insert vertices `points` into the vertices list at insertion location `pos`. */
    insertVertices(pos: number, points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): void;
    /** Converts point (x, y, z) tuples into DXFVertex objects. */
    _buildDxfVertices(points: Iterable<UVec>, dxfattribs: Record<string, unknown>): IterableIterator<DXFVertex>;
    cast(): Polyline | Polymesh | Polyface;
    /**
     * Transform the POLYLINE entity by transformation matrix `m` inplace.
     *
     * A non-uniform scaling is not supported if a 2D POLYLINE contains circular
     * arc segments (bulges).
     *
     * @throws {NonUniformScalingError} for non-uniform scaling of a 2D POLYLINE
     *   containing circular arc segments (bulges)
     */
    transform(m: Matrix44): this;
    /**
     * Explode the POLYLINE entity as DXF primitives (LINE, ARC or 3DFACE) into the
     * target layout.
     */
    explode(targetLayout?: unknown): EntityQuery;
    /**
     * Yields the graphical representation of POLYLINE as virtual DXF primitives
     * (LINE, ARC or 3DFACE).
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /** Audit and repair the POLYLINE entity. */
    audit(auditor: Auditor): void;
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
declare class Polyface extends Polyline {
    static fromPolyline(polyline: Polyline): Polyface;
    /** Append a single face. A `face` is a sequence of (x, y, z) tuples. */
    appendFace(face: FaceType, dxfattribs?: Record<string, unknown>): void;
    /** Convert (x, y, z) tuples into DXFVertex objects. */
    _pointsToDxfVertices(points: Iterable<UVec>, dxfattribs: Record<string, unknown>): DXFVertex[];
    /**
     * Append multiple `faces`. `faces` is a list of single faces and a single
     * face is a sequence of (x, y, z) tuples.
     */
    appendFaces(faces: Iterable<FaceType>, dxfattribs?: Record<string, unknown>): void;
    /** Build a valid POLYFACE structure from `faces`. */
    _rebuild(faces: Iterable<FaceProxy>, precision?: number): void;
    updateCount(nvertices: number, nfaces: number): void;
    /**
     * Rebuilds the {@link Polyface} by merging vertices with nearly same vertex
     * locations.
     */
    optimize(precision?: number): void;
    /**
     * Iterable of all faces, a face is a list of
     * `[vertex, vertex, vertex, [vertex,] face_record]`.
     */
    faces(): IterableIterator<DXFVertex[]>;
    /** Returns a list of all vertices and a generator of FaceProxy() objects. */
    indexedFaces(): [DXFVertex[], IterableIterator<FaceProxy>];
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
declare class FaceProxy {
    vertices: readonly DXFVertex[];
    faceRecord: DXFVertex;
    indices: readonly number[];
    constructor(faceRecord: DXFVertex, vertices: readonly DXFVertex[]);
    /** Returns count of face vertices (without faceRecord). */
    get length(): number;
    /** Returns {@link DXFVertex} at position `pos` (0-based). */
    at(pos: number): DXFVertex;
    [Symbol.iterator](): IterableIterator<DXFVertex>;
    /** Returns iterable of all face vertex locations as (x, y, z) tuples. */
    points(): IterableIterator<UVec>;
    _rawIndices(): IterableIterator<number>;
    _indices(): number[];
    /** Returns `true` if the edge starting at vertex `pos` (0-based) is visible. */
    isEdgeVisible(pos: number): boolean;
}
/** Optimized POLYFACE builder. (internal class) */
declare class PolyfaceBuilder {
    precision: number;
    faces: DXFVertex[];
    vertices: DXFVertex[];
    indexMapping: Map<string, number>;
    constructor(faces: Iterable<FaceProxy>, precision?: number);
    get nvertices(): number;
    get nfaces(): number;
    getVertices(): DXFVertex[];
    build(faces: Iterable<FaceProxy>): void;
    add(vertex: DXFVertex): number;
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
declare class Polymesh extends Polyline {
    static fromPolyline(polyline: Polyline): Polymesh;
    /** Set location and DXF attributes of a single mesh vertex. */
    setMeshVertex(pos: readonly [number, number], point: UVec, dxfattribs?: Record<string, unknown>): void;
    /** Get a single mesh vertex. */
    getMeshVertex(pos: readonly [number, number]): DXFVertex;
    /**
     * Get a {@link MeshVertexCache} object for this POLYMESH. The caching object
     * provides fast access to the `location` attribute of mesh vertices.
     */
    getMeshVertexCache(): MeshVertexCache;
}
/**
 * Cache mesh vertices in a dict, keys are 0-based (row, col) tuples.
 *
 * Writing to the cache doesn't change the DXF entity, except through the
 * location values returned/set on the referenced vertices.
 */
declare class MeshVertexCache {
    vertices: Map<string, DXFVertex>;
    constructor(mesh: Polyline);
    _setup(mesh: Polyline, mCount: number, nCount: number): Map<string, DXFVertex>;
    /** Get mesh vertex location as {@link Vec3}. */
    get(pos: readonly [number, number]): UVec;
    /** Set mesh vertex location. */
    set(pos: readonly [number, number], location: UVec): void;
}
declare const acdb_vertex: DefSubclass;
/** DXF VERTEX entity. */
declare class DXFVertex extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static EXTRA_VERTEX_CREATED: number;
    static CURVE_FIT_TANGENT: number;
    static SPLINE_VERTEX_CREATED: number;
    static SPLINE_FRAME_CONTROL_POINT: number;
    static POLYLINE_3D_VERTEX: number;
    static POLYGON_MESH_VERTEX: number;
    static POLYFACE_MESH_VERTEX: number;
    static FACE_FLAGS: number;
    static VTX3D: number;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    get is2dPolylineVertex(): boolean;
    get is3dPolylineVertex(): boolean;
    get isPolygonMeshVertex(): boolean;
    get isPolyFaceMeshVertex(): boolean;
    get isFaceRecord(): boolean;
    /** Transform the VERTEX entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Return formatted vertex components as tuple.
     *
     * Format codes:
     *   `x` = x-coordinate, `y` = y-coordinate, `z` = z-coordinate,
     *   `s` = start width, `e` = end width, `b` = bulge value,
     *   `v` = (x, y, z) as tuple.
     */
    format(format?: string): unknown[];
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
declare function vertexAttribs(data: readonly unknown[], format?: string): Record<string, unknown>;
