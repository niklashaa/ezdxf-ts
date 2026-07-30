import { Matrix44 } from "../math/matrix44.js";
import { DXFTag, type TagTuple } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
export interface XDataCarrier {
    xdata: XData | undefined;
}
export interface XDataTagWriter {
    writeTags(tags: Tags): void;
}
export declare class XData {
    data: Map<string, Tags>;
    constructor(xdata?: Iterable<Tags>);
    static safeInit(xdata: Iterable<Tags>): XData;
    /** PORT: Python `__len__`. */
    get length(): number;
    /** PORT: Python `__contains__` — `True` if DXF tags for `appid` exist. */
    has(appid: string): boolean;
    /** Update APPID keys. (internal API) */
    updateKeys(): void;
    private _add;
    /**
     * Add a list of DXF tags for `appid`. The `tags` argument is an iterable of
     * (group code, value) tuples, where the group code has to be an integer
     * value. The mandatory XDATA marker (1001, appid) is added automatically in
     * front of the tags if missing.
     *
     * Each entity can contain only one list of tags for each `appid`. Adding a
     * second list of tags for the same `appid` replaces the existing list.
     */
    add(appid: string, tags: Iterable<TagTuple | DXFTag>): void;
    /**
     * Returns the DXF tags stored by `appid`.
     *
     * @throws DXFValueError no data for `appid` exist
     */
    get(appid: string): Tags;
    /** Delete DXF tags for `appid`. Non existing appids are silently ignored. */
    discard(appid: string): void;
    exportDxf(tagwriter: XDataTagWriter): void;
    /** Returns `true` if list `name` from XDATA `appid` exists. */
    hasXlist(appid: string, name: string): boolean;
    /**
     * Get list `name` from XDATA `appid`. Returns list of DXFTags including list
     * name and curly braces '{' '}' tags.
     *
     * @throws DXFValueError XDATA `appid` does not exist, or list `name` does not
     *   exist
     */
    getXlist(appid: string, name: string): Tags;
    /**
     * Create new list `name` of XDATA `appid` with `tags` and replaces list
     * `name` if it already exists.
     */
    setXlist(appid: string, name: string, tags: Iterable<TagTuple | DXFTag>): void;
    /**
     * Deletes list `name` from XDATA `appid`. Ignores silently if XDATA `appid`
     * or list `name` does not exist.
     */
    discardXlist(appid: string, name: string): void;
    /**
     * Replaces list `name` of existing XDATA `appid` by `tags`. Appends new list
     * if list `name` does not exist, but raises `DXFValueError` if XDATA `appid`
     * does not exist.
     *
     * @throws DXFValueError XDATA `appid` does not exist
     */
    replaceXlist(appid: string, name: string, tags: Iterable<TagTuple | DXFTag>): void;
    /**
     * Transform XDATA tags with group codes 1011, 1012, 1013, 1041 and 1042
     * inplace.
     */
    transform(m: Matrix44): void;
}
export declare function transformXdataTags(tags: Tags, m: Matrix44): IterableIterator<DXFTag>;
/**
 * Manage named XDATA lists as a list-like object.
 *
 * Stores just a few data types with fixed group codes:
 *
 *     1000 str
 *     1010 Vec3
 *     1040 float
 *     1071 32bit int
 *
 * PORT: Python `MutableSequence`. TS has no operator overloading, so:
 *  - `len(x)` → `x.length`
 *  - `x[i]` → `x.at(i)` (negative index supported)
 *  - `x[i] = v` → `x.setItem(i, v)`
 *  - `del x[i]` → `x.delItem(i)`
 *  - `x[:]` → `[...x]` (the class is iterable)
 * The MutableSequence mixin methods actually used downstream
 * (`append`/`extend`/`clear`) are provided explicitly.
 */
