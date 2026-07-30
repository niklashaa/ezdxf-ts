import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
interface RegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | undefined): void;
}
interface ResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    mapExistingHandle(entity: DXFEntity, clone: DXFEntity, name: string, opts?: {
        optional?: boolean;
    }): void;
}
export declare const acdb_plot_settings: DefSubclass;
export declare class PlotSettings extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    registerResources(registry: RegistryLike): void;
    mapResources(clone: this, mapping: ResourceMapperLike): void;
}
export declare const acdb_layout: DefSubclass;
export declare class DXFLayout extends PlotSettings {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    registerResources(registry: RegistryLike): void;
    mapResources(clone: this, mapping: ResourceMapperLike): void;
}
export {};
