import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44, OCS } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_point: DefSubclass;
export declare const acdb_point_group_codes: Map<number, string | string[]>;
export declare const merged_point_group_codes: Map<number, string>;
/** DXF POINT entity. */
export declare class Point extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the POINT entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Optimized POINT translation about `dx` in x-axis, `dy` in y-axis and `dz` in
     * z-axis.
     */
    translate(dx: number, dy: number, dz: number): this;
    /**
     * Yields the graphical representation of POINT as virtual DXF primitives
     * (LINE and CIRCLE). The dimensionless point is rendered as zero-length line!
     *
     * Check for this condition:
     *
     *     e.dxftype() == 'LINE' and e.dxf.start.isclose(e.dxf.end)
     *
     * if the rendering engine can't handle zero-length lines.
     *
     * @param pdsize point size in drawing units
     * @param pdmode point styling mode
     */
    virtualEntities(pdsize?: number, pdmode?: number): IterableIterator<DXFGraphic>;
    ocs(): OCS;
}
