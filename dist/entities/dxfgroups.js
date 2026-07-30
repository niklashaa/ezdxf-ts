// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfgroups.py — the GROUP entity (`DXFGroup`) and the
// `GroupCollection` manager over the ACAD_GROUP dictionary. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `@contextmanager def edit_data(self)` → `editData(callback)` per the
//   context-manager convention: the callback receives the working list, and the
//   list is written back via `setData` after it returns.
// * `__len__` → `length` getter, `__iter__` → `[Symbol.iterator]`, `__getitem__`
//   → `at(i)` (Python negative-index semantics), `__contains__` → `has(item)`.
// * `_data` is a public field (leading underscore = internal, but reachable) so
//   the audit test can `_data.push(...)` exactly like upstream `_data.extend`.
// * `self.doc` on the entity is a `DrawingLike | null`; `filter_invalid_entities`
//   only needs `entitydb.get` and an iterable of layouts, expressed structurally
//   as `GroupDoc` and cast at the call site.
import { DXFStructureError, DXFValueError, SUBCLASS_MARKER } from "../lldxf/const.js";
import { isIntegerBool } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { AuditError } from "../audit.js";
import { base_class } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { ObjectCollection } from "./objectcollection.js";
import { default_copy, CopyNotSupported } from "./copy.js";
// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
    debug(_msg) { },
};
const acdb_group = new DefSubclass("AcDbGroup", {
    // Group description
    description: new DXFAttr(300, { default: "" }),
    // 1 = Unnamed
    // 0 = Named
    unnamed: new DXFAttr(70, {
        default: 1,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // 1 = Selectable
    // 0 = Not selectable
    selectable: new DXFAttr(71, {
        default: 1,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // 340: Hard-pointer handle to entity in group (one entry per object)
});
const acdb_group_group_codes = groupCodeMapping(acdb_group);
const GROUP_ITEM_CODE = 340;
/**
 * Groups are not allowed in block definitions, and each entity can only reside
 * in one group, so cloning of groups creates also new entities.
 */
export class DXFGroup extends DXFObject {
    static DXFTYPE = "GROUP";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_group);
    // only needed at the loading stage
    _handles;
    _data;
    constructor() {
        super();
        this._handles = new Set();
        this._data = [];
    }
    copy(_copyStrategy = default_copy) {
        throw new CopyNotSupported("Copying of GROUP not supported.");
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const tags = processor.fastLoadDxfattribs(dxf, acdb_group_group_codes, 1, { log: false });
            this.loadGroup(tags);
        }
        return dxf;
    }
    loadGroup(tags) {
        for (const { code, value } of tags) {
            if (code === GROUP_ITEM_CODE) {
                // First store handles, because at this point, objects are not stored
                // in the EntityDB:
                this._handles.add(value);
            }
        }
    }
    preprocessExport(_tagwriter) {
        // remove invalid entities
        if (this.doc === null) {
            throw new Error("assert self.doc is not None");
        }
        this.purge(this.doc);
        // export GROUP only if all entities reside on the same layout
        if (!allEntitiesOnSameLayout(this._data)) {
            throw new DXFStructureError("All entities have to be in the same layout and are not allowed" +
                " to be in a block layout.");
        }
        return true;
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_group.name);
        this.dxf.exportDxfAttribs(tagwriter, ["description", "unnamed", "selectable"]);
        this.exportGroup(tagwriter);
    }
    exportGroup(tagwriter) {
        for (const entity of this._data) {
            tagwriter.writeTag2(GROUP_ITEM_CODE, entity.dxf.handle);
        }
    }
    /**
     * PORT: `__iter__` — iterate over all DXF entities in `DXFGroup` as instances
     * of `DXFGraphic` or inherited (LINE, CIRCLE, ...).
     */
    *[Symbol.iterator]() {
        for (const e of this._data) {
            if (e.isAlive) {
                yield e;
            }
        }
    }
    /** PORT: `__len__` — the count of DXF entities in `DXFGroup`. */
    get length() {
        return this._data.length;
    }
    /**
     * PORT: `__getitem__` — return entities by standard Python indexing (negative
     * indices count from the end).
     */
    at(item) {
        const index = item < 0 ? this._data.length + item : item;
        const entity = this._data[index];
        if (entity === undefined) {
            throw new RangeError("list index out of range");
        }
        return entity;
    }
    /**
     * PORT: `__contains__` — `true` if `item` is in `DXFGroup`. `item` has to be
     * a handle string or an object of type `DXFEntity` or inherited.
     */
    has(item) {
        const handle = typeof item === "string" ? item : item.dxf.handle;
        return new Set(this.handles()).has(handle);
    }
    /** Iterable of handles of all DXF entities in `DXFGroup`. */
    *handles() {
        for (const entity of this) {
            yield entity.dxf.handle;
        }
    }
    postLoadHook(doc) {
        super.postLoadHook(doc);
        const db = doc.entitydb;
        const setGroupEntities = () => {
            // post init command
            const name = this.toString();
            const entities = filterInvalidEntities(this._data, this.doc, name);
            if (!allEntitiesOnSameLayout(entities)) {
                this.clear();
                logger.debug(`Cleared ${name}, had entities from different layouts.`);
            }
            else {
                this._data = entities;
            }
        };
        const entities = () => {
            const result = [];
            for (const handle of this._handles) {
                const entity = db.get(handle);
                if (entity && entity.isAlive) {
                    result.push(entity);
                }
            }
            return result;
        };
        // Filtering invalid DXF entities is not possible at this stage, just store
        // entities as they are:
        this._data = entities();
        this._handles = new Set(); // all referenced entities are stored in data
        return setGroupEntities;
    }
    /**
     * PORT: `@contextmanager edit_data` — yields all group entities as a plain
     * list; mutate the list inside `callback`, and it becomes the new content::
     *
     *     group.editData((data) => {
     *       data.push(modelspace.addLine([0, 0], [3, 0]));
     *       data.pop();
     *     });
     */
    editData(callback) {
        const data = [...this];
        callback(data);
        this.setData(data);
    }
    _validateEntities(entities) {
        if (this.doc === null) {
            throw new Error("assert self.doc is not None");
        }
        const entityList = [...entities];
        const validEntities = filterInvalidEntities(entityList, this.doc, this.toString());
        if (validEntities.length !== entityList.length) {
            throw new DXFStructureError("invalid entities found");
        }
        if (!allEntitiesOnSameLayout(validEntities)) {
            throw new DXFStructureError("All entities have to be in the same layout and are not allowed" +
                " to be in a block layout.");
        }
        return validEntities;
    }
    /**
     * Set `entities` as new group content, entities should be an iterable of
     * `DXFGraphic` (LINE, CIRCLE, ...).
     *
     * @throws {DXFValueError} not all entities are located on the same layout
     *   (modelspace or any paperspace layout but not block)
     */
    setData(entities) {
        const validEntities = this._validateEntities(entities);
        this.clear();
        this._addGroupReactor(validEntities);
        this._data = validEntities;
    }
    /**
     * Add `entities` to `DXFGroup`, entities should be an iterable of
     * `DXFGraphic` (LINE, CIRCLE, ...).
     *
     * @throws {DXFValueError} not all entities are located on the same layout
     *   (modelspace or any paperspace layout but not block)
     */
    extend(entities) {
        let validEntities = this._validateEntities(entities);
        const handles = new Set(this.handles());
        validEntities = validEntities.filter((e) => !handles.has(e.dxf.handle));
        this._addGroupReactor(validEntities);
        this._data.push(...validEntities);
    }
    /**
     * Remove all entities from `DXFGroup`, does not delete any drawing entities
     * referenced by this group.
     */
    clear() {
        // TODO: remove handle of GROUP entity from reactors of entities #1085
        this._removeGroupReactor(this._data);
        this._data = [];
    }
    _addGroupReactor(entities) {
        const groupHandle = this.dxf.handle;
        for (const entity of entities) {
            entity.appendReactorHandle(groupHandle);
        }
    }
    _removeGroupReactor(entities) {
        const groupHandle = this.dxf.handle;
        for (const entity of entities) {
            entity.discardReactorHandle(groupHandle);
        }
    }
    /**
     * Remove invalid entities from `DXFGroup`.
     *
     * Invalid entities are:
     *
     * - deleted entities
     * - all entities which do not reside in model- or paper space
     * - all entities if they do not reside in the same layout
     */
    audit(auditor) {
        const entityCount = this.length;
        // Remove destroyed or invalid entities:
        this.purge(auditor.doc);
        const removedEntityCount = entityCount - this.length;
        if (removedEntityCount > 0) {
            auditor.fixedError(AuditError.INVALID_GROUP_ENTITIES, `Removed ${removedEntityCount} invalid entities from ${this.toString()}`);
        }
        if (!allEntitiesOnSameLayout(this._data)) {
            auditor.fixedError(AuditError.GROUP_ENTITIES_IN_DIFFERENT_LAYOUTS, `Cleared ${this.toString()}, not all entities are located in ` +
                `the same layout.`);
            this.clear();
        }
        const groupHandle = this.dxf.handle;
        if (!groupHandle) {
            return;
        }
        for (const entity of this._data) {
            if (entity.reactors === undefined || !entity.reactors.has(groupHandle)) {
                auditor.fixedError(AuditError.MISSING_PERSISTENT_REACTOR, `Entity ${entity} in group #${groupHandle} does not have ` +
                    `group as persistent reactor`);
                entity.appendReactorHandle(groupHandle);
            }
        }
    }
    /** Remove invalid group entities. */
    purge(doc) {
        this._data = filterInvalidEntities(this._data, doc, this.toString());
    }
}
export function filterInvalidEntities(entities, doc, groupName = "") {
    const db = doc.entitydb;
    const validOwnerHandles = validLayoutHandles(doc.layouts);
    const validEntities = [];
    for (const entity of entities) {
        if (entity.isAlive &&
            _hasValidOwner(entity.dxf.owner, db, validOwnerHandles)) {
            validEntities.push(entity);
        }
        else if (groupName) {
            if (entity.isAlive) {
                logger.debug(`${entity} in ${groupName} has an invalid owner.`);
            }
            else {
                logger.debug(`Removed deleted entity in ${groupName}`);
            }
        }
    }
    return validEntities;
}
function _hasValidOwner(owner, db, validOwnerHandles) {
    // no owner -> no layout association
    if (owner === null || owner === undefined) {
        return false;
    }
    // The check for owner.dxf.layout != "0" is not sufficient #521
    if (validOwnerHandles.size && !validOwnerHandles.has(owner)) {
        return false;
    }
    const layout = db.get(owner);
    // owner layout does not exist or is destroyed -> no layout association
    if (layout === undefined || layout === null || !layout.isAlive) {
        return false;
    }
    // If "valid_owner_handles" is not empty, entities located on BLOCK layouts
    // are already removed.
    // DXF attribute block_record.layout is "0" if entity is located in a block
    // definition, which is invalid:
    return layout.dxf.layout !== "0";
}
/**
 * Check if all entities are on the same layout (model space or any paper layout
 * but not block).
 */
export function allEntitiesOnSameLayout(entities) {
    const owners = new Set();
    for (const entity of entities) {
        owners.add(entity.dxf.owner);
    }
    // 0 for no entities; 1 for all entities on the same layout
    return owners.size < 2;
}
/** Returns valid layout keys for group entities. */
export function validLayoutHandles(layouts) {
    const handles = new Set();
    for (const layout of layouts) {
        if (layout.isAnyLayout) {
            handles.add(layout.layoutKey);
        }
    }
    return handles;
}
export class GroupCollection extends ObjectCollection {
    _nextUnnamedNumber;
    constructor(doc) {
        super(doc, "ACAD_GROUP", "GROUP");
        this._nextUnnamedNumber = 0;
    }
    /** Iterable of all existing groups. */
    *groups() {
        for (const [, group] of this) {
            yield group;
        }
    }
    nextName() {
        let name = this._nextName();
        while (this.has(name)) {
            name = this._nextName();
        }
        return name;
    }
    _nextName() {
        this._nextUnnamedNumber += 1;
        return `*A${this._nextUnnamedNumber}`;
    }
    /**
     * Creates a new group. If `name` is `null` an unnamed group is created, which
     * has an automatically generated name like "*Annnn". Group names are
     * case-insensitive.
     *
     * @param name group name as string
     * @param description group description as string
     * @param selectable group is selectable if `true`
     */
    new(name = null, description = "", selectable = true) {
        if (name !== null && this.has(name)) {
            throw new DXFValueError(`GROUP '${name}' already exists.`);
        }
        let unnamed;
        if (name === null) {
            name = this.nextName();
            unnamed = 1;
        }
        else {
            unnamed = 0;
        }
        // The group name isn't stored in the group entity itself.
        const dxfattribs = {
            description,
            unnamed,
            selectable: selectable ? 1 : 0,
        };
        return this._new(name, dxfattribs);
    }
    /**
     * Delete `group`, `group` can be an object of type `DXFGroup` or a group name
     * as string.
     */
    delete(group) {
        const entitydb = this.doc.entitydb;
        if (entitydb === null || entitydb === undefined) {
            throw new Error("assert entitydb is not None");
        }
        // Delete group by name:
        let name;
        if (typeof group === "string") {
            name = group;
        }
        else if (group.dxftype() === "GROUP") {
            name = getGroupName(group, entitydb);
        }
        else {
            throw new TypeError(group.dxftype());
        }
        if (this.has(name)) {
            super.delete(name);
        }
        else {
            throw new DXFValueError("GROUP not in group table registered.");
        }
    }
    /** Removes empty groups and invalid handles from all groups. */
    audit(auditor) {
        const trash = [];
        for (const [name, group] of this) {
            group.audit(auditor);
            if (!group.length) {
                // remove empty group
                // do not delete groups while iterating over groups!
                trash.push(name);
            }
        }
        // now delete empty groups
        for (const name of trash) {
            auditor.fixedError(AuditError.REMOVE_EMPTY_GROUP, `Removed empty group "${name}".`);
            this.delete(name);
        }
    }
}
/** Get name of `group`. */
export function getGroupName(group, db) {
    const groupTable = db.getItem(group.dxf.owner);
    for (const [name, entity] of groupTable.items()) {
        if (entity === group) {
            return name;
        }
    }
    return "";
}
// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(DXFGroup);
