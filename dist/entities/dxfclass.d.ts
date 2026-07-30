import { DXFAttributes } from "../lldxf/attributes.js";
import { DXFEntity } from "./dxfentity.js";
import type { NewOptions } from "./dxfentity.js";
import type { ExtendedTags } from "../lldxf/extendedtags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare class DXFClass extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    /**
     * New CLASS constructor - has no handle, no owner and does not need a document
     * reference.
     */
    static new(this: typeof DXFEntity, options?: NewOptions): DXFEntity;
    /** Called by load constructor. CLASS is special. */
    loadTags(tags: ExtendedTags, _dxfversion?: string): void;
    /** Do complete export here, because CLASS is special. */
    exportDxf(tagwriter: AbstractTagWriter): void;
    get key(): [string, string];
}
