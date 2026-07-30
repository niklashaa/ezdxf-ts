import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_xline: DefSubclass;
export declare const acdb_xline_group_codes: Map<number, string | string[]>;
/** DXF XLINE entity. */
export declare class XLine extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static XLINE_SUBCLASS: string;
    /** Instance access to the (subclass-overridable) subclass marker. */
    get XLINE_SUBCLASS(): string;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the XLINE/RAY entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Optimized XLINE/RAY translation about `dx` in x-axis, `dy` in y-axis and
     * `dz` in z-axis.
     */
    translate(dx: number, dy: number, dz: number): this;
}
/** DXF RAY entity. */
export declare class Ray extends XLine {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static XLINE_SUBCLASS: string;
}
