import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFTag } from "../lldxf/types.js";
import { Vec3, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { Auditor } from "../audit.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import { type CopyStrategy } from "./copy.js";
import { DimStyleOverride } from "./dimstyleoverride.js";
import type { EntityQuery } from "../query.js";
interface LeaderRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addDimStyle(name: string): void;
}
interface LeaderResourceMapperLike {
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getHandle(handle: string): string;
}
export declare const acdb_leader: DefSubclass;
export declare const acdb_leader_group_codes: Map<number, string | string[]>;
/** DXF LEADER entity */
export declare class Leader extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    vertices: Vec3[];
    /** Copy vertices. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadVertices(tags: Tags): IterableIterator<DXFTag>;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportVertices(tagwriter: AbstractTagWriter): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: LeaderRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: LeaderResourceMapperLike): void;
    /**
     * Returns the {@link DimStyleOverride} object.
     *
     * WARNING: the LEADER entity shares only the DIMSTYLE override infrastructure
     * with the DIMENSION entity but does not support any other features of the
     * DIMENSION entity! HANDLE WITH CARE!
     */
    override(): DimStyleOverride;
    /** Set vertices of the leader as (x, y [,z]) tuples or {@link Vec3} objects. */
    setVertices(vertices: Iterable<UVec>): void;
    /** Transform LEADER entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Yields the DXF primitives the LEADER entity is built up as virtual entities.
     *
     * These entities are located at the original location, but are not stored in
     * the entity database, have no handle and are not assigned to any layout.
     *
     * PORT: Python `__virtual_entities__` + `virtual_entities` are folded into this
     * single method (the source-of-copy wrapping is applied here).
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explode parts of the LEADER entity as DXF primitives into `targetLayout`;
     * if `null`, the target layout is the layout of the LEADER entity. This method
     * destroys the source entity.
     */
    explode(targetLayout?: unknown): EntityQuery;
    /** Validity check. */
    audit(auditor: Auditor): void;
}
export {};
