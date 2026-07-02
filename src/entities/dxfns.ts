// Copyright (c) 2020-2025, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfns.py — `DXFNamespace` (the per-entity DXF attribute
// namespace, `entity.dxf`) and `SubclassProcessor` (tag → namespace loader).
// See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT — DXFNamespace as a JavaScript Proxy
// ----------------------------------------------------------------------------
// Upstream `DXFNamespace` uses `self.__dict__` as the DXF attribute store and
// overrides `__getattr__` / `__setattr__` / `__delattr__` so that
// `entity.dxf.color`, `entity.dxf.layer = "x"` and `del entity.dxf.layer` run
// through the DXFAttr validator/fixer/callback pipeline. TypeScript has no
// attribute hooks, so `new DXFNamespace(processor, entity)` returns a `Proxy`
// wrapping a plain `DXFNamespace` instance (the "raw target"):
//
//   - The raw target's OWN enumerable properties are exactly the Python
//     `__dict__` contents: `_entity` plus every set DXF attribute value.
//   - Methods and the `dxftype` / `dxfattribs` getters live on the prototype.
//   - `get` trap  = normal lookup (own value / prototype member) else Python
//     `__getattr__` (callback value → DXFAttr default → DXFAttributeError).
//   - `set` trap  = Python `__setattr__` (callback dispatch, else castValue →
//     isValidValue → fixer-or-DXFValueError → raw store, then SETTER_EVENTS).
//   - `deleteProperty` trap = Python `__delattr__`.
//
// Because a constructor that returns an object replaces `this`, `new
// DXFNamespace(...)` evaluates to the Proxy; `instanceof DXFNamespace` still
// holds (the Proxy forwards `getPrototypeOf` to the target, a real instance).
// Methods are always reached THROUGH the proxy, so their `this` is the proxy;
// they recover the raw target via the private `RAW` symbol (`rawTarget(this)`)
// for raw reads/writes that must bypass the traps (rewire / unprotectedSet /
// copy / __dict__ iteration), exactly like upstream's `self.__dict__[...]`.
//
// INVARIANT (see NOTES_PHASE3.md): no DXFAttr name may collide with a namespace
// method/getter name — otherwise `entity.dxf.<name>` would return the method
// instead of the attribute value. `new DXFNamespace(_, entity)` asserts this
// against the entity's DXFATTRIBS (dev-time, cached per DXFATTRIBS object).
// ============================================================================

