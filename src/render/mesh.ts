// Copyright (c) 2018-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/mesh.py
import {
  BoundingBox,
  Matrix44,
  NULLVEC,
  OCS,
  UCS,
  Vec3,
  area,
  isPlanarFace,
  normalVector3p,
  safeNormalVector,
  subdivideFace,
  subdivideNgons,
  isFaceNormalPointingOutwards,
  ZeroDivisionError,
  mapboxEarcut3d,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
// PORT: mirrors upstream's function-local `from ezdxf.acis import api` in
// render_3dsolid(). The render/mesh <-> acis/mesh cycle is safe under ESM live
// bindings because these are only used at call time.
import { bodyFromMesh } from "../acis/mesh.js";
import { exportDxf } from "../acis/dxf.js";
import type { DXFEntity } from "../entities/dxfentity.js";

// PORT: Python `Face = Sequence[int]` — a face is a sequence of vertex indices.
export type Face = readonly number[];
// PORT: Python `Edge = Tuple[int, int]`.
export type Edge = readonly [number, number];

/**
 * PORT: NamedTuple of edge statistics `(count, balance)`. Upstream tests use
 * index access `e[0]`/`e[1]`; here the ported tests use the named `.count` /
 * `.balance` fields.
 */
export class EdgeStat {
  constructor(
    readonly count: number,
    readonly balance: number,
  ) {}
}

/** PORT: `EdgeStats` dict keyed by the sorted edge `(a, b)` with `a < b`. The
 * key string is `"a,b"`; decode with {@link parseEdgeKey}. */
export type EdgeStats = Map<string, EdgeStat>;

function edgeKey(a: number, b: number): string {
  return `${a},${b}`;
}

function parseEdgeKey(key: string): Edge {
  const comma = key.indexOf(",");
  return [Number(key.slice(0, comma)), Number(key.slice(comma + 1))];
}

/** Structural view of the DXF `Mesh` entity returned by `layout.addMesh`. */
export interface MeshEntityLike {
  editData(callback: (data: { vertices: Vec3[]; faces: Face[] }) => void): void;
}

/** Minimal layout interface used by the `render_*` methods. */
export interface GenericLayoutType {
  addLine(start: UVec, end: UVec, dxfattribs?: Record<string, unknown>): unknown;
  add3dface(
    points: Iterable<UVec>,
    dxfattribs?: Record<string, unknown>,
  ): unknown;
  addPolyface(dxfattribs?: Record<string, unknown>): {
    appendFaces(
      faces: Iterable<Iterable<UVec>>,
      dxfattribs?: Record<string, unknown>,
    ): void;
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
    Iterable<{ points(): Iterable<UVec> }>,
  ];
  getMeshVertexCache(): { get(pos: readonly [number, number]): UVec };
  dxf: { get(key: string): unknown };
}

export class MeshBuilderError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "MeshBuilderError";
  }
}

export class NodeMergingError extends MeshBuilderError {
  constructor(message?: string) {
    super(message);
    this.name = "NodeMergingError";
  }
}

export class MultipleMeshesError extends MeshBuilderError {
  constructor(message?: string) {
    super(message);
    this.name = "MultipleMeshesError";
  }
}

export class DegeneratedPathError extends MeshBuilderError {
  constructor(message?: string) {
    super(message);
    this.name = "DegeneratedPathError";
  }
}

export class NonManifoldMeshError extends MeshBuilderError {
  constructor(message?: string) {
    super(message);
    this.name = "NonManifoldMeshError";
  }
}

/**
 * Yields all faces with more than two vertices as open faces
 * (first vertex index != last vertex index).
 */
export function* openFaces(faces: Iterable<Face>): IterableIterator<Face> {
  for (const face of faces) {
    if (face.length < 3) {
      continue;
    }
    if (face[0] === face[face.length - 1]) {
      yield face.slice(0, -1);
    } else {
      yield face;
    }
  }
}

/**
 * Removes duplicated vertices and returns closed or open faces according to the
 * `close` argument. Returns only faces with at least 3 edges.
 */
export function* normalizeFaces(
  faces: Face[],
  { close = false }: { close?: boolean } = {},
): IterableIterator<Face> {
  for (const face of openFaces(faces)) {
    const newFace: number[] = [face[0]!];
    for (const index of face.slice(1)) {
      if (newFace[newFace.length - 1] !== index) {
        newFace.push(index);
      }
    }
    if (newFace.length < 3) {
      continue;
    }
    if (close) {
      newFace.push(newFace[0]!);
    }
    yield newFace;
  }
}

/** Yields all face edges as int tuples. */
export function* allEdges(faces: Iterable<Face>): IterableIterator<Edge> {
  for (const face of openFaces(faces)) {
    yield* faceEdges(face);
  }
}

/** Yields all edges of a single open face as int tuples. */
export function* faceEdges(face: Face): IterableIterator<Edge> {
  const size = face.length;
  for (let index = 0; index < size; index++) {
    yield [face[index]!, face[(index + 1) % size]!];
  }
}

/**
 * Returns the edge statistics.
 *
 * The edge statistic contains for each edge `(a, b)` the {@link EdgeStat} as
 * `(count, balance)` where the vertex index `a` is always smaller than the
 * vertex index `b`.
 */
export function getEdgeStats(faces: Iterable<Face>): EdgeStats {
  const stats: EdgeStats = new Map();
  for (const [a, b] of allEdges(faces)) {
    let key: string;
    let orientation: number;
    if (a > b) {
      key = edgeKey(b, a);
      orientation = -1;
    } else {
      key = edgeKey(a, b);
      orientation = +1;
    }
    const existing = stats.get(key);
    const count = existing ? existing.count : 0;
    const balance = existing ? existing.balance : 0;
    stats.set(key, new EdgeStat(count + 1, balance + orientation));
  }
  return stats;
}

/**
 * Returns the estimated face-normals direction as float value in the range
 * [-1.0, 1.0] for a closed surface.
 */
