import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Vec3, Vec2, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { DXFTag } from "../lldxf/types.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, SubclassProcessor } from "./dxfentity.js";
import type { NewOptions } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { DrawingLike } from "./factory.js";
import { type CopyStrategy } from "./copy.js";
interface ImageRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
}
interface ImageResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    mapAcadDictEntry(dictName: string, entryName: string, entity: DXFEntity): [string, DXFEntity | null];
}
/** DXF IMAGE base entity — shared base of {@link Image} and {@link Wipeout}. */
export declare class ImageBase extends DXFGraphic {
    static DXFTYPE: string;
    static _CLS_GROUP_CODES: ReadonlyMap<number, string | string[]>;
    static _SUBCLASS_NAME: string;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static readonly SHOW_IMAGE = 1;
    static readonly SHOW_IMAGE_WHEN_NOT_ALIGNED = 2;
    static readonly USE_CLIPPING_BOUNDARY = 4;
    static readonly USE_TRANSPARENCY = 8;
    protected _boundaryPath: Vec2[];
    private get _clsGroupCodes();
    private get _subclassName();
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    postNewHook(): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadBoundaryPath(tags: Iterable<DXFTag>): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportBoundaryPath(tagwriter: AbstractTagWriter): void;
    /**
     * Returns the boundary path in raw form in pixel coordinates.
     *
     * A list of vertices as pixel coordinates. Two vertices describe a rectangle,
     * lower left corner is (-0.5, -0.5) and upper right corner is
     * (ImageSizeX-0.5, ImageSizeY-0.5); more than two vertices is a polygon as
     * clipping path. (read/write)
     */
    get boundaryPath(): Vec2[];
    set boundaryPath(vertices: Iterable<UVec>);
    /**
     * Set boundary path to `vertices`. Two vertices describe a rectangle (lower
     * left and upper right corner), more than two vertices is a polygon as
     * clipping path.
     */
    setBoundaryPath(vertices: Iterable<UVec>): void;
    /**
     * Reset boundary path to the default rectangle
     * [(-0.5, -0.5), (ImageSizeX-0.5, ImageSizeY-0.5)].
     */
    resetBoundaryPath(): void;
    /** Transform IMAGE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    getWcsTransform(): Matrix44;
    /**
     * Returns the boundary path as closed loop in pixel coordinates. Resolves the
     * simple form of two vertices as a rectangle. The image coordinate system has
     * an inverted y-axis and the top-left corner is (0, 0).
     */
    pixelBoundaryPath(): Vec2[];
    /** Returns the boundary/clipping path in WCS coordinates. */
    boundaryPathWcs(): Vec3[];
    destroy(): void;
}
export declare const acdb_image: DefSubclass;
export declare const acdb_image_group_codes: Map<number, string | string[]>;
/** DXF IMAGE entity */
export declare class Image extends ImageBase {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static _CLS_GROUP_CODES: Map<number, string | string[]>;
    static _SUBCLASS_NAME: string;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    private _imageDef;
    private _imageDefReactor;
    static new(this: typeof DXFEntity, options?: NewOptions): Image;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    postBindHook(): void;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    private _fixMissingImageDefReactor;
    private _createImageDefReactor;
    /** Register required resources to the resource registry. */
    registerResources(registry: ImageRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: ImageResourceMapperLike): void;
    /** Returns the name of the `image_def` entry in the ACAD_IMAGE_DICT. */
    getImageDefName(): string;
    /** Returns the associated IMAGEDEF entity, see {@link ImageDef}. */
    get image_def(): ImageDef | null;
    set image_def(imageDef: ImageDef | null);
    /** Returns the associated IMAGEDEF_REACTOR entity. */
    get image_def_reactor(): ImageDefReactor | null;
    destroy(): void;
    audit(auditor: unknown): void;
}
export declare const acdb_wipeout: DefSubclass;
export declare const acdb_wipeout_group_codes: Map<number, string | string[]>;
/** DXF WIPEOUT entity */
export declare class Wipeout extends ImageBase {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    static _CLS_GROUP_CODES: Map<number, string | string[]>;
    static _SUBCLASS_NAME: string;
    /** Set a new masking area, the area is placed in the layout xy-plane. */
    setMaskingArea(vertices: Iterable<UVec>): void;
    private _resetHandles;
    audit(auditor: unknown): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_image_def: DefSubclass;
export declare const acdb_image_def_group_codes: Map<number, string | string[]>;
/** DXF IMAGEDEF entity */
export declare class ImageDef extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_image_def_reactor: DefSubclass;
export declare const acdb_image_def_reactor_group_codes: Map<number, string | string[]>;
/** DXF IMAGEDEF_REACTOR entity */
export declare class ImageDefReactor extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_raster_variables: DefSubclass;
export declare const acdb_raster_variables_group_codes: Map<number, string | string[]>;
/** DXF RASTERVARIABLES entity */
export declare class RasterVariables extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_wipeout_variables: DefSubclass;
export declare const acdb_wipeout_variables_group_codes: Map<number, string | string[]>;
/** DXF WIPEOUTVARIABLES entity */
export declare class WipeoutVariables extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export {};
