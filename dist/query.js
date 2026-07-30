// Copyright (c) 2013-2026, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/query.py — `EntityQuery`, the query-string matcher and the
// name/attribute helpers. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Sequence protocol → array-backed. `__len__` → `length` getter, `__iter__` →
//   `[Symbol.iterator]`. `__getitem__` was overloaded on the argument type:
//     - int   → `at(i)`         (negative indices supported; out-of-range → RangeError)
//     - slice → `slice(...)`
//     - str   → `byAttribute(name)`   (the "select entities supporting attr" form)
//   and `__setitem__`/`__delitem__` (str key only) → `setAttribute`/`deleteAttribute`.
// * The comparison dunders are SELECTORS, not equality: `q["layer"] == "x"`
//   builds a filtered sub-query. TS cannot overload operators, so they are the
//   methods `eq/ne/lt/le/gt/ge`. The set-operation dunders `| & - ^` →
//   `union/intersection/difference/symmetricDifference`.
// * `_AttributeDescriptor` (`.layer`, `.color`, ... shortcuts) is a Python data
//   descriptor doing get→`__getitem__`, set→`__setitem__`, delete→`__delitem__`.
//   Reproduced with a `Proxy` (same technique as DXFNamespace) so that
//   `q.layer` / `q.layer = v` / `delete q.layer` route to
//   `byAttribute/setAttribute/deleteAttribute`. The constructor returns the
//   proxy; internal fields (`entities`, `selectedDxfAttribute`, `ignoreCase`)
//   and every method pass straight through.
// * Set operations use identity-based JS `Set`s (Python sets of DXFEntity use
//   object identity — DXFEntity defines no `__hash__`/`__eq__`).
// * `ezdxf.query.new` → exported `newQuery` (`new` is a reserved word).
// ============================================================================
import { groupby } from "./groupby.js";
import { Vec2, Vec3 } from "./math/index.js";
import { DXFAttributeError, DXFValueError } from "./lldxf/const.js";
import { EntityQueryParser, } from "./queryparser.js";
// The DXF attribute shortcut descriptors (`q.layer == "x"` style helpers).
const DESCRIPTOR_ATTRIBUTES = new Set([
    "layer",
    "color",
    "linetype",
    "lineweight",
    "ltscale",
    "invisible",
    "true_color",
    "transparency",
]);
const proxyHandler = {
    get(target, key, receiver) {
        if (typeof key === "string" && DESCRIPTOR_ATTRIBUTES.has(key)) {
            return target.byAttribute(key);
        }
        return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
        if (typeof key === "string" && DESCRIPTOR_ATTRIBUTES.has(key)) {
            target.setAttribute(key, value);
            return true;
        }
        return Reflect.set(target, key, value, receiver);
    },
    deleteProperty(target, key) {
        if (typeof key === "string" && DESCRIPTOR_ATTRIBUTES.has(key)) {
            target.deleteAttribute(key);
            return true;
        }
        return Reflect.deleteProperty(target, key);
    },
};
// Comparison operators for the operator-selection methods. Named so the
// TypeError message can echo `op.name` like upstream's `op.__name__`.
function eq(a, b) {
    return pyEqual(a, b);
}
function ne(a, b) {
    return !pyEqual(a, b);
}
function lt(a, b) {
    return a < b;
}
function le(a, b) {
    return a <= b;
}
function gt(a, b) {
    return a > b;
}
function ge(a, b) {
    return a >= b;
}
// PORT: Python `==` equality used by the eq/ne selectors and Relation "==".
function pyEqual(a, b) {
    if (a instanceof Vec3 && (b instanceof Vec3 || Array.isArray(b))) {
        return a.isEqual(b);
    }
    if (b instanceof Vec3 && Array.isArray(a)) {
        return b.isEqual(a);
    }
    return a === b;
}
/**
 * Result container filled with DXF entities matching a query string; supports
 * adding entities (extend), removing entities and filtering. See the query
 * string grammar in `queryparser.ts`.
 */