export function estimateFaceNormalsDirection(
  vertices: readonly Vec3[],
  faces: readonly Face[],
): number {
  const nVertices = vertices.length;
  if (nVertices === 0) {
    return 0.0;
  }

  const meshCentroid = Vec3.sum(vertices).div(nVertices);
  let count = 0;
  let directionSum = 0.0;
  for (const face of faces) {
    if (face.length < 3) {
      continue;
    }
    // PORT: Python catches IndexError for out-of-range vertex indices.
    let outOfRange = false;
    const faceVertices: Vec3[] = [];
    for (const i of face) {
      const v = vertices[i];
      if (v === undefined) {
        outOfRange = true;
        break;
      }
      faceVertices.push(v);
    }
    if (outOfRange) {
      continue;
    }
    const faceCentroid = Vec3.sum(faceVertices).div(faceVertices.length);
    let faceNormal: Vec3;
    try {
      faceNormal = normalVector3p(
        faceVertices[0]!,
        faceVertices[1]!,
        faceVertices[2]!,
      );
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        continue;
      }
      throw e;
    }
    let outwardVec: Vec3;
    try {
      outwardVec = faceCentroid.sub(meshCentroid).normalize();
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        continue;
      }
      throw e;
    }
    directionSum += faceNormal.dot(outwardVec);
    count += 1;
  }
  if (count > 0) {
    return directionSum / count;
  }
  return 0.0;
}

export function* flipFaceNormals(
  faces: Iterable<Face>,
): IterableIterator<Face> {
  for (const face of faces) {
    yield [...face].reverse();
  }
}

/**
 * Returns six times the volume of the tetrahedron determined by abc and the
 * origin (0, 0, 0).
 */
export function volume6(a: Vec3, b: Vec3, c: Vec3): number {
  return (
    a.z * (b.x * c.y - b.y * c.x) +
    a.y * (b.z * c.x - b.x * c.z) +
    a.x * (b.y * c.z - b.z * c.y)
  );
}

export function area3d(polygon: readonly Vec3[]): number {
  let ocs: OCS;
  try {
    ocs = new OCS(safeNormalVector(polygon));
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      return 0.0;
    }
    throw e;
  }
  return area(ocs.pointsFromWcs(polygon));
}

// Mesh Topology Analysis using the Euler Characteristic
// https://max-limper.de/publications/Euler/index.html

export class MeshDiagnose {
  private _mesh: MeshBuilder;
  private _edgeStats: EdgeStats = new Map();
  private _bbox: BoundingBox = new BoundingBox();
  private _faceNormals: Vec3[] = [];

  constructor(mesh: MeshBuilder) {
    this._mesh = mesh;
  }

  /** Sequence of mesh vertices. */
  get vertices(): readonly Vec3[] {
    return this._mesh.vertices;
  }

  /** Sequence of faces. */
  get faces(): readonly Face[] {
    return this._mesh.faces;
  }

  /**
   * Returns all face normal vectors as sequence. The `NULLVEC` instance is used
   * as normal vector for degenerated faces. (cached data)
   */
  get faceNormals(): readonly Vec3[] {
    if (this._faceNormals.length === 0) {
      this._faceNormals = [...this._mesh.faceNormals()];
    }
    return this._faceNormals;
  }

  /** Returns the `BoundingBox` of the mesh. (cached data) */
  get bbox(): BoundingBox {
    if (!this._bbox.hasData) {
      this._bbox = this._mesh.bbox();
    }
    return this._bbox;
  }

  /** Returns the vertex count. */
  get nVertices(): number {
    return this.vertices.length;
  }

  /** Returns the face count. */
  get nFaces(): number {
    return this.faces.length;
  }

  /** Returns the unique edge count. (cached data) */
  get nEdges(): number {
    return this.edgeStats.size;
  }

  /** Returns the edge statistics as a Map. (cached data) */
  get edgeStats(): EdgeStats {
    if (this._edgeStats.size === 0) {
      this._edgeStats = getEdgeStats(this.faces);
    }
    return this._edgeStats;
  }

  /**
   * Returns the Euler characteristic:
   * https://en.wikipedia.org/wiki/Euler_characteristic
   *
   * This number is always 2 for convex polyhedra.
   */
  get eulerCharacteristic(): number {
    return this.nVertices - this.nEdges + this.nFaces;
  }

  /**
   * Returns `true` if the edge balance is broken, this indicates a topology
   * error for closed surfaces. (cached data)
   */
  get isEdgeBalanceBroken(): boolean {
    for (const e of this.edgeStats.values()) {
      if (e.balance !== 0) {
        return true;
      }
    }
    return false;
  }

  /** Returns `true` if all edges have an edge count < 3. (cached data) */
  get isManifold(): boolean {
    for (const edge of this.edgeStats.values()) {
      if (edge.count >= 3) {
        return false;
      }
    }
    return true;
  }

  /** Returns `true` if the mesh has a closed surface. (cached data) */
  get isClosedSurface(): boolean {
    for (const edge of this.edgeStats.values()) {
      if (edge.count !== 2) {
        return false;
      }
    }
    return true;
  }

  /** Returns the total edge count of all faces. (cached data) */
  totalEdgeCount(): number {
    let sum = 0;
    for (const e of this.edgeStats.values()) {
      sum += e.count;
    }
    return sum;
  }

  /** Yields the unique edges of the mesh as int 2-tuples. (cached data) */
  *uniqueEdges(): IterableIterator<Edge> {
    for (const key of this.edgeStats.keys()) {
      yield parseEdgeKey(key);
    }
  }

  /** Returns the estimated face-normals direction. */
  estimateFaceNormalsDirection(): number {
    return estimateFaceNormalsDirection(this.vertices, this.faces);
  }

  /** Returns `true` if any face is non-planar. */
  hasNonPlanarFaces(): boolean {
    for (const face of this._mesh.facesAsVertices()) {
      if (!isPlanarFace(face)) {
        return true;
      }
    }
    return false;
  }

  /** Returns the volume of a closed surface or 0 otherwise. */
  volume(): number {
    if (this.isClosedSurface) {
      let volume = 0.0;
      for (const face of this._mesh.tessellation(3)) {
        volume += volume6(face[0]!, face[1]!, face[2]!);
      }
      return volume / 6.0;
    }
    return 0.0;
  }

  /** Returns the surface area. */
  surfaceArea(): number {
    const v = this.vertices;
    let surfaceArea = 0.0;
    for (const face of this._mesh.openFaces()) {
      const polygon = face.map((i) => v[i]!);
      surfaceArea += area3d(polygon);
    }
    return surfaceArea;
  }

  /** Returns the centroid of all vertices. (center of mass) */
  centroid(): Vec3 {
    if (this.nVertices > 0) {
      return Vec3.sum(this.vertices).div(this.nVertices);
    }
    return NULLVEC;
  }
}

/**
 * A simple Mesh builder. Stores a list of vertices and a faces list where each
 * face is a list of indices into the vertices list.
 */