import { options } from "../options.js";
import {
  DXF12,
  DXFError,
  DXFValueError,
  DXFAttributeError,
} from "../lldxf/const.js";
import { XType, DXFAttributes, DXFAttr } from "../lldxf/attributes.js";
import { castValue, dxftag, DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { ExtendedTags } from "../lldxf/extendedtags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { Vec2, Vec3 } from "../math/index.js";

// PORT: `ERR_INVALID_DXF_ATTRIB` / `ERR_DXF_ATTRIB_NOT_EXITS` format strings.
function errInvalidDxfAttrib(name: string, dxftype: string): string {
  return `Invalid DXF attribute "${name}" for entity ${dxftype}`;
}
function errDxfAttribNotExist(name: string): string {
  return `DXF attribute "${name}" does not exist`;
}

// PORT: Python `logging.getLogger("ezdxf")` — no ported test observes log
// output, so these are no-ops (kept for parity and future wiring).
function loggerDebug(_msg: string): void {
  /* no-op */
}
function loggerInfo(_msg: string): void {
  /* no-op */
}

// supported event handler called by setting DXF attributes.
// PORT: upstream maps to Python method names ("on_layer_change"); here to the
// camelCase method names the entity is expected to implement (see
// `NamespaceEntity`).
export const SETTER_EVENTS: Readonly<Record<string, string>> = {
  layer: "onLayerChange",
  linetype: "onLinetypeChange",
  style: "onStyleChange",
  dimstyle: "onDimstyleChange",
};

export const EXCLUDE_FROM_UPDATE: ReadonlySet<string> = new Set([
  "_entity",
  "handle",
  "owner",
]);

/**
 * Structural interface for the entity a {@link DXFNamespace} is bound to.
 *
 * PORT: `dxfentity.ts` (a later wave) does not exist yet; this is the minimal
 * surface `dxfns.py` touches on `self._entity`. The real `DXFEntity` class must
 * satisfy it — `DXFTYPE` / `DXFATTRIBS` must be readable at instance level
 * (Python reads the class attributes via normal instance lookup), and the
 * optional `on*Change` hooks are the SETTER_EVENTS handlers.
 */
export interface NamespaceEntity {
  /** DXF entity type, e.g. "LINE". */
  DXFTYPE: string;
  /** DXF attribute definitions. */
  DXFATTRIBS: DXFAttributes;
  /** Returns the DXF entity type. */
  dxftype(): string;
  onLayerChange?(value: unknown): void;
  onLinetypeChange?(value: unknown): void;
  onStyleChange?(value: unknown): void;
  onDimstyleChange?(value: unknown): void;
}

// Private key exposing the raw target through the proxy's get trap.
const RAW: unique symbol = Symbol("DXFNamespace.raw");

// --- raw-target helpers (operate on the plain instance, never the proxy) -----

function rawTarget(ns: DXFNamespace): DXFNamespace {
  return (ns as unknown as { [RAW]: DXFNamespace })[RAW];
}

function entityOf(target: DXFNamespace): NamespaceEntity | null | undefined {
  return target._entity as NamespaceEntity | null | undefined;
}

function dxfattribsOf(target: DXFNamespace): DXFAttributes {
  return (target._entity as NamespaceEntity).DXFATTRIBS;
}

function dxftypeOf(target: DXFNamespace): string {
  return (target._entity as NamespaceEntity).DXFTYPE;
}

function nsHasattr(target: DXFNamespace, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(target, key);
}

// PORT: the inner `entity()` helper of `__setattr__` — a "TYPE(#handle)" tag for
// log/exception messages; the namespace may not be attached to an entity yet.
function entityStr(target: DXFNamespace): string {
  const handle = nsGet(target, "handle", null);
  const ent = entityOf(target);
  if (ent) {
    return `${ent.dxftype()}(#${handle})`;
  }
  return `#${handle}`;
}

// PORT: the inner `check()` helper of `__setattr__`.
function check(
  target: DXFNamespace,
  attribDef: DXFAttr,
  key: string,
  value: unknown,
): unknown {
  let v = castValue(attribDef.code, value);
  if (!attribDef.isValidValue(v)) {
    if (attribDef.fixer) {
      v = attribDef.fixer(v);
      loggerDebug(
        `Fixed invalid attribute "${key}" in entity ${entityStr(target)} to "${String(v)}".`,
      );
    } else {
      throw new DXFValueError(
        `Invalid value ${String(v)} for attribute "${key}" in entity ${entityStr(target)}.`,
      );
    }
  }
  return v;
}

// PORT: Python `__getattr__` — called when normal lookup fails.
function getattrFallback(target: DXFNamespace, key: string): unknown {
  const attribDef = dxfattribsOf(target).get(key);
  if (attribDef) {
    if (attribDef.xtype === XType.callback) {
      return attribDef.getCallbackValue(entityOf(target));
    }
    return attribDef.default;
  }
  throw new DXFAttributeError(errInvalidDxfAttrib(key, dxftypeOf(target)));
}

// PORT: Python `__setattr__`.
function setAttribute(target: DXFNamespace, key: string, value: unknown): void {
  const attribDef = dxfattribsOf(target).get(key);
  if (attribDef) {
    if (attribDef.xtype === XType.callback) {
      attribDef.setCallbackValue(entityOf(target), value);
    } else {
      target[key] = check(target, attribDef, key, value);
    }
  } else {
    throw new DXFAttributeError(errInvalidDxfAttrib(key, dxftypeOf(target)));
  }

  if (key in SETTER_EVENTS) {
    const handlerName = SETTER_EVENTS[key]!;
    const ent = entityOf(target);
    const handler = ent
      ? (ent as unknown as Record<string, unknown>)[handlerName]
      : undefined;
    if (typeof handler === "function") {
      (handler as (v: unknown) => void).call(ent, value);
    }
  }
}

// PORT: Python `__delattr__`.
function delAttribute(target: DXFNamespace, key: string): boolean {
  if (nsHasattr(target, key)) {
    delete target[key];
    return true;
  }
  throw new DXFAttributeError(errDxfAttribNotExist(key));
}

// PORT: the `get()` method (returns the given default, not the DXF default).
function nsGet(target: DXFNamespace, key: string, def: unknown): unknown {
  // callback values should not exist as attribute in the raw store
  if (nsHasattr(target, key)) {
    return target[key];
  }
  const attribDef = dxfattribsOf(target).get(key);
  if (attribDef) {
    if (attribDef.xtype === XType.callback) {
      return attribDef.getCallbackValue(entityOf(target));
    }
    return def;
  }
  throw new DXFAttributeError(errInvalidDxfAttrib(key, dxftypeOf(target)));
}

// PORT: `default == value` for the optional-equals-default export skip. Handles
// the vector defaults (NULLVEC / Z_AXIS) used by point attributes.
function pyEquals(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a instanceof Vec3 && (b instanceof Vec3 || Array.isArray(b))) {
    return a.isEqual(b as Vec3 | number[]);
  }
  if (b instanceof Vec3 && Array.isArray(a)) {
    return b.isEqual(a as number[]);
  }
  return false;
}

