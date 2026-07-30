import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { UCS } from "../math/index.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_ucs: DefSubclass;
/** DXF UCS table entity */
export declare class UCSTableEntry extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Returns a `UCS` (from `ezdxf.math`) object for this UCS table entry. */
    ucs(): UCS;
}
