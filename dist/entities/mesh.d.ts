import { type Auditor } from "../audit.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { VertexArray, TagArray, TagList } from "../lldxf/packedtags.js";
import { Matrix44, Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
import { type CopyStrategy } from "./copy.js";
export declare const acdb_mesh: DefSubclass;
export declare const acdb_mesh_group_codes: Map<number, string | string[]>;
/** PORT: `number[]` face index array carrying the upstream `array.array`
 * typecode marker (B/I/L). */
export type FaceArray = number[] & {
    typecode: string;
};
/** Store edges as a flat index array (`array.array('L')`). */
export declare class EdgeArray extends TagArray {
    static DTYPE: string;
    values: number[];
    /** Count of edges (not tags!). */
    get length(): number;
    /** Yields the edges as `(v1, v2)` index tuples. */
    [Symbol.iterator](): IterableIterator<[number, number]>;
    /** Replace data by `edges` (iterable of `(v1, v2)` tuples). */
    setData(edges: Iterable<Iterable<number>>): void;
    exportDxf(tagwriter: AbstractTagWriter): void;
}
/** Store faces as a list of index arrays (`list[array.array]`). */
export declare class FaceList extends TagList {
    values: number[][];
    /** Count of faces (not tags!). */
    get length(): number;
    /** Yields the faces as index arrays. */
    [Symbol.iterator](): IterableIterator<number[]>;
    exportDxf(tagwriter: AbstractTagWriter): void;
    tagCount(): number;
    setData(faces: Iterable<ArrayLike<number> & Iterable<number>>): void;
}
export declare function faceToArray(face: Iterable<number>): FaceArray;
export declare function createVertexArray(tags: Tags, startIndex: number): VertexArray;
export declare function createFaceList(tags: Tags, startIndex: number): FaceList;
export declare function createEdgeArray(tags: Tags, startIndex: number): EdgeArray;
export declare function createCreaseArray(tags: Tags, startIndex: number): number[];
/** DXF MESH entity. */
export declare class Mesh extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    private _vertices;
    private _faces;
    private _edges;
    private _creases;
    constructor();
    /** Copy data: vertices, faces, edges, creases. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMeshData(meshTags: Tags, handle: unknown): void;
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
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportMeshData(tagwriter: AbstractTagWriter): void;
    private _fixedCreaseValues;
    exportOverrideData(tagwriter: AbstractTagWriter): void;
    /** Creases as a float array. (read/write) */
    get creases(): number[];
    set creases(values: Iterable<number>);
    /** Vertices as a list-like {@link VertexArray}. (read/write) */
    get vertices(): VertexArray;
    set vertices(points: Iterable<UVec>);
    /** Edges as a list-like {@link EdgeArray}. (read/write) */
    get edges(): EdgeArray;
    set edges(edges: Iterable<Iterable<number>>);
    /** Faces as a list-like {@link FaceList}. (read/write) */
    get faces(): FaceList;
    set faces(faces: Iterable<ArrayLike<number> & Iterable<number>>);
    getData(): MeshData;
    setData(data: MeshData): void;
    /**
     * Runs `callback` with a {@link MeshData} instance for editing various mesh
     * data, then commits the changes.
     *
     * PORT: Python `@contextmanager edit_data()` (`with mesh.edit_data() as
     * data:`) → `editData(callback)`.
     */
    editData(callback?: (data: MeshData) => void): void;
    /** Transform the MESH entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    audit(auditor: Auditor): void;
}
export declare class MeshData {
    vertices: Vec3[];
    faces: number[][];
    edges: [number, number][];
    edgeCreaseValues: number[];
    constructor(mesh: Mesh);
    /** Add a face by a list of vertices. */
    addFace(vertices: Iterable<UVec>): number[];
    /**
     * Add an edge crease value, the edge is defined by the vertex indices `v1`
     * and `v2`.
     *
     * The crease value defines the amount of subdivision that will be applied to
     * this edge. A crease value of the subdivision level prevents the edge from
     * deformation and a value of 0.0 means no protection from subdividing.
     */
    addEdgeCrease(v1: number, v2: number, crease: number): void;
    addVertex(vertex: UVec): number;
    /** Reduce vertex count by merging coincident vertices. */
    optimize(): void;
}
