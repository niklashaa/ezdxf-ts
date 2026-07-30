import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { Block, EndBlk } from "./block.js";
import { EntitySpace } from "../entitydb.js";
import type { Auditor } from "../audit.js";
import type { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_blockrec: DefSubclass;
interface BlockLayoutLike {
    updateBlockFlags(): void;
}
interface RegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string): void;
    addEntity(entity: DXFEntity, opts: {
        blockKey: string;
    }): void;
}
interface ResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    mapResourcesOfCopy(entity: DXFEntity): void;
}
/**
 * DXF BLOCK_RECORD table entity.
 *
 * BLOCK_RECORD is the hard owner of all entities in BLOCK definitions, this
 * means owner tag of entities is handle of BLOCK_RECORD.
 */
export declare class BlockRecord extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    entitySpace: EntitySpace;
    block: Block | null;
    endblk: EndBlk | null;
    blockLayout: BlockLayoutLike | null;
    constructor();
    setBlock(block: Block, endblk: EndBlk): void;
    setEntitySpace(entitySpace: EntitySpace): void;
    rename(name: string): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Exports the BLOCK entity, followed by all content entities and finally the
     * ENDBLK entity, except for the *Model_Space and *Paper_Space blocks, their
     * entities are stored in the ENTITIES section.
     */
    exportBlockDefinition(tagwriter: AbstractTagWriter): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: RegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: ResourceMapperLike): void;
    /**
     * Destroy associated data: BLOCK, ENDBLK and all entities stored in this
     * block definition.
     *
     * Does not destroy the linked LAYOUT entity, this is the domain of the
     * `Layouts` object, which also should initiate the destruction of 'this'
     * BLOCK_RECORD.
     */
    destroy(): void;
    /** `true` if is "active" paperspace layout. */
    get isActivePaperspace(): boolean;
    /** `true` if is any kind of paperspace layout. */
    get isAnyPaperspace(): boolean;
    /** `true` if is the modelspace layout. */
    get isModelspace(): boolean;
    /** `true` if is any kind of modelspace or paperspace layout. */
    get isAnyLayout(): boolean;
    /**
     * `true` if not any kind of modelspace or paperspace layout, just a regular
     * block definition.
     */
    get isBlockLayout(): boolean;
    /** `true` if represents an XREF (external reference) or XREF_OVERLAY. */
    get isXref(): boolean;
    /** Add an existing DXF entity to BLOCK_RECORD. */
    addEntity(entity: DXFGraphic): void;
    /**
     * Unlink `entity` from BLOCK_RECORD.
     *
     * Removes `entity` just from entity space but not from the drawing database.
     */
    unlinkEntity(entity: DXFGraphic): void;
    /** Delete `entity` from BLOCK_RECORD entity space and drawing database. */
    deleteEntity(entity: DXFGraphic): void;
    audit(auditor: Auditor): void;
}
export {};