export class MeshBuilder {
  vertices: Vec3[] = [];
  // face storage, each face is a tuple of vertex indices (v0, v1, v2, v3, ...)
  faces: Face[] = [];

  /** Returns the `BoundingBox` of the mesh. */
  bbox(): BoundingBox {
    return new BoundingBox(this.vertices);
  }

  /** Returns a copy of mesh. */
  copy(): this {
    // PORT: `cls.from_builder(self)` — dispatch on the runtime constructor so
    // subclasses (e.g. MeshVertexMerger) rebuild their ledger.
    const ctor = this.constructor as unknown as {
      fromBuilder(other: MeshBuilder): MeshBuilder;
    };
    return ctor.fromBuilder(this) as this;
  }

  /** Returns the {@link MeshDiagnose} object for this mesh. */
  diagnose(): MeshDiagnose {
    return new MeshDiagnose(this);
  }

  /** Returns the face `index` as sequence of `Vec3` objects. */
  getFaceVertices(index: number): readonly Vec3[] {
    const vertices = this.vertices;
    const face = this.faces.at(index);
    if (face === undefined) {
      throw new RangeError(`face index ${index} out of range`);
    }
    return face.map((vi) => {
      const v = vertices[vi];
      if (v === undefined) {
        throw new RangeError(`vertex index ${vi} out of range`);
      }
      return v;
    });
  }

  /** Returns the normal vector of the face `index`, `NULLVEC` if degenerated. */
  getFaceNormal(index: number): Vec3 {
    const face = this.getFaceVertices(index);
    try {
      return safeNormalVector(face);
    } catch {
      // PORT: Python catches (ValueError, ZeroDivisionError).
      return NULLVEC;
    }
  }

  /** Yields all face normals, `NULLVEC` for degenerated faces. */
  *faceNormals(): IterableIterator<Vec3> {
    for (const face of this.facesAsVertices()) {
      try {
        yield safeNormalVector(face);
      } catch {
        yield NULLVEC;
      }
    }
  }

  /** Yields all faces as list of vertices. */
  *facesAsVertices(): IterableIterator<Vec3[]> {
    const v = this.vertices;
    for (const face of this.faces) {
      yield face.map((index) => v[index]!);
    }
  }

  /** Yields all faces as open faces (first vertex != last vertex). */
  *openFaces(): IterableIterator<Face> {
    yield* openFaces(this.faces);
  }

  /** Add a face as vertices list to the mesh. Requires at least 3 vertices. */
  addFace(vertices: Iterable<UVec>): void {
    this.faces.push(this.addVertices(vertices));
  }

  /** Add new vertices, returns the indices of the added vertices. */
  addVertices(vertices: Iterable<UVec>): Face {
    const startIndex = this.vertices.length;
    this.vertices.push(...Vec3.generate(vertices));
    const indices: number[] = [];
    for (let i = startIndex; i < this.vertices.length; i++) {
      indices.push(i);
    }
    return indices;
  }

  /**
   * Add another mesh to this mesh. A `mesh` can be a {@link MeshBuilder} (or
   * subclass) or a DXF Mesh entity, or requires attributes `vertices` and
   * `faces`.
   */
  addMesh(
    vertices?: Iterable<UVec>,
    faces?: Iterable<Face>,
    mesh?: MeshLike,
  ): void {
    if (mesh !== undefined) {
      vertices = Vec3.list(mesh.vertices);
      faces = mesh.faces;
    }
    if (vertices === undefined) {
      throw new Error("Requires vertices or another mesh.");
    }
    const facesList = faces ?? [];
    const indices = this.addVertices(vertices);
    for (const faceVertices of openFaces([...facesList])) {
      this.faces.push(faceVertices.map((vi) => indices[vi]!));
    }
  }

  /** Render mesh as `Mesh` entity into `layout`. */
  renderMesh(
    layout: GenericLayoutType,
    dxfattribs?: Record<string, unknown>,
    matrix?: Matrix44,
    ucs?: UCS,
  ): MeshEntityLike {
    const attribs = dxfattribs ? { ...dxfattribs } : {};
    let vertices: Iterable<Vec3> = this.vertices;
    if (matrix !== undefined) {
      vertices = matrix.transformVertices(this.vertices);
    }
    if (ucs !== undefined) {
      vertices = ucs.pointsToWcs(vertices);
    }
    const mesh = layout.addMesh(attribs);
    const vertexList = [...vertices];
    mesh.editData((data) => {
      // data will be copied at setting in editData()
      // ignore edges and creases!
      data.vertices = vertexList;
      data.faces = [...this.faces];
    });
    return mesh;
  }

  /** Render face normals as `Line` entities into `layout`. */
  renderNormals(
    layout: GenericLayoutType,
    length = 1,
    relative = true,
    dxfattribs?: Record<string, unknown>,
  ): void {
    const attribs = dxfattribs ? { ...dxfattribs } : {};
    for (const face of this.facesAsVertices()) {
      const count = face.length;
      if (count < 3) {
        continue;
      }
      const center = Vec3.sum(face).div(count);
      let n: Vec3;
      try {
        n = safeNormalVector(face);
      } catch (e) {
        if (e instanceof ZeroDivisionError) {
          continue;
        }
        throw e;
      }
      let _length: number;
      if (relative) {
        _length = face[0]!.sub(center).magnitude * length;
      } else {
        _length = length;
      }
      layout.addLine(center, center.add(n.mul(_length)), attribs);
    }
  }

  /** Create new mesh from other mesh. */
  static fromMesh<T extends MeshBuilder>(
    this: new () => T,
    other: MeshBuilder | MeshLike,
  ): T {
    const mesh = new this();
    mesh.addMesh(undefined, undefined, other);
    return mesh;
  }

  /** Create new mesh from a `Polyface` or `Polymesh` object. */
  static fromPolyface<T extends MeshBuilder>(
    this: new () => T,
    other: PolyfaceLike,
  ): T {
    if (other.dxftype() !== "POLYLINE") {
      throw new TypeError(`Unsupported DXF type: ${other.dxftype()}`);
    }
    const mesh = new this();
    if (other.isPolyFaceMesh) {
      const [, faces] = other.indexedFaces();
      for (const face of faces) {
        mesh.addFace(face.points());
      }
    } else if (other.isPolygonMesh) {
      const vertices = other.getMeshVertexCache();
      const mCount = other.dxf.get("m_count") as number;
      const nCount = other.dxf.get("n_count") as number;
      for (let m = 0; m < mCount - 1; m++) {
        for (let n = 0; n < nCount - 1; n++) {
          mesh.addFace([
            vertices.get([m, n]),
            vertices.get([m, n + 1]),
            vertices.get([m + 1, n + 1]),
            vertices.get([m + 1, n]),
          ]);
        }
      }
    } else {
      throw new TypeError("Not a polymesh or polyface.");
    }
    return mesh;
  }