// PORT: `len(value)` for the point2d truncation branch of `_export_group_codes`.
function pointLen(v: unknown): number {
  if (v instanceof Vec3) return 3;
  if (v instanceof Vec2) return 2;
  if (Array.isArray(v)) return v.length;
  return (v as { length?: number })?.length ?? 0;
}

// --- proxy handler -----------------------------------------------------------

const handler: ProxyHandler<DXFNamespace> = {
  get(target, key, receiver) {
    if (key === RAW) return target;
    if (typeof key === "symbol") {
      return Reflect.get(target, key, receiver);
    }
    // Python normal lookup first: own value (incl. _entity) or prototype member
    // (method / getter). `__getattr__` runs only when that fails.
    if (key in target) {
      return Reflect.get(target, key, receiver);
    }
    return getattrFallback(target, key);
  },
  set(target, key, value, receiver) {
    if (typeof key === "symbol") {
      return Reflect.set(target, key, value, receiver);
    }
    setAttribute(target, key, value);
    return true;
  },
  deleteProperty(target, key) {
    if (typeof key === "symbol") {
      return Reflect.deleteProperty(target, key);
    }
    return delAttribute(target, key);
  },
};

// --- dev-time invariant: DXFAttr names must not collide with method names ----

let reservedNames: ReadonlySet<string> | null = null;
function reservedNameSet(): ReadonlySet<string> {
  if (reservedNames === null) {
    const names = new Set(
      Object.getOwnPropertyNames(DXFNamespace.prototype).filter(
        (n) => n !== "constructor",
      ),
    );
    names.add("_entity");
    reservedNames = names;
  }
  return reservedNames;
}

const invariantChecked = new WeakSet<DXFAttributes>();
function assertNoReservedCollision(dxfattribs: DXFAttributes): void {
  if (invariantChecked.has(dxfattribs)) return;
  for (const name of reservedNameSet()) {
    if (dxfattribs.has(name)) {
      throw new Error(
        `DXFNamespace invariant violated: DXF attribute "${name}" collides ` +
          `with a DXFNamespace method/property name.`,
      );
    }
  }
  invariantChecked.add(dxfattribs);
}

