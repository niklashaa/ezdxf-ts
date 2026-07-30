import { Tags } from "../lldxf/tags.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_id_buffer: DefSubclass;
/** DXF IDBUFFER entity */
export declare class IDBuffer extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    handles: string[];
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadHandles(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportHandles(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_id_set: DefSubclass;
export declare const acdb_id_set_group_codes: Map<number, string | string[]>;
export declare const acdb_field_list: DefSubclass;
/** DXF FIELDLIST entity */
export declare class FieldList extends IDBuffer {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_filter: DefSubclass;
export declare const acdb_layer_filter: DefSubclass;
/** DXF LAYER_FILTER entity */
export declare class LayerFilter extends IDBuffer {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
