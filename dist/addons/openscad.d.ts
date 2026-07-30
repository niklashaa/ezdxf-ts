import { Matrix44, type UVec } from "../math/index.js";
import { MeshBuilder, MeshTransformer } from "../render/mesh.js";
export declare class Operation {
    readonly name: string;
    readonly value: number;
    static readonly union: Operation;
    static readonly difference: Operation;
    static readonly intersection: Operation;
    private constructor();
}
export declare const CMD = "openscad";
export declare const UNION: Operation;
export declare const DIFFERENCE: Operation;
export declare const INTERSECTION: Operation;
export declare function getOpenscadPath(): string;
export declare function isInstalled(): boolean;
/**
 * Executes the given `script` by OpenSCAD and returns the result mesh as
 * {@link MeshTransformer}.
 *
 * Args:
 *   script: the OpenSCAD script as string
 *   execPath: path to the executable as string or ``undefined`` to use the
 *     default installation path
 */
export declare function run(script: string, execPath?: string): MeshTransformer;
export declare function strMatrix44(m: Matrix44): string;
/**
 * Returns a ``polygon()`` command as string. This is a 2D command, all
 * z-axis values of the input vertices are ignored and all paths and holes
 * are closed automatically.
 *
 * Args:
 *   path: exterior path
 *   holes: a sequence of one or more holes as vertices
 */
export declare function strPolygon(path: Iterable<UVec>, holes?: Iterable<Iterable<UVec>>): string;
export declare class Script {
    data: string[];
    /** Add a string. */
    add(data: string): void;
    /** Add `mesh` as ``polyhedron()`` command. */
    addPolyhedron(mesh: MeshBuilder): void;
    /**
     * Add a ``polygon()`` command. This is a 2D command, all z-axis values of
     * the input vertices are ignored and all paths and holes are closed
     * automatically.
     *
     * Args:
     *   path: exterior path
     *   holes: a sequence of one or more holes as vertices, or ``undefined`` for
     *     no holes
     */
    addPolygon(path: Iterable<UVec>, holes?: Iterable<Iterable<UVec>>): void;
    /**
     * Add a transformation matrix of type {@link Matrix44} as ``multmatrix()``
     * operation.
     */
    addMultmatrix(m: Matrix44): void;
    /**
     * Add a ``translate()`` operation.
     *
     * Args:
     *   v: translation vector
     */
    addTranslate(v: UVec): void;
    /**
     * Add a ``rotate()`` operation.
     *
     * Args:
     *   ax: rotation about the x-axis in degrees
     *   ay: rotation about the y-axis in degrees
     *   az: rotation about the z-axis in degrees
     */
    addRotate(ax: number, ay: number, az: number): void;
    /**
     * Add a ``rotate()`` operation about the given axis `v`.
     *
     * Args:
     *   a: rotation angle about axis `v` in degrees
     *   v: rotation axis as {@link Vec3} object
     */
    addRotateAboutAxis(a: number, v: UVec): void;
    /**
     * Add a ``scale()`` operation.
     *
     * Args:
     *   sx: scaling factor for the x-axis
     *   sy: scaling factor for the y-axis
     *   sz: scaling factor for the z-axis
     */
    addScale(sx: number, sy: number, sz: number): void;
    /**
     * Add a ``resize()`` operation.
     *
     * Args:
     *   nx: new size in x-axis
     *   ny: new size in y-axis
     *   nz: new size in z-axis
     *   auto: If the `auto` argument is set to ``true``, the operation auto-scales
     *     any 0-dimensions to match. Set the `auto` argument as a 3-tuple of bool
     *     values to auto-scale individual axis.
     */
    addResize(nx: number, ny: number, nz: number, auto?: boolean | readonly [boolean, boolean, boolean]): void;
    /**
     * Add a ``mirror()`` operation.
     *
     * Args:
     *   v: the normal vector of a plane intersecting the origin through which to
     *     mirror the object
     */
    addMirror(v: UVec): void;
    /** Returns the OpenSCAD build script. */
    getString(): string;
}
/**
 * Returns an OpenSCAD script to apply the given boolean operation to the given
 * meshes.
 *
 * The supported operations are:
 *   - UNION
 *   - DIFFERENCE
 *   - INTERSECTION
 */
export declare function booleanOperation(op: Operation, mesh1: MeshBuilder, mesh2: MeshBuilder): string;