/**
 * Manages all named DXF attributes of an entity (`entity.dxf`).
 *
 * The namespace can only contain immutable objects: string, int, float, bool,
 * Vec3. Because of the immutability, copy and deepcopy are the same.
 *
 * (internal class)
 */
export class DXFNamespace {
  // Dynamic DXF attribute storage/access — the raw target's own properties are
  // `_entity` plus the set DXF attribute values (Python `self.__dict__`).
  [key: string]: any;

  constructor(processor?: SubclassProcessor, entity?: NamespaceEntity) {
    if (entity) {
      assertNoReservedCollision(entity.DXFATTRIBS);
    }
    const proxy: DXFNamespace = new Proxy(this, handler);
    if (processor) {
      const baseClass = processor.baseClass;
      const handleCode = baseClass[0]!.value === "DIMSTYLE" ? 105 : 5;
      // CLASS entities have no handle. TABLE entities have no handle if loaded
      // from a DXF R12 file. Owner tag is None if loaded from a DXF R12 file.
      let handle: unknown = null;
      let owner: unknown = null;
      for (const tag of baseClass) {
        const groupCode = tag.code;
        if (groupCode === handleCode) {
          handle = tag.value;
          if (owner) break;
        } else if (groupCode === 330) {
          owner = tag.value;
          if (handle) break;
        }
      }
      proxy.rewire(
        entity,
        handle as string | null,
        owner as string | null,
      );
    } else {
      proxy.resetHandles();
      proxy.rewire(entity);
    }
    return proxy;
  }

  /** PORT: `copy(entity)` — clones the raw store, then rewires to `entity`. */
  copy(entity: NamespaceEntity): DXFNamespace {
    const source = rawTarget(this);
    const namespace = new DXFNamespace();
    const target = rawTarget(namespace);
    for (const k of Object.keys(source)) {
      target[k] = source[k];
    }
    namespace.rewire(entity);
    return namespace;
  }

  /**
   * PORT: Python `__deepcopy__` — the namespace holds only immutable values, so
   * deepcopy is the same as `copy(self._entity)`. Exposed as a method because
   * JavaScript has no deepcopy operator.
   */
  deepcopy(): DXFNamespace {
    return this.copy(entityOf(rawTarget(this)) as NamespaceEntity);
  }

  /** Reset handle and owner to null. */
  resetHandles(): void {
    const target = rawTarget(this);
    target.handle = null;
    target.owner = null;
  }

  /**
   * Rewire DXF namespace with parent entity. Raw writes bypass the set trap.
   *
   * @param entity new associated entity
   * @param handle new handle or null
   * @param owner new entity owner handle or null
   */
  rewire(
    entity?: NamespaceEntity | null,
    handle?: string | null,
    owner?: string | null,
  ): void {
    const target = rawTarget(this);
    // bypass the set trap
    target._entity = entity;
    if (handle != null) {
      target.handle = handle;
    }
    if (owner != null) {
      target.owner = owner;
    }
  }

  /**
   * Returns value of DXF attribute `key` or the given `default` value (not the
   * DXF default value for unset attributes).
   *
   * @throws {DXFAttributeError} attribute `key` is not supported
   */
  get(key: string, def: unknown = null): unknown {
    return nsGet(rawTarget(this), key, def);
  }

  /** Returns the DXF default value for the unset DXF attribute `key`. */
  getDefault(key: string): unknown {
    const value = nsGet(rawTarget(this), key, null);
    return value === null ? this.dxfDefaultValue(key) : value;
  }

  /**
   * Set DXF attribute `key` to `value`.
   *
   * @throws {DXFAttributeError} attribute `key` is not supported
   */
  set(key: string, value: unknown): void {
    setAttribute(rawTarget(this), key, value);
  }

  /**
   * Set DXF attribute `key` to `value` without any validity checks. Used for
   * fast attribute setting without validity checks at loading time.
   *
   * (internal API)
   */
  unprotectedSet(key: string, value: unknown): void {
    rawTarget(this)[key] = value;
  }

