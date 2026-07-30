import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFTag } from "../lldxf/types.js";
import { Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { DrawingLike } from "./factory.js";
import { type CopyStrategy } from "./copy.js";
interface UnderlayRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
}
interface UnderlayResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getReferenceOfCopy(handle: string | null | undefined): DXFEntity | undefined;
}
/** DXF UNDERLAY base entity — virtual, shared base of the concrete underlays. */
export declare const acdb_underlay: DefSubclass;
export declare const acdb_underlay_group_codes: Map<number, string | string[]>;
/** Virtual UNDERLAY entity. */
export declare class Underlay extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    protected _boundaryPath: UVec[];
    protected _underlayDef: UnderlayDefinition | null;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadBoundaryPath(tags: Tags): IterableIterator<DXFTag>;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    postBindHook(): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportBoundaryPath(tagwriter: AbstractTagWriter): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: UnderlayRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: UnderlayResourceMapperLike): void;
    mapUnderlayDef(clone: Underlay, mapping: UnderlayResourceMapperLike): UnderlayDefinition;
    setUnderlayDef(underlayDef: UnderlayDefinition): void;
    getUnderlayDef(): UnderlayDefinition | null;
    get boundaryPath(): UVec[];
    set boundaryPath(vertices: Iterable<UVec>);
    get clipping(): boolean;
    set clipping(state: boolean);
    get on(): boolean;
    set on(state: boolean);
    get monochrome(): boolean;
    set monochrome(state: boolean);
    get adjustForBackground(): boolean;
    set adjustForBackground(state: boolean);
    get scaling(): [number, number, number];
    set scaling(scale: number | readonly [number, number, number]);
    setBoundaryPath(vertices: Iterable<UVec>): void;
    /** Removes the clipping path. */
    resetBoundaryPath(): void;
    destroy(): void;
    /**
     * Transform UNDERLAY entity by transformation matrix `m` inplace.
     *
     * Unlike the transformation matrix `m`, the UNDERLAY entity can not represent
     * a non-orthogonal target coordinate system and an
     * {@link InsertTransformationError} will be raised in that case.
     */
    transform(m: Matrix44): this;
}
/** DXF PDFUNDERLAY entity */
export declare class PdfUnderlay extends Underlay {
    static DXFTYPE: string;
}
/**
 * PDFREFERENCE is a synonym for PDFUNDERLAY, ezdxf always creates PDFUNDERLAY
 * entities.
 */
export declare class PdfReference extends Underlay {
    static DXFTYPE: string;
}
/** DXF DWFUNDERLAY entity */
export declare class DwfUnderlay extends Underlay {
    static DXFTYPE: string;
}
/** DXF DGNUNDERLAY entity */
export declare class DgnUnderlay extends Underlay {
    static DXFTYPE: string;
}
export declare const acdb_underlay_def: DefSubclass;
export declare const acdb_underlay_def_group_codes: Map<number, string | string[]>;
/** Virtual UNDERLAY DEFINITION entity. */
export declare class UnderlayDefinition extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    get fileFormat(): string;
    get entityName(): string;
    get acadDictName(): string;
    postNewHook(): void;
}
/** DXF PDFDEFINITION entity */
export declare class PdfDefinition extends UnderlayDefinition {
    static DXFTYPE: string;
}
/** DXF DWFDEFINITION entity */
export declare class DwfDefinition extends UnderlayDefinition {
    static DXFTYPE: string;
}
/** DXF DGNDEFINITION entity */
export declare class DgnDefinition extends UnderlayDefinition {
    static DXFTYPE: string;
}
export {};
