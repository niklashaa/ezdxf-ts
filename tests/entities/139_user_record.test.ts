//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_01_dxf_entities/test_139_user_record.py
import { describe, it, expect } from "vitest";
import {
  DXFStructureError,
  DXFValueError,
} from "../../src/lldxf/const.js";
import { Vec3, Vec2 } from "../../src/math/index.js";
import { Tags } from "../../src/lldxf/tags.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import {
  parseItems,
  compileUserRecord,
  parseBinaryData,
  UserRecord,
  BinaryRecord,
  type UserData,
} from "../../src/urecord.js";

// PORT: `xrecord.tags == [(code, value), ...]` — compare (code, value) pairs.
function tuples(tags: Iterable<DXFTag>): [number, unknown][] {
  return [...tags].map((t) => [t.code, t.value]);
}

// PORT: recursively normalize Vec3/Vec2 to plain arrays so parsed structures
// compare by value against the expected literals (Python compares NamedTuple
// vectors to plain tuples with `==`).
function norm(value: UserData): unknown {
  if (value instanceof Vec3) return [value.x, value.y, value.z];
  if (value instanceof Vec2) return [value.x, value.y];
  if (Array.isArray(value)) return value.map(norm);
  if (value !== null && typeof value === "object") {
    const obj = value as { [key: string]: UserData };
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(obj)) out[k] = norm(obj[k]!);
    return out;
  }
  return value;
}

describe("TestFlatRecord", () => {
  const tags = () => Tags.fromText(FLAT_RECORD);

  it("parse all", () => {
    const data = parseItems(tags());
    expect(data.length).toBe(4);
  });

  it("parse str", () => {
    const data = parseItems(tags())[0];
    expect(data).toBe("MyString");
    expect(typeof data).toBe("string");
  });

  it("parse float", () => {
    const data = parseItems(tags())[1];
    expect(data).toBe(3.1415);
    // PORT: JS has no int/float distinction; assert non-integer instead.
    expect(Number.isInteger(data)).toBe(false);
  });

  it("parse int", () => {
    const data = parseItems(tags())[2];
    expect(data).toBe(255);
    expect(typeof data).toBe("number");
    expect(Number.isInteger(data)).toBe(true);
  });

  it("parse vec3", () => {
    const data = parseItems(tags())[3];
    expect(data).toBeInstanceOf(Vec3);
    expect(norm(data!)).toEqual([7, 8, 9]);
  });
});

it("top level list", () => {
  const data = parseItems(Tags.fromText(LIST1));
  expect(norm(data)).toEqual(["MyString", ["ListItem1"], "Tail"]);
});

it("nested list inside list", () => {
  const data = parseItems(Tags.fromText(LIST2));
  expect(norm(data)).toEqual(["MyString", ["ListItem1", ["ListItem2"]], "Tail"]);
});

it("top level dict", () => {
  const data = parseItems(Tags.fromText(DICT1));
  expect(norm(data)).toEqual(["MyString", { Key1: "Value1" }, "Tail"]);
});

it("nested dict as dict value", () => {
  const data = parseItems(Tags.fromText(DICT2));
  expect(norm(data)).toEqual(["MyString", { Key1: { Key2: "Value2" } }, "Tail"]);
});

it("nested list as dict value", () => {
  const data = parseItems(Tags.fromText(DICT_LIST));
  expect(norm(data)).toEqual(["MyString", { Key: ["ListItem"] }, "Tail"]);
});

it("nested dict inside list", () => {
  const data = parseItems(Tags.fromText(LIST_DICT));
  expect(norm(data)).toEqual([
    "MyString",
    ["ListItem1", { Key: "Value" }, "ListItem2"],
    "Tail",
  ]);
});

it("missing open tag raises dxf structure error", () => {
  const tags = Tags.fromText("1\nListItem1\n302\n]");
  expect(() => parseItems(tags)).toThrow(DXFStructureError);
});

it("missing close tag raises dxf structure error", () => {
  const tags = Tags.fromText("302\n[\n1\nListItem1");
  expect(() => parseItems(tags)).toThrow(DXFStructureError);
});

it("invalid group code raises value error", () => {
  const tags = Tags.fromText("5\ninvalid\n");
  expect(() => parseItems(tags)).toThrow(DXFValueError);
});

it.each(["\n", "\r"])(
  "invalid line break characters raise exception (%j)",
  (char) => {
    expect(() => compileUserRecord("TEST", [`${char}`])).toThrow(DXFValueError);
  },
);

it("too long string raise exception", () => {
  // max. str length is 2049 - DXF R2000 limit for group codes 0-9
  expect(() => compileUserRecord("TEST", ["0123456789".repeat(205)])).toThrow(
    DXFValueError,
  );
});