  /** Returns all existing DXF attributes, except the DXFEntity back-link. */
  allExistingDxfAttribs(): Record<string, unknown> {
    const target = rawTarget(this);
    const attribs: Record<string, unknown> = {};
    for (const k of Object.keys(target)) {
      attribs[k] = target[k];
    }
    delete attribs["_entity"];
    return attribs;
  }

  /**
   * Update DXF namespace attributes from a plain object.
   *
   * PORT: the entity back-link `_entity` is always excluded; `handle`/`owner`
   * are excluded by default. Python caught `(AttributeError, ValueError)`; here
   * that is a {@link DXFAttributeError}, a {@link DXFValueError} or a native
   * value-conversion `Error` from `castValue` (see {@link isAttributeOrValueError}).
   */
  update(
    dxfattribs: Record<string, unknown>,
    {
      exclude,
      ignoreErrors = false,
    }: { exclude?: Set<string>; ignoreErrors?: boolean } = {},
  ): void {
    const target = rawTarget(this);
    const excludeSet: ReadonlySet<string> =
      exclude === undefined
        ? EXCLUDE_FROM_UPDATE
        : new Set<string>(["_entity", ...exclude]);

    for (const [k, v] of Object.entries(dxfattribs)) {
      if (!excludeSet.has(k)) {
        try {
          setAttribute(target, k, v);
        } catch (e) {
          if (!isAttributeOrValueError(e)) throw e;
          if (!ignoreErrors) throw e;
        }
      }
    }
  }

  /** Delete DXF attribute `key` silently without any exception. */
  discard(key: string): void {
    delete rawTarget(this)[key];
  }

  /**
   * Returns true if DXF attribute `key` is supported else false. Does not check
   * whether the attribute really exists, nor whether the document's DXF version
   * supports it.
   */
  isSupported(key: string): boolean {
    return dxfattribsOf(rawTarget(this)).has(key);
  }

  /** Returns true if attribute `key` really exists else false. */
  hasattr(key: string): boolean {
    return nsHasattr(rawTarget(this), key);
  }

  /** Returns the DXF entity type. */
  get dxftype(): string {
    return dxftypeOf(rawTarget(this));
  }

  /** Returns the DXF attribute definition. */
  get dxfattribs(): DXFAttributes {
    return dxfattribsOf(rawTarget(this));
  }

  /** Returns the default value as defined in the DXF standard. */
  dxfDefaultValue(key: string): unknown {
    const attrib = dxfattribsOf(rawTarget(this)).get(key);
    return attrib ? attrib.default : undefined;
  }

  /**
   * Exports DXF attribute(s) by `tagwriter`. Non-optional attributes are forced;
   * optional tags are only written if different to the default value. The DXF
   * version check is always on.
   *
   * @param attribs a DXF attribute name or an iterable of names
   */
  exportDxfAttribs(
    tagwriter: AbstractTagWriter,
    attribs: string | Iterable<string>,
  ): void {
    if (typeof attribs === "string") {
      this.exportDxfAttributeOptional(tagwriter, attribs);
    } else {
      for (const name of attribs) {
        this.exportDxfAttributeOptional(tagwriter, name);
      }
    }
  }

  // PORT: `_export_dxf_attribute_optional`.
  private exportDxfAttributeOptional(
    tagwriter: AbstractTagWriter,
    name: string,
  ): void {
    const target = rawTarget(this);
    const attrib = dxfattribsOf(target).get(name);
    if (attrib === undefined) {
      throw new DXFAttributeError(errInvalidDxfAttrib(name, dxftypeOf(target)));
    }

    const optional = attrib.optional;
    const def = attrib.default;
    let value = nsGet(target, name, null);

    // Force default value e.g. layer
    if (value === null && !optional) {
      // default value can be None!
      value = def;
    }

    if (value === null || value === undefined) {
      loggerDebug(
        `DXF attribute '${name}' not written because its a None value.`,
      );
      return;
    }

    // Do not write explicit optional attribs if equal to the default value
    if (
      optional &&
      !tagwriter.forceOptional &&
      def !== null &&
      def !== undefined &&
      pyEquals(def, value)
    ) {
      return;
    }
    exportGroupCodes(tagwriter, attrib, value);
  }

