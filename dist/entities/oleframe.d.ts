import { DXFGraphic } from "./dxfgfx.js";
import { SubclassProcessor } from "./dxfentity.js";
import { type CopyStrategy } from "./copy.js";
import { BoundingBox } from "../math/index.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
export declare class OLE2Frame extends DXFGraphic {
    static DXFTYPE: string;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    acdb_ole2frame: Tags | null;
    copy(_copyStrategy?: CopyStrategy): this;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    bbox(): BoundingBox;
    binaryData(): Uint8Array;
}
