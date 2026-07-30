import { DXFGraphic } from "../../entities/dxfgfx.js";
import type { DXFEntity } from "../../entities/dxfentity.js";
import type { AbstractTagWriter } from "../../lldxf/tagwriter.js";
import { type CopyStrategy } from "../../entities/copy.js";
/** DO NOT USE THIS WRAPPER AS A REAL DXF ENTITY OUTSIDE THE DRAWING ADD-ON! */
export declare class DXFGraphicProxy extends DXFGraphic {
    entity: DXFEntity;
    constructor(entity: DXFEntity);
    private _setupDxfNamespace;
    dxftype(): string;
    /** Implements the SupportsVirtualEntities protocol. */
    virtualEntities(): IterableIterator<DXFGraphic>;
    copy(_copyStrategy?: CopyStrategy): this;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
}
