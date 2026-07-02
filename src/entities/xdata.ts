// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/xdata.py — XDATA management. See CONVENTIONS.md.

import { Vec3 } from "../math/vector.js";
import { Matrix44 } from "../math/matrix44.js";
import {
  dxftag,
  VALID_XDATA_GROUP_CODES,
  DXFTag,
  type TagTuple,
} from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { XDATA_MARKER, DXFValueError, DXFTypeError } from "../lldxf/const.js";
import {
  xdataList,
  removeNamedListFromXdata,
  getNamedListFromXdata,
  NotFoundException,
} from "../lldxf/tags.js";
import { take2 } from "../tools/utils.js";
import { options } from "../options.js";
import { filterInvalidXdataGroupCodes } from "../lldxf/repair.js";

// PORT: `if TYPE_CHECKING: from ezdxf.entities import DXFEntity`. The entity
// system is not ported yet; `withEntity` only touches the `.xdata` slot, so it
// is typed structurally here. Real DXFEntity satisfies this shape.
export interface XDataCarrier {
  xdata: XData | undefined;
}

// PORT: `AbstractTagWriter` is not ported yet; `exportDxf` only calls
// `writeTags`, so it is typed structurally (matches the test mockup and the
// eventual tagwriter).
export interface XDataTagWriter {
  writeTags(tags: Tags): void;
}

// PORT: logging.getLogger("ezdxf"). The "Duplicate XDATA appid ..." info record
// is not observed by the test suite (logging default level is WARNING);
// modelled as a no-op logger, matching the other ported lldxf modules.
const logger = {
  info(_msg: string): void {},
};

/** PORT: `for code, value in tags` — unpacks DXFTag or raw (code, value) tuple. */
function* asCodeValue(
  tags: Iterable<DXFTag | TagTuple>,
): IterableIterator<readonly [number, unknown]> {
  for (const t of tags) {
    if (t instanceof DXFTag) {
      yield [t.code, t.value] as const;
    } else {
      yield [t[0], t[1]] as const;
    }
  }
}

function hasValidXdataGroupCodes(tags: Tags): boolean {
  return tags.every((tag) => VALID_XDATA_GROUP_CODES.has(tag.code));
}

export class XData {
  // PORT: Python `dict[str, Tags]` → Map (preserves insertion order like dict).
  data: Map<string, Tags>;

  constructor(xdata?: Iterable<Tags>) {
    this.data = new Map();
    if (xdata !== undefined) {
      for (const data of xdata) {
        this._add(data);
      }
    }
  }

  static safeInit(xdata: Iterable<Tags>): XData {
    const filtered: Tags[] = [];
    for (const tags of xdata) {
      filtered.push(new Tags(filterInvalidXdataGroupCodes(tags)));
    }
    return new XData(filtered);
  }

  /** PORT: Python `__len__`. */
  get length(): number {
    return this.data.size;
  }

  /** PORT: Python `__contains__` — `True` if DXF tags for `appid` exist. */
  has(appid: string): boolean {
    return this.data.has(appid);
  }

  /** Update APPID keys. (internal API) */
  updateKeys(): void {
    const updated = new Map<string, Tags>();
    for (const tags of this.data.values()) {
      updated.set(tags[0]!.value as string, tags);
    }
    this.data = updated;
  }

  private _add(tags: Iterable<DXFTag>): void {
    const t = new Tags(tags);
    if (t.length) {
      const appid = t[0]!.value as string;
      if (this.data.has(appid)) {
        logger.info(`Duplicate XDATA appid ${appid} in one entity`);
      }
      if (hasValidXdataGroupCodes(t)) {
        this.data.set(appid, t);
      } else {
        throw new DXFValueError(`found invalid XDATA group code in ${t}`);
      }
    }
  }

  /**
   * Add a list of DXF tags for `appid`. The `tags` argument is an iterable of
   * (group code, value) tuples, where the group code has to be an integer
   * value. The mandatory XDATA marker (1001, appid) is added automatically in
   * front of the tags if missing.
   *
   * Each entity can contain only one list of tags for each `appid`. Adding a
   * second list of tags for the same `appid` replaces the existing list.
   */
  add(appid: string, tags: Iterable<TagTuple | DXFTag>): void {
    const data = new Tags();
    for (const [code, value] of asCodeValue(tags)) {
      data.push(dxftag(code, value));
    }
    if (data.length === 0 || !data[0]!.isEqual([XDATA_MARKER, appid])) {
      data.unshift(dxftag(XDATA_MARKER, appid));
    }
    this._add(data);
  }

  /**
   * Returns the DXF tags stored by `appid`.
   *
   * @throws DXFValueError no data for `appid` exist
   */
  get(appid: string): Tags {
    const tags = this.data.get(appid);
    if (tags !== undefined) {
      return tags;
    }
    throw new DXFValueError(appid);
  }