describe("TestCompileData", () => {
  it("compile empty data", () => {
    const tags = compileUserRecord("TEST", []);
    expect(tuples(tags)[0]).toEqual([2, "TEST"]);
    expect(tags.length).toBe(1);
  });

  const simpleTypes: [string, UserData][] = [
    ["str", "MyString"],
    ["int", 257],
    ["float", 3.1415],
    ["Vec3", new Vec3(5, 6, 7)],
  ];
  it.each(simpleTypes)("compile simple types (%s)", (_id, value) => {
    const tags = compileUserRecord("TEST", [value]);
    expect(norm(parseItems(new Tags(tags.slice(1))))).toEqual(norm([value]));
  });

  const structures: [string, UserData[]][] = [
    ["flat list", [1, 2, 3]],
    ["flat dict", [{ key: "value" }]],
    ["nested list", ["head", [1, 2, 3], "tail"]],
    ["nested dict", ["head", { key: "value" }, "tail"]],
    ["list as dict value", ["head", { key: [1, 2, 3] }, "tail"]],
    ["dict inside a list", ["head", [1, 2, { key: "value" }], "tail"]],
  ];
  it.each(structures)("compile complex structures (%s)", (_id, struct) => {
    const tags = compileUserRecord("TEST", struct);
    expect(norm(parseItems(new Tags(tags.slice(1))))).toEqual(norm(struct));
  });
});

describe("TestUserRecord", () => {
  it("required final commit to store data in xrecord", () => {
    const userRecord = new UserRecord({ name: "MyRecord" });
    userRecord.data.push("str", 1, 3.1415);
    expect(userRecord.xrecord.tags.length).toBe(0);

    // calling commit() stores the data in the xrecord
    userRecord.commit();
    expect(tuples(userRecord.xrecord.tags)).toEqual([
      [2, "MyRecord"],
      [1, "str"],
      [90, 1],
      [40, 3.1415],
    ]);
  });

  it("works as context manager", () => {
    // PORT: no `with` statement — the context manager only calls commit() on
    // exit, so exercise commit() directly.
    const userRecord = new UserRecord({ name: "MyRecord" });
    userRecord.data.push("str", 1, 3.1415);
    userRecord.commit();
    expect(tuples(userRecord.xrecord.tags)).toEqual([
      [2, "MyRecord"],
      [1, "str"],
      [90, 1],
      [40, 3.1415],
    ]);
  });

  it("str", () => {
    const userRecord = new UserRecord({ name: "MyRecord" });
    userRecord.data.push("str", 1, 3.1415);
    userRecord.commit();
    expect(String(userRecord)).toBe("['str', 1, 3.1415]");
  });
});

it("parse binary data", () => {
  const expected = repeatBytes(
    Uint8Array.from([...bytesFromAscii("0123456789"), 0xab, 0xba]),
    2,
  );
  expect(parseBinaryData(Tags.fromText(BINARY_DATA))).toEqual(expected);
});

describe("TestBinaryRecord", () => {
  it("required final commit to store data in xrecord", () => {
    const userRecord = new BinaryRecord();
    userRecord.data = Uint8Array.from([0xfe, 0xfe]);
    expect(userRecord.xrecord.tags.length).toBe(0);
    // calling commit() stores the data in the xrecord
    userRecord.commit();
    expect(tuples(userRecord.xrecord.tags)).toEqual([
      [160, 2],
      [310, Uint8Array.from([0xfe, 0xfe])],
    ]);
  });

  it("works as context manager", () => {
    // PORT: exercise commit() directly (see UserRecord note).
    const userRecord = new BinaryRecord();
    userRecord.data = Uint8Array.from([0xfe, 0xfe]);
    userRecord.commit();
    expect(tuples(userRecord.xrecord.tags)).toEqual([
      [160, 2],
      [310, Uint8Array.from([0xfe, 0xfe])],
    ]);
  });

  it("stores line endings", () => {
    const userRecord = new BinaryRecord();
    userRecord.data = Uint8Array.from([0x0d, 0x0a]);
    userRecord.commit();
    expect(tuples(userRecord.xrecord.tags)).toEqual([
      [160, 2],
      [310, Uint8Array.from([0x0d, 0x0a])],
    ]);
  });

  it("str", () => {
    const record = new BinaryRecord();
    record.data = Uint8Array.from([0xfe, 0xfe]);
    expect(String(record)).toBe("FEFE");
  });
});

function bytesFromAscii(s: string): number[] {
  return [...s].map((c) => c.charCodeAt(0));
}

function repeatBytes(chunk: Uint8Array, times: number): Uint8Array {
  const out = new Uint8Array(chunk.length * times);
  for (let i = 0; i < times; i++) out.set(chunk, i * chunk.length);
  return out;
}

const FLAT_RECORD = `1
MyString
40
3.1415
90
255
10
7
20
8
30
9
`;

const LIST1 = `1
MyString
302
[
1
ListItem1
302
]
1
Tail
`;

const LIST2 = `1
MyString
302
[
1
ListItem1
302
[
1
ListItem2
302
]
302
]
1
Tail
`;

const DICT1 = `1
MyString
302
{
1
Key1
1
Value1
302
}
1
Tail
`;

const DICT2 = `1
MyString
302
{
1
Key1
302
{
1
Key2
1
Value2
302
}
302
}
1
Tail
`;

const DICT_LIST = `1
MyString
302
{
1
Key
302
[
1
ListItem
302
]
302
}
1
Tail
`;

const LIST_DICT = `1
MyString
302
[
1
ListItem1
302
{
1
Key
1
Value
302
}
1
ListItem2
302
]
1
Tail
`;

const BINARY_DATA = `160
24
310
30313233343536373839ABBA
310
30313233343536373839ABBA
`;
