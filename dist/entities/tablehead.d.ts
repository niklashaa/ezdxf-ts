import { DXFAttributes } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
/**
 * The table head structure is only maintained for export and not for internal
 * usage, ezdxf ignores an inconsistent table head at runtime.
 */
export declare class TableHead extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportDxf(tagwriter: AbstractTagWriter): void;
}