export class EntityQuery {
    entities;
    /** DXF attribute selected by `byAttribute` for operator selection. */
    selectedDxfAttribute = "";
    /** Text selection mode for operator comparisons (case-insensitive default). */
    ignoreCase = true;
    constructor(entities, query = "*") {
        if (entities == null) {
            this.entities = [];
        }
        else if (query === "*") {
            this.entities = [...entities];
        }
        else {
            const match = entityMatcher(query);
            this.entities = [...entities].filter(match);
        }
        return new Proxy(this, proxyHandler);
    }
    // --- DXF attribute shortcut descriptors ----------------------------------
    // `q.layer` ≙ `q.byAttribute("layer")`, `q.layer = v` ≙ `q.setAttribute(...)`,
    // `delete q.layer` ≙ `q.deleteAttribute(...)`. Routed through the constructor
    // Proxy at runtime (see PORT NOTES); these accessors provide the static types
    // and are the same behaviour.
    get layer() {
        return this.byAttribute("layer");
    }
    set layer(value) {
        this.setAttribute("layer", value);
    }
    get color() {
        return this.byAttribute("color");
    }
    set color(value) {
        this.setAttribute("color", value);
    }
    get linetype() {
        return this.byAttribute("linetype");
    }
    set linetype(value) {
        this.setAttribute("linetype", value);
    }
    get lineweight() {
        return this.byAttribute("lineweight");
    }
    set lineweight(value) {
        this.setAttribute("lineweight", value);
    }
    get ltscale() {
        return this.byAttribute("ltscale");
    }
    set ltscale(value) {
        this.setAttribute("ltscale", value);
    }
    get invisible() {
        return this.byAttribute("invisible");
    }
    set invisible(value) {
        this.setAttribute("invisible", value);
    }
    get true_color() {
        return this.byAttribute("true_color");
    }
    set true_color(value) {
        this.setAttribute("true_color", value);
    }
    get transparency() {
        return this.byAttribute("transparency");
    }
    set transparency(value) {
        this.setAttribute("transparency", value);
    }
    /** Count of DXF entities (`__len__`). */
    get length() {
        return this.entities.length;
    }
    [Symbol.iterator]() {
        return this.entities[Symbol.iterator]();
    }
    /** `__getitem__(int)` — entity at `index` (negative indices supported). */
    at(index) {
        const i = index < 0 ? this.entities.length + index : index;
        if (i < 0 || i >= this.entities.length) {
            throw new RangeError("list index out of range");
        }
        return this.entities[i];
    }
    /** `__getitem__(slice)` — returns a plain array of the selected entities. */
    slice(start, stop, step = 1) {
        const n = this.entities.length;
        if (step === 0) {
            throw new RangeError("slice step cannot be zero");
        }
        const norm = (v, dflt) => {
            if (v === undefined)
                return dflt;
            return v < 0 ? Math.max(n + v, 0) : Math.min(v, n);
        };
        const result = [];
        if (step > 0) {
            const s = norm(start, 0);
            const e = norm(stop, n);
            for (let i = s; i < e; i += step)
                result.push(this.entities[i]);
        }
        else {
            const s = start === undefined ? n - 1 : start < 0 ? n + start : Math.min(start, n - 1);
            const e = stop === undefined ? -1 : stop < 0 ? n + stop : Math.min(stop, n);
            for (let i = s; i > e; i += step)
                result.push(this.entities[i]);
        }
        return result;
    }
    /** `__getitem__(str)` — entities that support the DXF attribute `name`. */
    byAttribute(name) {
        return this._getEntitiesWithSupportedAttribute(name);
    }
    /** `__setitem__` — set DXF attribute `key` on all supporting entities. */
    setAttribute(key, value) {
        if (typeof key !== "string") {
            throw new TypeError("key has to be a string (DXF attribute name)");
        }
        this._setDxfAttributeForAll(key, value);
    }
    /** `__delitem__` — discard DXF attribute `key` from all supporting entities. */
    deleteAttribute(key) {
        if (typeof key !== "string") {
            throw new TypeError("key has to be a string (DXF attribute name)");
        }
        this._discardDxfAttributeForAll(key);
    }
    /** Remove destroyed entities. */
    purge() {
        this.entities = this.entities.filter((e) => e.isAlive);
        return this; // fluent interface
    }
    _getEntitiesWithSupportedAttribute(attribute) {
        const query = new EntityQuery(this.entities.filter((e) => e.dxf.isSupported(attribute)));
        query.selectedDxfAttribute = attribute;
        return query;
    }
    _setDxfAttributeForAll(key, value) {
        for (const e of this.entities) {
            try {
                e.dxf.set(key, value);
            }
            catch (err) {
                // ignore unsupported attributes, but raise for invalid values
                if (err instanceof DXFAttributeError) {
                    continue;
                }
                throw err;
            }
        }
    }
    _discardDxfAttributeForAll(key) {
        for (const e of this.entities) {
            e.dxf.discard(key);
        }
    }
    // --- operator selection --------------------------------------------------
    /** Equal selector: entities whose selected attribute equals `other`. */
    eq(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, eq);
    }
    /** Not-equal selector. */
    ne(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, ne);
    }
    /** Less-than selector (throws TypeError for vector attributes). */
    lt(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, lt, false);
    }
    /** Greater-than selector (throws TypeError for vector attributes). */
    gt(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, gt, false);
    }
    /** Less-or-equal selector (throws TypeError for vector attributes). */
    le(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, le, false);
    }
    /** Greater-or-equal selector (throws TypeError for vector attributes). */
    ge(other) {
        if (!this.selectedDxfAttribute) {
            throw new TypeError("no DXF attribute selected");
        }
        return this._selectByOperator(other, ge, false);
    }
    _selectByOperator(value, op, vectors = true) {
        const attribute = this.selectedDxfAttribute;
        if (this.ignoreCase && typeof value === "string") {
            value = value.toLowerCase();
        }
        const query = new EntityQuery();
        query.selectedDxfAttribute = attribute;
        const entities = query.entities;
        if (attribute) {
            for (const entity of this.entities) {
                let entityValue;
                try {
                    entityValue = entity.dxf.getDefault(attribute);
                }
                catch (err) {
                    if (err instanceof DXFAttributeError) {
                        continue;
                    }
                    throw err;
                }
                if (!vectors && (entityValue instanceof Vec2 || entityValue instanceof Vec3)) {
                    throw new TypeError(`unsupported operation '${op.name}' for DXF ` +
                        `attribute ${attribute}`);
                }
                if (this.ignoreCase && typeof entityValue === "string") {
                    entityValue = entityValue.toLowerCase();
                }
                if (op(entityValue, value)) {
                    entities.push(entity);
                }
            }
        }
        return query;
    }
    /**
     * Entities whose selected attribute matches the regular expression `pattern`.
     *
     * @throws {TypeError} for non-string based attributes.
     */
    match(pattern) {
        const selected = this.selectedDxfAttribute;
        const matchFn = (value, regex) => {
            if (typeof value === "string") {
                return regex.test(value);
            }
            throw new TypeError(`cannot apply regular expression to DXF attribute: ${selected}`);
        };
        return this._regexMatch(pattern, matchFn);
    }
    _regexMatch(pattern, func) {
        const ignoreCase = this.ignoreCase;
        this.ignoreCase = false; // deactivate string manipulation
        const flags = ignoreCase ? "i" : "";
        // always match whole pattern
        if (!pattern.endsWith("$")) {
            pattern += "$";
        }
        // PORT: Python `re.compile(pattern).match(value)` anchors at the start; JS
        // `RegExp.test` scans, so prepend `^(?:...)`.
        const regex = new RegExp("^(?:" + pattern + ")", flags);
        const result = this._selectByOperator(regex, func);
        this.ignoreCase = ignoreCase; // restore state
        return result;
    }
    /** First entity or `null`. */
    get first() {
        return this.entities.length ? this.entities[0] : null;
    }
    /** Last entity or `null`. */
    get last() {
        return this.entities.length
            ? this.entities[this.entities.length - 1]
            : null;
    }
    /** Extend the container by entities matching an additional query. */
    extend(entities, query = "*") {
        this.entities = this.union(new EntityQuery(entities, query)).entities;
        return this; // fluent interface
    }
    /** Remove all entities matching this additional query. */
    remove(query = "*") {
        this.entities = this.difference(new EntityQuery(this.entities, query)).entities;
        return this; // fluent interface
    }
    /** Returns a new query with all entities matching this additional query. */
    query(query = "*") {
        return new EntityQuery(this.entities, query);
    }
    /** Group entities by a DXF attribute or a key function. */
    groupby(dxfattrib = "", key = null) {
        return groupby(this.entities, dxfattrib, key);
    }
    /** Returns a new query with all entities for which `func` returns `true`. */
    filter(func) {
        return new EntityQuery(this.entities.filter(func));
    }
    /** Union: entities from `self` and `other`, unique. */
    union(other) {
        const set = new Set(this.entities);
        for (const e of other.entities) {
            set.add(e);
        }
        return new EntityQuery(set);
    }
    /** Intersection: entities common to `self` and `other`. */
    intersection(other) {
        const otherSet = new Set(other.entities);
        const selfSet = new Set(this.entities);
        return new EntityQuery([...selfSet].filter((e) => otherSet.has(e)));
    }
    /** Difference: entities from `self` not in `other`. */
    difference(other) {
        const otherSet = new Set(other.entities);
        const selfSet = new Set(this.entities);
        return new EntityQuery([...selfSet].filter((e) => !otherSet.has(e)));
    }
    /** Symmetric difference: entities in either but not both. */
    symmetricDifference(other) {
        const selfSet = new Set(this.entities);
        const otherSet = new Set(other.entities);
        const result = [];
        for (const e of selfSet) {
            if (!otherSet.has(e))
                result.push(e);
        }
        for (const e of otherSet) {
            if (!selfSet.has(e))
                result.push(e);
        }
        return new EntityQuery(result);
    }
}
/** Build a matcher for a query string (entity name + attribute query). */
export function entityMatcher(query) {
    const queryArgs = EntityQueryParser.parseString(query, { parseAll: true });
    const entityNameMatcher = buildEntityNameMatcher(queryArgs.EntityQuery);
    const attribMatcher = buildEntityAttributesMatcher(queryArgs.AttribQuery, queryArgs.AttribQueryOptions);
    return (entity) => entityNameMatcher(entity) && attribMatcher(entity);
}
export function buildEntityNameMatcher(names) {
    const match = nameMatcher(names.join(" "));
    return (e) => match(e.dxftype());
}
// PORT: `to_lower` — lowercases only string-like values.
function toLower(value) {
    return typeof value === "string" ? value.toLowerCase() : value;
}
const VALID_CMP_OPERATORS = new Set([
    "==",
    "!=",
    "<",
    "<=",
    ">",
    ">=",
    "?",
    "!?",
]);
const RELATION_OPERATORS = {
    "==": (e, v) => pyEqual(e, v),
    "!=": (e, v) => !pyEqual(e, v),
    "<": (e, v) => e < v,
    "<=": (e, v) => e <= v,
    ">": (e, v) => e > v,
    ">=": (e, v) => e >= v,
    "?": (e, regex) => matchRegex(e, regex),
    "!?": (e, regex) => !matchRegex(e, regex),
};
function matchRegex(value, regex) {
    if (typeof value !== "string") {
        // PORT: Python `regex.match(non_str)` raises TypeError.
        throw new TypeError("expected a string value for a regular expression");
    }
    return regex.test(value);
}
class Relation {
    dxfAttrib;
    compare;
    convertCase;
    value;
    constructor(relation, ignoreCase) {
        const [name, op, value] = relation;
        this.dxfAttrib = name;
        this.compare = RELATION_OPERATORS[op];
        this.convertCase = ignoreCase ? toLower : (x) => x;
        if (op.includes("?")) {
            const flags = ignoreCase ? "i" : "";
            // always match whole pattern; anchor at start like Python `re.match`.
            this.value = new RegExp("^(?:" + String(value) + "$)", flags);
        }
        else {
            this.value = this.convertCase(value);
        }
    }
    evaluate(entity) {
        try {
            const value = this.convertCase(entity.dxf.getDefault(this.dxfAttrib));
            return this.compare(value, this.value);
        }
        catch (e) {
            // entity does not support this attribute (AttributeError) or supports it
            // but has no value for it (ValueError)
            if (e instanceof DXFAttributeError || e instanceof DXFValueError) {
                return false;
            }
            throw e;
        }
    }
}
const BOOL_OPERATORS = {
    "&": (a, b) => Boolean(a && b),
    "|": (a, b) => Boolean(a || b),
};
class BoolExpression {
    tokens;
    constructor(tokens) {
        this.tokens = tokens;
    }
    [Symbol.iterator]() {
        return this.tokens[Symbol.iterator]();
    }
    evaluate(entity) {
        if (this.tokens instanceof Relation) {
            // expression is just one relation, no bool operations
            return this.tokens.evaluate(entity);
        }
        const values = []; // first in, first out
        const operators = []; // first in, first out
        for (const token of this) {
            if (token instanceof Relation || token instanceof BoolExpression) {
                values.push(token.evaluate(entity));
            }
            else {
                operators.push(token);
            }
        }
        values.reverse();
        for (const op of operators) {
            let value;
            if (op === "!") {
                value = !values.pop();
            }
            else {
                value = BOOL_OPERATORS[op](values.pop(), values.pop());
            }
            values.push(value);
        }
        return values.pop();
    }
}
function isRelation(tokens) {
    return (tokens.length === 3 &&
        typeof tokens[1] === "string" &&
        VALID_CMP_OPERATORS.has(tokens[1]));
}
function compileTokens(tokens, ignoreCase) {
    if (typeof tokens === "string") {
        // bool operator as string
        return tokens;
    }
    // tokens is an array (a bare number never appears at this level)
    const arr = tokens;
    if (isRelation(arr)) {
        return new Relation(arr, ignoreCase);
    }
    return new BoolExpression(arr.map((t) => compileTokens(t, ignoreCase)));
}
export function buildEntityAttributesMatcher(tokens, options) {
    if (!tokens.length) {
        return () => true;
    }
    const ignoreCase = options === "i"; // at this time just one option is supported
    // `tokens` is always an array here, so compileTokens never returns a bare
    // operator string — it is a Relation or a BoolExpression.
    const compiled = compileTokens(tokens, ignoreCase);
    const expr = new BoolExpression(compiled);
    return (entity) => expr.evaluate(entity);
}
/** Yield all unique entities, preserving order. */
export function* uniqueEntities(entities) {
    const done = new Set();
    for (const entity of entities) {
        if (!done.has(entity)) {
            done.add(entity);
            yield entity;
        }
    }
}
/**
 * Filters `names` by `query` string of entity names divided by spaces. `*`
 * matches any name, a preceding `!` excludes a name.
 */
export function* nameQuery(names, query = "*") {
    const match = nameMatcher(query);
    for (const name of names) {
        if (match(name)) {
            yield name;
        }
    }
}
export function nameMatcher(query = "*") {
    const matchStrings = new Set(query
        .toUpperCase()
        .split(/\s+/)
        .filter((s) => s.length > 0));
    let takeAll = false;
    const exclude = new Set();
    const include = new Set();
    for (const name of matchStrings) {
        if (name === "*") {
            takeAll = true;
        }
        else if (name.startsWith("!")) {
            exclude.add(name.slice(1));
        }
        else {
            include.add(name);
        }
    }
    return (e) => (takeAll ? !exclude.has(e) : include.has(e));
}
/**
 * Start a new query based on the sequence `entities`.
 *
 * PORT: `ezdxf.query.new` (`new` is a reserved word in TypeScript).
 */
export function newQuery(entities, query = "*") {
    return new EntityQuery(entities, query);
}
