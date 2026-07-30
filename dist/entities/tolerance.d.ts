import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
interface ToleranceRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addDimStyle(name: string): void;
}
interface ToleranceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getDimStyle(name: string): string;
}
export declare const acdb_tolerance: DefSubclass;
export declare const acdb_tolerance_group_codes: Map<number, string | string[]>;
/** DXF TOLERANCE entity. */
export declare class Tolerance extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    registerResources(registry: ToleranceRegistryLike): void;
    mapResources(clone: this, mapping: ToleranceMapperLike): void;
    /** Transform the TOLERANCE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
}
export {};