  /** Delete DXF tags for `appid`. Non existing appids are silently ignored. */
  discard(appid: string): void {
    this.data.delete(appid);
  }

  exportDxf(tagwriter: XDataTagWriter): void {
    for (let [, tags] of this.data.entries()) {
      if (options.filterInvalidXdataGroupCodes) {
        tags = new Tags(filterInvalidXdataGroupCodes(tags));
      }
      tagwriter.writeTags(tags);
    }
  }

  /** Returns `true` if list `name` from XDATA `appid` exists. */
  hasXlist(appid: string, name: string): boolean {
    try {
      this.getXlist(appid, name);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return false;
      }
      throw e;
    }
    return true;
  }

  /**
   * Get list `name` from XDATA `appid`. Returns list of DXFTags including list
   * name and curly braces '{' '}' tags.
   *
   * @throws DXFValueError XDATA `appid` does not exist, or list `name` does not
   *   exist
   */
  getXlist(appid: string, name: string): Tags {
    const xdata = this.get(appid);
    try {
      return getNamedListFromXdata(name, xdata);
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw new DXFValueError(
          `No data list "${name}" not found for APPID "${appid}"`,
        );
      }
      throw e;
    }
  }

  /**
   * Create new list `name` of XDATA `appid` with `tags` and replaces list
   * `name` if it already exists.
   */
  setXlist(appid: string, name: string, tags: Iterable<TagTuple | DXFTag>): void {
    if (!this.data.has(appid)) {
      const data: Tags = new Tags();
      data.push([XDATA_MARKER, appid] as unknown as DXFTag);
      for (const t of xdataList(name, tags as Iterable<DXFTag | TagTuple>)) {
        data.push(t);
      }
      this.add(appid, data);
    } else {
      this.replaceXlist(appid, name, tags);
    }
  }

  /**
   * Deletes list `name` from XDATA `appid`. Ignores silently if XDATA `appid`
   * or list `name` does not exist.
   */
  discardXlist(appid: string, name: string): void {
    let xdata: Tags;
    try {
      xdata = this.get(appid);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return;
      }
      throw e;
    }
    let tags: Tags;
    try {
      tags = removeNamedListFromXdata(name, xdata);
    } catch (e) {
      if (e instanceof NotFoundException) {
        return;
      }
      throw e;
    }
    this.add(appid, tags);
  }

  /**
   * Replaces list `name` of existing XDATA `appid` by `tags`. Appends new list
   * if list `name` does not exist, but raises `DXFValueError` if XDATA `appid`
   * does not exist.
   *
   * @throws DXFValueError XDATA `appid` does not exist
   */
  replaceXlist(appid: string, name: string, tags: Iterable<TagTuple | DXFTag>): void {
    const xdata = this.get(appid);
    let data: Tags;
    try {
      data = removeNamedListFromXdata(name, xdata);
    } catch (e) {
      if (e instanceof NotFoundException) {
        data = xdata;
      } else {
        throw e;
      }
    }
    const xlist = xdataList(name, tags as Iterable<DXFTag | TagTuple>);
    for (const t of xlist) data.push(t);
    this.add(appid, data);
  }

  /**
   * Transform XDATA tags with group codes 1011, 1012, 1013, 1041 and 1042
   * inplace.
   */
  transform(m: Matrix44): void {
    const transformed = new Map<string, Tags>();
    for (const [key, tags] of this.data.entries()) {
      transformed.set(key, new Tags(transformXdataTags(tags, m)));
    }
    this.data = transformed;
  }
}

export function* transformXdataTags(
  tags: Tags,
  m: Matrix44,
): IterableIterator<DXFTag> {
  for (const tag of tags) {
    const code = tag.code;
    const value = tag.value;
    if (code === 1011) {
      // move, scale, rotate and mirror
      yield dxftag(code, m.transform(new Vec3(value as never)));
    } else if (code === 1012) {
      // scale, rotate and mirror
      yield dxftag(code, m.transformDirection(new Vec3(value as never)));
    } else if (code === 1013) {
      // rotate and mirror
      let vec = new Vec3(value as never);
      const length = vec.magnitude;
      if (length > 1e-12) {
        vec = m.transformDirection(vec).normalize(length);
        yield dxftag(code, vec);
      } else {
        yield tag;
      }
    } else if (code === 1041 || code === 1042) {
      // scale distance and factor, works only for uniform scaling
      const vec = m.transformDirection(new Vec3(value as number, 0, 0));
      yield dxftag(code, vec.magnitude);
    } else {
      yield tag;
    }
  }
}

