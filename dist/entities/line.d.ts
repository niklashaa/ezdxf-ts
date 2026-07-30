import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44, OCS } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_line: DefSubclass;
export declare const acdb_line_group_codes: Map<number, string | string[]>;
export declare const merged_line_group_codes: Map<number, string>;
/** The LINE entity represents a 3D line from `start` to `end`. */
export declare class Line extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    ocs(): OCS;
    /** Transform the LINE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Optimized LINE translation about `dx` in x-axis, `dy` in y-axis and `dz` in
     * z-axis.
     */
    translate(dx: number, dy: number, dz: number): this;
}
