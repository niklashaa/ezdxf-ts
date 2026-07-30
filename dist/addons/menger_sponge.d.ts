import { Vec3, type UVec, type Matrix44, type UCS } from "../math/index.js";
import { MeshTransformer, MeshBuilder, type Face, type GenericLayoutType } from "../render/mesh.js";
type CubeDefinition = [Vec3, number];
export declare const allCubesSize3Template: readonly (readonly [number, number, number])[];
export declare const originalMengerCubes: readonly (readonly [number, number, number])[];
export declare const mengerV1: readonly (readonly [number, number, number])[];
export declare const mengerV2: readonly (readonly [number, number, number])[];
export declare const jerusalemCube: readonly (readonly [number, number, number])[];
export declare const buildingSchemas: readonly (readonly (readonly [number, number, number])[])[];
export declare const cubeSizes: readonly number[];
export declare const cubeFaces: number[][];
export declare class MengerSponge {
    /**
     * Args:
     *   location: location of lower left corner as (x, y, z) tuple
     *   length: side length
     *   level: subdivide level
     *   kind: type of menger sponge
     *
     * === ===========================
     * 0   Original Menger Sponge
     * 1   Variant XOX
     * 2   Variant OXO
     * 3   Jerusalem Cube
     * === ===========================
     */
    cubeDefinitions: CubeDefinition[];
    constructor(location?: UVec, length?: number, level?: number, kind?: number);
    /** Yields the cube vertices as list of (x, y, z) tuples. */
    vertices(): IterableIterator<Vec3[]>;
    [Symbol.iterator](): IterableIterator<Vec3[]>;
    /**
     * Returns list of cube faces. All cube vertices have the same order, so
     * one faces list fits them all.
     */
    static faces(): number[][];
    /**
     * Renders the menger sponge into layout, set `merge` to ``true`` for
     * rendering the whole menger sponge into one MESH entity, set `merge` to
     * ``false`` for rendering the individual cubes of the menger sponge as
     * MESH entities.
     */
    render(layout: GenericLayoutType, merge?: boolean, dxfattribs?: Record<string, unknown>, matrix?: Matrix44, ucs?: UCS): void;
    /**
     * Yields all cubes of the menger sponge as individual
     * {@link MeshTransformer} objects.
     */
    cubes(): IterableIterator<MeshTransformer>;
    /** Returns geometry as one {@link MeshTransformer} object. */
    mesh(): MeshTransformer;
}
export declare function removeDuplicateInnerFaces(mesh: MeshBuilder): MeshTransformer;
export declare function manifoldFaces(faces: Face[]): IterableIterator<Face>;
/**
 * Builds a menger sponge for given level.
 */
export declare function _mengerSponge({ location, length, level, kind, }?: {
    location?: UVec;
    length?: number;
    level?: number;
    kind?: number;
}): CubeDefinition[];
export {};
