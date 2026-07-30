import type { DXFEntity } from "../entities/dxfentity.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
import type { EntitySpace } from "../entitydb.js";
interface LayoutLike extends Iterable<DXFEntity> {
    readonly entitySpace: EntitySpace;
    addEntity(entity: DXFGraphic): void;
    readonly length: number;
}
interface BlockRecordLike {
    readonly dxf: {
        handle: string;
    };
    addEntity(entity: DXFGraphic): void;
}
export interface EntitySectionDoc {
    layouts: {
        modelspace(): LayoutLike;
        activeLayout(): LayoutLike;
    };
    block_records: {
        get(name: string): BlockRecordLike;
    };
}
export declare class StoredSection {
    entities: Tags[];
    constructor(entities: Tags[]);
    exportDxf(tagwriter: AbstractTagWriter): void;
}
/**
 * `EntitySection` is just a proxy for `Modelspace` and active `Paperspace`
 * linked together.
 */
export declare class EntitySection {
    doc: EntitySectionDoc | null;
    constructor(doc?: EntitySectionDoc | null, entities?: Iterable<DXFEntity> | null);
    /**
     * Returns an iterator for all entities of the modelspace and the active
     * paperspace.
     */
    [Symbol.iterator](): IterableIterator<DXFEntity>;
    /**
     * Returns the count of all entities in the modelspace and the active
     * paperspace.
     */
    get length(): number;
    private _build;
    exportDxf(tagwriter: AbstractTagWriter): void;
}
export {};
