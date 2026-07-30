import { MeshBuilder, MeshTransformer } from "../render/mesh.js";
export declare class UnsupportedFileFormat extends Error {
    constructor(message?: string);
}
export declare class ParsingError extends Error {
    constructor(message?: string);
}
/**
 * Read ascii or binary STL file content as {@link MeshTransformer} instance.
 *
 * Node-only (uses `node:fs`).
 */
export declare function stlReadfile(filename: string): MeshTransformer;
/**
 * Load a mesh from an ascii STL content string as {@link MeshTransformer}.
 *
 * @throws {ParsingError} vertex parsing error
 */
export declare function stlLoads(content: string): MeshTransformer;
/**
 * Load a mesh from binary STL data as {@link MeshTransformer}.
 *
 * @throws {ParsingError} invalid/corrupt data or not a binary STL file
 */
export declare function stlLoadb(buffer: Uint8Array): MeshTransformer;
/**
 * Read OFF file content as {@link MeshTransformer} instance.
 *
 * Node-only (uses `node:fs`).
 */
export declare function offReadfile(filename: string): MeshTransformer;
/**
 * Load a mesh from an OFF content string as {@link MeshTransformer}.
 *
 * @throws {ParsingError} vertex or face parsing error
 */
export declare function offLoads(content: string): MeshTransformer;
/**
 * Read OBJ file content as a list of {@link MeshTransformer} instances.
 *
 * Node-only (uses `node:fs`).
 */
export declare function objReadfile(filename: string): MeshTransformer[];
/**
 * Load one or more meshes from an OBJ content string as a list of
 * {@link MeshTransformer} instances.
 *
 * @throws {ParsingError} vertex parsing error
 */
export declare function objLoads(content: string): MeshTransformer[];
/**
 * Returns the STL data as string for the given `mesh`. Triangulates faces
 * automatically because the STL format supports only triangles.
 */
export declare function stlDumps(mesh: MeshBuilder): string;
/** Returns the STL binary data as bytes for the given `mesh`. */
export declare function stlDumpb(mesh: MeshBuilder): Uint8Array;
/** Returns the OFF data as string for the given `mesh`. Supports ngons. */
export declare function offDumps(mesh: MeshBuilder): string;
/** Returns the OBJ data as string for the given `mesh`. Supports ngons. */
export declare function objDumps(mesh: MeshBuilder): string;
/**
 * Returns the OpenSCAD `polyhedron` definition as string for the given `mesh`.
 * Supports ngons.
 *
 * Important: OpenSCAD requires face normals pointing inwards; use
 * {@link MeshBuilder.flipNormals} to flip them in place before exporting.
 */
export declare function scadDumps(mesh: MeshBuilder): string;
/** Returns the PLY binary data as bytes for the given `mesh`. Supports ngons. */
export declare function plyDumpb(mesh: MeshBuilder): Uint8Array;
export declare function ifcGuid(): string;
export declare function guidCompress(g: string): string;
export declare enum IfcEntityType {
    POLYGON_FACE_SET = "POLY_FACE_SET",
    CLOSED_SHELL = "CLOSED_SHELL",
    OPEN_SHELL = "OPEN_SHELL"
}
export declare class Records {
    records: string[];
    get lastNum(): number;
    get prevNum(): number;
    get nextNum(): number;
    add(record: string, num?: number): string;
    addDummy(): void;
    get(num: number): string;
    updateAll(tag: string, recordNum: string): void;
    updateRecord(index: number, tag: string, recordNum: string): void;
    dumps(): string;
}
/**
 * Returns the IFC4 string for the given `mesh`. The caller is responsible for
 * checking whether the mesh is a closed or open surface (e.g.
 * `mesh.diagnose().eulerCharacteristic === 2`) and picking the appropriate
 * entity type.
 */
export declare function ifc4Dumps(mesh: MeshBuilder, entityType?: IfcEntityType, options?: {
    layer?: string;
    color?: readonly [number, number, number];
}): string;
/**
 * Export the given `mesh` as a zip-compressed IFC4 file. The filename suffix
 * should be `.ifcZIP`. For more information see {@link ifc4Dumps}.
 *
 * Node-only (uses `node:fs` + `node:zlib`).
 *
 * @throws IO error when opening the zip-file for writing.
 */
export declare function exportIfcZip(filename: string, mesh: MeshBuilder, entityType?: IfcEntityType, options?: {
    layer?: string;
    color?: readonly [number, number, number];
}): void;