// PORT: Python `converter`/`group_codes` use the built-in type objects
// str/Vec3/float/int as keys. TS has no first-class int/float distinction, so:
//  - decoding is a group-code → factory map;
//  - encoding maps a runtime value to a group code, using `Number.isInteger`
//    to split int (1071) from float (1040). A float that happens to be
//    integer-valued (e.g. 3.0) therefore encodes as 1071 — a documented
//    divergence from CPython, not exercised by the ported tests.
const CONVERTER = new Map<number, (v: unknown) => unknown>([
  [1000, (v) => String(v)],
  [1010, (v) => new Vec3(v as never)],
  [1040, (v) => Number(v)],
  [1071, (v) => Math.trunc(Number(v))],
]);

function groupCodeForValue(value: unknown): number | undefined {
  if (typeof value === "string") return 1000;
  if (value instanceof Vec3) return 1010;
  if (typeof value === "number") return Number.isInteger(value) ? 1071 : 1040;
  return undefined;
}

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
export class XDataUserList {
  readonly xdata: XData;
  private _appid: string;
  private _name: string;
  private _data: unknown[];

  constructor(xdata?: XData, name = "DefaultList", appid = "EZDXF") {
    if (xdata === undefined) {
      xdata = new XData();
    }
    this.xdata = xdata;
    this._appid = String(appid);
    this._name = String(name);
    let data: Tags | [];
    try {
      data = xdata.getXlist(this._appid, this._name);
    } catch (e) {
      if (e instanceof DXFValueError) {
        data = [];
      } else {
        throw e;
      }
    }
    this._data = this._parseList(data);
  }

  /**
   * PORT: Python `@classmethod @contextmanager entity(...)`. TS has no `with`;
   * this static helper runs `callback` with the user list, then commits.
   * `name`/`appid` keep their upstream defaults — pass `undefined` to use them.
   */
  static withEntity(
    entity: XDataCarrier,
    name = "DefaultList",
    appid = "EZDXF",
    callback: (xlist: XDataUserList) => void = () => {},
  ): void {
    let xdata = entity.xdata;
    if (xdata === undefined) {
      xdata = new XData();
      entity.xdata = xdata;
    }
    const xlist = new XDataUserList(xdata, name, appid);
    callback(xlist);
    xlist.commit();
  }

  /**
   * PORT: Python context manager (`with XDataUserList(...) as xlist:`). Runs
   * `body` with this list, then commits on normal completion (mirrors
   * `__enter__`/`__exit__`).
   */
  withContext(body: (xlist: this) => void): void {
    body(this);
    this.commit();
  }

  /** PORT: Python `__str__`. */
  toString(): string {
    return String(this._data);
  }

  /** PORT: Python `MutableSequence.insert`. */
  insert(index: number, value: unknown): void {
    this._data.splice(this._normIndex(index, true), 0, value);
  }

  /** PORT: Python `x[item]` — supports negative indices. */
  at(item: number): unknown {
    return this._data[this._normIndex(item)];
  }

  /** PORT: Python `x[item] = value`. */
  setItem(item: number, value: unknown): void {
    this._data[this._normIndex(item)] = value;
  }

  /** PORT: Python `del x[item]`. */
  delItem(item: number): void {
    this._data.splice(this._normIndex(item), 1);
  }

  /** PORT: Python `MutableSequence.append`. */
  append(value: unknown): void {
    this._data.push(value);
  }

  /** PORT: Python `MutableSequence.extend`. */
  extend(values: Iterable<unknown>): void {
    for (const v of values) this._data.push(v);
  }

  /** PORT: Python `MutableSequence.clear`. */
  clear(): void {
    this._data.length = 0;
  }

  [Symbol.iterator](): IterableIterator<unknown> {
    return this._data[Symbol.iterator]();
  }

  private _normIndex(index: number, forInsert = false): number {
    if (index < 0) {
      return index + this._data.length;
    }
    if (forInsert && index > this._data.length) {
      return this._data.length;
    }
    return index;
  }

  private _parseList(tags: Iterable<TagTuple | DXFTag>): unknown[] {
    const data = Array.from(tags);
    const content: unknown[] = [];
    for (const item of data.slice(2, data.length - 1)) {
      const [code, value] =
        item instanceof DXFTag
          ? ([item.code, item.value] as const)
          : (item as TagTuple);
      const factory = CONVERTER.get(code);
      if (factory) {
        content.push(factory(value));
      } else {
        throw new DXFValueError(`unsupported group code: ${code}`);
      }
    }
    return content;
  }

  /** PORT: Python `__len__`. */
  get length(): number {
    return this._data.length;
  }

