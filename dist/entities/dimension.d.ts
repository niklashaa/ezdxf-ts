import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Vec3, Matrix44 } from "../math/index.js";
import type { OCS } from "../math/index.js";
import { EntitySpace } from "../entitydb.js";
import type { Auditor } from "../audit.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DimStyleOverride } from "./dimstyleoverride.js";
import { type CopyStrategy } from "./copy.js";
import type { DimStyle } from "./dimstyle.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { EntityQuery } from "../query.js";
export declare const DXF_DIMENSION_TYPES: Set<string>;
interface DimRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addDimStyle(name: string): void;
    addBlockName(name: string): void;
}
interface DimResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getDimStyle(name: string): string;
    getBlockName(name: string): string;
}
export declare const acdb_dimension: DefSubclass;
export declare const acdb_dimension_dummy: DefSubclass;
export declare class OverrideMixin {
    /** Returns the associated `DimStyle` entity. */
    get_dim_style(this: Dimension): DimStyle;
    /** Returns all valid DXF attributes (internal API). */
    dim_style_attributes(this: Dimension): DXFAttributes;
    /**
     * Translates internal resource names for arrows, linetypes and text styles
     * into related handles as required by DXF 2000 and later (internal API).
     */
    dim_style_attr_names_to_handles(this: Dimension, data: Map<string, unknown>, dxfversion: string): Map<string, unknown>;
    /**
     * Set XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
     * DIMENSION entity (internal API).
     */
    set_acad_dstyle(this: Dimension, data: Map<string, unknown>): void;
    /**
     * Translates resource handles back into related names for arrows, line types
     * and text styles (internal API).
     */
    dim_style_attr_handles_to_names(this: Dimension, data: Map<string, unknown>): Map<string, unknown>;
    /**
     * Get XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
     * DIMENSION entity. Returns a Map with DIMSTYLE attribute names as keys
     * (internal API).
     */
    get_acad_dstyle(this: Dimension, dim_style: DimStyle): Map<string, unknown>;
}
export interface Dimension extends OverrideMixin {
}
export declare class Dimension extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static readonly LINEAR = 0;
    static readonly ALIGNED = 1;
    static readonly ANGULAR = 2;
    static readonly DIAMETER = 3;
    static readonly RADIUS = 4;
    static readonly ANGULAR_3P = 5;
    static readonly ORDINATE = 6;
    static readonly ARC = 8;
    static readonly ORDINATE_TYPE = 64;
    static readonly USER_LOCATION_OVERRIDE = 128;
    get USER_LOCATION_OVERRIDE(): number;
    virtual_block_content: EntitySpace | null;
    copy(copyStrategy?: CopyStrategy): this;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    /**
     * Called after binding a virtual dimension entity to a document.
     *
     * This method is not called at the loading stage and virtual dimension
     * entities do not exist at the loading stage!
     */
    postBindHook(): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    registerResources(registry: DimRegistryLike): void;
    mapResources(clone: this, mapping: DimResourceMapperLike): void;
    /** `dxf.dimtype` without binary flags (32, 62, 128). */
    get dimtype(): number;
    /**
     * Returns `true` if the DIMENSION entity is a dimensional constraint object.
     *
     * Special DIMENSION - Dimensional constraints: layer name is
     * "*ADSK_CONSTRAINTS", missing group code 2 - geometry block name.
     */
    get is_dimensional_constraint(): boolean;
    /**
     * Returns the BlockLayout of the associated anonymous dimension block, which
     * contains the entities that make up the dimension picture. Returns `null` if
     * the block name is not set or the BLOCK itself does not exist.
     */
    get_geometry_block(): unknown;
    /**
     * Returns the actual dimension measurement in WCS units, no scaling applied
     * for linear dimensions. Returns angle in degrees for angular dimensions.
     * Returns vector from origin to feature location for ordinate dimensions.
     */
    get_measurement(): number | Vec3;
    /** Returns the `DimStyleOverride` object. */
    override(): DimStyleOverride;
    /**
     * Renders the graphical representation of the DIMENSION entity as DXF
     * primitives (TEXT, LINE, ARC, ...) into an anonymous content BLOCK.
     */
    render(): void;
    /**
     * Transform the DIMENSION entity by transformation matrix `m` inplace.
     * Raises `NonUniformScalingError` for non uniform scaling.
     */
    transform(m: Matrix44): this;
    _block_content(): Iterable<DXFGraphic>;
    _transform_block_content(m: Matrix44): void;
    /**
     * Yields the graphical representation of the anonymous content BLOCK as
     * virtual DXF primitives (LINE, ARC, TEXT, ...).
     *
     * PORT: upstream `virtual_entities()` + the `__virtual_entities__` protocol
     * impl are collapsed here; the TS explode/disassemble machinery dispatches to
     * `virtualEntities()`.
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explodes the graphical representation of the DIMENSION entity as DXF
     * primitives (LINE, ARC, TEXT, ...) into the target layout.
     */
    explode(target_layout?: unknown): EntityQuery;
    destroy(): void;
    /** Support for "ReferencedBlocks" protocol. */
    __referenced_blocks__(): Iterable<string>;
    audit(auditor: Auditor): void;
}
export declare function register_override_handles(entity: Dimension, registry: DimRegistryLike): void;
export declare const acdb_arc_dimension: DefSubclass;
export declare class ArcDimension extends Dimension {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    versioned_dimtype(dxfversion: string): number;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Transform the ARC_DIMENSION entity by transformation matrix `m` inplace.
     * Raises `NonUniformScalingError` for non uniform scaling.
     */
    transform(m: Matrix44): this;
}
export declare const acdb_radial_dimension_large: DefSubclass;
export declare class RadialDimensionLarge extends Dimension {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Transform the LARGE_RADIAL_DIMENSION entity by transformation matrix `m`
     * inplace. Raises `NonUniformScalingError` for non uniform scaling.
     */
    transform(m: Matrix44): this;
}
export declare const acdb_dim_assoc: DefSubclass;
/**
 * Returns distance from `p1` to `p2` projected onto the ray defined by `angle`
 * (in radians in the xy-plane).
 */
export declare function linear_measurement(p1: Vec3, p2: Vec3, angle?: number, ocs?: OCS | null): number;
export {};
