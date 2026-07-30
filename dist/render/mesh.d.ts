import { BoundingBox, Matrix44, UCS, Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
export type Face = readonly number[];
export type Edge = readonly [number, number];
/**
 * PORT: NamedTuple of edge statistics `(count, balance)`. Upstream tests use
 * index access `e[0]`/`e[1]`; here the ported tests use the named `.count` /
 * `.balance` fields.
 */
export declare class EdgeStat {
    readonly count: number;
    readonly balance: number;
    constructor(count: number, balance: number);
}
/** PORT: `EdgeStats` dict keyed by the sorted edge `(a, b)` with `a < b`. The
 * key string is `"a,b"`; decode with {@link parseEdgeKey}. */
export type EdgeStats = Map<string, EdgeStat>;
/** Structural view of the DXF `Mesh` entity returned by `layout.addMesh`. */
export interface MeshEntityLike {
    editData(callback: (data: {
        vertices: Vec3[];
        faces: Face[];
    }) => void): void;
}
/** Minimal layout interface used by the `render_*` methods. */
export interface GenericLayoutType {
    addLine(start: UVec, end: UVec, dxfattribs?: Record<string, unknown>): unknown;
    add3dface(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): unknown;
    addPolyface(dxfattribs?: Record<string, unknown>): {
        appendFaces(faces: Iterable<Iterable<UVec>>, dxfattribs?: Record<string, unknown>): void;
    };
    addMesh(dxfattribs?: Record<string, unknown>): MeshEntityLike;
    add3dsolid?(dxfattribs?: Record<string, unknown>): unknown;
}
/** Structural mesh source (`MeshBuilder` or a DXF `Mesh` entity). */
export interface MeshLike {
    vertices: Iterable<UVec>;
    faces: Iterable<Face>;
}
/** Structural `Polyface`/`Polymesh` source for {@link MeshBuilder.fromPolyface}. */
export interface PolyfaceLike {
    dxftype(): string;
    readonly isPolyFaceMesh: boolean;
    readonly isPolygonMesh: boolean;
    indexedFaces(): [
        unknown,
        Iterable<{
            points(): Iterable<UVec>;
        }>
    ];
    getMeshVertexCache(): {
        get(pos: readonly [number, number]): UVec;
    };
    dxf: {
        get(key: string): unknown;
    };
}
export declare class MeshBuilderError extends Error {
    constructor(message?: string);
}
export declare class NodeMergingError extends MeshBuilderError {
    constructor(message?: string);
}
export declare class MultipleMeshesError extends MeshBuilderError {
    constructor(message?: string);
}
export declare class DegeneratedPathError extends MeshBuilderError {
    constructor(message?: string);
}
export declare class NonManifoldMeshError extends MeshBuilderError {
    constructor(message?: string);
}
/**
 * Yields all faces with more than two vertices as open faces
 * (first vertex index != last vertex index).
 */
export declare function openFaces(faces: Iterable<Face>): IterableIterator<Face>;
/**
 * Removes duplicated vertices and returns closed or open faces according to the
 * `close` argument. Returns only faces with at least 3 edges.
 */
export declare function normalizeFaces(faces: Face[], { close }?: {
    close?: boolean;
}): IterableIterator<Face>;
/** Yields all face edges as int tuples. */
export declare function allEdges(faces: Iterable<Face>): IterableIterator<Edge>;
/** Yields all edges of a single open face as int tuples. */
export declare function faceEdges(face: Face): IterableIterator<Edge>;
/**
 * Returns the edge statistics.
 *
 * The edge statistic contains for each edge `(a, b)` the {@link EdgeStat} as
 * `(count, balance)` where the vertex index `a` is always smaller than the
 * vertex index `b`.
 */
export declare function getEdgeStats(faces: Iterable<Face>): EdgeStats;
/**
 * Returns the estimated face-normals direction as float value in the range
 * [-1.0, 1.0] for a closed surface.
 */
export declare function estimateFaceNormalsDirection(vertices: readonly Vec3[], faces: readonly Face[]): number;
export declare function flipFaceNormals(faces: Iterable<Face>): IterableIterator<Face>;
/**
 * Returns six times the volume of the tetrahedron determined by abc and the
 * origin (0, 0, 0).
 */
export declare function volume6(a: Vec3, b: Vec3, c: Vec3): number;
export declare function area3d(polygon: readonly Vec3[]): number;
export declare class MeshDiagnose {
    private _mesh;
    private _edgeStats;
    private _bbox;
    private _faceNormals;
    constructor(mesh: MeshBuilder);
    /** Sequence of mesh vertices. */
    get vertices(): readonly Vec3[];
    /** Sequence of faces. */
    get faces(): readonly Face[];
    /**
     * Returns all face normal vectors as sequence. The `NULLVEC` instance is used
     * as normal vector for degenerated faces. (cached data)
     */
    get faceNormals(): readonly Vec3[];
    /** Returns the `BoundingBox` of the mesh. (cached data) */
    get bbox(): BoundingBox;
    /** Returns the vertex count. */
    get nVertices(): number;
    /** Returns the face count. */
    get nFaces(): number;
    /** Returns the unique edge count. (cached data) */
    get nEdges(): number;
    /** Returns the edge statistics as a Map. (cached data) */
    get edgeStats(): EdgeStats;
    /**
     * Returns the Euler characteristic:
     * https://en.wikipedia.org/wiki/Euler_characteristic
     *
     * This number is always 2 for convex polyhedra.
     */
    get eulerCharacteristic(): number;
    /**
     * Returns `true` if the edge balance is broken, this indicates a topology
     * error for closed surfaces. (cached data)
     */
    get isEdgeBalanceBroken(): boolean;
    /** Returns `true` if all edges have an edge count < 3. (cached data) */
    get isManifold(): boolean;
    /** Returns `true` if the mesh has a closed surface. (cached data) */
    get isClosedSurface(): boolean;
    /** Returns the total edge count of all faces. (cached data) */
    totalEdgeCount(): number;
    /** Yields the unique edges of the mesh as int 2-tuples. (cached data) */
    uniqueEdges(): IterableIterator<Edge>;
    /** Returns the estimated face-normals direction. */
    estimateFaceNormalsDirection(): number;
    /** Returns `true` if any face is non-planar. */
    hasNonPlanarFaces(): boolean;
    /** Returns the volume of a closed surface or 0 otherwise. */
    volume(): number;
    /** Returns the surface area. */
    surfaceArea(): number;
    /** Returns the centroid of all vertices. (center of mass) */
    centroid(): Vec3;
}
/**
 * A simple Mesh builder. Stores a list of vertices and a faces list where each
 * face is a list of indices into the vertices list.
 */
export declare class MeshBuilder {
    vertices: Vec3[];
    faces: Face[];
    /** Returns the `BoundingBox` of the mesh. */
    bbox(): BoundingBox;
    /** Returns a copy of mesh. */
    copy(): this;
    /** Returns the {@link MeshDiagnose} object for this mesh. */
    diagnose(): MeshDiagnose;
    /** Returns the face `index` as sequence of `Vec3` objects. */
    getFaceVertices(index: number): readonly Vec3[];
    /** Returns the normal vector of the face `index`, `NULLVEC` if degenerated. */
    getFaceNormal(index: number): Vec3;
    /** Yields all face normals, `NULLVEC` for degenerated faces. */
    faceNormals(): IterableIterator<Vec3>;
    /** Yields all faces as list of vertices. */
    facesAsVertices(): IterableIterator<Vec3[]>;
    /** Yields all faces as open faces (first vertex != last vertex). */
    openFaces(): IterableIterator<Face>;
    /** Add a face as vertices list to the mesh. Requires at least 3 vertices. */
    addFace(vertices: Iterable<UVec>): void;
    /** Add new vertices, returns the indices of the added vertices. */
    addVertices(vertices: Iterable<UVec>): Face;
    /**
     * Add another mesh to this mesh. A `mesh` can be a {@link MeshBuilder} (or
     * subclass) or a DXF Mesh entity, or requires attributes `vertices` and
     * `faces`.
     */
    addMesh(vertices?: Iterable<UVec>, faces?: Iterable<Face>, mesh?: MeshLike): void;
    /** Render mesh as `Mesh` entity into `layout`. */
    renderMesh(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>, matrix?: Matrix44, ucs?: UCS): MeshEntityLike;
    /** Render face normals as `Line` entities into `layout`. */
    renderNormals(layout: GenericLayoutType, length?: number, relative?: boolean, dxfattribs?: Record<string, unknown>): void;
    /** Create new mesh from other mesh. */
    static fromMesh<T extends MeshBuilder>(this: new () => T, other: MeshBuilder | MeshLike): T;
    /** Create new mesh from a `Polyface` or `Polymesh` object. */
    static fromPolyface<T extends MeshBuilder>(this: new () => T, other: PolyfaceLike): T;
    /** Render mesh as `Polyface` entity into `layout`. */
    renderPolyface(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>, matrix?: Matrix44, ucs?: UCS): ReturnType<GenericLayoutType["addPolyface"]>;
    /**
     * Render mesh as `Solid3d` entity into `layout`. Experimental: creates simple
     * 3DSOLID entities from polyhedrons. Requires a valid DXF document for
     * `layout` and DXF version R2000 or newer.
     */
    render3dsolid(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): unknown;
    /** Render mesh as `Face3d` entities into `layout`. */
    render3dfaces(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>, matrix?: Matrix44, ucs?: UCS): void;
    /**
     * Create new mesh from other mesh builder, faster than {@link fromMesh} but
     * supports only {@link MeshBuilder} and inherited classes.
     */
    static fromBuilder<T extends MeshBuilder>(this: new () => T, other: MeshBuilder): T;
    /** Returns a new mesh with merged adjacent coplanar faces. */
    mergeCoplanarFaces(passes?: number): MeshTransformer;
    /** Returns a new {@link MeshTransformer} with all faces subdivided. */
    subdivide(level?: number, quads?: boolean): MeshTransformer;
    /** Returns a new mesh with optimized (merged coincident) vertices. */
    optimizeVertices(precision?: number): MeshTransformer;
    /** Yields all faces as sequence of `Vec3`, subdividing ngons by centroid. */
    subdivideNgons(maxVertexCount?: number): IterableIterator<readonly Vec3[]>;
    /** Yields all faces as `Vec3` sequences, each with `<= maxVertexCount`. */
    tessellation(maxVertexCount?: number): IterableIterator<readonly Vec3[]>;
    /** Returns a new {@link MeshTransformer}, each face `<= maxVertexCount`. */
    meshTessellation(maxVertexCount?: number): MeshTransformer;
    /** Flips the normals of all faces by reversing the vertex order inplace. */
    flipNormals(): void;
    /** Returns the separated meshes as multiple {@link MeshTransformer} instances. */
    separateMeshes(): MeshTransformer[];
    /**
     * Removes duplicated vertex indices from faces and stores all faces as open
     * faces.
     */
    normalizeFaces(): void;
    /** Returns a {@link FaceOrientationDetector} instance. */
    faceOrientationDetector(reference?: number): FaceOrientationDetector;
    /** Returns a new {@link MeshTransformer} with unified face normal vectors. */
    unifyFaceNormals({ fod }?: {
        fod?: FaceOrientationDetector;
    }): MeshTransformer;
    /**
     * Returns a new {@link MeshTransformer} with unified face normals, forward
     * direction defined by the reference face.
     */
    unifyFaceNormalsByReference(reference?: number, { forceOutwards, fod, }?: {
        forceOutwards?: boolean;
        fod?: FaceOrientationDetector;
    }): MeshTransformer;
}
/** A mesh builder with inplace transformation support. */
export declare class MeshTransformer extends MeshBuilder {
    /** Transform mesh inplace by applying the transformation `matrix`. */
    transform(matrix: Matrix44): this;
    /** Translate mesh inplace. */
    translate(dx?: number | UVec, dy?: number, dz?: number): this;
    /** Scale mesh inplace. */
    scale(sx?: number, sy?: number, sz?: number): this;
    /** Scale mesh uniform inplace. */
    scaleUniform(s: number): this;
    /** Rotate mesh around x-axis about `angle` (radians) inplace. */
    rotateX(angle: number): this;
    /** Rotate mesh around y-axis about `angle` (radians) inplace. */
    rotateY(angle: number): this;
    /** Rotate mesh around z-axis about `angle` (radians) inplace. */
    rotateZ(angle: number): this;
    /** Rotate mesh around an arbitrary axis located in the origin. */
    rotateAxis(axis: UVec, angle: number): this;
}
/**
 * Mesh with unique vertices and no doublets, merging coincident vertices by
 * rounding to a `precision`.
 */
export declare class MeshVertexMerger extends MeshBuilder {
    ledger: Map<string, number>;
    precision: number;
    constructor(precision?: number);
    addVertices(vertices: Iterable<UVec>): Face;
    /** Get index of `vertex`, throws `RangeError` if not found. (internal API) */
    index(vertex: UVec): number;
    /** Create new mesh from other mesh builder. */
    static fromBuilder<T extends MeshBuilder>(this: new () => T, other: MeshBuilder): T;
}
/**
 * Mesh with unique vertices, calculating the average location of all vertices
 * with the same rounded key.
 */
export declare class MeshAverageVertexMerger extends MeshBuilder {
    ledger: Map<string, [number, number]>;
    precision: number;
    constructor(precision?: number);
    addVertices(vertices: Iterable<UVec>): Face;
    /** Get index of `vertex`, throws `RangeError` if not found. (internal API) */
    index(vertex: UVec): number;
    /** Create new mesh from other mesh builder. */
    static fromBuilder<T extends MeshBuilder>(this: new () => T, other: MeshBuilder): T;
}
export declare function removeColinearFaceVertices(vertices: readonly Vec3[]): IterableIterator<Vec3>;
export declare function mergeConnectedPaths(p1: Face, p2: Face): number[];
export declare function mergeFullPatch(path: Face, patch: Face): number[];
/** Returns the separated meshes as multiple {@link MeshTransformer} instances. */
export declare function separateMeshes(m: MeshBuilder): IterableIterator<MeshTransformer>;
/**
 * Returns `true` if the normals of the two faces are pointing away from the
 * center of the two faces.
 */
export declare function haveAwayPointingNormals(f0: readonly Vec3[], f1: readonly Vec3[]): boolean;
/**
 * Returns the state of face-normals of the unit-cube after the transformation
 * `m` was applied: `true` = pointing outwards, `false` = pointing inwards.
 */
export declare function faceNormalsAfterTransformation(m: Matrix44): boolean;
/**
 * Helper class for face orientation and face normal vector detection.
 */
export declare class FaceOrientationDetector {
    private _mesh;
    edgeMapping: Map<string, Face[]>;
    reference: number;
    isManifold: boolean;
    forward: Set<Face>;
    backward: Set<Face>;
    constructor(mesh: MeshBuilder, reference?: number);
    /** Returns `true` if all reachable faces are forward oriented. */
    get hasUniformFaceNormals(): boolean;
    /** Returns `true` if all faces are reachable from the reference face. */
    get allReachable(): boolean;
    /** Returns `true` if only a single mesh is present. */
    get isSingleMesh(): boolean;
    /** Returns the count of forward and backward oriented faces. */
    get count(): [number, number];
    /** Yields all forward oriented faces. */
    get forwardFaces(): IterableIterator<Face>;
    /** Yields all backward oriented faces. */
    get backwardFaces(): IterableIterator<Face>;
    /** Detect the forward and backward oriented faces. */
    classifyFaces(reference?: number): void;
    /** Returns `true` if the mesh has a closed surface. */
    get isClosedSurface(): boolean;
    /**
     * Returns `true` if the normal vector of the reference face is pointing
     * outwards. Works only for unified closed surfaces; time-consuming!
     */
    isReferenceFacePointingOutwards(): boolean;
}
/**
 * Unifies the orientation of all faces; forward orientation defined by a
 * reference face.
 */
export declare function unifyFaceNormalsByReference(mesh: MeshBuilder, { fod, reference, }?: {
    fod?: FaceOrientationDetector;
    reference?: number;
}): MeshTransformer;
/**
 * Unifies the orientation of all faces; forward orientation defined by the
 * majority of the faces.
 */
export declare function unifyFaceNormalsByMajority(mesh: MeshBuilder, { fod }?: {
    fod?: FaceOrientationDetector;
}): MeshTransformer;
/**
 * Returns a new normalized mesh: single mesh, optimized vertices, normalized
 * open faces, unified ccw face-orientation (outward for closed surfaces).
 */
export declare function normalizeMesh(mesh: MeshBuilder): MeshTransformer;
