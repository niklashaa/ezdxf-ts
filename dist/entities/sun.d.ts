import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_sun: DefSubclass;
export declare const acdb_sun_group_codes: Map<number, string | string[]>;
/** DXF SUN entity */
export declare class Sun extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_sunstudy: DefSubclass;
export declare const acdb_sunstudy_group_codes: Map<number, string | string[]>;
