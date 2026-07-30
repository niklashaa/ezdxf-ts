import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_vport: DefSubclass;
/** DXF VPORT entity */
export declare class VPort extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Reset coordinate system to the WCS. */
    resetWcs(): void;
}