  /** Render mesh as `Polyface` entity into `layout`. */
  renderPolyface(
    layout: GenericLayoutType,
    dxfattribs?: Record<string, unknown>,
    matrix?: Matrix44,
    ucs?: UCS,
  ): ReturnType<GenericLayoutType["addPolyface"]> {
    const attribs = dxfattribs ? { ...dxfattribs } : {};
    const polyface = layout.addPolyface(attribs);
    const t = MeshTransformer.fromBuilder(this);
    if (matrix !== undefined) {
      t.transform(matrix);
    }
    if (ucs !== undefined) {
      t.transform(ucs.matrix);
    }
    polyface.appendFaces(t.tessellation(4), attribs);
    return polyface;
  }

  /**
   * Render mesh as `Solid3d` entity into `layout`. Experimental: creates simple
   * 3DSOLID entities from polyhedrons. Requires a valid DXF document for
   * `layout` and DXF version R2000 or newer.
   */
  render3dsolid(
    layout: GenericLayoutType,
    dxfattribs?: Record<string, unknown>,
  ): unknown {
    const attribs = dxfattribs ? { ...dxfattribs } : {};
    const solid3d = layout.add3dsolid!(attribs);
    const body = bodyFromMesh(this);
    exportDxf(solid3d as DXFEntity, [body]);
    return solid3d;
  }

  /** Render mesh as `Face3d` entities into `layout`. */
  render3dfaces(
    layout: GenericLayoutType,
    dxfattribs?: Record<string, unknown>,
    matrix?: Matrix44,
    ucs?: UCS,
  ): void {
    const attribs = dxfattribs ? { ...dxfattribs } : {};
    const t = MeshTransformer.fromBuilder(this);
    if (matrix !== undefined) {
      t.transform(matrix);
    }
    if (ucs !== undefined) {
      t.transform(ucs.matrix);
    }
    for (const face of t.tessellation(4)) {
      layout.add3dface(face, attribs);
    }
  }

  /**
   * Create new mesh from other mesh builder, faster than {@link fromMesh} but
   * supports only {@link MeshBuilder} and inherited classes.
   */
  static fromBuilder<T extends MeshBuilder>(
    this: new () => T,
    other: MeshBuilder,
  ): T {
    const mesh = new this();
    // DO NOT COPY CACHES!
    mesh.vertices = [...other.vertices];
    mesh.faces = [...other.faces];
    return mesh;
  }

  /** Returns a new mesh with merged adjacent coplanar faces. */
  mergeCoplanarFaces(passes = 1): MeshTransformer {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let mesh: MeshBuilder = this;
    for (let i = 0; i < passes; i++) {
      mesh = mergeAdjacentCoplanarFaces(mesh.vertices, mesh.faces);
    }
    return MeshTransformer.fromBuilder(mesh);
  }

  /** Returns a new {@link MeshTransformer} with all faces subdivided. */
  subdivide(level = 1, quads = true): MeshTransformer {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    let mesh: MeshBuilder = this;
    level = Math.min(Math.trunc(level), 5);
    while (level > 0) {
      mesh = subdivideImpl(mesh, quads);
      level -= 1;
    }
    return MeshTransformer.fromBuilder(mesh);
  }

  /** Returns a new mesh with optimized (merged coincident) vertices. */
  optimizeVertices(precision = 6): MeshTransformer {
    const mesh = new MeshVertexMerger(precision);
    mesh.addMesh(undefined, undefined, this);
    return MeshTransformer.fromBuilder(mesh);
  }

  /** Yields all faces as sequence of `Vec3`, subdividing ngons by centroid. */
  *subdivideNgons(maxVertexCount = 4): IterableIterator<readonly Vec3[]> {
    yield* subdivideNgons(this.facesAsVertices(), maxVertexCount);
  }

  /** Yields all faces as `Vec3` sequences, each with `<= maxVertexCount`. */
  *tessellation(maxVertexCount = 4): IterableIterator<readonly Vec3[]> {
    for (const face of this.facesAsVertices()) {
      if (face.length <= maxVertexCount) {
        yield face;
      } else {
        yield* mapboxEarcut3d(face);
      }
    }
  }

  /** Returns a new {@link MeshTransformer}, each face `<= maxVertexCount`. */
  meshTessellation(maxVertexCount = 4): MeshTransformer {
    const mesh = new MeshVertexMerger();
    for (const face of this.tessellation(maxVertexCount)) {
      mesh.addFace(face);
    }
    return MeshTransformer.fromBuilder(mesh);
  }

  /** Flips the normals of all faces by reversing the vertex order inplace. */
  flipNormals(): void {
    this.faces = [...flipFaceNormals(this.faces)];
  }

  /** Returns the separated meshes as multiple {@link MeshTransformer} instances. */
  separateMeshes(): MeshTransformer[] {
    return [...separateMeshes(this)];
  }

  /**
   * Removes duplicated vertex indices from faces and stores all faces as open
   * faces.
   */
  normalizeFaces(): void {
    this.faces = [...normalizeFaces(this.faces, { close: false })];
  }

  /** Returns a {@link FaceOrientationDetector} instance. */
  faceOrientationDetector(reference = 0): FaceOrientationDetector {
    return new FaceOrientationDetector(this, reference);
  }

  /** Returns a new {@link MeshTransformer} with unified face normal vectors. */
  unifyFaceNormals(
    { fod }: { fod?: FaceOrientationDetector } = {},
  ): MeshTransformer {
    return unifyFaceNormalsByMajority(this, { fod });
  }

  /**
   * Returns a new {@link MeshTransformer} with unified face normals, forward
   * direction defined by the reference face.
   */
  unifyFaceNormalsByReference(
    reference = 0,
    {
      forceOutwards = false,
      fod,
    }: { forceOutwards?: boolean; fod?: FaceOrientationDetector } = {},
  ): MeshTransformer {
    const mesh = unifyFaceNormalsByReference(this, { reference, fod });
    if (forceOutwards) {
      forceFaceNormalsPointingOutwards(mesh, reference);
    }
    return mesh;
  }
}

