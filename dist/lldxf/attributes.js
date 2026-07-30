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
    name;
    attribs;
    constructor(name, attribs) {
        this.name = name;
        this.attribs = attribs;
    }
}
export const VIRTUAL_TAG = -666;
/** Extended Attribute Types. */
export var XType;
(function (XType) {
    XType[XType["point2d"] = 1] = "point2d";
    XType[XType["point3d"] = 2] = "point3d";
    XType[XType["any_point"] = 3] = "any_point";
    XType[XType["callback"] = 4] = "callback";
})(XType || (XType = {}));
// Unique object as marker — passing this as the `fixer` makes the attribute's
// fixer return its `default` value.
// PORT: Python `RETURN_DEFAULT = cast(ReturnDefault, object())` → a unique
// symbol sentinel.
export const RETURN_DEFAULT = Symbol("RETURN_DEFAULT");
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
    name;
    /** DXF group code. */
    code;
    /** Extended attribute type. */
    xtype;
    /** DXF default value. */
    default;
    /**
     * If true, this attribute is exported to DXF files only if the given value
     * differs from the default value.
     */
    optional;
    /**
     * Valid for all DXF versions starting from the specified DXF version, default
     * is DXF12 = 'AC1009'.
     */
    dxfversion;
    /** DXF entity getter method name for callback attributes. */
    getter;
    /** DXF entity setter method name for callback attributes. */
    setter;
    /** Alternative name for this attribute. */
    alias;
    /**
     * Returns true if given value is valid - the validator should be as fast as
     * possible!
     */
    validator;
    /**
     * Returns a fixed value for invalid attributes; the fixer is called only if
     * the validator returns false.
     */
    fixer;
    constructor(code, options = {}) {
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
        }
        else {
            // ReturnDefault excluded by the branch above.
            this.fixer = fixer;
        }
    }
    // PORT: bound as an arrow so `clone()` (shallow copy) keeps the same
    // reference and it stays callable standalone, like Python's bound method.
    _returnDefault = (_x) => this.default;
    // PORT: Python __str__ was "(name, code)"; __repr__ was "DXFAttr(name, code)".
    // Per CONVENTIONS toString() uses the repr form.
    toString() {
        return `DXFAttr(${this.name}, ${this.code})`;
    }
    /**
     * Shallow copy — mirrors Python `copy.copy(dxfattr)`, used to build alias
     * attributes. All field references are copied as-is (including `fixer`).
     */
    clone() {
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
    getCallbackValue(entity) {
        const method = entity?.[this.getter];
        if (typeof method !== "function") {
            throw new DXFAttributeError(`DXF attribute ${this.name}: invalid getter ${this.getter}.`);
        }
        return method.call(entity);
    }
    /**
     * Executes a callback function in `entity` to set a DXF value. The callback
     * function is named by `this.setter`.
     *
     * PORT: see {@link getCallbackValue}.
     *
     * @throws {DXFAttributeError} setter method does not exist / is not callable.
     */
    setCallbackValue(entity, value) {
        const method = entity?.[this.setter];
        if (typeof method !== "function") {
            throw new DXFAttributeError(`DXF attribute ${this.name}: invalid setter ${this.setter}.`);
        }
        method.call(entity, value);
    }
    isValidValue(value) {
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
export function groupCodeMapping(subclass, { ignore } = {}) {
    const mapping = new Map();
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
        }
        else if (typeof existingData === "string") {
            mapping.set(code, [existingData, name]);
        }
        else {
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
export function mergeGroupCodeMappings(...mappings) {
    const merged = new Map();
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
            merged.set(key, value);
        }
    });
    return merged;
}
/**
 * Registry of all `DXFAttr` definitions of an entity, aggregated across its
 * subclass definitions and keyed by attribute name (aliases included).
 */
export class DXFAttributes {
    _attribs;
    constructor(...subclassdefs) {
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
    has(name) {
        return this._attribs.has(name);
    }
    // PORT: Python `dict.get` returning None → returns `undefined`.
    get(key) {
        return this._attribs.get(key);
    }
    /**
     * Yields `[group code, name]` tuples for all attributes with a positive group
     * code, optionally filtered by `func(name)`.
     */
    *buildGroupCodeItems(func = () => true) {
        for (const [name, attrib] of this._attribs) {
            if (attrib.code > 0 && func(name)) {
                yield [attrib.code, name];
            }
        }
    }
}
