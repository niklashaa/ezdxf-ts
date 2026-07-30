// Copyright (c) 2019-2026, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/factory.py — the entity class registry and the
// new/load/bind lifecycle helpers. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT — registration: upstream uses `@register_entity` / `@set_default_class`
// decorators with import-time side effects. Per NOTES_PHASE3.md, this port uses
// explicit `registerEntity(cls)` / `setDefaultClass(cls)` calls (from
// entities/index.ts, phase-3 wave 6). The class statics `DXFTYPE` / `DXFATTRIBS`
// are the source of truth read here and by the DXF namespace.
//
// PORT — `Drawing` / `EntityDatabase` are phase-4 modules. `doc` and its entity
// database are typed structurally with the minimal surface bind/unbind/isBound
// touch; the extension-dictionary and layout branches reference members that
// only exist once those layers are ported and are not exercised by phase-3
// tests.
// Stores all registered classes:
export const ENTITY_CLASSES = new Map();
// Set via setDefaultClass() (mirrors @set_default_class):
let DEFAULT_CLASS = undefined;
export function setDefaultClass(cls) {
    DEFAULT_CLASS = cls;
    return cls;
}
export function replaceEntity(cls) {
    const name = cls.DXFTYPE;
    ENTITY_CLASSES.set(name, cls);
    return cls;
}
export function registerEntity(cls) {
    const name = cls.DXFTYPE;
    if (ENTITY_CLASSES.has(name)) {
        throw new TypeError(`Double registration for DXF type ${name}.`);
    }
    ENTITY_CLASSES.set(name, cls);
    return cls;
}
/** Returns the registered class for `dxftype` (the default class if unknown). */
export function cls(dxftype) {
    // DEFAULT_CLASS is not undefined at runtime (set at end of dxfentity.ts).
    return ENTITY_CLASSES.get(dxftype) ?? DEFAULT_CLASS;
}
/** Create a new entity; does not require an instantiated DXF document. */
function newEntity(dxftype, dxfattribs, doc) {
    const entity = cls(dxftype).new({
        handle: null,
        owner: null,
        dxfattribs,
        doc: doc ?? null,
    });
    const cast = entity.cast;
    return typeof cast === "function" ? cast.call(entity) : entity;
}
export { newEntity as new };
export function createDbEntry(dxftype, dxfattribs, doc) {
    const entity = newEntity(dxftype, dxfattribs);
    bind(entity, doc);
    return entity;
}
export function load(tags, doc) {
    const entity = cls(tags.dxftype()).load(tags, doc ?? null);
    const cast = entity.cast;
    return typeof cast === "function" ? cast.call(entity) : entity;
}
/**
 * Bind `entity` to the DXF document `doc`.
 *
 * The bind process stores the DXF `entity` in the entity database of the DXF
 * document.
 */
export function bind(entity, doc) {
    if (!entity.isAlive) {
        throw new Error("Can not bind destroyed entity.");
    }
    if (doc.entitydb == null) {
        throw new Error("Missing entity database.");
    }
    entity.doc = doc;
    doc.entitydb.add(entity);
    // Do not call the post_bind_hook() while loading from external sources,
    // not all entities and resources are loaded at this point of time!
    if (!doc.isLoading) {
        // bind extension dictionary
        if (entity.extensionDict != null) {
            const xdict = entity.extensionDict;
            if (xdict.hasValidDictionary) {
                xdict.updateOwner(entity.dxf.handle);
                const dictionary = xdict.dictionary;
                if (!isBound(dictionary, doc)) {
                    bind(dictionary, doc);
                    doc.objects?.addObject(dictionary);
                }
            }
        }
        entity.postBindHook();
    }
}
/**
 * Unbind `entity` from document and layout, but does not destroy the entity.
 *
 * Turns `entity` into a virtual entity: no handle, no owner, no document.
 */
export function unbind(entity) {
    if (entity.isAlive && !entity.isVirtual) {
        const doc = entity.doc;
        if (entity.dxf.owner != null) {
            try {
                const layout = doc.layouts?.getLayoutForEntity(entity);
                layout?.unlinkEntity(entity);
            }
            catch {
                // PORT: Python catches KeyError from get_layout_for_entity.
            }
        }
        const processSubEntities = entity.processSubEntities;
        if (processSubEntities) {
            processSubEntities.call(entity, (e) => unbind(e));
        }
        doc.entitydb.discard(entity);
        entity.doc = null;
    }
}
/** Returns true if `entity` is bound to DXF document `doc`. */
export function isBound(entity, doc) {
    if (!entity.isAlive) {
        return false;
    }
    if (entity.isVirtual || entity.doc !== doc) {
        return false;
    }
    if (!doc.entitydb) {
        throw new Error("Missing entity database.");
    }
    return doc.entitydb.has(entity.dxf.handle);
}
