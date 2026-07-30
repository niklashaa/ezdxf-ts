import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_shape: DefSubclass;
export declare const acdb_shape_group_codes: ReadonlyMap<number, string | string[]>;
export declare const merged_shape_group_codes: ReadonlyMap<number, string>;
/** DXF SHAPE entity. */
export declare class Shape extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the SHAPE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
}