  /**
   * Exports DXF attribute `name` by `tagwriter` if it exists and is not None;
   * the optional flag is ignored. No default value is written if the attribute
   * doesn't exist — do not use for required attributes (e.g. layer)!
   */
  exportDxfAttributeIfExists(
    tagwriter: AbstractTagWriter,
    name: string,
  ): void {
    const target = rawTarget(this);
    if (!nsHasattr(target, name)) {
      return;
    }
    const attrib = dxfattribsOf(target).get(name);
    if (attrib === undefined) {
      throw new Error(
        `existing DXF attribute '${name}' has no definition class - internal error`,
      );
    }
    const value = nsGet(target, name, null);
    if (value === null || value === undefined) {
      loggerDebug(
        `DXF attribute '${name}' not written because its a None value.`,
      );
      return;
    }
    exportGroupCodes(tagwriter, attrib, value);
  }
}

// PORT: Python `update()` caught `(AttributeError, ValueError)`. Maps to:
//  - DXFAttributeError (≙ AttributeError)
//  - DXFValueError (≙ ValueError from the no-fixer branch)
//  - a native `Error` from `castValue` (Python's `int()/float()` ValueError,
//    which per CONVENTIONS.md becomes a native Error outside a DXF context).
// Other DXFError subclasses, TypeError and RangeError propagate, as in Python.
function isAttributeOrValueError(e: unknown): boolean {
  if (e instanceof DXFAttributeError) return true;
  if (e instanceof DXFValueError) return true;
  if (e instanceof TypeError || e instanceof RangeError) return false;
  if (e instanceof DXFError) return false;
  return e instanceof Error;
}

// PORT: module-level `_export_group_codes`.
function exportGroupCodes(
  tagwriter: AbstractTagWriter,
  attrib: DXFAttr,
  value: unknown,
): void {
  // Do not write the attribute if the export DXF version is lower than the
  // minimal required DXF version for the attribute.
  if (tagwriter.dxfversion < attrib.dxfversion) {
    return;
  }

  let v = value;
  // For explicit 2D points export only x- and y-coordinates.
  if (attrib.xtype === XType.point2d && pointLen(v) > 2) {
    if (
      v instanceof Vec3 ||
      v instanceof Vec2 ||
      (v != null &&
        typeof v === "object" &&
        "x" in (v as object) &&
        "y" in (v as object))
    ) {
      v = [(v as { x: number }).x, (v as { y: number }).y];
    } else {
      v = (v as unknown[]).slice(0, 2);
    }
  }

  if (typeof v === "string") {
    if (v.includes("\n")) {
      throw new Error("AssertionError: line break '\\n' not allowed");
    }
    if (v.includes("\r")) {
      throw new Error("AssertionError: line break '\\r' not allowed");
    }
  }
  const tag = dxftag(attrib.code, v);
  tagwriter.writeTag(tag);
}

export const BASE_CLASS_CODES: ReadonlySet<number> = new Set([0, 5, 102, 330]);

/**
 * Helper class for loading tags into entities. (internal class)
 */
export class SubclassProcessor {
  subclasses: Tags[];
  embeddedObjects: Tags[];
  dxfversion: string | undefined;
  // DXF R12 and prior have no subclass marker system: all tags of an entity in
  // one flat list. Later DXF versions have at least 2 subclasses (base_class and
  // AcDbEntity). Exception: CLASS has one subclass and no subclass marker,
  // handled as a DXF R12 entity.
  r12: boolean;
  name: string;
  handle: string;