/** A mesh builder with inplace transformation support. */
export class MeshTransformer extends MeshBuilder {
  /** Transform mesh inplace by applying the transformation `matrix`. */
  transform(matrix: Matrix44): this {
    this.vertices = [...matrix.transformVertices(this.vertices)];
    return this;
  }

  /** Translate mesh inplace. */
  translate(dx: number | UVec = 0, dy = 0, dz = 0): this {
    let t: Vec3;
    if (typeof dx === "number") {
      t = new Vec3(dx, dy, dz);
    } else {
      t = new Vec3(dx);
    }
    this.vertices = this.vertices.map((v) => t.add(v));
    return this;
  }

  /** Scale mesh inplace. */
  scale(sx = 1, sy = 1, sz = 1): this {
    this.vertices = this.vertices.map((v) => new Vec3(v.x * sx, v.y * sy, v.z * sz));
    return this;
  }

  /** Scale mesh uniform inplace. */
  scaleUniform(s: number): this {
    this.vertices = this.vertices.map((v) => v.mul(s));
    return this;
  }

  /** Rotate mesh around x-axis about `angle` (radians) inplace. */
  rotateX(angle: number): this {
    this.vertices = [...Matrix44.xRotate(angle).transformVertices(this.vertices)];
    return this;
  }

  /** Rotate mesh around y-axis about `angle` (radians) inplace. */
  rotateY(angle: number): this {
    this.vertices = [...Matrix44.yRotate(angle).transformVertices(this.vertices)];
    return this;
  }

  /** Rotate mesh around z-axis about `angle` (radians) inplace. */
  rotateZ(angle: number): this {
    this.vertices = [...Matrix44.zRotate(angle).transformVertices(this.vertices)];
    return this;
  }

  /** Rotate mesh around an arbitrary axis located in the origin. */
  rotateAxis(axis: UVec, angle: number): this {
    this.vertices = [
      ...Matrix44.axisRotate(axis, angle).transformVertices(this.vertices),
    ];
    return this;
  }
}

/**
 * Returns a new {@link MeshVertexMerger} object with subdivided faces and edges.
 */
function subdivideImpl(mesh: MeshBuilder, quads = true): MeshVertexMerger {
  const newMesh = new MeshVertexMerger();
  for (const vertices of mesh.facesAsVertices()) {
    if (vertices.length < 3) {
      continue;
    }
    for (const face of subdivideFace(vertices, quads)) {
      newMesh.addFace(face);
    }
  }
  return newMesh;
}

/**
 * Mesh with unique vertices and no doublets, merging coincident vertices by
 * rounding to a `precision`.
 */
export class MeshVertexMerger extends MeshBuilder {
  ledger: Map<string, number> = new Map();
  precision: number;

  constructor(precision = 6) {
    super();
    this.precision = precision;
  }

  override addVertices(vertices: Iterable<UVec>): Face {
    const indices: number[] = [];
    const precision = this.precision;
    for (const vertex of Vec3.generate(vertices)) {
      const key = vertexKey(vertex.round(precision));
      const existing = this.ledger.get(key);
      if (existing !== undefined) {
        indices.push(existing);
      } else {
        const index = this.vertices.length;
        this.vertices.push(vertex);
        this.ledger.set(key, index);
        indices.push(index);
      }
    }
    return indices;
  }

  /** Get index of `vertex`, throws `RangeError` if not found. (internal API) */
  index(vertex: UVec): number {
    const key = vertexKey(new Vec3(vertex).round(this.precision));
    const existing = this.ledger.get(key);
    if (existing === undefined) {
      throw new RangeError(`Vertex ${new Vec3(vertex).toString()} not found.`);
    }
    return existing;
  }

  /** Create new mesh from other mesh builder. */
  static override fromBuilder<T extends MeshBuilder>(
    this: new () => T,
    other: MeshBuilder,
  ): T {
    // rebuild from scratch to create a valid ledger
    const mesh = new this();
    mesh.addMesh(undefined, undefined, other);
    return mesh;
  }
}

/**
 * Mesh with unique vertices, calculating the average location of all vertices
 * with the same rounded key.
 */
export class MeshAverageVertexMerger extends MeshBuilder {
  // each key points to a tuple (vertex index, vertex count)
  ledger: Map<string, [number, number]> = new Map();
  precision: number;

  constructor(precision = 6) {
    super();
    this.precision = precision;
  }

  override addVertices(vertices: Iterable<UVec>): Face {
    const indices: number[] = [];
    const precision = this.precision;
    for (const vertex of Vec3.generate(vertices)) {
      const key = vertexKey(vertex.round(precision));
      const entry = this.ledger.get(key);
      if (entry === undefined) {
        // new key
        const index = this.vertices.length;
        this.vertices.push(vertex);
        this.ledger.set(key, [index, 1]);
        indices.push(index);
      } else {
        // update key entry: calculate new average location
        let [index, count] = entry;
        const average = this.vertices[index]!.mul(count).add(vertex);
        count += 1;
        this.vertices[index] = average.div(count);
        this.ledger.set(key, [index, count]);
        indices.push(index);
      }
    }
    return indices;
  }

  /** Get index of `vertex`, throws `RangeError` if not found. (internal API) */
  index(vertex: UVec): number {
    const key = vertexKey(new Vec3(vertex).round(this.precision));
    const entry = this.ledger.get(key);
    if (entry === undefined) {
      throw new RangeError(`Vertex ${new Vec3(vertex).toString()} not found.`);
    }
    return entry[0];
  }

  /** Create new mesh from other mesh builder. */
  static override fromBuilder<T extends MeshBuilder>(
    this: new () => T,
    other: MeshBuilder,
  ): T {
    // rebuild from scratch to create a valid ledger
    const mesh = new this();
    mesh.addMesh(undefined, undefined, other);
    return mesh;
  }
}

function vertexKey(v: Vec3): string {
  return `${v.x},${v.y},${v.z}`;
}

const VEC3_SENTINEL = new Vec3(0, 0, 0);

class XFace {
  fingerprint: string;
  indices: Face;
  private _orientation: Vec3 | null = null;

  constructor(indices: Face) {
    // PORT: Python uses hash(indices); faces with equal indices collide, which
    // is the intended dedup key. Use the indices joined as a string.
    this.fingerprint = indices.join(",");
    this.indices = indices;
  }

