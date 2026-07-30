import { DXFGraphic, SeqEnd } from "./dxfgfx.js";
import { DXFEntity } from "./dxfentity.js";
import { type CopyStrategy } from "./copy.js";
import type { DrawingLike } from "./factory.js";
import type { EntityDB } from "../entitydb.js";
export { entity_linker, LinkedEntities };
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
/**
 * Super class for common features of the INSERT and the POLYLINE entity. Both
 * have linked entities like the VERTEX or ATTRIB entity and a SEQEND entity.
 */
declare class LinkedEntities extends DXFGraphic {
    protected _sub_entities: DXFGraphic[];
    seqend: SeqEnd | null;
    /** Copy all sub-entities and SEQEND. (internal API) */
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    /** Link VERTEX to ATTRIB entities. */
    linkEntity(entity: DXFEntity): void;
    /** Link SEQEND entity. (internal API) */
    linkSeqend(seqend: DXFEntity): void;
    /** Create always a SEQEND entity. */
    postBindHook(): void;
    /** Yields all sub-entities and SEQEND. (internal API) */
    allSubEntities(): IterableIterator<DXFEntity>;
    /** Call `func` for all sub-entities and SEQEND. (internal API) */
    processSubEntities(func: (entity: DXFEntity) => void): void;
    /**
     * Add sub-entities (VERTEX, ATTRIB, SEQEND) to entity database `db`, called
     * from EntityDB. (internal API)
     */
    addSubEntitiesToEntitydb(db: EntityDB): void;
    /** Create and bind new SEQEND. (internal API) */
    newSeqend(): void;
    /** Set owner of all sub-entities and SEQEND. (internal API) */
    setOwner(owner: string | null, paperspace?: number): void;
    /** Take ownership of all sub-entities and SEQEND. (internal API) */
    takeOwnership(): void;
    /**
     * Remove all dependencies from current document to bind entity to `other`
     * document. (internal API)
     */
    removeDependencies(other?: DrawingLike | null): void;
    /** Destroy all data and references. */
    destroy(): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: GraphicRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: GraphicResourceMapperLike): void;
}
/** Create a DXF entities linker. */
declare function entity_linker(): (entity: DXFEntity) => boolean;
