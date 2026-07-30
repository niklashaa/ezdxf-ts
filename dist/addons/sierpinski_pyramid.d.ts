import { Vec3, type UVec, type Matrix44, type UCS } from "../math/index.js";
import { MeshTransformer, type Face, type GenericLayoutType } from "../render/mesh.js";
type PyramidDefinition = [Vec3, number];
export declare const HEIGHT4: number;
export declare const HEIGHT3: number;
export declare const DY1_FACTOR: number;
export declare const DY2_FACTOR: number;
export declare class SierpinskyPyramid {
    /**
     * Args:
     *   location: location of base center as (x, y, z) tuple
     *   length: side length
     *   level: subdivide level
     *   sides: sides of base geometry
     */
    sides: number;
    pyramidDefinitions: PyramidDefinition[];
    constructor(location?: UVec, length?: number, level?: number, sides?: number);
    /** Yields the pyramid vertices as list of {@link Vec3}. */
    vertices(): IterableIterator<Vec3[]>;
    [Symbol.iterator](): IterableIterator<Vec3[]>;
    /**
     * Calculates the pyramid vertices.
     *
     * Args:
     *   location: location of the pyramid as center point of the base
     *   length: pyramid side length
     */
    _calcVertices(location: UVec, length: number): Vec3[];
    /**
     * Returns list of pyramid faces. All pyramid vertices have the same
     * order, so one faces list fits them all.
     */
    faces(): Face[];
    /**
     * Renders the sierpinsky pyramid into layout, set `merge` to ``true``
     * for rendering the whole sierpinsky pyramid into one MESH entity, set
     * `merge` to ``false`` for individual pyramids as MESH entities.
     */
    render(layout: GenericLayoutType, merge?: boolean, dxfattribs?: Record<string, unknown>, matrix?: Matrix44, ucs?: UCS): void;
    /**
     * Yields all pyramids of the sierpinsky pyramid as individual
     * {@link MeshTransformer} objects.
     */
    pyramids(): IterableIterator<MeshTransformer>;
    /** Returns geometry as one {@link MeshTransformer} object. */
    mesh(): MeshTransformer;
}
/**
 * Build a Sierpinski pyramid.
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 *   level: recursive building levels, has to 1 or bigger
 *   sides: 3 or 4 sided pyramids supported
 */
export declare function sierpinskyPyramid({ location, length, level, sides, }?: {
    location?: UVec;
    length?: number;
    level?: number;
    sides?: number;
}): PyramidDefinition[];
/**
 * Build a 4-sided Sierpinski pyramid. Pyramid height = length of the base
 * square!
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 */
export declare function sierpinskyPyramid4(location: Vec3, length?: number): PyramidDefinition[];
/**
 * Build a 3-sided Sierpinski pyramid (tetraeder).
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 */
export declare function sierpinskyPyramid3(location: Vec3, length?: number): PyramidDefinition[];
export {};
