import { DXFAttributes } from "../lldxf/attributes.js";
import { type Auditor } from "../audit.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Tags } from "../lldxf/tags.js";
import type { DrawingLike } from "./factory.js";
interface GroupLayout {
    readonly layoutKey: string;
    readonly isAnyLayout: boolean;
}
interface GroupDoc {
    entitydb: {
        get(handle: string): DXFEntity | undefined;
    };
    layouts: Iterable<GroupLayout>;
}
/**
 * Groups are not allowed in block definitions, and each entity can only reside
 * in one group, so cloning of groups creates also new entities.
 */
export declare class DXFGroup extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    _handles: Set<string>;
    _data: DXFEntity[];
    constructor();
    copy(_copyStrategy?: CopyStrategy): this;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadGroup(tags: Tags): void;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportGroup(tagwriter: AbstractTagWriter): void;
    /**
     * PORT: `__iter__` — iterate over all DXF entities in `DXFGroup` as instances
     * of `DXFGraphic` or inherited (LINE, CIRCLE, ...).
     */
    [Symbol.iterator](): IterableIterator<DXFEntity>;
    /** PORT: `__len__` — the count of DXF entities in `DXFGroup`. */
    get length(): number;
    /**
     * PORT: `__getitem__` — return entities by standard Python indexing (negative
     * indices count from the end).
     */
    at(item: number): DXFEntity;
    /**
     * PORT: `__contains__` — `true` if `item` is in `DXFGroup`. `item` has to be
     * a handle string or an object of type `DXFEntity` or inherited.
     */
    has(item: string | DXFEntity): boolean;
    /** Iterable of handles of all DXF entities in `DXFGroup`. */
    handles(): IterableIterator<string>;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    /**
     * PORT: `@contextmanager edit_data` — yields all group entities as a plain
     * list; mutate the list inside `callback`, and it becomes the new content::
     *
     *     group.editData((data) => {
     *       data.push(modelspace.addLine([0, 0], [3, 0]));
     *       data.pop();
     *     });
     */
    editData(callback: (data: DXFEntity[]) => void): void;
    private _validateEntities;
    /**
     * Set `entities` as new group content, entities should be an iterable of
     * `DXFGraphic` (LINE, CIRCLE, ...).
     *
     * @throws {DXFValueError} not all entities are located on the same layout
     *   (modelspace or any paperspace layout but not block)
     */
    setData(entities: Iterable<DXFEntity>): void;
    /**
     * Add `entities` to `DXFGroup`, entities should be an iterable of
     * `DXFGraphic` (LINE, CIRCLE, ...).
     *
     * @throws {DXFValueError} not all entities are located on the same layout
     *   (modelspace or any paperspace layout but not block)
     */
    extend(entities: Iterable<DXFEntity>): void;
    /**
     * Remove all entities from `DXFGroup`, does not delete any drawing entities
     * referenced by this group.
     */
    clear(): void;
    private _addGroupReactor;
    private _removeGroupReactor;
    /**
     * Remove invalid entities from `DXFGroup`.
     *
     * Invalid entities are:
     *
     * - deleted entities
     * - all entities which do not reside in model- or paper space
     * - all entities if they do not reside in the same layout
     */
    audit(auditor: Auditor): void;
    /** Remove invalid group entities. */
    purge(doc: GroupDoc): void;
}
export declare function filterInvalidEntities(entities: Iterable<DXFEntity>, doc: GroupDoc, groupName?: string): DXFEntity[];
/**
 * Check if all entities are on the same layout (model space or any paper layout
 * but not block).
 */
export declare function allEntitiesOnSameLayout(entities: Iterable<DXFEntity>): boolean;
/** Returns valid layout keys for group entities. */
export declare function validLayoutHandles(layouts: Iterable<GroupLayout>): Set<string>;
export declare class GroupCollection extends ObjectCollection<DXFGroup> {
    private _nextUnnamedNumber;
    constructor(doc: ObjectCollectionDoc);
    /** Iterable of all existing groups. */
    groups(): IterableIterator<DXFGroup>;
    nextName(): string;
    private _nextName;
    /**
     * Creates a new group. If `name` is `null` an unnamed group is created, which
     * has an automatically generated name like "*Annnn". Group names are
     * case-insensitive.
     *
     * @param name group name as string
     * @param description group description as string
     * @param selectable group is selectable if `true`
     */
    new(name?: string | null, description?: string, selectable?: boolean): DXFGroup;
    /**
     * Delete `group`, `group` can be an object of type `DXFGroup` or a group name
     * as string.
     */
    delete(group: DXFGroup | string): void;
    /** Removes empty groups and invalid handles from all groups. */
    audit(auditor: Auditor): void;
}
/** Get name of `group`. */
export declare function getGroupName(group: DXFGroup, db: {
    getItem(handle: string): DXFEntity;
}): string;
export {};
