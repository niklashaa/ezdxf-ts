// Copyright (c) 2011-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/attributes.py — the DXF attribute definition system:
// `XType`, `DXFAttr` (attribute metadata), `DefSubclass`, `DXFAttributes`
// (subclass registry + lookup) and the `group_code_mapping` helpers.
// See CONVENTIONS.md.
//
// PORT — descriptor → metadata: upstream `DXFAttr` is a Python *data descriptor*
// (`entity.dxf.color` reads/writes go through `__get__`/`__set__` on the
// attribute definition bound to an entity's DXF namespace). TypeScript has no
// descriptor protocol, so `DXFAttr` here is a plain immutable metadata object:
// it carries all attribute fields plus the validator/fixer/callback hooks and
// answers the same query API. The get/set-through-an-entity-instance behaviour
// is deferred to the future `DXFNamespace` implementation (phase 3); the
// `getCallbackValue` / `setCallbackValue` helpers below are the callback part of
// that machinery, ported here but only exercised once entities exist.
//
// PORT — `copy.copy(dxfattrib)` (used to build alias attributes) → an explicit
// `clone()` method performing the same shallow field copy.

import { DXFAttributeError, DXF12 } from "./const.js";

/**
 * A DXF subclass definition: an optional subclass marker name plus its ordered
 * map of attribute-name → `DXFAttr`.
 *
 * PORT: Python `NamedTuple(name, attribs)` → a small immutable class. The
 * attribute map is a plain object (mirroring the upstream `dict` literal); its
 * keys are attribute identifiers (never integer-like), so JS preserves the
 * upstream insertion order that `groupCodeMapping` depends on.
 */
export class DefSubclass {
  readonly name: string | null;
  readonly attribs: Record<string, DXFAttr>;

  constructor(name: string | null, attribs: Record<string, DXFAttr>) {
    this.name = name;
    this.attribs = attribs;
  }
}

export const VIRTUAL_TAG = -666;

/** Extended Attribute Types. */
export enum XType {
  point2d = 1, // 2D points only
  point3d = 2, // 3D points only
  any_point = 3, // 2D or 3D points
  callback = 4, // callback attribute
}

export type ValidatorFn = (value: unknown) => boolean;
export type FixerFn = (value: unknown) => unknown;

// Unique object as marker — passing this as the `fixer` makes the attribute's
// fixer return its `default` value.
// PORT: Python `RETURN_DEFAULT = cast(ReturnDefault, object())` → a unique
// symbol sentinel.
export const RETURN_DEFAULT: unique symbol = Symbol("RETURN_DEFAULT");
export type ReturnDefault = typeof RETURN_DEFAULT;

/** Constructor options for {@link DXFAttr} (everything except the group code). */
export interface DXFAttrOptions {
  xtype?: XType;
  default?: unknown;
  optional?: boolean;
  dxfversion?: string;
  getter?: string;
  setter?: string;
  alias?: string;
  validator?: ValidatorFn;
  fixer?: FixerFn | ReturnDefault;
}

/**
 * Represents a DXF attribute for a DXF entity, accessible by the DXF namespace
 * `DXFEntity.dxf` like `entity.dxf.color = 7`. These definitions are immutable
 * by design (not by implementation).
 *
 * Extended Attribute Types
 * ------------------------
 * - XType.point2d:   2D points only
 * - XType.point3d:   3D point only
 * - XType.any_point: mixed 2D/3D point
 * - XType.callback:  Calls getCallbackValue(entity) to get the value of DXF
 *   attribute 'name', and calls setCallbackValue(entity, value) to set it.
 *
 * See example definition: ezdxf.entities.dxfgfx.acdb_entity.
 */
export class DXFAttr {
  /** Attribute name, set by {@link DXFAttributes} construction. */
  name: string;

  /** DXF group code. */
  code: number;

  /** Extended attribute type. */
  xtype: XType | undefined;

  /** DXF default value. */
  default: unknown;

