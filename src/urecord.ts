//  Copyright (c) 2021-2022, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/urecord.py.
//
// UserRecord: store user data in an XRECORD entity. The group code 302 is used
// as a structure tag. All supported data types have a fixed group code:
//   - str: 1
//   - int: 90 (32-bit values)
//   - float: 40 (doubles)
//   - Vec3, Vec2: 10, 20, 30 (Vec2 is stored as Vec3)
//   - list, tuple: starts with tag (302, "[") and ends with tag (302, "]")
//   - dict: starts with tag (302, "{") and ends with tag (302, "}")
//
// The str type can have a max. length of 2049 characters and cannot contain
// "\n" or "\r".
//
// BinaryRecord: store arbitrary binary data in an XRECORD entity.

import { DXFTypeError, DXFStructureError, DXFValueError } from "./lldxf/const.js";
import { XRecord } from "./entities/dxfobj.js";
import { Tags, binaryDataToDxfTags } from "./lldxf/tags.js";
import { dxftag } from "./lldxf/types.js";
import { Vec3, Vec2, type UVec } from "./math/index.js";
import { take2 } from "./tools/utils.js";
import { bytesToHexstr } from "./tools/binarydata.js";
import type { Drawing } from "./document.js";

const TYPE_GROUP_CODE = 2;
const STR_GROUP_CODE = 1;
const INT_GROUP_CODE = 90;
const FLOAT_GROUP_CODE = 40;
const VEC3_GROUP_CODE = 10;
const COLLECTION_GROUP_CODE = 302;
const START_LIST = "[";
const END_LIST = "]";
const START_DICT = "{";
const END_DICT = "}";
const DEFAULT_NAME = "UserRecord";

/**
 * A value that can be stored in a {@link UserRecord}: string, number, Vec2/Vec3,
 * a nested list of such values, or a dict of them.
 *
 * PORT: Python dicts (Mapping) become plain objects here; the test suite only
 * uses string keys, so an object with string keys is a faithful stand-in.
 */
export type UserData =
  | string
  | number
  | Vec3
  | Vec2
  | UserData[]
  | { [key: string]: UserData };

export class UserRecord {
  xrecord: XRecord;
  name: string;
  data: UserData[];

  /**
   * Setup a {@link UserRecord} with the given `name`. The data is stored in the
   * given `xrecord`, or in a new {@link XRecord} if omitted. If `doc` is given
   * the new xrecord is added to the OBJECTS section of the DXF document.
   *
   * Changes to the content have to be committed at the end to be stored in the
   * underlying {@link xrecord}.
   */
  constructor({
    xrecord,
    name = DEFAULT_NAME,
    doc,
  }: { xrecord?: XRecord; name?: string; doc?: Drawing } = {}) {
    if (xrecord === undefined) {
      if (doc === undefined) {
        xrecord = XRecord.new() as XRecord;
      } else {
        xrecord = doc.objects.newEntity("XRECORD", {}) as unknown as XRecord;
      }
    }
    this.xrecord = xrecord;
    this.name = String(name);
    this.data = parseXrecord(this.xrecord, this.name);
  }

  /** DXF handle of the underlying {@link XRecord}. */
  get handle(): string | null {
    return (this.xrecord.dxf.get("handle") as string | null) ?? null;
  }

  /** PORT: `__str__` — Python `str(self.data)` list repr. */
  toString(): string {
    return pyReprList(this.data);
  }

  /**
   * Store {@link data} in the underlying {@link XRecord}. This call is not
   * required when using the class as a context manager in Python.
   *
   * @throws DXFValueError invalid chars "\n" or "\r" in a string
   * @throws DXFTypeError invalid data type
   */
  commit(): XRecord {
    this.xrecord.tags = compileUserRecord(this.name, this.data);
    return this.xrecord;
  }
}

export function parseXrecord(xrecord: XRecord, name: string): UserData[] {
  const data: UserData[] = [];
  const tags = xrecord.tags;
  if (tags.length) {
    const { code, value } = tags[0]!;
    if (code !== TYPE_GROUP_CODE && value !== name) {
      throw new DXFTypeError(
        `${String(xrecord)} is not an user record of type ${name}`,
      );
    }
    for (const item of parseItems(new Tags(tags.slice(1)))) {
      data.push(item);
    }
  }
  return data;
}

export function parseItems(tags: Tags): UserData[] {
  const stack: UserData[][] = [];
  let items: UserData[] = [];
  for (const tag of tags) {
    const code = tag.code;
    const value = tag.value;
    if (code === STR_GROUP_CODE) {
      items.push(String(value));
    } else if (code === INT_GROUP_CODE) {
      items.push(value as number);
    } else if (code === FLOAT_GROUP_CODE) {
      items.push(value as number);
    } else if (code === VEC3_GROUP_CODE) {
      items.push(new Vec3(value as UVec));
    } else if (
      code === COLLECTION_GROUP_CODE &&
      (value === START_LIST || value === START_DICT)
    ) {
      stack.push(items);
      items = [];
    } else if (
      code === COLLECTION_GROUP_CODE &&
      (value === END_LIST || value === END_DICT)
    ) {
      const prevLevel = stack.pop();
      if (prevLevel === undefined) {
        throw new DXFStructureError(
          `invalid nested structure, mismatch of structure tags` +
            ` (${COLLECTION_GROUP_CODE}, ...)`,
        );
      }
      if (value === END_DICT) {
        const obj: { [key: string]: UserData } = {};
        for (const [k, v] of take2(items)) {
          obj[String(k)] = v;
        }
        prevLevel.push(obj);
      } else {
        prevLevel.push(items);
      }
      items = prevLevel;
    } else {
      throw new DXFValueError(`invalid group code in tag: (${code}, ${value})`);
    }
  }
  if (stack.length) {
    throw new DXFStructureError(
      `invalid nested structure, mismatch of structure tags` +
        `(${COLLECTION_GROUP_CODE}, ...)`,
    );
  }
  return items;
}

