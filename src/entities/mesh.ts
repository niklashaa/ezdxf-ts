// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/mesh.py — the `Mesh` entity (MESH) and its packed
// data containers `EdgeArray` / `FaceList`, plus the `MeshData` editing helper.
// See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `face_to_array` returns a Python `array.array` whose typecode (B/I/L) is
//   selected by the max vertex index. JS has one numeric array; to keep the
//   `.typecode` assertion in test_227 faithful, `faceToArray` returns a plain
//   `number[]` with an attached non-enumerable `typecode` marker.
// * `_creases` is a Python `array.array("f")` → `number[]`.
// * `edit_data()` is a Python `@contextmanager`; there is no `with`, so it is
//   ported as `editData(callback)` (runs `callback(data)`, then commits via
//   `setData`) per the xdata.ts convention.
// * `copy_data` uses `copy.deepcopy`; each packed container clones deeply
//   (VertexArray/EdgeArray already deep-copy in their constructor; FaceList's
//   inner index arrays are copied explicitly).
// * `export_mesh_data` writes the 95 crease-count tag from the *original*
//   `len(self.creases)` but writes the *fixed* crease values — an upstream
//   quirk replicated verbatim.
// ============================================================================

import { AuditError, type Auditor } from "../audit.js";
import { isIntegerBool, isGreaterOrEqualZero } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import {
  SUBCLASS_MARKER,
  DXF2000,
  DXFValueError,
  DXFStructureError,
  DXFIndexError,
} from "../lldxf/const.js";
import { VertexArray, TagArray, TagList } from "../lldxf/packedtags.js";
import { Matrix44, Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { take2 } from "../tools/utils.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
import { default_copy, type CopyStrategy } from "./copy.js";

export const acdb_mesh: DefSubclass = new DefSubclass("AcDbSubDMesh", {
  version: new DXFAttr(71, { default: 2 }),
  blend_crease: new DXFAttr(72, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 0 is no smoothing
  subdivision_levels: new DXFAttr(91, {
    default: 0,
    validator: isGreaterOrEqualZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // 92: Vertex count of level 0
  // 10: Vertex position, multiple entries
  // 93: Size of face list of level 0
  // 90: Face list item, >=3 possible
  // 94: Edge count of level 0
  // 95: Edge crease count of level 0
  // 140: Edge crease value
});
export const acdb_mesh_group_codes = groupCodeMapping(acdb_mesh);

/** PORT: `number[]` face index array carrying the upstream `array.array`
 * typecode marker (B/I/L). */
export type FaceArray = number[] & { typecode: string };

/** Store edges as a flat index array (`array.array('L')`). */
export class EdgeArray extends TagArray {
  static override DTYPE = "L";
  declare values: number[];

  /** Count of edges (not tags!). */
  get length(): number {
    return Math.floor(this.values.length / 2);
  }

  /** Yields the edges as `(v1, v2)` index tuples. */
  *[Symbol.iterator](): IterableIterator<[number, number]> {
    yield* take2(this.values);
  }

  /** Replace data by `edges` (iterable of `(v1, v2)` tuples). */
  setData(edges: Iterable<Iterable<number>>): void {
    const flat: number[] = [];
    for (const edge of edges) {
      for (const index of edge) flat.push(Number(index));
    }
    this.values = flat;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    // count = count of edges not tags!
    tagwriter.writeTag2(94, Math.floor(this.values.length / 2));
    for (const index of this.values) {
      tagwriter.writeTag2(90, index);
    }
  }
}

/** Store faces as a list of index arrays (`list[array.array]`). */
export class FaceList extends TagList {
  declare values: number[][];

  /** Count of faces (not tags!). */
  get length(): number {
    return this.values.length;
  }

  /** Yields the faces as index arrays. */
  *[Symbol.iterator](): IterableIterator<number[]> {
    yield* this.values;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    // count = count of tags not faces!
    tagwriter.writeTag2(93, this.tagCount());
    for (const face of this.values) {
      tagwriter.writeTag2(90, face.length);
      for (const index of face) {
        tagwriter.writeTag2(90, index);
      }
    }
  }

  tagCount(): number {
    let sum = this.values.length;
    for (const f of this.values) sum += f.length;
    return sum;
  }

  setData(faces: Iterable<ArrayLike<number> & Iterable<number>>): void {
    const _faces: number[][] = [];
    for (const face of faces) {
      _faces.push(faceToArray(face));
    }
    this.values = _faces;
  }
}

export function faceToArray(face: Iterable<number>): FaceArray {
  const values = Array.from(face, Number);
  const maxIndex = Math.max(...values);
  let dtype: string;
  if (maxIndex < 256) {
    dtype = "B";
  } else if (maxIndex < 65536) {
    dtype = "I";
  } else {
    dtype = "L";
  }
  const arr = values as FaceArray;
  Object.defineProperty(arr, "typecode", {
    value: dtype,
    enumerable: false,
    writable: true,
    configurable: true,
  });
  return arr;
}

export function createVertexArray(tags: Tags, startIndex: number): VertexArray {
  const vertexTags = tags.collectConsecutiveTags([10], startIndex);
  return new VertexArray(vertexTags.map((t) => t.value as readonly number[]));
}

export function createFaceList(tags: Tags, startIndex: number): FaceList {
  const faces = new FaceList();
  const facesList = faces.values;
  let face: number[] = [];
  let counter = 0;
  for (const tag of tags.collectConsecutiveTags([90], startIndex)) {
    if (!counter) {
      // leading counter tag
      counter = tag.value as number;
      if (face.length) {
        // group code 90 = 32 bit integer
        facesList.push(faceToArray(face));
        face = [];
      }
    } else {
      // followed by count face tags
      counter -= 1;
      face.push(tag.value as number);
    }
  }

  // add last face
  if (face.length) {
    // group code 90 = 32 bit integer
    facesList.push(faceToArray(face));
  }

  return faces;
}

export function createEdgeArray(tags: Tags, startIndex: number): EdgeArray {
  return new EdgeArray(collectValues(tags, startIndex, 90)); // int values
}

function collectValues(
  tags: Tags,
  startIndex: number,
  code: number,
): number[] {
  const values = tags.collectConsecutiveTags([code], startIndex);
  return values.map((t) => t.value as number);
}

export function createCreaseArray(tags: Tags, startIndex: number): number[] {
  return collectValues(tags, startIndex, 140); // float values
}

const COUNT_ERROR_MSG = (handle: unknown, kind: string): string =>
  `'MESH (#${handle}) without ${kind} count.'`;

/** DXF MESH entity. */
export class Mesh extends DXFGraphic {
  static override DXFTYPE = "MESH";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_mesh);
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;

  private _vertices: VertexArray; // vertices stored as point rows
  private _faces: FaceList; // face lists data
  private _edges: EdgeArray; // edge indices
  private _creases: number[]; // creases stored as float array

  constructor() {
    super();
    this._vertices = new VertexArray();
    this._faces = new FaceList();
    this._edges = new EdgeArray();
    this._creases = [];
  }

  /** Copy data: vertices, faces, edges, creases. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity._vertices = this._vertices.clone();
    // deep copy the face index arrays
    entity._faces = new FaceList(this._faces.values.map((f) => [...f]));
    entity._edges = this._edges.clone() as EdgeArray;
    entity._creases = [...this._creases];
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.subclassByIndex(2);
      if (tags) {
        // Load mesh data and remove their tags from subclass
        this.loadMeshData(tags, dxf.handle);
        // Load remaining data into name space
        processor.fastLoadDxfattribs(dxf, acdb_mesh_group_codes, 2, {
          recover: true,
        });
      } else {
        throw new DXFStructureError(
          `missing 'AcDbSubMesh' subclass in MESH(#${dxf.handle})`,
        );
      }
    }
    return dxf;
  }

  loadMeshData(meshTags: Tags, handle: unknown): void {
    const processVertices = (): VertexArray => {
      let vertexCountIndex: number;
      try {
        vertexCountIndex = meshTags.tagIndex(92);
      } catch (e) {
        if (e instanceof DXFValueError) {
          throw new DXFStructureError(COUNT_ERROR_MSG(handle, "vertex"));
        }
        throw e;
      }
      const vertices = createVertexArray(meshTags, vertexCountIndex + 1);
      // Remove vertex count tag and all vertex tags
      const endIndex = vertexCountIndex + 1 + vertices.length;
      meshTags.splice(vertexCountIndex, endIndex - vertexCountIndex);
      return vertices;
    };

    const processFaces = (): FaceList => {
      let faceCountIndex: number;
      try {
        faceCountIndex = meshTags.tagIndex(93);
      } catch (e) {
        if (e instanceof DXFValueError) {
          throw new DXFStructureError(COUNT_ERROR_MSG(handle, "face"));
        }
        throw e;
      }
      // Remove face count tag and all face tags
      const faces = createFaceList(meshTags, faceCountIndex + 1);
      const endIndex = faceCountIndex + 1 + faces.tagCount();
      meshTags.splice(faceCountIndex, endIndex - faceCountIndex);
      return faces;
    };

    const processEdges = (): EdgeArray => {
      let edgeCountIndex: number;
      try {
        edgeCountIndex = meshTags.tagIndex(94);
      } catch (e) {
        if (e instanceof DXFValueError) {
          throw new DXFStructureError(COUNT_ERROR_MSG(handle, "edge"));
        }
        throw e;
      }
      const edges = createEdgeArray(meshTags, edgeCountIndex + 1);
      // Remove edge count tag and all edge tags
      const endIndex = edgeCountIndex + 1 + edges.values.length;
      meshTags.splice(edgeCountIndex, endIndex - edgeCountIndex);
      return edges;
    };

    const processCreases = (): number[] => {
      let creaseCountIndex: number;
      try {
        creaseCountIndex = meshTags.tagIndex(95);
      } catch (e) {
        if (e instanceof DXFValueError) {
          throw new DXFStructureError(COUNT_ERROR_MSG(handle, "crease"));
        }
        throw e;
      }
      const creases = createCreaseArray(meshTags, creaseCountIndex + 1);
      // Remove crease count tag and all crease tags
      const endIndex = creaseCountIndex + 1 + creases.length;
      meshTags.splice(creaseCountIndex, endIndex - creaseCountIndex);
      return creases;
    };

    this._vertices = processVertices();
    this._faces = processFaces();
    this._edges = processEdges();
    this._creases = processCreases();
  }

  /**
   * Pre-requirement check and pre-processing for export.
   *
   * Returns `false` if entity should not be exported at all.
   *
   *   - MESH without vertices creates an invalid DXF file for AutoCAD/BricsCAD.
   *   - MESH without faces creates an invalid DXF file for AutoCAD/BricsCAD.
   *
   * (internal API)
   */
  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    if (this.vertices.length === 0 || this.faces.length === 0) {
      return false;
    }
    return true;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mesh.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "version",
      "blend_crease",
      "subdivision_levels",
    ]);
    this.exportMeshData(tagwriter);
    this.exportOverrideData(tagwriter);
  }

  exportMeshData(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(92, this.vertices.length);
    this._vertices.exportDxf(tagwriter, 10);
    this._faces.exportDxf(tagwriter);
    this._edges.exportDxf(tagwriter);

    const creases = this._fixedCreaseValues();
    tagwriter.writeTag2(95, this.creases.length);
    for (const creaseValue of creases) {
      tagwriter.writeTag2(140, creaseValue);
    }
  }

  private _fixedCreaseValues(): number[] {
    // The edge count has to match the crease count, otherwise its an invalid
    // DXF file to AutoCAD!
    const edgeCount = this._edges.length;
    let creases = [...this.creases];
    const creaseCount = creases.length;
    if (edgeCount < creaseCount) {
      creases = creases.slice(0, edgeCount);
    }
    while (edgeCount > creases.length) {
      creases.push(0.0);
    }
    return creases;
  }

  exportOverrideData(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(90, 0);
  }

  /** Creases as a float array. (read/write) */
  get creases(): number[] {
    return this._creases;
  }
  set creases(values: Iterable<number>) {
    this._creases = Array.from(values, Number);
  }

  /** Vertices as a list-like {@link VertexArray}. (read/write) */
  get vertices(): VertexArray {
    return this._vertices;
  }
  set vertices(points: Iterable<UVec>) {
    this._vertices = new VertexArray(points as Iterable<readonly number[]>);
  }

  /** Edges as a list-like {@link EdgeArray}. (read/write) */
  get edges(): EdgeArray {
    return this._edges;
  }
  set edges(edges: Iterable<Iterable<number>>) {
    this._edges.setData(edges);
  }

  /** Faces as a list-like {@link FaceList}. (read/write) */
  get faces(): FaceList {
    return this._faces;
  }
  set faces(faces: Iterable<ArrayLike<number> & Iterable<number>>) {
    this._faces.setData(faces);
  }

  getData(): MeshData {
    return new MeshData(this);
  }

  setData(data: MeshData): void {
    this.vertices = data.vertices;
    this._faces.setData(data.faces);
    this._edges.setData(data.edges);
    this.creases = Array.from(data.edgeCreaseValues, Number);
    if (this.edges.length !== this.creases.length) {
      throw new DXFValueError("count of edges must match count of creases");
    }
  }

  /**
   * Runs `callback` with a {@link MeshData} instance for editing various mesh
   * data, then commits the changes.
   *
   * PORT: Python `@contextmanager edit_data()` (`with mesh.edit_data() as
   * data:`) → `editData(callback)`.
   */
  editData(callback: (data: MeshData) => void = () => {}): void {
    const data = this.getData();
    callback(data);
    this.setData(data);
  }

  /** Transform the MESH entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    this._vertices.transform(m);
    this.postTransform(m);
    return this;
  }

  override audit(auditor: Auditor): void {
    if (!this.isAlive) {
      return;
    }
    super.audit(auditor);
    if (this.edges.length !== this.creases.length) {
      this.creases = this._fixedCreaseValues();
      auditor.fixedError(
        AuditError.INVALID_CREASE_VALUE_COUNT,
        `fixed invalid count of crease values in ${this.toString()}`,
        this,
      );
    }
    if (this.vertices.length === 0 || this.faces.length === 0) {
      // A MESH without vertices or faces creates an invalid DXF file for
      // AutoCAD and BricsCAD
      auditor.fixedError(
        AuditError.INVALID_VERTEX_COUNT,
        `removed ${this.toString()} without vertices or faces`,
      );
      auditor.trash(this);
    }
  }
}

export class MeshData {
  vertices: Vec3[];
  faces: number[][];
  edges: [number, number][];
  edgeCreaseValues: number[];

  constructor(mesh: Mesh) {
    this.vertices = Vec3.list(mesh.vertices);
    this.faces = [...mesh.faces].map((f) => [...f]);
    this.edges = [...mesh.edges];
    this.edgeCreaseValues = [...mesh.creases];
  }

  /** Add a face by a list of vertices. */
  addFace(vertices: Iterable<UVec>): number[] {
    const indices: number[] = [];
    for (const vertex of vertices) {
      indices.push(this.addVertex(vertex));
    }
    this.faces.push(indices);
    return indices;
  }

  /**
   * Add an edge crease value, the edge is defined by the vertex indices `v1`
   * and `v2`.
   *
   * The crease value defines the amount of subdivision that will be applied to
   * this edge. A crease value of the subdivision level prevents the edge from
   * deformation and a value of 0.0 means no protection from subdividing.
   */
  addEdgeCrease(v1: number, v2: number, crease: number): void {
    if (v1 < 0 || v1 > this.vertices.length) {
      throw new DXFIndexError("vertex index `v1` out of range");
    }
    if (v2 < 0 || v2 > this.vertices.length) {
      throw new DXFIndexError("vertex index `v2` out of range");
    }
    this.edges.push([v1, v2]);
    this.edgeCreaseValues.push(crease);
  }

  addVertex(vertex: UVec): number {
    if ((vertex as ArrayLike<number>).length !== 3) {
      throw new DXFValueError("Parameter vertex has to be a 3-tuple (x, y, z).");
    }
    const index = this.vertices.length;
    this.vertices.push(new Vec3(vertex));
    return index;
  }

  /** Reduce vertex count by merging coincident vertices. */
  optimize(): void {
    let indexMap: Map<number, number>;

    const mergeCoincidentVertices = (): Map<number, number> => {
      const originalVertices = this.vertices.map((v, index) => ({
        xyz: v.xyz,
        index,
        v,
      }));
      // PORT: Python sorts `(v.xyz, index, v)` tuples lexicographically; index
      // is unique so `v` is never reached as a tie-breaker.
      originalVertices.sort((a, b) => {
        for (let i = 0; i < 3; i++) {
          if (a.xyz[i]! !== b.xyz[i]!) return a.xyz[i]! - b.xyz[i]!;
        }
        return a.index - b.index;
      });
      this.vertices = [];
      const map = new Map<number, number>();
      let prevVertex: Vec3 | null = null;
      let index = 0;
      for (const { index: originalIndex, v: vertex } of originalVertices) {
        if (prevVertex === null || !vertex.isclose(prevVertex)) {
          index = this.vertices.length;
          this.vertices.push(vertex);
          map.set(originalIndex, index);
          prevVertex = vertex;
        } else {
          // this is a coincident vertex
          map.set(originalIndex, index);
        }
      }
      return map;
    };

    const remapIndices = (indices: Iterable<Iterable<number>>): number[][] => {
      const mappedIndices: number[][] = [];
      for (const entry of indices) {
        mappedIndices.push([...entry].map((index) => indexMap.get(index)!));
      }
      return mappedIndices;
    };

    indexMap = mergeCoincidentVertices();
    this.faces = remapIndices(this.faces);
    this.edges = remapIndices(this.edges) as [number, number][];
  }
}

// PORT: `@register_entity` for Mesh (mirrors upstream mesh.py).
factory.registerEntity(Mesh as unknown as typeof DXFEntity);
