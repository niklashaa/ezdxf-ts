import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { type Matrix44 } from "../math/index.js";
import { Spline } from "./spline.js";
import { SubclassProcessor } from "./dxfentity.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_helix: DefSubclass;
export declare const acdb_helix_group_codes: Map<number, string | string[]>;
/** DXF HELIX entity */
export declare class Helix extends Spline {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the HELIX entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
}
