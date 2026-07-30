import type { DXFEntity } from "./entities/dxfentity.js";
import { type KeyFunc } from "./groupby.js";
import { type AttribToken } from "./queryparser.js";
/**
 * Result container filled with DXF entities matching a query string; supports
 * adding entities (extend), removing entities and filtering. See the query
 * string grammar in `queryparser.ts`.
 */
export declare class EntityQuery implements Iterable<DXFEntity> {
    entities: DXFEntity[];
    /** DXF attribute selected by `byAttribute` for operator selection. */
    selectedDxfAttribute: string;
    /** Text selection mode for operator comparisons (case-insensitive default). */
    ignoreCase: boolean;
    constructor(entities?: Iterable<DXFEntity> | null, query?: string);
    get layer(): EntityQuery;
    set layer(value: unknown);
    get color(): EntityQuery;
    set color(value: unknown);
    get linetype(): EntityQuery;
    set linetype(value: unknown);
    get lineweight(): EntityQuery;
    set lineweight(value: unknown);
    get ltscale(): EntityQuery;
    set ltscale(value: unknown);
    get invisible(): EntityQuery;
    set invisible(value: unknown);
    get true_color(): EntityQuery;
    set true_color(value: unknown);
    get transparency(): EntityQuery;
    set transparency(value: unknown);
    /** Count of DXF entities (`__len__`). */
    get length(): number;
    [Symbol.iterator](): Iterator<DXFEntity>;
    /** `__getitem__(int)` — entity at `index` (negative indices supported). */
    at(index: number): DXFEntity;
    /** `__getitem__(slice)` — returns a plain array of the selected entities. */
    slice(start?: number, stop?: number, step?: number): DXFEntity[];
    /** `__getitem__(str)` — entities that support the DXF attribute `name`. */
    byAttribute(name: string): EntityQuery;
    /** `__setitem__` — set DXF attribute `key` on all supporting entities. */
    setAttribute(key: string, value: unknown): void;
    /** `__delitem__` — discard DXF attribute `key` from all supporting entities. */
    deleteAttribute(key: string): void;
    /** Remove destroyed entities. */
    purge(): EntityQuery;
    private _getEntitiesWithSupportedAttribute;
    private _setDxfAttributeForAll;
    private _discardDxfAttributeForAll;
    /** Equal selector: entities whose selected attribute equals `other`. */
    eq(other: unknown): EntityQuery;
    /** Not-equal selector. */
    ne(other: unknown): EntityQuery;
    /** Less-than selector (throws TypeError for vector attributes). */
    lt(other: unknown): EntityQuery;
    /** Greater-than selector (throws TypeError for vector attributes). */
    gt(other: unknown): EntityQuery;
    /** Less-or-equal selector (throws TypeError for vector attributes). */
    le(other: unknown): EntityQuery;
    /** Greater-or-equal selector (throws TypeError for vector attributes). */
    ge(other: unknown): EntityQuery;
    private _selectByOperator;
    /**
     * Entities whose selected attribute matches the regular expression `pattern`.
     *
     * @throws {TypeError} for non-string based attributes.
     */
    match(pattern: string): EntityQuery;
    private _regexMatch;
    /** First entity or `null`. */
    get first(): DXFEntity | null;
    /** Last entity or `null`. */
    get last(): DXFEntity | null;
    /** Extend the container by entities matching an additional query. */
    extend(entities: Iterable<DXFEntity>, query?: string): EntityQuery;
    /** Remove all entities matching this additional query. */
    remove(query?: string): EntityQuery;
    /** Returns a new query with all entities matching this additional query. */
    query(query?: string): EntityQuery;
    /** Group entities by a DXF attribute or a key function. */
    groupby(dxfattrib?: string, key?: KeyFunc | null): Map<unknown, DXFEntity[]>;
    /** Returns a new query with all entities for which `func` returns `true`. */
    filter(func: (e: DXFEntity) => boolean): EntityQuery;
    /** Union: entities from `self` and `other`, unique. */
    union(other: EntityQuery): EntityQuery;
    /** Intersection: entities common to `self` and `other`. */
    intersection(other: EntityQuery): EntityQuery;
    /** Difference: entities from `self` not in `other`. */
    difference(other: EntityQuery): EntityQuery;
    /** Symmetric difference: entities in either but not both. */
    symmetricDifference(other: EntityQuery): EntityQuery;
}
/** Build a matcher for a query string (entity name + attribute query). */
export declare function entityMatcher(query: string): (entity: DXFEntity) => boolean;
export declare function buildEntityNameMatcher(names: readonly string[]): (e: DXFEntity) => boolean;
export declare function buildEntityAttributesMatcher(tokens: AttribToken[], options: string): (entity: DXFEntity) => boolean;
/** Yield all unique entities, preserving order. */
export declare function uniqueEntities(entities: Iterable<DXFEntity>): IterableIterator<DXFEntity>;
/**
 * Filters `names` by `query` string of entity names divided by spaces. `*`
 * matches any name, a preceding `!` excludes a name.
 */
export declare function nameQuery(names: Iterable<string>, query?: string): IterableIterator<string>;
export declare function nameMatcher(query?: string): (e: string) => boolean;
/**
 * Start a new query based on the sequence `entities`.
 *
 * PORT: `ezdxf.query.new` (`new` is a reserved word in TypeScript).
 */
export declare function newQuery(entities?: Iterable<DXFEntity> | null, query?: string): EntityQuery;
