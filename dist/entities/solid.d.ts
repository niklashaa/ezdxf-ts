import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44, Vec3 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_trace: DefSubclass;
export declare const acdb_trace_group_codes: ReadonlyMap<number, string | string[]>;
export declare const merged_trace_group_codes: ReadonlyMap<number, string>;
/**
 * Shared base for SOLID/TRACE/3DFACE. Upstream `_Base` exposes item access
 * (`entity[num]` get/set of the numbered vertex).
 *
 * PORT: Python `__getitem__` / `__setitem__` → `get(num)` / `set(num, value)`
 * per the team-lead scope note.
 */
declare class _Base extends DXFGraphic {
    /** PORT: Python `__getitem__` — returns vertex `num` (group codes 10..13). */
    get(num: number): unknown;
    /** PORT: Python `__setitem__` — sets vertex `num` (group codes 10..13). */
    set(num: number, value: unknown): void;
}
/** DXF SOLID entity. */
export declare class Solid extends _Base {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the SOLID/TRACE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Returns WCS vertices in correct order, if argument `close` is `true`, last
     * vertex == first vertex. Does **not** return the duplicated last vertex if
     * the entity represents a triangle.
     */
    wcsVertices(close?: boolean): Vec3[];
    /**
     * Returns OCS vertices in correct order, if argument `close` is `true`, last
     * vertex == first vertex. Does **not** return the duplicated last vertex if
     * the entity represents a triangle.
     */
    vertices(close?: boolean): Vec3[];
}
/** DXF TRACE entity. */
export declare class Trace extends Solid {
    static DXFTYPE: string;
}
export declare const acdb_face: DefSubclass;
export declare const acdb_face_group_codes: ReadonlyMap<number, string | string[]>;
export declare const merged_face_group_codes: ReadonlyMap<number, string>;
/** DXF 3DFACE entity. */
export declare class Face3d extends _Base {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Returns `true` if edge `num` is an invisible edge. */
    isInvisibleEdge(num: number): boolean;
    /**
     * Set visibility of edge `num`, status `true` for visible, status `false`
     * for invisible.
     */
    setEdgeVisibility(num: number, visible?: boolean): void;
    getEdgesVisibility(): boolean[];
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the 3DFACE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Returns WCS vertices, if argument `close` is `true`, the first vertex is
     * also returned as closing last vertex.
     *
     * Returns 4 vertices when `close` is `false` and 5 vertices when `close` is
     * `true`. Some edges may have zero-length. This is a compatibility interface
     * to SOLID and TRACE. The 3DFACE entity is already defined by WCS vertices.
     */
    wcsVertices(close?: boolean): Vec3[];
}
export {};