export function compileUserRecord(name: string, data: Iterable<UserData>): Tags {
  const tags = new Tags();
  tags.push(dxftag(TYPE_GROUP_CODE, name));
  for (const tag of tagsFromList(data)) tags.push(tag);
  return tags;
}

function tagsFromList(items: Iterable<UserData>): Tags {
  const tags = new Tags();
  for (const item of items) {
    if (typeof item === "string") {
      if (item.length > 2049) {
        // DXF R2000 limit for group codes 0-9
        throw new DXFValueError("string too long, max. 2049 characters");
      }
      if (item.includes("\n") || item.includes("\r")) {
        throw new DXFValueError("found invalid line break '\\n' or '\\r'");
      }
      tags.push(dxftag(STR_GROUP_CODE, item));
    } else if (typeof item === "number") {
      // PORT: Python dispatches on int vs float; JS has only `number`, so an
      // integer value uses group code 90 and a non-integer uses 40.
      if (Number.isInteger(item)) {
        tags.push(dxftag(INT_GROUP_CODE, item));
      } else {
        tags.push(dxftag(FLOAT_GROUP_CODE, item));
      }
    } else if (item instanceof Vec3) {
      tags.push(dxftag(VEC3_GROUP_CODE, item));
    } else if (item instanceof Vec2) {
      tags.push(dxftag(VEC3_GROUP_CODE, new Vec3(item)));
    } else if (Array.isArray(item)) {
      tags.push(dxftag(COLLECTION_GROUP_CODE, START_LIST));
      for (const t of tagsFromList(item)) tags.push(t);
      tags.push(dxftag(COLLECTION_GROUP_CODE, END_LIST));
    } else if (item !== null && typeof item === "object") {
      tags.push(dxftag(COLLECTION_GROUP_CODE, START_DICT));
      for (const t of tagsFromList(keyValueList(item))) tags.push(t);
      tags.push(dxftag(COLLECTION_GROUP_CODE, END_DICT));
    } else {
      throw new DXFTypeError(`unsupported type: ${typeof item}`);
    }
  }
  return tags;
}

function* keyValueList(data: {
  [key: string]: UserData;
}): IterableIterator<UserData> {
  for (const k of Object.keys(data)) {
    yield k;
    yield data[k]!;
  }
}

export class BinaryRecord {
  xrecord: XRecord;
  data: Uint8Array;

  /**
   * Setup a {@link BinaryRecord}. The data is stored in the given `xrecord`, or
   * in a new {@link XRecord} if omitted. If `doc` is given the new xrecord is
   * added to the OBJECTS section of the DXF document.
   */
  constructor({ xrecord, doc }: { xrecord?: XRecord; doc?: Drawing } = {}) {
    if (xrecord === undefined) {
      if (doc === undefined) {
        xrecord = XRecord.new() as XRecord;
      } else {
        xrecord = doc.objects.newEntity("XRECORD", {}) as unknown as XRecord;
      }
    }
    this.xrecord = xrecord;
    this.data = parseBinaryData(this.xrecord.tags);
  }

  /** DXF handle of the underlying {@link XRecord}. */
  get handle(): string | null {
    return (this.xrecord.dxf.get("handle") as string | null) ?? null;
  }

  /** PORT: `__str__` — hex string of the binary data. */
  toString(): string {
    return bytesToHexstr(this.data);
  }

  /**
   * Store binary {@link data} in the underlying {@link XRecord}. This call is
   * not required when using the class as a context manager in Python.
   */
  commit(): XRecord {
    if (!(this.data instanceof Uint8Array)) {
      throw new Error("expected binary data");
    }
    this.xrecord.tags = binaryDataToDxfTags(this.data, 160, 310, 127);
    return this.xrecord;
  }
}

export function parseBinaryData(tags: Tags): Uint8Array {
  if (tags.length && tags[0]!.code === 160) {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (const t of tags) {
      if (t.code === 310) {
        const chunk = t.value as Uint8Array;
        chunks.push(chunk);
        total += chunk.length;
      }
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }
  return new Uint8Array(0);
}

/** PORT: Python `str(list)` repr for the values a UserRecord stores. */
function pyReprList(data: UserData[]): string {
  return `[${data.map(pyRepr).join(", ")}]`;
}

function pyRepr(item: UserData): string {
  if (typeof item === "string") {
    return `'${item}'`;
  }
  if (typeof item === "number") {
    return String(item);
  }
  if (item instanceof Vec3 || item instanceof Vec2) {
    return String(item);
  }
  if (Array.isArray(item)) {
    return pyReprList(item);
  }
  const entries = Object.keys(item).map(
    (k) => `'${k}': ${pyRepr(item[k]!)}`,
  );
  return `{${entries.join(", ")}}`;
}
