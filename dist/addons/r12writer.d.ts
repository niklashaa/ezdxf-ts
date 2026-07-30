import { type TextWriter, type BinaryWriter } from "../lldxf/tagwriter.js";
/** PORT: `Sequence[float]`. */
export type Vertex = readonly number[];
/**
 * Adapts a binary output stream to the {@link TextWriter} `write(s)` protocol
 * used by {@link R12FastStreamWriter}, encoding written strings as binary DXF
 * tags via {@link BinaryTagWriter}.
 *
 * PORT: upstream uses the "cp1252" encoding; only utf-8/ascii is supported here
 * (CONVENTIONS.md defers legacy codepages) — R12FastStreamWriter output is
 * ASCII, so this is lossless for the supported entity set.
 */
export declare class BinaryDXFWriter implements TextWriter {
    private readonly _tagwriter;
    constructor(stream: BinaryWriter);
    write(s: string): void;
}
/**
 * Fast stream writer to create simple DXF R12 drawings.
 *
 * @param stream a text collector with a `write(s)` method
 * @param fixedTables if `true`, a standard TABLES section is written in front
 *   of the ENTITIES section and some predefined text styles and line types can
 *   be used.
 */
export declare class R12FastStreamWriter {
    private readonly stream;
    constructor(stream: TextWriter, fixedTables?: boolean);
    /**
     * Writes the DXF tail. Call is not necessary when using the context helper
     * {@link r12writer}.
     */
    close(): void;
    /** Add a LINE entity from `start` to `end`. */
    addLine(start: Vertex, end: Vertex, opts?: {
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /** Add a CIRCLE entity. */
    addCircle(center: Vertex, radius: number, opts?: {
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add an ARC entity. The arc goes counter-clockwise from `start` angle to
     * `end` angle.
     */
    addArc(center: Vertex, radius: number, opts?: {
        start?: number;
        end?: number;
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /** Add a POINT entity. */
    addPoint(location: Vertex, opts?: {
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add a 3DFACE entity. 3DFACE is a spatial area with 3 or 4 vertices, all
     * vertices have to be in the same plane.
     */
    add3dface(vertices: Iterable<Vertex>, opts?: {
        invisible?: number;
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add a SOLID entity. SOLID is a solid filled area with 3 or 4 edges and
     * SOLID is a 2D entity.
     */
    addSolid(vertices: Iterable<Vertex>, opts?: {
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    private _addQuadrilateral;
    /** Add a 3D POLYLINE entity. */
    addPolyline(vertices: Iterable<Vertex>, opts?: {
        closed?: boolean;
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add a 2D POLYLINE entity with start width, end width and bulge value
     * support.
     *
     * Format codes: `x` x-coordinate, `y` y-coordinate, `s` start width,
     * `e` end width, `b` bulge value, `v` (x, y) tuple (z-axis is ignored).
     */
    addPolyline2d(points: Iterable<readonly unknown[]>, opts?: {
        format?: string;
        closed?: boolean;
        startWidth?: number;
        endWidth?: number;
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add a POLYFACE entity. The POLYFACE entity supports only faces of maximum
     * 4 vertices, more indices will be ignored.
     */
    addPolyface(vertices: Iterable<Vertex>, faces: Iterable<readonly number[]>, opts?: {
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /**
     * Add a POLYMESH entity. A POLYMESH is a mesh of m rows and n columns, each
     * mesh vertex has its own x-, y- and z coordinates. The vertices have to be
     * in column order.
     */
    addPolymesh(vertices: Iterable<Vertex>, size: readonly [number, number], opts?: {
        closed?: readonly [boolean, boolean];
        layer?: string;
        color?: number;
        linetype?: string;
    }): void;
    /** Add a one line TEXT entity. */
    addText(text: string, opts?: {
        insert?: Vertex;
        height?: number;
        width?: number;
        align?: string;
        rotation?: number;
        oblique?: number;
        style?: string;
        layer?: string;
        color?: number;
    }): void;
}
/**
 * Context helper for writing DXF entities to a `stream`. Mirrors the upstream
 * `with r12writer(...) as dxf:` context manager: the writer is created, `body`
 * runs, and the DXF tail is written in a `finally` block even if `body` throws.
 *
 * @param stream ASCII: a {@link TextWriter}; binary: a {@link BinaryWriter}
 *   (wrapped in a {@link BinaryDXFWriter}). The caller owns `stream` and reads
 *   the result via its `getValue()` after the call, so partial output survives
 *   a thrown `body`.
 * @param body callback receiving the writer
 * @param opts.fixedTables write a standard TABLES section, default false
 * @param opts.fmt "asc" (default) for ASCII output, "bin" for binary output
 */
export declare function r12writer(stream: TextWriter | BinaryWriter, body: (dxf: R12FastStreamWriter) => void, opts?: {
    fixedTables?: boolean;
    fmt?: string;
}): void;
export declare function dxfAttribs(layer: string, color?: number, linetype?: string): string;
export declare function dxfVertex(vertex: Vertex, code?: number): string;
export declare function dxfTag(code: number, value: unknown): string;