  constructor(tags: ExtendedTags, dxfversion?: string) {
    if (tags.subclasses.length === 0) {
      throw new Error("Invalid tags.");
    }
    this.subclasses = [...tags.subclasses]; // copy subclasses
    this.embeddedObjects = tags.embeddedObjects ?? [];
    this.dxfversion = dxfversion;
    this.r12 = dxfversion === DXF12 || this.subclasses.length === 1;
    this.name = tags.dxftype();
    try {
      this.handle = tags.getHandle();
    } catch (e) {
      if (e instanceof DXFValueError) {
        this.handle = "<?>";
      } else {
        throw e;
      }
    }
  }

  get baseClass(): Tags {
    return this.subclasses[0]!;
  }

  logUnprocessedTags(
    unprocessedTags: Iterable<DXFTag>,
    subclass = "<?>",
    handle?: string | null,
  ): void {
    if (options.logUnprocessedTags) {
      for (const tag of unprocessedTags) {
        let entity = "";
        if (handle) {
          entity = ` in entity #${handle}`;
        }
        loggerInfo(`ignored ${tag.toString()} in subclass ${subclass}${entity}`);
      }
    }
  }

  findSubclass(name: string): Tags | undefined {
    for (const subclass of this.subclasses) {
      if (subclass.length && subclass[0]!.value === name) {
        return subclass;
      }
    }
    return undefined;
  }

  subclassByIndex(index: number): Tags | undefined {
    // PORT: Python `self.subclasses[index]` supports negative indices.
    const i = index < 0 ? this.subclasses.length + index : index;
    return this.subclasses[i] ?? undefined;
  }

  detectImplementationVersion(
    subclassIndex: number,
    groupCode: number,
    def: number,
  ): number {
    const subclass = this.subclassByIndex(subclassIndex);
    if (subclass && subclass.length > 1) {
      // the version tag has to be the 2nd tag after the subclass marker
      const tag = subclass[1]!;
      if (tag.code === groupCode) {
        return tag.value as number;
      }
    }
    return def;
  }

  /**
   * Load DXF attributes into the DXF namespace and return the unprocessed tags
   * without the leading subclass marker (100, AcDb...). Bypasses the DXF
   * attribute validity checks.
   *
   * @param dxf entity DXF namespace
   * @param groupCodeMapping group code → DXF attribute name mapping; callback
   *   attributes are marked with a leading "*"
   * @param subclass subclass by index, by name or as Tags()
   */
  fastLoadDxfattribs(
    dxf: DXFNamespace,
    groupCodeMapping: ReadonlyMap<number, string | string[]>,
    subclass: number | string | Tags,
    { recover = false, log = true }: { recover?: boolean; log?: boolean } = {},
  ): Tags {
    let tags: Tags | undefined;
    if (this.r12) {
      tags = this.subclasses[0];
    } else if (typeof subclass === "number") {
      tags = this.subclassByIndex(subclass);
    } else if (typeof subclass === "string") {
      tags = this.findSubclass(subclass);
    } else {
      tags = subclass;
    }

    const unprocessedTags = new Tags();
    if (tags === undefined || tags.length === 0) {
      return unprocessedTags;
    }

    const processedNames = new Set<string>();
    // Ignore (100, "AcDb...") or (0, "ENTITY") tag in case of DXF R12
    const start = tags[0]!.code === 0 || tags[0]!.code === 100 ? 1 : 0;
    for (let i = start; i < tags.length; i++) {
      const tag = tags[i]!;
      let name = groupCodeMapping.get(tag.code) as
        | string
        | string[]
        | undefined;
      if (Array.isArray(name)) {
        // process group code duplicates: names are processed in the order of
        // their definition. If all existing attrib names are used, treat this
        // tag like an unprocessed tag.
        const names = name;
        let picked: string | undefined = undefined;
        for (const candidate of names) {
          if (!processedNames.has(candidate)) {
            picked = candidate;
            processedNames.add(candidate);
            break;
          }
        }
        name = picked;
      }
      if (name) {
        // Ignore callback attributes and group codes explicitly marked "*IGNORE"
        if (name[0] !== "*") {
          dxf.unprotectedSet(name, castValue(tag.code, tag.value));
        }
      } else {
        unprocessedTags.push(tag);
      }
    }

    if (this.r12) {
      // R12 always has unprocessed tags: all tags are in one subclass and one
      // subclass definition never covers all tags (e.g. handle is processed in
      // DXFEntity, so it is an unprocessed tag in AcDbEntity).
      return unprocessedTags;
    }

    // Only DXF R13+
    let result: Tags = unprocessedTags;
    if (recover && result.length) {
      result = recoverGraphicAttributes(result, dxf);
    }
    if (result.length && log) {
      // First tag is the subclass specifier (100, "AcDb...")
      const scName = tags[0]!.value as string;
      this.logUnprocessedTags(
        result,
        scName,
        dxf.get("handle") as string | null,
      );
    }
    return result;
  }

