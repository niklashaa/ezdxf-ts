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

import type { DXFEntity } from "./dxfentity.js";

// --- structural phase-4 surfaces --------------------------------------------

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
  // The remaining members (objects / layouts) are only reached by the
  // extension-dict and unbind branches, which are phase-4 territory.
  objects?: { addObject(o: unknown): void };
  layouts?: {
    getLayoutForEntity(entity: DXFEntity): { unlinkEntity(entity: DXFEntity): void };
  };
}

// Stores all registered classes:
export const ENTITY_CLASSES = new Map<string, typeof DXFEntity>();
// Set via setDefaultClass() (mirrors @set_default_class):
let DEFAULT_CLASS: typeof DXFEntity | undefined = undefined;

export function setDefaultClass(cls: typeof DXFEntity): typeof DXFEntity {
  DEFAULT_CLASS = cls;
  return cls;
}

export function replaceEntity(cls: typeof DXFEntity): typeof DXFEntity {
  const name = cls.DXFTYPE;
  ENTITY_CLASSES.set(name, cls);
  return cls;
}

export function registerEntity(cls: typeof DXFEntity): typeof DXFEntity {
  const name = cls.DXFTYPE;
  if (ENTITY_CLASSES.has(name)) {
    throw new TypeError(`Double registration for DXF type ${name}.`);
  }
  ENTITY_CLASSES.set(name, cls);
  return cls;
}

/** Returns the registered class for `dxftype` (the default class if unknown). */
export function cls(dxftype: string): typeof DXFEntity {
  // DEFAULT_CLASS is not undefined at runtime (set at end of dxfentity.ts).
  return ENTITY_CLASSES.get(dxftype) ?? (DEFAULT_CLASS as typeof DXFEntity);
}

/** Create a new entity; does not require an instantiated DXF document. */
function newEntity(
  dxftype: string,
  dxfattribs?: Record<string, unknown>,
  doc?: DrawingLike | null,
): DXFEntity {
  const entity = cls(dxftype).new({
    handle: null,
    owner: null,
    dxfattribs,
    doc: doc ?? null,
  });
  const cast = (entity as unknown as { cast?: () => DXFEntity }).cast;
  return typeof cast === "function" ? cast.call(entity) : entity;
}
export { newEntity as new };

export function createDbEntry(
  dxftype: string,
  dxfattribs: Record<string, unknown> | undefined,
  doc: DrawingLike,
): DXFEntity {
  const entity = newEntity(dxftype, dxfattribs);
  bind(entity, doc);
  return entity;
}

// PORT: `load` needs `ExtendedTags`; imported as a value here (leaf module).
import { ExtendedTags } from "../lldxf/extendedtags.js";

export function load(tags: ExtendedTags, doc?: DrawingLike | null): DXFEntity {
  const entity = cls(tags.dxftype()).load(tags, doc ?? null);
  const cast = (entity as unknown as { cast?: () => DXFEntity }).cast;
  return typeof cast === "function" ? cast.call(entity) : entity;
}

/**
 * Bind `entity` to the DXF document `doc`.
 *
 * The bind process stores the DXF `entity` in the entity database of the DXF
 * document.
 */
export function bind(entity: DXFEntity, doc: DrawingLike): void {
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
        xdict.updateOwner(entity.dxf.handle as string);
        const dictionary = xdict.dictionary as unknown as DXFEntity;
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
export function unbind(entity: DXFEntity): void {
  if (entity.isAlive && !entity.isVirtual) {
    const doc = entity.doc as DrawingLike;
    if (entity.dxf.owner != null) {
      try {
        const layout = doc.layouts?.getLayoutForEntity(entity);
        layout?.unlinkEntity(entity);
      } catch {
        // PORT: Python catches KeyError from get_layout_for_entity.
      }
    }

    const processSubEntities = (
      entity as unknown as { processSubEntities?: (fn: (e: DXFEntity) => void) => void }
    ).processSubEntities;
    if (processSubEntities) {
      processSubEntities.call(entity, (e: DXFEntity) => unbind(e));
    }

    doc.entitydb.discard(entity);
    entity.doc = null;
  }
}

/** Returns true if `entity` is bound to DXF document `doc`. */
export function isBound(entity: DXFEntity, doc: DrawingLike): boolean {
  if (!entity.isAlive) {
    return false;
  }
  if (entity.isVirtual || entity.doc !== doc) {
    return false;
  }
  if (!doc.entitydb) {
    throw new Error("Missing entity database.");
  }
  return doc.entitydb.has(entity.dxf.handle as string | null);
}
