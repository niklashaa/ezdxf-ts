import { Tags } from "../lldxf/tags.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_visualstyle: DefSubclass;
export declare const acdb_visualstyle_group_codes: Map<number, string | string[]>;
/** DXF VISUALSTYLE entity */
export declare class VisualStyle extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    acad_xdata: Tags | null;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    static storeAcadXdata(tags: Tags): Tags | null;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
