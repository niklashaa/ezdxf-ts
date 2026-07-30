import { Vec3 } from "../math/index.js";
import { MeshBuilder, MeshTransformer } from "../render/index.js";
/** Represents a plane in 3D space. */
declare class Plane {
    normal: Vec3;
    w: number;
    constructor(normal: Vec3, w: number);
    static fromPoints(a: Vec3, b: Vec3, c: Vec3): Plane;
    clone(): Plane;
    flip(): void;
    toString(): string;
    /**
     * Split `polygon` by this plane if needed, then put the polygon or polygon
     * fragments in the appropriate lists. Coplanar polygons go into either
     * `coplanarFront` or `coplanarBack` depending on their orientation with
     * respect to this plane. Polygons in front or in back of this plane go into
     * either `front` or `back`.
     */
    splitPolygon(polygon: Polygon, coplanarFront: Polygon[], coplanarBack: Polygon[], front: Polygon[], back: Polygon[]): void;
}
/**
 * Represents a convex polygon. The vertices used to initialize a polygon must
 * be coplanar and form a convex loop, the `meshid` argument associates a polygon
 * to a mesh.
 */
declare class Polygon {
    vertices: Vec3[];
    plane: Plane;
    meshid: number;
    constructor(vertices: Vec3[], meshid?: number);
    clone(): Polygon;
    flip(): void;
    toString(): string;
}
/**
 * Holds a node in a BSP tree. A BSP tree is built from a collection of polygons
 * by picking a polygon to split along. That polygon (and all other coplanar
 * polygons) are added directly to that node and the other polygons are added to
 * the front and/or back subtrees. This is not a leafy BSP tree since there is
 * no distinction between internal and leaf nodes.
 */
declare class BSPNode {
    plane: Plane | null;
    front: BSPNode | null;
    back: BSPNode | null;
    polygons: Polygon[];
    constructor(polygons?: Polygon[] | null);
    clone(): BSPNode;
    /** Convert solid space to empty space and empty space to solid space. */
    invert(): void;
    /**
     * Recursively remove all polygons in `polygons` that are inside this
     * BSP tree.
     */
    clipPolygons(polygons: Polygon[]): Polygon[];
    /**
     * Remove all polygons in this BSP tree that are inside the other BSP
     * tree `bsp`.
     */
    clipTo(bsp: BSPNode): void;
    /** Return a list of all polygons in this BSP tree. */
    allPolygons(): Polygon[];
    /**
     * Build a BSP tree out of `polygons`. When called on an existing tree, the
     * new polygons are filtered down to the bottom of the tree and become new
     * nodes there. Each set of polygons is partitioned using the first polygon
     * (no heuristic is used to pick a good split).
     */
    build(polygons: Polygon[]): void;
}
/**
 * Constructive Solid Geometry (CSG) is a modeling technique that uses Boolean
 * operations like union and intersection to combine 3D solids. This class
 * implements CSG operations on meshes.
 *
 * New 3D solids are created from {@link MeshBuilder} objects and results can be
 * exported as {@link MeshTransformer} objects to `ezdxf` by method
 * {@link CSG.mesh}.
 */
declare class CSG {
    polygons: Polygon[];
    /**
     * @param mesh a {@link MeshBuilder} or inherited object
     * @param meshid individual mesh ID to separate result meshes, `0` is default
     */
    constructor(mesh?: MeshBuilder | null, meshid?: number);
    static fromPolygons(polygons: Polygon[]): CSG;
    /**
     * Returns a {@link MeshTransformer} object.
     *
     * @param meshid individual mesh ID, `0` is default
     */
    mesh(meshid?: number): MeshTransformer;
    clone(): CSG;
    /**
     * Return a new CSG solid representing space in either this solid or in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__add__ = union`.
     */
    union(other: CSG): CSG;
    /**
     * Return a new CSG solid representing space in this solid but not in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__sub__ = subtract`.
     */
    subtract(other: CSG): CSG;
    /**
     * Return a new CSG solid representing space both this solid and in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__mul__ = intersect`.
     */
    intersect(other: CSG): CSG;
    /**
     * Return a new CSG solid with solid and empty space switched. This solid is
     * not modified.
     */
    inverse(): CSG;
}
export { CSG };
export { Plane, Polygon, BSPNode };