  /**
   * Store all changes to the underlying {@link XData} instance. Not required
   * when using {@link withContext} / {@link withEntity}.
   *
   * @throws DXFValueError invalid chars "\n" or "\r" in a string
   * @throws DXFTypeError invalid data type
   */
  commit(): void {
    const data: DXFTag[] = [];
    for (const value of this._data) {
      if (typeof value === "string") {
        if (value.length > 255) {
          // XDATA limit for group code 1000
          throw new DXFValueError("string too long, max. 255 characters");
        }
        if (value.includes("\n") || value.includes("\r")) {
          throw new DXFValueError("found invalid line break '\\n' or '\\r'");
        }
      }
      const code = groupCodeForValue(value);
      if (code !== undefined) {
        data.push(dxftag(code, value));
      } else {
        throw new DXFTypeError(`invalid type: ${typeof value}`);
      }
    }
    this.xdata.setXlist(this._appid, this._name, data);
  }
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
export class XDataUserDict {
  private _xlist: XDataUserList;
  private _userDict: Map<string, unknown>;

  constructor(xdata?: XData, name = "DefaultDict", appid = "EZDXF") {
    this._xlist = new XDataUserList(xdata, name, appid);
    this._userDict = this._parseXlist();
  }

  private _parseXlist(): Map<string, unknown> {
    const result = new Map<string, unknown>();
    if (this._xlist.length) {
      for (const [key, value] of take2(this._xlist)) {
        result.set(key as string, value);
      }
    }
    return result;
  }

  /**
   * PORT: Python `@classmethod @contextmanager entity(...)`. Runs `callback`
   * with the user dict, then commits.
   */
  static withEntity(
    entity: XDataCarrier,
    name = "DefaultDict",
    appid = "EZDXF",
    callback: (xdict: XDataUserDict) => void = () => {},
  ): void {
    let xdata = entity.xdata;
    if (xdata === undefined) {
      xdata = new XData();
      entity.xdata = xdata;
    }
    const xdict = new XDataUserDict(xdata, name, appid);
    callback(xdict);
    xdict.commit();
  }

  /**
   * PORT: Python context manager (`with XDataUserDict(...) as xdict:`). Runs
   * `body`, then commits on normal completion.
   */
  withContext(body: (xdict: this) => void): void {
    body(this);
    this.commit();
  }

  /** PORT: Python `__str__`. */
  toString(): string {
    // Mirror Python dict repr shape loosely; not relied upon by tests.
    return String([...this._userDict.entries()]);
  }

  get xdata(): XData {
    return this._xlist.xdata;
  }

  /** PORT: Python `__len__`. */
  get length(): number {
    return this._userDict.size;
  }

  /** PORT: Python `x[key]` — throws when the key is missing. */
  get(key: string): unknown {
    if (!this._userDict.has(key)) {
      throw new Error(key);
    }
    return this._userDict.get(key);
  }

  /**
   * PORT: Python `x[key] = item`, key has to be a string.
   *
   * @throws DXFTypeError key is not a string
   */
  setItem(key: unknown, item: unknown): void {
    if (typeof key !== "string") {
      throw new DXFTypeError("key is not a string");
    }
    this._userDict.set(key, item);
  }

  /** PORT: Python `del x[key]`. */
  delItem(key: string): void {
    this._userDict.delete(key);
  }

  /** PORT: Python `key in x`. */
  has(key: string): boolean {
    return this._userDict.has(key);
  }

  /** PORT: Python `x.keys()`. */
  keys(): string[] {
    return [...this._userDict.keys()];
  }

  /** PORT: Python `x.values()`. */
  values(): unknown[] {
    return [...this._userDict.values()];
  }

  /** PORT: Python `MutableMapping.clear`. */
  clear(): void {
    this._userDict.clear();
  }

  /**
   * PORT: Python `MutableMapping.update`. Accepts a plain object (string keys)
   * or an iterable of [key, value] entries (e.g. a Map, which preserves
   * non-string keys so the string-key check can fire).
   */
  update(
    other: Record<string, unknown> | Iterable<readonly [unknown, unknown]>,
  ): void {
    const entries: Iterable<readonly [unknown, unknown]> =
      typeof (other as Iterable<unknown>)[Symbol.iterator] === "function"
        ? (other as Iterable<readonly [unknown, unknown]>)
        : Object.entries(other as Record<string, unknown>);
    for (const [key, value] of entries) {
      this.setItem(key, value);
    }
  }

  /** PORT: Python `__iter__` — iterates keys. */
  [Symbol.iterator](): IterableIterator<string> {
    return this._userDict.keys();
  }

  /** Delete `key` without raising if it does not exist. */
  discard(key: string): void {
    this._userDict.delete(key);
  }

  /**
   * Store all changes to the underlying {@link XData} instance. Not required
   * when using {@link withContext} / {@link withEntity}.
   *
   * @throws DXFValueError invalid chars "\n" or "\r" in a string
   * @throws DXFTypeError invalid data type
   */
  commit(): void {
    const xlist = this._xlist;
    xlist.clear();
    for (const [key, value] of this._userDict.entries()) {
      xlist.append(key);
      xlist.append(value);
    }
    xlist.commit();
  }
}