  /**
   * It is valid to mix up the base class with the AcDbEntity class. This method
   * appends all non-base-class group codes to the AcDbEntity class.
   */
  appendBaseClassToAcdbEntity(): void {
    // This is only needed for DXFEntity, so applying this method automatically
    // to all entities is a waste of runtime -> DXFGraphic.load_dxf_attribs().
    if (this.r12) {
      return;
    }
    const acdbEntityTags = this.subclasses[1]!;
    if (acdbEntityTags[0]!.isEqual([100, "AcDbEntity"])) {
      for (const tag of this.subclasses[0]!) {
        if (!BASE_CLASS_CODES.has(tag.code)) {
          acdbEntityTags.push(tag);
        }
      }
    }
  }

  /**
   * Load DXF attributes from all subclasses into the DXF namespace.
   *
   * Cannot handle the same group code in different subclasses, does not remove
   * processed tags or log unprocessed tags and bypasses the DXF attribute
   * validity checks. Works only for simple entities with unique group codes in
   * all subclasses. The recover mode for graphical attributes is automatically
   * included.
   *
   * @param dxf entity DXF namespace
   * @param groupCodeMapping group code → name mapping for all DXF attributes
   *   from all subclasses; callback attributes are marked with a leading "*"
   */
  simpleDxfattribsLoader(
    dxf: DXFNamespace,
    groupCodeMapping: ReadonlyMap<number, string>,
  ): void {
    for (const subclass of this.subclasses) {
      for (const tag of subclass) {
        const name = groupCodeMapping.get(tag.code);
        if (typeof name === "string" && !name.startsWith("*")) {
          dxf.unprotectedSet(name, castValue(tag.code, tag.value));
        }
      }
    }
  }
}

export const GRAPHIC_ATTRIBUTES_TO_RECOVER: ReadonlyMap<number, string> =
  new Map([
    [8, "layer"],
    [6, "linetype"],
    [62, "color"],
    [67, "paperspace"],
    [370, "lineweight"],
    [48, "ltscale"],
    [60, "invisible"],
    [420, "true_color"],
    [430, "color_name"],
    [440, "transparency"],
    [284, "shadow_mode"],
    [347, "material_handle"],
    [348, "visualstyle_handle"],
    [380, "plotstyle_enum"],
    [390, "plotstyle_handle"],
  ]);

export function recoverGraphicAttributes(tags: Tags, dxf: DXFNamespace): Tags {
  const unprocessedTags = new Tags();
  for (const tag of tags) {
    const attribName = GRAPHIC_ATTRIBUTES_TO_RECOVER.get(tag.code);
    // Don't know if the unprocessed tag is really a misplaced tag, so check if
    // the attribute already exists!
    if (attribName !== undefined && !dxf.hasattr(attribName)) {
      dxf.set(attribName, tag.value);
    } else {
      unprocessedTags.push(tag);
    }
  }
  return unprocessedTags;
}
