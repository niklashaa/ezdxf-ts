import { MeshTransformer, MeshBuilder } from "../render/mesh.js";
import { Matrix44 } from "../math/matrix44.js";
import { Vec3 } from "../math/vector.js";
import * as entities from "./entities.js";
import { Body, Lump, Face, Coedge, Edge, Loop, Vertex, Plane, StraightCurve } from "./entities.js";
/**
 * Returns a list of {@link MeshTransformer} instances from the given ACIS
 * {@link Body}. A single merged mesh if `mergeLumps` is true, otherwise one
 * mesh per {@link Lump}.
 */
export declare function meshFromBody(body: Body, mergeLumps?: boolean): MeshTransformer[];
/**
 * Yields all flat polygon faces from all lumps in the given {@link Body}, one
 * list of faces per linked {@link Lump}.
 */
export declare function flatPolygonFacesFromBody(body: Body): IterableIterator<Vec3[][]>;
/**
 * Yields all flat polygon faces from the given {@link Lump} as arrays of
 * {@link Vec3}, applying the transformation `m` if not null.
 */
export declare function flatPolygonFacesFromLump(lump: Lump, m?: Matrix44 | null): IterableIterator<Vec3[]>;
/**
 * Returns an ACIS {@link Body} from a {@link MeshBuilder} instance. A closed
 * mesh creates a solid body, an open mesh an open (hollow) shell. Coincident
 * vertices are merged automatically.
 */
export declare function bodyFromMesh(mesh: MeshBuilder, precision?: number): Body;
/**
 * Returns a {@link Lump} entity from a single body or shell {@link MeshBuilder}.
 */
export declare function lumpFromMesh(mesh: MeshBuilder): Lump;
export declare class PolyhedronFaceBuilder {
    vertices: Vec3[];
    faces: readonly (readonly number[])[];
    normals: Vec3[];
    acisVertices: Vertex[];
    doubleSided: boolean;
    partnerCoedges: Map<string, entities.Coedge>;
    edges: Map<string, entities.Edge>;
    constructor(mesh: MeshBuilder);
    reset(): void;
    acisFaces(): Face[];
    makePlane(face: readonly number[]): Plane | null;
    makeLoop(face: readonly number[]): Loop | null;
    makeCoedge(index1: number, index2: number): Coedge;
    makeEdge(index1: number, index2: number, parent: Coedge): [Edge, boolean];
    makeRay(index1: number, index2: number): StraightCurve;
}
/**
 * Returns all stored vertices in the given {@link Body}. The result is not
 * optimized: vertices are in no particular order and there are duplicates.
 */
export declare function verticesFromBody(body: Body): Vec3[];
/**
 * Returns all stored vertices from a given {@link Lump}, applying the
 * transformation `m` if not null.
 */
export declare function verticesFromLump(lump: Lump, m?: Matrix44 | null): Vec3[];