  /**
   * If true, this attribute is exported to DXF files only if the given value
   * differs from the default value.
   */
  optional: boolean;

  /**
   * Valid for all DXF versions starting from the specified DXF version, default
   * is DXF12 = 'AC1009'.
   */
  dxfversion: string;

  /** DXF entity getter method name for callback attributes. */
  getter: string;

  /** DXF entity setter method name for callback attributes. */
  setter: string;

  /** Alternative name for this attribute. */
  alias: string;

  /**
   * Returns true if given value is valid - the validator should be as fast as
   * possible!
   */
  validator: ValidatorFn | undefined;

  /**
   * Returns a fixed value for invalid attributes; the fixer is called only if
   * the validator returns false.
   */
  fixer: FixerFn | undefined;

  constructor(code: number, options: DXFAttrOptions = {}) {
    this.name = "";
    this.code = code;
    this.xtype = options.xtype;
    this.default = options.default;
    this.optional = options.optional ?? false;
    this.dxfversion = options.dxfversion ?? DXF12;
    this.getter = options.getter ?? "";
    this.setter = options.setter ?? "";
    this.alias = options.alias ?? "";
    this.validator = options.validator;

    const fixer = options.fixer;
    if (fixer === RETURN_DEFAULT) {
      this.fixer = this._returnDefault;
    } else {
      // ReturnDefault excluded by the branch above.
      this.fixer = fixer;
    }
  }

  // PORT: bound as an arrow so `clone()` (shallow copy) keeps the same
  // reference and it stays callable standalone, like Python's bound method.
  private _returnDefault = (_x: unknown): unknown => this.default;

  // PORT: Python __str__ was "(name, code)"; __repr__ was "DXFAttr(name, code)".
  // Per CONVENTIONS toString() uses the repr form.
  toString(): string {
    return `DXFAttr(${this.name}, ${this.code})`;
  }

  /**
   * Shallow copy — mirrors Python `copy.copy(dxfattr)`, used to build alias
   * attributes. All field references are copied as-is (including `fixer`).
   */
  clone(): DXFAttr {
    const copy = new DXFAttr(this.code);
    copy.name = this.name;
    copy.xtype = this.xtype;
    copy.default = this.default;
    copy.optional = this.optional;
    copy.dxfversion = this.dxfversion;
    copy.getter = this.getter;
    copy.setter = this.setter;
    copy.alias = this.alias;
    copy.validator = this.validator;
    copy.fixer = this.fixer;
    return copy;
  }

  /**
   * Executes a callback function in `entity` to get a DXF value. The callback
   * function is named by `this.getter`.
   *
   * PORT: entity-callback dispatch; the full descriptor/namespace semantics land
   * in phase 3. Python raised `DXFAttributeError` for both a missing getter
   * method (AttributeError) and a null getter (TypeError); a non-callable lookup
   * here maps to the "invalid getter" message.
   *
   * @throws {DXFAttributeError} getter method does not exist / is not callable.
   */
  getCallbackValue(entity: unknown): unknown {
    const method = (entity as Record<string, unknown>)?.[this.getter];
    if (typeof method !== "function") {
      throw new DXFAttributeError(
        `DXF attribute ${this.name}: invalid getter ${this.getter}.`,
      );
    }
    return (method as (this: unknown) => unknown).call(entity);
  }

  /**
   * Executes a callback function in `entity` to set a DXF value. The callback
   * function is named by `this.setter`.
   *
   * PORT: see {@link getCallbackValue}.
   *
   * @throws {DXFAttributeError} setter method does not exist / is not callable.
   */
  setCallbackValue(entity: unknown, value: unknown): void {
    const method = (entity as Record<string, unknown>)?.[this.setter];
    if (typeof method !== "function") {
      throw new DXFAttributeError(
        `DXF attribute ${this.name}: invalid setter ${this.setter}.`,
      );
    }
    (method as (this: unknown, value: unknown) => void).call(entity, value);
  }