  orientation(vertices: readonly Vec3[], precision = 4): Vec3 {
    if (this._orientation === null) {
      let orientation = NULLVEC;
      const faceVerts = this.indices.map((i) => vertices[i]!);
      const v0 = faceVerts[0]!;
      const v1 = faceVerts[1]!;
      for (const v2 of faceVerts.slice(2)) {
        try {
          orientation = normalVector3p(v0, v1, v2).round(precision);
          break;
        } catch (e) {
          if (e instanceof ZeroDivisionError) {
            continue;
          }
          throw e;
        }
      }
      this._orientation = orientation;
    }
    return this._orientation;
  }
}

function mergeAdjacentCoplanarFaces(
  vertices: readonly Vec3[],
  faces: readonly Face[],
  precision = 4,
): MeshVertexMerger {
  const orientedFaces = new Map<string, XFace[]>();
  const extendedFaces: XFace[] = [];
  for (const face of faces) {
    if (face.length < 3) {
      throw new Error("found invalid face count < 3");
    }
    const xface = new XFace(face);
    extendedFaces.push(xface);
    const key = vertexKey(xface.orientation(vertices, precision));
    const bucket = orientedFaces.get(key);
    if (bucket === undefined) {
      orientedFaces.set(key, [xface]);
    } else {
      bucket.push(xface);
    }
  }

  const mesh = new MeshVertexMerger();
  const done = new Set<string>();
  for (const xface of extendedFaces) {
    if (done.has(xface.fingerprint)) {
      continue;
    }
    done.add(xface.fingerprint);
    let face: Face = xface.indices;
    const orientation = xface.orientation(vertices, precision);
    const parallelFaces = orientedFaces.get(vertexKey(orientation))!;
    let faceSet = new Set(face);
    for (const parallelFace of parallelFaces) {
      if (done.has(parallelFace.fingerprint)) {
        continue;
      }
      const commonVertices = new Set(
        parallelFace.indices.filter((i) => faceSet.has(i)),
      );
      // connection by at least 2 vertices required:
      if (commonVertices.size > 1) {
        if (commonVertices.size === parallelFace.indices.length) {
          face = mergeFullPatch(face, parallelFace.indices);
        } else {
          try {
            face = mergeConnectedPaths(face, parallelFace.indices);
          } catch (e) {
            if (
              e instanceof NodeMergingError ||
              e instanceof DegeneratedPathError
            ) {
              continue;
            }
            throw e;
          }
        }
        done.add(parallelFace.fingerprint);
        faceSet = new Set(face);
      }
    }
    const v0 = [...removeColinearFaceVertices(face.map((i) => vertices[i]!))];
    mesh.addFace(v0);
  }
  return mesh;
}

export function* removeColinearFaceVertices(
  vertices: readonly Vec3[],
): IterableIterator<Vec3> {
  const getDirection = (v1: Vec3, v2: Vec3): Vec3 => v2.sub(v1).normalize();

  if (vertices.length < 3) {
    yield* vertices;
    return;
  }

  // remove duplicated vertices
  const _vertices: Vec3[] = [vertices[0]!];
  for (const v of vertices.slice(1)) {
    if (!v.isclose(_vertices[_vertices.length - 1]!)) {
      _vertices.push(v);
    }
  }

  if (_vertices.length < 3) {
    if (_vertices.length === 1) {
      _vertices.push(_vertices[0]!);
    }
    yield* _vertices;
    return;
  }

  let start = _vertices[0]!;
  let prevVertex: Vec3 = VEC3_SENTINEL;
  let currentDirection: Vec3 = VEC3_SENTINEL;
  let startIndex = 0;

  // find start direction
  yield start;
  while (currentDirection === VEC3_SENTINEL) {
    startIndex += 1;
    // PORT: upstream indexes the *original* `vertices` here (not `_vertices`).
    const nextV = vertices[startIndex];
    if (nextV === undefined) {
      yield prevVertex;
      return;
    }
    prevVertex = nextV;
    try {
      currentDirection = getDirection(start, prevVertex);
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        // getDirection on coincident points -> keep sentinel, keep scanning
        currentDirection = VEC3_SENTINEL;
      } else {
        throw e;
      }
    }
  }

  let yieldedAnything = false;
  _vertices.push(start);
  for (const vertex of _vertices.slice(startIndex)) {
    try {
      if (getDirection(start, vertex).isclose(currentDirection)) {
        prevVertex = vertex;
        continue;
      }
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        continue;
      }
      throw e;
    }
    yield prevVertex;
    yieldedAnything = true;
    start = prevVertex;
    currentDirection = getDirection(start, vertex);
    prevVertex = vertex;
  }

  if (!yieldedAnything) {
    yield _vertices[_vertices.length - 2]!; // last vertex
  }
}

export function mergeConnectedPaths(
  p1: Face,
  p2: Face,
): number[] {
  const buildNodes = (p: Face): Map<number, number> => {
    const nodes = new Map<number, number>();
    for (let i = 0; i < p.length - 1; i++) {
      nodes.set(p[i]!, p[i + 1]!);
    }
    nodes.set(p[p.length - 1]!, p[0]!);
    return nodes;
  };

  let currentPath = buildNodes(p1);
  let otherPath = buildNodes(p2);
  let currentNode = p1[0]!;
  const finish = p1[0]!;
  const connectedPath: number[] = [currentNode];
  for (;;) {
    if (!currentPath.has(currentNode)) {
      throw new NodeMergingError();
    }
    const nextNode = currentPath.get(currentNode)!;
    if (otherPath.has(nextNode)) {
      [currentPath, otherPath] = [otherPath, currentPath];
    }
    if (nextNode === finish) {
      break;
    }
    currentNode = nextNode;
    if (connectedPath.includes(currentNode)) {
      // node duplication is an error, e.g. two paths only connected by one node
      throw new NodeMergingError();
    }
    connectedPath.push(currentNode);
  }

  if (connectedPath.length < 3) {
    throw new DegeneratedPathError();
  }
  return connectedPath;
}

export function mergeFullPatch(path: Face, patch: Face): number[] {
  const count = path.length;
  const newPath: number[] = [];
  for (let pos = 0; pos < path.length; pos++) {
    const node = path[pos]!;
    const prev = path[(pos - 1 + count) % count]!;
    const succ = path[(pos + 1) % count]!;
    if (patch.includes(prev) && patch.includes(succ)) {
      continue;
    }
    newPath.push(node);
  }
  return newPath;
}

class Lump {
  edges: Set<string> = new Set();
  faces: Face[];

  constructor(face: Face) {
    this.faces = [face];
    for (const [a, b] of faceEdges(face)) {
      // sort vertex indices to guarantee: edge a,b == edge b,a
      this.edges.add(a <= b ? edgeKey(a, b) : edgeKey(b, a));
    }
  }

