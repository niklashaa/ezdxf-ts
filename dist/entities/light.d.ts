import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_light: DefSubclass;
export declare const acdb_light_group_codes: Map<number, string | string[]>;
/** DXF LIGHT entity. */
export declare class Light extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Transform the LIGHT entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
}
