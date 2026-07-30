import { Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { BaseLayout } from "./base.js";
import type { DXFGraphic } from "../entities/index.js";
import type { Block, EndBlk } from "../entities/index.js";
interface AttDefLike {
    readonly is_const: boolean;
    readonly dxf: {
        tag: string;
        text: string;
    };
}
/**
 * BlockLayout has the same factory-functions as Layout, but is managed in the
 * `BlocksSection` class. It represents a DXF Block.
 */
export declare class BlockLayout extends BaseLayout {
    /**
     * PORT: `__contains__`. Returns `true` if block contains `entity` (a
     * `DXFGraphic` object or a handle hex string).
     */
    has(entity: DXFGraphic | string): boolean;
    /** the associated `Block` entity. */
    get block(): Block | null;
    /** the associated `EndBlk` entity. */
    get endblk(): EndBlk | null;
    /** Get/set the BLOCK name. */
    get name(): string;
    set name(newName: string);
    /** DXF name space of associated `BlockRecord` table entry. */
    get dxf(): import("../entities/dxfns.js").DXFNamespace;
    /**
     * Set property to `true` to allow exploding block references of this block.
     */
    get canExplode(): boolean;
    set canExplode(value: boolean);
    /**
     * Set property to `true` to allow block references of this block only scale
     * uniformly.
     */
    get scaleUniformly(): boolean;
    set scaleUniformly(value: boolean);
    /** Get/Set the base point of the block. */
    get basePoint(): Vec3;
    set basePoint(value: UVec);
    /** Returns iterable of all `AttDef` entities. */
    attdefs(): IterableIterator<AttDefLike>;
    /** Returns `true` if an `AttDef` for `tag` exists. */
    hasAttdef(tag: string): boolean;
    /** Returns attached `AttDef` entity by `tag` name. */
    getAttdef(tag: string): AttDefLike | null;
    /**
     * Returns text content for `AttDef` `tag` as string or returns `default` if
     * no `AttDef` for `tag` exists.
     */
    getAttdefText(tag: string, defaultValue?: string): string;
    /** Returns iterable for all constant ATTDEF entities. (internal API) */
    getConstAttdefs(): IterableIterator<AttDefLike>;
    /** Returns `true` if the block has a non constant attribute definition. */
    hasNonConstAttdef(): boolean;
    updateBlockFlags(): void;
}
export {};