  isConnected(other: Lump): boolean {
    for (const e of this.edges) {
      if (other.edges.has(e)) {
        return true;
      }
    }
    return false;
  }

  merge(other: Lump): void {
    this.faces.push(...other.faces);
    for (const e of other.edges) {
      this.edges.add(e);
    }
  }
}

function mergeLumps(lumps: Iterable<Lump>): Lump[] {
  let mergedLumps = mergeLumpsOnce(lumps);
  let priorLen = 0;
  while (mergedLumps.length > 1 && mergedLumps.length !== priorLen) {
    priorLen = mergedLumps.length;
    mergedLumps = mergeLumpsOnce(mergedLumps);
  }
  return mergedLumps;
}

function mergeLumpsOnce(lumps: Iterable<Lump>): Lump[] {
  const mergedLumps: Lump[] = [];
  for (const lump of lumps) {
    let merged = false;
    for (const base of mergedLumps) {
      if (lump.isConnected(base)) {
        base.merge(lump);
        merged = true;
        break;
      }
    }
    if (!merged) {
      mergedLumps.push(lump);
    }
  }
  return mergedLumps;
}

/** Returns the separated meshes as multiple {@link MeshTransformer} instances. */
export function* separateMeshes(
  m: MeshBuilder,
): IterableIterator<MeshTransformer> {
  // At the beginning each face is a separated lump and all connected faces
  // should be merged:
  const lumps: Lump[] = [];
  for (const face of openFaces(m.faces)) {
    lumps.push(new Lump(face));
  }
  const disconnectedLumps = mergeLumps(lumps);
  if (disconnectedLumps.length > 1) {
    const vertices = m.vertices;
    for (const lump of disconnectedLumps) {
      const mesh = new MeshVertexMerger();
      for (const face of lump.faces) {
        mesh.addFace(face.map((i) => vertices[i]!));
      }
      yield MeshTransformer.fromBuilder(mesh);
    }
  } else {
    yield MeshTransformer.fromBuilder(m);
  }
}

/**
 * Returns `true` if the normals of the two faces are pointing away from the
 * center of the two faces.
 */
export function haveAwayPointingNormals(
  f0: readonly Vec3[],
  f1: readonly Vec3[],
): boolean {
  const c0 = Vec3.sum(f0).div(f0.length);
  const c1 = Vec3.sum(f1).div(f1.length);
  const n0 = normalVector3p(f0[0]!, f0[1]!, f0[2]!).mul(0.5);
  const n1 = normalVector3p(f1[0]!, f1[1]!, f1[2]!).mul(0.5);
  const e0 = c0.add(n0);
  const e1 = c1.add(n1);
  // distance of centroids
  const d0 = c0.distance(c1);
  // distance of normal end points
  const d1 = e0.distance(e1);
  return d1 > d0;
}

/**
 * Returns the state of face-normals of the unit-cube after the transformation
 * `m` was applied: `true` = pointing outwards, `false` = pointing inwards.
 */
export function faceNormalsAfterTransformation(m: Matrix44): boolean {
  // PORT: dynamic import to break the mesh <-> forms cycle at module init.
  const unitCube = formsCube(true).transform(m);
  const [bottom, , , , , top] = unitCube.facesAsVertices();
  // it is not necessary to check all 3 axis!
  return haveAwayPointingNormals(bottom!, top!);
}

// PORT: forms.cube() reimplemented locally to avoid an import cycle with
// forms.ts (which imports MeshVertexMerger/MeshTransformer from this module).
// Kept in sync with ezdxf.render.forms.cube / _cube0_vertices / cube_faces.
const CUBE0_VERTICES: Vec3[] = [
  new Vec3(-0.5, -0.5, -0.5),
  new Vec3(+0.5, -0.5, -0.5),
  new Vec3(+0.5, +0.5, -0.5),
  new Vec3(-0.5, +0.5, -0.5),
  new Vec3(-0.5, -0.5, +0.5),
  new Vec3(+0.5, -0.5, +0.5),
  new Vec3(+0.5, +0.5, +0.5),
  new Vec3(-0.5, +0.5, +0.5),
];
const CUBE_FACES: Face[] = [
  [0, 3, 2, 1],
  [1, 2, 6, 5],
  [3, 7, 6, 2],
  [0, 4, 7, 3],
  [0, 1, 5, 4],
  [4, 5, 6, 7],
];

function formsCube(center: boolean): MeshTransformer {
  const mesh = new MeshTransformer();
  if (!center) {
    throw new Error("PORT: internal formsCube only supports center=true");
  }
  mesh.addMesh(CUBE0_VERTICES, CUBE_FACES);
  return mesh;
}

function makeEdgeMapping(faces: Iterable<Face>): Map<string, Face[]> {
  const mapping = new Map<string, Face[]>();
  for (const face of faces) {
    for (const [a, b] of faceEdges(face)) {
      const key = edgeKey(a, b);
      const bucket = mapping.get(key);
      if (bucket === undefined) {
        mapping.set(key, [face]);
      } else {
        bucket.push(face);
      }
    }
  }
  return mapping;
}

/**
 * Helper class for face orientation and face normal vector detection.
 */
export class FaceOrientationDetector {
  private _mesh: MeshBuilder;
  edgeMapping: Map<string, Face[]>;
  reference: number;
  isManifold = true; // 2-manifold is meant
  forward: Set<Face> = new Set();
  backward: Set<Face> = new Set();

  constructor(mesh: MeshBuilder, reference = 0) {
    this._mesh = mesh;
    this.edgeMapping = makeEdgeMapping(mesh.faces);
    this.reference = reference;
    this.classifyFaces(reference);
  }

  /** Returns `true` if all reachable faces are forward oriented. */
  get hasUniformFaceNormals(): boolean {
    return this.backward.size === 0;
  }

  /** Returns `true` if all faces are reachable from the reference face. */
  get allReachable(): boolean {
    const [f, b] = this.count;
    return this._mesh.faces.length === f + b;
  }

  /** Returns `true` if only a single mesh is present. */
  get isSingleMesh(): boolean {
    return this.allReachable;
  }

  /** Returns the count of forward and backward oriented faces. */
  get count(): [number, number] {
    return [this.forward.size, this.backward.size];
  }

  /** Yields all forward oriented faces. */
  get forwardFaces(): IterableIterator<Face> {
    return this.forward.values();
  }

  /** Yields all backward oriented faces. */
  get backwardFaces(): IterableIterator<Face> {
    return this.backward.values();
  }

