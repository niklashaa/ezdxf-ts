import type { DXFEntity } from "./dxfentity.js";
/** PORT: minimal `EntityDatabase` surface (phase 4). */
export interface EntityDBLike {
    add(entity: DXFEntity): void;
    discard(entity: DXFEntity): void;
    /** PORT: Python `handle in entitydb`. */
    has(handle: string | null): boolean;
}
/** PORT: minimal `Drawing` surface (phase 4). */
export interface DrawingLike {
    entitydb: EntityDBLike;
    isLoading: boolean;
    dxfversion: string;
    objects?: {
        addObject(o: unknown): void;
    };
    layouts?: {
        getLayoutForEntity(entity: DXFEntity): {
            unlinkEntity(entity: DXFEntity): void;
        };
    };
}
export declare const ENTITY_CLASSES: Map<string, typeof DXFEntity>;
export declare function setDefaultClass(cls: typeof DXFEntity): typeof DXFEntity;
export declare function replaceEntity(cls: typeof DXFEntity): typeof DXFEntity;
export declare function registerEntity(cls: typeof DXFEntity): typeof DXFEntity;
/** Returns the registered class for `dxftype` (the default class if unknown). */
export declare function cls(dxftype: string): typeof DXFEntity;
/** Create a new entity; does not require an instantiated DXF document. */
declare function newEntity(dxftype: string, dxfattribs?: Record<string, unknown>, doc?: DrawingLike | null): DXFEntity;
export { newEntity as new };
export declare function createDbEntry(dxftype: string, dxfattribs: Record<string, unknown> | undefined, doc: DrawingLike): DXFEntity;
import { ExtendedTags } from "../lldxf/extendedtags.js";
export declare function load(tags: ExtendedTags, doc?: DrawingLike | null): DXFEntity;
/**
 * Bind `entity` to the DXF document `doc`.
 *
 * The bind process stores the DXF `entity` in the entity database of the DXF
 * document.
 */
export declare function bind(entity: DXFEntity, doc: DrawingLike): void;
/**
 * Unbind `entity` from document and layout, but does not destroy the entity.
 *
 * Turns `entity` into a virtual entity: no handle, no owner, no document.
 */
export declare function unbind(entity: DXFEntity): void;
/** Returns true if `entity` is bound to DXF document `doc`. */
export declare function isBound(entity: DXFEntity, doc: DrawingLike): boolean;