  isValidValue(value: unknown): boolean {
    if (this.validator) {
      return this.validator(value);
    }
    return true;
  }
}

/**
 * Builds a group-code → name mapping for a subclass.
 *
 * - Unique group codes are stored as `code -> name`.
 * - Duplicate group codes are stored as `code -> [name1, name2, ...]`.
 *
 * The order of appearance is important, therefore callback attributes are
 * included too (marked with a leading `*`), but they should not be loaded into
 * the DXF namespace.
 *
 * PORT: Python `dict[int, str | list[str]]` → `Map<number, string | string[]>`
 * (Map guarantees the insertion order upstream relies on).
 */
export function groupCodeMapping(
  subclass: DefSubclass,
  { ignore }: { ignore?: Iterable<number> } = {},
): Map<number, string | string[]> {
  const mapping = new Map<number, string | string[]>();
  for (const [rawName, dxfattrib] of Object.entries(subclass.attribs)) {
    let name = rawName;
    if (dxfattrib.xtype === XType.callback) {
      // Mark callback attributes for special treatment as invalid Python name:
      name = "*" + name;
    }
    const code = dxfattrib.code;
    const existingData = mapping.get(code);
    if (existingData === undefined) {
      mapping.set(code, name);
    } else if (typeof existingData === "string") {
      mapping.set(code, [existingData, name]);
    } else {
      existingData.push(name);
    }
  }

  if (ignore) {
    // Mark these tags as "*IGNORE" to be ignored, but they are not real
    // callbacks! See POLYLINE for example!
    for (const code of ignore) {
      mapping.set(code, "*IGNORE");
    }
  }
  return mapping;
}

/**
 * Merges several unique group-code mappings into one.
 *
 * PORT: Python raised `TypeError` (native, non-DXF context per CONVENTIONS) if a
 * mapping has non-string values or overlapping group codes.
 */
export function mergeGroupCodeMappings(
  ...mappings: ReadonlyMap<number, unknown>[]
): Map<number, string> {
  const merged = new Map<number, string>();
  mappings.forEach((mapping, index) => {
    const msg = `${index}. mapping contains none unique group codes`;
    for (const value of mapping.values()) {
      if (typeof value !== "string") {
        throw new TypeError(msg);
      }
    }
    for (const key of mapping.keys()) {
      if (merged.has(key)) {
        throw new TypeError(msg);
      }
    }
    for (const [key, value] of mapping) {
      merged.set(key, value as string);
    }
  });
  return merged;
}

/**
 * Registry of all `DXFAttr` definitions of an entity, aggregated across its
 * subclass definitions and keyed by attribute name (aliases included).
 */
export class DXFAttributes {
  private _attribs: Map<string, DXFAttr>;

  constructor(...subclassdefs: DefSubclass[]) {
    this._attribs = new Map();
    for (const subclass of subclassdefs) {
      for (const [name, dxfattrib] of Object.entries(subclass.attribs)) {
        dxfattrib.name = name;
        this._attribs.set(name, dxfattrib);
        if (dxfattrib.alias) {
          const alias = dxfattrib.clone();
          alias.name = dxfattrib.alias;
          alias.alias = dxfattrib.name;
          this._attribs.set(dxfattrib.alias, alias);
        }
      }
    }
  }

  // PORT: Python `__contains__` → `has()`.
  has(name: string): boolean {
    return this._attribs.has(name);
  }

  // PORT: Python `dict.get` returning None → returns `undefined`.
  get(key: string): DXFAttr | undefined {
    return this._attribs.get(key);
  }

  /**
   * Yields `[group code, name]` tuples for all attributes with a positive group
   * code, optionally filtered by `func(name)`.
   */
  *buildGroupCodeItems(
    func: (name: string) => boolean = () => true,
  ): Generator<[number, string]> {
    for (const [name, attrib] of this._attribs) {
      if (attrib.code > 0 && func(name)) {
        yield [attrib.code, name];
      }
    }
  }
}
