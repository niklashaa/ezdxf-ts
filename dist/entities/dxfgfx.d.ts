import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { RGB } from "../colors.js";
import { OCS, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { DXFEntity, SubclassProcessor } from "./dxfentity.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Auditor } from "../audit.js";
export declare const GRAPHIC_PROPERTIES: ReadonlySet<string>;
export declare const acdb_entity: DefSubclass;
export declare const acdb_entity_group_codes: ReadonlyMap<number, string | string[]>;
interface GraphicRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
}
interface GraphicResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
}
interface BaseLayoutLike {
    doc: DrawingLike | null;
    addEntity(entity: DXFEntity): void;
    moveToLayout(entity: DXFEntity, layout: BaseLayoutLike): void;
    unlinkEntity(entity: DXFEntity): void;
    deleteEntity(entity: DXFEntity): void;
}
export declare function elevationToZAxis(dxf: DXFNamespace, names: Iterable<string>): void;
/**
 * Common base class for all graphic entities, a subclass of {@link DXFEntity}.
 * These entities reside in entity spaces like modelspace, paperspace or block.
 */
export declare class DXFGraphic extends DXFEntity {
    static DXFTYPE: string;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    static DXFATTRIBS: DXFAttributes;
    /**
     * Adds subclass processing for 'AcDbEntity', requires previous base class
     * processing by parent class. (internal API)
     */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /**
     * Post-processing and integrity validation after entity creation.
     * (internal API)
     */
    postNewHook(): void;
    /** Returns RGB true color as {@link RGB} or `null` if true_color is not set. */
    get rgb(): RGB | null;
    /**
     * Set RGB true color as (r, g, b) tuple e.g. [12, 34, 56].
     *
     * @throws {TypeError} input value `rgb` has invalid type
     */
    set rgb(rgb: RGB | readonly number[]);
    /**
     * PORT: Python `@rgb.deleter` — delete the RGB true color value. Exposed as an
     * explicit method because TS accessors have no deleter.
     */
    deleteRgb(): void;
    /**
     * Get transparency as float value between 0 and 1, 0 is opaque and 1 is 100%
     * transparent (invisible). Transparency by block returns always 0.
     */
    get transparency(): number;
    /**
     * Set transparency as float value between 0 and 1, 0 is opaque and 1 is 100%
     * transparent (invisible).
     */
    set transparency(transparency: number);
    /** Returns `true` if entity inherits transparency from layer. */
    get isTransparencyByLayer(): boolean;
    /** Returns `true` if entity inherits transparency from block. */
    get isTransparencyByBlock(): boolean;
    /**
     * Returns the important common properties layer, color, linetype, lineweight,
     * ltscale, true_color and color_name as `dxfattribs` object.
     */
    graphicProperties(): Record<string, unknown>;
    /**
     * Returns object coordinate system (OCS) for 2D entities like Text or Circle,
     * returns a pass-through OCS for entities without OCS support.
     */
    ocs(): OCS;
    /** Set owner attribute and paperspace flag. (internal API) */
    setOwner(owner: string | null, paperspace?: number): void;
    /**
     * Store linked or attached entities. Same API for both types of appended
     * data, because entities with linked entities (POLYLINE, INSERT) have no
     * attached entities and vice versa. (internal API)
     */
    linkEntity(_entity: DXFEntity): void;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Export subclass 'AcDbEntity' as DXF tags. (internal API) */
    exportAcdbEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Returns the owner layout or `null` if entity is not assigned to any layout.
     */
    getLayout(): BaseLayoutLike | null;
    /**
     * Unlink entity from associated layout. Does nothing if entity is already
     * unlinked.
     *
     * It is more efficient to call the `unlinkEntity` method of the associated
     * layout, especially if you have to unlink more than one entity.
     */
    unlinkFromLayout(): void;
    /**
     * Move entity from model space or a paper space layout to another layout.
     * For block layout as source, the block layout has to be specified. Moving
     * between different DXF drawings is not supported.
     *
     * @throws {DXFStructureError} for moving between different DXF drawings
     */
    moveToLayout(layout: BaseLayoutLike, source?: BaseLayoutLike | null): void;
    /**
     * Copy entity to another `layout`, returns the new created entity. Copying
     * between different DXF drawings is not supported.
     *
     * @throws {DXFStructureError} for copying between different DXF drawings
     */
    copyToLayout(layout: BaseLayoutLike): this;
    /**
     * Audit and repair graphical DXF entities.
     *
     * Important: Do not delete entities while auditing process, because this
     * would alter the entity database while iterating, instead use
     * `auditor.trash(entity)` to delete invalid entities after auditing
     * automatically.
     */
    audit(auditor: Auditor): void;
    /**
     * Inplace transformation interface, returns `self` (floating interface).
     *
     * @param m 4x4 transformation matrix ({@link Matrix44})
     */
    transform(_m: Matrix44): this;
    /** Should be called if the main entity transformation was successful. */
    postTransform(m: Matrix44): void;
    /** Check if post transform call is required. */
    get isPostTransformRequired(): boolean;
    /**
     * Translate entity inplace about `dx` in x-axis, `dy` in y-axis and `dz` in
     * z-axis, returns `self` (floating interface).
     *
     * Basic implementation uses the {@link transform} interface, subclasses may
     * have faster implementations.
     */
    translate(dx: number, dy: number, dz: number): this;
    /**
     * Scale entity inplace about `sx` in x-axis, `sy` in y-axis and `sz` in
     * z-axis, returns `self` (floating interface).
     */
    scale(sx: number, sy: number, sz: number): this;
    /**
     * Scale entity inplace uniform about `s` in x-axis, y-axis and z-axis,
     * returns `self` (floating interface).
     */
    scaleUniform(s: number): this;
    /**
     * Rotate entity inplace about vector `axis`, returns `self`
     * (floating interface).
     *
     * @param axis rotation axis as tuple or {@link Vec3}
     * @param angle rotation angle in radians
     */
    rotateAxis(axis: UVec, angle: number): this;
    /**
     * Rotate entity inplace about x-axis, returns `self` (floating interface).
     *
     * @param angle rotation angle in radians
     */
    rotateX(angle: number): this;
    /**
     * Rotate entity inplace about y-axis, returns `self` (floating interface).
     *
     * @param angle rotation angle in radians
     */
    rotateY(angle: number): this;
    /**
     * Rotate entity inplace about z-axis, returns `self` (floating interface).
     *
     * @param angle rotation angle in radians
     */
    rotateZ(angle: number): this;
    /** Returns `true` if entity has an attached hyperlink. */
    hasHyperlink(): boolean;
    /** Set hyperlink of an entity. */
    setHyperlink(link: string, description?: string | null, location?: string | null): this;
    /** Returns hyperlink, description and location. */
    getHyperlink(): [string, string, string];
    /** Remove all dependencies from current document. (internal API) */
    removeDependencies(other?: DrawingLike | null): void;
    /**
     * Create and bind a new entity with same layout settings as `self`.
     *
     * Used by INSERT & POLYLINE to create appended DXF entities, don't use it to
     * create new standalone entities. (internal API)
     */
    _newCompoundEntity(type_: string, dxfattribs: Record<string, unknown> | null): DXFEntity;
    /** Register required resources to the resource registry. */
    registerResources(registry: GraphicRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: GraphicResourceMapperLike): void;
}
/**
 * SEQEND entity, terminates the linked entities of POLYLINE and INSERT.
 * Registered with the factory at the bottom of this module (mirrors upstream's
 * `@register_entity`).
 */
export declare class SeqEnd extends DXFGraphic {
    static DXFTYPE: string;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
}
/** Add `entity` to the entity database and to the given `layout`. */
export declare function addEntity(entity: DXFGraphic, layout: BaseLayoutLike): void;
/**
 * Add `target` to the entity database and to the given `layout` and replace the
 * `source` entity by the `target` entity.
 */
export declare function replaceEntity(source: DXFGraphic, target: DXFGraphic, layout: BaseLayoutLike): void;
/**
 * Returns `true` if the `entity` has a graphical representation and can reside
 * in the model space, a paper space or a block layout, otherwise the entity is
 * a table or class entry or a DXF object from the OBJECTS section.
 */
export declare function isGraphicEntity(entity: DXFEntity): boolean;
/**
 * Returns the font name of any DXF entity.
 *
 * This function always returns a font name even if the entity doesn't support
 * text styles. The default font name is "txt".
 */
export declare function getFontName(entity: DXFEntity): string;
export {};
