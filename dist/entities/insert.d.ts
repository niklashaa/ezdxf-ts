import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Matrix44, UCS } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { EntityQuery } from "../query.js";
import type { Auditor } from "../audit.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import { DXFGraphic } from "./dxfgfx.js";
import { LinkedEntities } from "./subentity.js";
import type { Attrib, AttDef } from "./attrib.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
interface BlockLike {
    dxf: {
        base_point: UVec;
    };
}
interface BlockRecordLike {
    isXref: boolean;
}
interface AttDefLike {
    hasEmbeddedMtextEntity: boolean;
    virtualMtextEntity(): {
        text: string;
    };
    dxf: {
        tag?: string;
    };
    dxfattribs(drop?: Set<string>): Record<string, unknown>;
}
interface BlockLayoutLike {
    readonly block: BlockLike | null;
    readonly blockRecord: BlockRecordLike;
    readonly blockRecordHandle: string | null;
    getConstAttdefs(): Iterable<AttDefLike>;
    attdefs(): Iterable<AttDefLike>;
}
interface InsertRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addBlockName(name: string): void;
}
interface InsertMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getBlockName(name: string): string;
}
export declare const acdb_block_reference: DefSubclass;
/**
 * DXF INSERT entity — the INSERT entity is hard owner of its ATTRIB entities
 * and the SEQEND entity.
 */
export declare class Insert extends LinkedEntities {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    get attribs(): Attrib[];
    get attribs_follow(): boolean;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportDxf(tagwriter: AbstractTagWriter): void;
    registerResources(registry: InsertRegistryLike): void;
    mapResources(clone: this, mapping: InsertMapperLike): void;
    /** Returns `true` if scaling is applied to any axis. */
    get hasScaling(): boolean;
    /**
     * Returns `true` if the scale factor is uniform for x-, y- and z-axis,
     * ignoring reflections e.g. (1, 1, -1) is uniform scaling.
     */
    get hasUniformScaling(): boolean;
    /** Set a uniform scale factor. */
    setScale(factor: number): this;
    /** Returns the associated `BlockLayout`. */
    block(): BlockLayoutLike | null;
    /** Return `true` if the INSERT entity represents a XREF or XREF_OVERLAY. */
    isXref(): boolean;
    /**
     * Set the location, scaling and rotation attributes. Arguments which are
     * `null` are ignored.
     */
    place(insert?: UVec | null, scale?: [number, number, number] | null, rotation?: number | null): Insert;
    /**
     * Place block reference in a grid layout, grid `size` defines the row- and
     * column count, `spacing` defines the distance between two block references.
     */
    grid(size?: [number, number], spacing?: [number, number]): Insert;
    /**
     * Get an attached ATTRIB entity with the given `tag`, returns `null` if not
     * found. Set `search_const` to `true` to also get the associated const
     * AttDef entity.
     */
    getAttrib(tag: string, searchConst?: boolean): Attrib | AttDef | null;
    /**
     * Get content text of an attached ATTRIB entity with the given `tag`,
     * returns the `default` value if not found.
     */
    getAttribText(tag: string, defaultValue?: string, searchConst?: boolean): string;
    /** Returns `true` if the INSERT entity has an attached ATTRIB with `tag`. */
    hasAttrib(tag: string, searchConst?: boolean): boolean;
    /** Attach an ATTRIB entity to the block reference. */
    addAttrib(tag: string, text: string, insert?: UVec, dxfattribs?: Record<string, unknown> | null): Attrib;
    /**
     * Delete an attached ATTRIB entity from INSERT. Raises `DXFKeyError` if no
     * ATTRIB for the given `tag` exists and `ignore` is `false`.
     */
    deleteAttrib(tag: string, ignore?: boolean): void;
    /** Delete all ATTRIB entities attached to the INSERT entity. */
    deleteAllAttribs(): void;
    /**
     * Transform INSERT entity by transformation matrix `m` inplace. The INSERT
     * entity can not represent a non-orthogonal target coordinate system and an
     * `InsertTransformationError` will be raised in that case.
     */
    transform(m: Matrix44): this;
    /**
     * Optimized INSERT translation about `dx` in x-axis, `dy` in y-axis and `dz`
     * in z-axis.
     */
    translate(dx: number, dy: number, dz: number): this;
    /**
     * Returns a transformation matrix to transform the block entities from the
     * block reference coordinate system into the WCS.
     */
    matrix44(): Matrix44;
    /** Returns the block reference coordinate system as `UCS` object. */
    ucs(): UCS;
    /**
     * Reset block reference attributes location, rotation angle and the
     * extrusion vector but preserves the scale factors.
     */
    resetTransformation(): void;
    /**
     * Explodes the block reference entities into the target layout, if target
     * layout is undefined, the layout of the block reference will be used. This
     * method destroys the source block reference entity.
     */
    explode(targetLayout?: unknown, opts?: {
        redrawOrder?: boolean;
    }): EntityQuery;
    /**
     * Yields the transformed referenced block content as virtual entities.
     *
     * These entities are not stored in the entity database, have no handle and
     * are not assigned to any layout.
     */
    virtualEntities(opts?: {
        skippedEntityCallback?: (e: DXFGraphic, reason: string) => void;
        redrawOrder?: boolean;
    }): IterableIterator<DXFGraphic>;
    /**
     * Returns the multi-insert count, MINSERT (multi-insert) processing is
     * required if `mcount` > 1.
     */
    get mcount(): number;
    /**
     * Yields a virtual INSERT entity for each grid element of a MINSERT entity
     * (multi-insert).
     */
    multiInsert(): IterableIterator<Insert>;
    /**
     * Attach for each AttDef entity defined in the block definition automatically
     * an ATTRIB entity to the block reference and set tag/value DXF attributes.
     */
    addAutoAttribs(values: Record<string, string>): Insert;
    /** Validity check. */
    audit(auditor: Auditor): void;
    /** Support for the "ReferencedBlocks" protocol. (internal API) */
    referencedBlocks(): readonly string[];
}
export {};