  /** Detect the forward and backward oriented faces. */
  classifyFaces(reference = 0): void {
    const forward: Set<Face> = new Set();
    const backward: Set<Face> = new Set();
    const edgeMapping = this.edgeMapping;

    const addFaceToProcess = (f: Face, orientation: boolean): void => {
      if (!forward.has(f) && !backward.has(f)) {
        // unprocessed face!
        processFaces.push([f, orientation]);
      }
    };

    const addAdjacentFacesToProcessQueue = (
      f: Face,
      orientation: boolean,
    ): void => {
      for (const [a, b] of faceEdges(f)) {
        // find adjacent faces at this edge with same edge orientation:
        const linkedFaces = edgeMapping.get(edgeKey(a, b));
        if (linkedFaces !== undefined && linkedFaces.length > 1) {
          // these faces are backward oriented faces:
          for (const linkedFace of linkedFaces) {
            if (linkedFace === f) {
              // skip legit current face
              continue;
            }
            addFaceToProcess(linkedFace, !orientation);
          }
        }

        // find all adjacent faces at this edge with reversed edges:
        const reversedLinked = edgeMapping.get(edgeKey(b, a));
        if (reversedLinked === undefined) {
          // open surface or backward oriented faces present
          continue;
        }
        if (reversedLinked.length === 1) {
          addFaceToProcess(reversedLinked[0]!, orientation);
        } else {
          // non-manifold mesh: none of the linked faces is processed!
          this.isManifold = false;
        }
      }
    };

    this.reference = Math.trunc(reference);
    this.isManifold = true;
    // the reference face defines the forward orientation
    // PORT: `.at` mirrors Python's negative-index face access.
    const processFaces: [Face, boolean][] = [
      [this._mesh.faces.at(reference)!, true],
    ];
    while (processFaces.length) {
      // current face and orientation, true = forward, false = backward
      const [face, faceOrientation] = processFaces.shift()!;
      if (faceOrientation) {
        forward.add(face);
      } else {
        backward.add(face);
      }
      addAdjacentFacesToProcessQueue(face, faceOrientation);
    }

    this.forward = forward;
    this.backward = backward;
  }

  /** Returns `true` if the mesh has a closed surface. */
  get isClosedSurface(): boolean {
    if (!this.isManifold) {
      return false;
    }
    const edgeMapping = this.edgeMapping;
    // For a closed surface all edges have to connect exact 2 faces.
    for (const key of edgeMapping.keys()) {
      const [a, b] = parseEdgeKey(key);
      const forwardConnected = edgeMapping.get(key) ?? [];
      const backwardConnected = edgeMapping.get(edgeKey(b, a)) ?? [];
      if (forwardConnected.length + backwardConnected.length !== 2) {
        return false;
      }
    }
    return true;
  }

  /**
   * Returns `true` if the normal vector of the reference face is pointing
   * outwards. Works only for unified closed surfaces; time-consuming!
   */
  isReferenceFacePointingOutwards(): boolean {
    const faces = [...this._mesh.facesAsVertices()];
    const referenceFace = faces.at(this.reference)!;
    return isFaceNormalPointingOutwards(faces, referenceFace);
  }
}

/**
 * Unifies the orientation of all faces; forward orientation defined by a
 * reference face.
 */
export function unifyFaceNormalsByReference(
  mesh: MeshBuilder,
  {
    fod,
    reference = 0,
  }: { fod?: FaceOrientationDetector; reference?: number } = {},
): MeshTransformer {
  const detector = fod ?? new FaceOrientationDetector(mesh, reference);
  return unifyFaceNormals(mesh, detector, (d) => d.backward);
}

/**
 * Unifies the orientation of all faces; forward orientation defined by the
 * majority of the faces.
 */
export function unifyFaceNormalsByMajority(
  mesh: MeshBuilder,
  { fod }: { fod?: FaceOrientationDetector } = {},
): MeshTransformer {
  const detector = fod ?? new FaceOrientationDetector(mesh);
  return unifyFaceNormals(mesh, detector, (d) => {
    const [count0, count1] = d.count;
    return count0 >= count1 ? d.backward : d.forward;
  });
}

function unifyFaceNormals(
  mesh: MeshBuilder,
  fod: FaceOrientationDetector,
  backwardSelector: (d: FaceOrientationDetector) => Set<Face>,
): MeshTransformer {
  if (!fod.isManifold) {
    throw new NonManifoldMeshError("non-manifold mesh");
  }
  if (!fod.allReachable) {
    throw new MultipleMeshesError(
      `not all faces are reachable from reference face #${fod.reference}`,
    );
  }

  const newMesh = new MeshTransformer();
  newMesh.vertices = [...mesh.vertices];
  if (!fod.hasUniformFaceNormals) {
    const backward = backwardSelector(fod);
    const faces: Face[] = [];
    for (const face of mesh.faces) {
      if (backward.has(face)) {
        faces.push([...face].reverse());
      } else {
        faces.push([...face]);
      }
    }
    newMesh.faces = faces;
  } else {
    newMesh.faces = [...mesh.faces];
  }
  return newMesh;
}

function forceFaceNormalsPointingOutwards(
  mesh: MeshBuilder,
  reference = 0,
): void {
  const faces = [...mesh.facesAsVertices()];
  const referenceFace = faces.at(reference)!;
  if (!isFaceNormalPointingOutwards(faces, referenceFace)) {
    mesh.flipNormals();
  }
}

/**
 * Returns a new normalized mesh: single mesh, optimized vertices, normalized
 * open faces, unified ccw face-orientation (outward for closed surfaces).
 */
export function normalizeMesh(mesh: MeshBuilder): MeshTransformer {
  let newMesh = mesh.optimizeVertices();
  newMesh.normalizeFaces();
  let fod = newMesh.faceOrientationDetector(0);

  if (!fod.isManifold) {
    throw new NonManifoldMeshError("non-manifold mesh");
  }

  if (!fod.allReachable) {
    // extract first mesh
    newMesh = [...separateMeshes(newMesh)][0]!;
    fod = newMesh.faceOrientationDetector(0);
  }

  if (!fod.hasUniformFaceNormals) {
    newMesh = unifyFaceNormalsByReference(newMesh, { fod });
    fod = newMesh.faceOrientationDetector();
  }

  if (fod.isClosedSurface && !fod.isReferenceFacePointingOutwards()) {
    newMesh.flipNormals();
  }
  return newMesh;
}
