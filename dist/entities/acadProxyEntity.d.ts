import { Tags } from "../lldxf/tags.js";
import { EntityQuery } from "../query.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";
interface TargetLayout {
    addEntity(entity: DXFEntity): void;
}
/** READ ONLY ACAD_PROXY_ENTITY CLASS! DO NOT MODIFY! */
export declare class ACADProxyEntity extends DXFGraphic {
    static DXFTYPE: string;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    acdbProxyEntity: Tags | null;
    copy(_copyStrategy?: CopyStrategy): this;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadProxyGraphic(): void;
    exportDxf(tagwriter: AbstractTagWriter): void;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Yields proxy graphic as "virtual" entities. */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explodes the proxy graphic for the ACAD_PROXY_ENTITY into the target layout,
     * if target layout is `null`, the layout of the ACAD_PROXY_ENTITY will be
     * used. This method destroys the source ACAD_PROXY_ENTITY entity.
     */
    explode(targetLayout?: TargetLayout | null): EntityQuery;
}
export declare function loadProxyData(tags: Tags, lengthCode: number, dataCode?: number): Uint8Array | undefined;
export {};