export declare class XDataUserList {
    readonly xdata: XData;
    private _appid;
    private _name;
    private _data;
    constructor(xdata?: XData, name?: string, appid?: string);
    /**
     * PORT: Python `@classmethod @contextmanager entity(...)`. TS has no `with`;
     * this static helper runs `callback` with the user list, then commits.
     * `name`/`appid` keep their upstream defaults — pass `undefined` to use them.
     */
    static withEntity(entity: XDataCarrier, name?: string, appid?: string, callback?: (xlist: XDataUserList) => void): void;
    /**
     * PORT: Python context manager (`with XDataUserList(...) as xlist:`). Runs
     * `body` with this list, then commits on normal completion (mirrors
     * `__enter__`/`__exit__`).
     */
    withContext(body: (xlist: this) => void): void;
    /** PORT: Python `__str__`. */
    toString(): string;
    /** PORT: Python `MutableSequence.insert`. */
    insert(index: number, value: unknown): void;
    /** PORT: Python `x[item]` — supports negative indices. */
    at(item: number): unknown;
    /** PORT: Python `x[item] = value`. */
    setItem(item: number, value: unknown): void;
    /** PORT: Python `del x[item]`. */
    delItem(item: number): void;
    /** PORT: Python `MutableSequence.append`. */
    append(value: unknown): void;
    /** PORT: Python `MutableSequence.extend`. */
    extend(values: Iterable<unknown>): void;
    /** PORT: Python `MutableSequence.clear`. */
    clear(): void;
    [Symbol.iterator](): IterableIterator<unknown>;
    private _normIndex;
    private _parseList;
    /** PORT: Python `__len__`. */
    get length(): number;
    /**
     * Store all changes to the underlying {@link XData} instance. Not required
     * when using {@link withContext} / {@link withEntity}.
     *
     * @throws DXFValueError invalid chars "\n" or "\r" in a string
     * @throws DXFTypeError invalid data type
     */
    commit(): void;
}
/**
 * Manage named XDATA lists as a dict-like object. Uses {@link XDataUserList} to
 * store key/value pairs in XDATA.
 *
 * This class does not create the required AppID table entry, only the default
 * AppID "EZDXF" exists by default.
 *
 * PORT: Python `MutableMapping`. TS mapping:
 *  - `len(x)` → `x.length`
 *  - `x[key]` → `x.get(key)` (throws when missing, like `__getitem__`)
 *  - `x[key] = v` → `x.setItem(key, v)`
 *  - `del x[key]` → `x.delItem(key)`
 *  - `key in x` → `x.has(key)`
 *  - `iter(x)` → `x[Symbol.iterator]()` / `x.keys()`
 * The backing store is a Map (preserves insertion order like Python dict).
 */
export declare class XDataUserDict {
    private _xlist;
    private _userDict;
    constructor(xdata?: XData, name?: string, appid?: string);
    private _parseXlist;
    /**
     * PORT: Python `@classmethod @contextmanager entity(...)`. Runs `callback`
     * with the user dict, then commits.
     */
    static withEntity(entity: XDataCarrier, name?: string, appid?: string, callback?: (xdict: XDataUserDict) => void): void;
    /**
     * PORT: Python context manager (`with XDataUserDict(...) as xdict:`). Runs
     * `body`, then commits on normal completion.
     */
    withContext(body: (xdict: this) => void): void;
    /** PORT: Python `__str__`. */
    toString(): string;
    get xdata(): XData;
    /** PORT: Python `__len__`. */
    get length(): number;
    /** PORT: Python `x[key]` — throws when the key is missing. */
    get(key: string): unknown;
    /**
     * PORT: Python `x[key] = item`, key has to be a string.
     *
     * @throws DXFTypeError key is not a string
     */
    setItem(key: unknown, item: unknown): void;
    /** PORT: Python `del x[key]`. */
    delItem(key: string): void;
    /** PORT: Python `key in x`. */
    has(key: string): boolean;
    /** PORT: Python `x.keys()`. */
    keys(): string[];
    /** PORT: Python `x.values()`. */
    values(): unknown[];
    /** PORT: Python `MutableMapping.clear`. */
    clear(): void;
    /**
     * PORT: Python `MutableMapping.update`. Accepts a plain object (string keys)
     * or an iterable of [key, value] entries (e.g. a Map, which preserves
     * non-string keys so the string-key check can fire).
     */
    update(other: Record<string, unknown> | Iterable<readonly [unknown, unknown]>): void;
    /** PORT: Python `__iter__` — iterates keys. */
    [Symbol.iterator](): IterableIterator<string>;
    /** Delete `key` without raising if it does not exist. */
    discard(key: string): void;
    /**
     * Store all changes to the underlying {@link XData} instance. Not required
     * when using {@link withContext} / {@link withEntity}.
     *
     * @throws DXFValueError invalid chars "\n" or "\r" in a string
     * @throws DXFTypeError invalid data type
     */
    commit(): void;
}
