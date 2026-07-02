// Port of upstream/tests/test_01_dxf_entities/test_105_xdata.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { Matrix44 } from "../../src/math/matrix44.js";
import {
  DXFValueError,
  DXFStructureError,
  DXFTypeError,
} from "../../src/lldxf/const.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { dxftag, tuplesToTags, DXFTag, type TagTuple } from "../../src/lldxf/types.js";
import {
  Tags,
  findBeginAndEndOfEncodedXdataTags,
  NotFoundException,
} from "../../src/lldxf/tags.js";
import {
  XData,
  XDataUserDict,
  XDataUserList,
  transformXdataTags,
} from "../../src/entities/xdata.js";
import { filterInvalidXdataGroupCodes } from "../../src/lldxf/repair.js";
import { expectApprox } from "../helpers.js";

/** Element-wise equality of a stored tag list against DXFTag/tuple expectations. */
function expectTagsEqual(
  actual: readonly DXFTag[],
  expected: readonly (DXFTag | TagTuple)[],
): void {
  expect(actual.length, "tag list length").toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(
      actual[i]!.isEqual(expected[i]!),
      `tag ${i}: ${actual[i]} != ${JSON.stringify(expected[i])}`,
    ).toBe(true);
  }
}

/** Mockup tag writer. */
class TagWriter {
  tags: Tags[] = [];
  writeTags(tags: Tags): void {
    this.tags.push(tags);
  }
}

function makeXdata(): XData {
  const xtags = ExtendedTags.fromText(
    `0
DXFENTITY
1001
MOZMAN
1000
DataStr1
1000
DataStr2
1040
3.14
1001
ACAD
1000
AutoDesk
1000
Revit`,
  );
  return new XData(xtags.xdata);
}

describe("XData", () => {
  it("empty xdata", () => {
    const xdata = new XData();
    expect(xdata.length).toBe(0);
    const tagwriter = new TagWriter();
    xdata.exportDxf(tagwriter);
    expect(tagwriter.tags.length).toBe(0);
  });

  it("add data", () => {
    const xdata = makeXdata();
    expect(xdata.has("XXX")).toBe(false);
    xdata.add("XXX", [[1000, "Extended Data String"]]);
    expect(xdata.has("XXX")).toBe(true);
  });

  it("safe init", () => {
    const tags = ExtendedTags.fromText(
      `0
DXFENTITY
1001
MOZMAN
1000
DataStr1
1000
DataStr2
1007
XXX
1040
3.14
1001
ACAD
1000
AutoDesk
1000
Revit`,
    );

    const xdata = XData.safeInit(tags.xdata);
    const data = xdata.get("MOZMAN");
    expect(
      data.some((tag) => tag.code === 1007),
      "invalid group code 1007 should be removed",
    ).toBe(false);
    expect(xdata.has("ACAD")).toBe(true);
  });

  it.each([1, 0, 1007])("prevent adding invalid data (group_code=%i)", (groupCode) => {
    const xdata = new XData();
    expect(() => xdata.add("INVALID", [[groupCode, "String"]])).toThrow(
      DXFValueError,
    );
    expect(xdata.has("INVALID")).toBe(false);
  });

  it("get data", () => {
    const xdata = makeXdata();
    expect(xdata.has("MOZMAN")).toBe(true);
    const tags = xdata.get("MOZMAN");
    expect(tags.length).toBe(4);
    expect(tags[0]!.isEqual([1001, "MOZMAN"])).toBe(true);
    expect(tags[1]!.isEqual([1000, "DataStr1"])).toBe(true);
    expect(tags[2]!.isEqual([1000, "DataStr2"])).toBe(true);
    expect(tags[3]!.isEqual([1040, 3.14])).toBe(true);

    expect(() => xdata.get("XXX")).toThrow(DXFValueError);
  });

  it("replace xdata", () => {
    const xdata = makeXdata();
    expect(xdata.length).toBe(2);
    xdata.add("MOZMAN", [[1000, "XXX"]]);
    expect(xdata.length, "replace existing XDATA").toBe(2);

    const tags = xdata.get("MOZMAN");
    expect(tags[0]!.isEqual([1001, "MOZMAN"])).toBe(true);
    expect(tags[1]!.isEqual([1000, "XXX"])).toBe(true);
  });

  it("discard xdata", () => {
    const xdata = makeXdata();
    expect(xdata.length).toBe(2);
    xdata.discard("MOZMAN");
    expect(xdata.length).toBe(1);
    expect(xdata.has("MOZMAN")).toBe(false);
    // ignore non existing appids
    xdata.discard("xxx");
    expect(xdata.length).toBe(1);
  });

  it.skip("cloning (copy.deepcopy — needs entity copy machinery, phase 4)", () => {});

  it("dxf export", () => {
    const xdata = makeXdata();
    const tagwriter = new TagWriter();
    xdata.exportDxf(tagwriter);
    const result = tagwriter.tags;
    expect(result.length).toBe(2);
    // appids in original order
    expect(result[0]![0]!.isEqual([1001, "MOZMAN"])).toBe(true);
    expect(result[1]![0]!.isEqual([1001, "ACAD"])).toBe(true);
  });

  it("has xdata list", () => {
    const xdata = makeXdata();
    expect(xdata.hasXlist("ACAD", "DSTYLE")).toBe(false);
  });

  it("get xlist exception", () => {
    const xdata = makeXdata();
    expect(() => xdata.getXlist("ACAD", "DSTYLE")).toThrow(DXFValueError);
  });

  it("set xdata list", () => {
    const xdata = makeXdata();
    xdata.setXlist("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    let data = xdata.getXlist("ACAD", "DSTYLE");
    expect(data.length).toBe(5);
    expectTagsEqual(data, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 1],
      [1000, "String"],
      [1002, "}"],
    ]);
    // add another list to ACAD
    xdata.setXlist("ACAD", "MOZMAN", [
      [1070, 2],
      [1000, "mozman"],
    ]);
    data = xdata.getXlist("ACAD", "MOZMAN");
    expect(data.length).toBe(5);
    expectTagsEqual(data, [
      [1000, "MOZMAN"],
      [1002, "{"],
      [1070, 2],
      [1000, "mozman"],
      [1002, "}"],
    ]);
    data = xdata.get("ACAD");
    expect(data.length).toBe(10 + 3);
  });

  it("discard xdata list", () => {
    const xdata = makeXdata();
    xdata.setXlist("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    const xdataList = xdata.getXlist("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(5);
    xdata.discardXlist("ACAD", "DSTYLE");
    expect(() => xdata.getXlist("ACAD", "DSTYLE")).toThrow(DXFValueError);

    xdata.discardXlist("ACAD", "DSTYLE");
  });

  it("replace xdata list", () => {
    const xdata = makeXdata();
    xdata.setXlist("ACAD", "DSTYLE", [
      [1070, 1],
      [1000, "String"],
    ]);
    let xdataList = xdata.getXlist("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(5);
    expectTagsEqual(xdataList, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 1],
      [1000, "String"],
      [1002, "}"],
    ]);
    xdata.setXlist("ACAD", "DSTYLE", [
      [1070, 2],
      [1000, "mozman"],
      [1000, "data"],
    ]);
    xdataList = xdata.getXlist("ACAD", "DSTYLE");
    expect(xdataList.length).toBe(6);
    expectTagsEqual(xdataList, [
      [1000, "DSTYLE"],
      [1002, "{"],
      [1070, 2],
      [1000, "mozman"],
      [1000, "data"],
      [1002, "}"],
    ]);
    // replace not existing list -> append list
    xdata.replaceXlist("ACAD", "MOZMAN", [
      [1070, 3],
      [1000, "new"],
    ]);
    xdataList = xdata.getXlist("ACAD", "MOZMAN");
    expect(xdataList.length).toBe(5);
    expectTagsEqual(xdataList, [
      [1000, "MOZMAN"],
      [1002, "{"],
      [1070, 3],
      [1000, "new"],
      [1002, "}"],
    ]);
    const data = xdata.get("ACAD");
    expect(data.length).toBe(6 + 5 + 3);
  });

  it("polyline with xdata", () => {
    const xdata = new XData(
      new ExtendedTags(
        filterInvalidXdataGroupCodes(Tags.fromText(POLYLINE_WITH_INVALID_XDATA)),
      ).xdata,
    );
    expect(xdata.length).toBe(2);
    expect(xdata.get("AVE_ENTITY_MATERIAL").length).toBe(27);
  });

  it("remove all none xdata group codes", () => {
    const tags = Tags.fromText(POLYLINE_WITH_INVALID_XDATA);
    const filtered = [...filterInvalidXdataGroupCodes(tags)];
    expect(filtered.length).toBe(32);
  });
});

const POLYLINE_WITH_INVALID_XDATA = `  0
POLYLINE
  5
2A
  8
T-POLYFACE-3DS
 62
     3
 66
     1
 10
0.0
 20
0.0
 30
0.0
 70
    64
 71
     8
 72
    12
1001
AVE_FINISH
1002
{
1070
     0
1005
0
1002
}
1001
AVE_ENTITY_MATERIAL
1002
{
1000

1002
{
1071
        0
1070
     0
1070
     0
1002
{
1070
     0
1070
     0
1070
     0
1040
0.0
1002
}
1070
     0
1070
     0
1002
{
1002
}
1002
}
1002
{
1002
}
1002
{
1002
}
1011
0.0
1021
0.0
1031
0.0
1021
0.0
1031
0.0
1011
1.0
1021
0.0
1031
0.0
1021
0.0
1031
0.0
1011
0.0
1021
0.0
1031
0.0
1021
1.0
1031
0.0
1011
0.0
1021
0.0
1031
0.0
1021
0.0
1031
1.0
1002
}
`;

const COLUMNS_SPEC = `1001
ACAD
1000
ACAD_MTEXT_COLUMN_INFO_BEGIN
1000
ACAD_MTEXT_COLUMN_INFO_END
`;

const WITHOUT_END_TAG = `1000
ACAD_MTEXT_COLUMN_INFO_BEGIN
`;

const WITHOUT_BEGIN_TAG = `1000
ACAD_MTEXT_COLUMN_INFO_END
`;

describe("EncodedXDATATags", () => {
  it("find begin and end of column info", () => {
    const [start] = findBeginAndEndOfEncodedXdataTags(
      "ACAD_MTEXT_COLUMN_INFO",
      Tags.fromText(COLUMNS_SPEC),
    );
    // PORT: upstream asserts `start, end == (1, 3)`, which Python parses as
    // `assert start, (end == (1, 3))` — i.e. only `start` truthy is checked.
    expect(start).toBeTruthy();
  });

  it("raise exception if not found", () => {
    expect(() =>
      findBeginAndEndOfEncodedXdataTags("MOZMAN", Tags.fromText(COLUMNS_SPEC)),
    ).toThrow(NotFoundException);
  });

  it("raise exception without end tag", () => {
    expect(() =>
      findBeginAndEndOfEncodedXdataTags(
        "ACAD_MTEXT_COLUMN_INFO",
        Tags.fromText(WITHOUT_END_TAG),
      ),
    ).toThrow(DXFStructureError);
  });

  it("raise exception without begin tag", () => {
    expect(() =>
      findBeginAndEndOfEncodedXdataTags(
        "ACAD_MTEXT_COLUMN_INFO",
        Tags.fromText(WITHOUT_BEGIN_TAG),
      ),
    ).toThrow(DXFStructureError);
  });
});

const LIST1 = `1001
EZDXF
1000
DefaultList
1002
{
1000
VALUE
1000
CONTENT
1002
}
`;

const USER_LIST = `1001
MyAppID
1000
MyUserList
1002
{
1000
VALUE
1000
CONTENT
1002
}
`;

describe("XDataUserList", () => {
  const list1 = () => Tags.fromText(LIST1);
  const userList = () => Tags.fromText(USER_LIST);

  it("load not existing list", () => {
    const xlist = new XDataUserList(new XData());
    expect(xlist.length).toBe(0);
  });

  it("load existing list", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    expect(xlist.length).toBe(2);
    expect(xlist.at(0)).toBe("VALUE");
    expect(xlist.at(1)).toBe("CONTENT");
  });

  it("load user list", () => {
    const xlist = new XDataUserList(new XData([userList()]), "MyUserList", "MyAppID");
    expect(xlist.length).toBe(2);
    expect(xlist.at(0)).toBe("VALUE");
    expect(xlist.at(1)).toBe("CONTENT");
  });

  it("list-like getitem interface", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    expect(xlist.length).toBe(2);
    expect(xlist.at(-1)).toBe("CONTENT");
    expect([...xlist]).toEqual(["VALUE", "CONTENT"]);
  });

  it("list-like setitem interface", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    xlist.setItem(0, 15);
    expect(xlist.at(0)).toBe(15);
  });

  it("list-like insert interface", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    xlist.insert(0, 17);
    expect(xlist.at(0)).toBe(17);
    expect(xlist.length).toBe(3);
  });

  it("list-like delitem interface", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    xlist.delItem(0);
    expect(xlist.length).toBe(1);
    expect(xlist.at(0)).toBe("CONTENT");
  });

  it("commit creates valid XDATA", () => {
    const xlist = new XDataUserList();
    xlist.extend(["String", new Vec3(1, 2, 3), 3.1415, 256]);
    xlist.commit();
    const tags = xlist.xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultList"),
      dxftag(1002, "{"),
      dxftag(1000, "String"),
      dxftag(1010, [1, 2, 3]),
      dxftag(1040, 3.1415),
      dxftag(1071, 256),
      dxftag(1002, "}"),
    ]);
  });

  it("commit replaces existing XDATA", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    xlist.clear();
    xlist.extend(["String", new Vec3(1, 2, 3), 3.1415, 256]);
    xlist.commit();
    const tags = xlist.xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultList"),
      dxftag(1002, "{"),
      dxftag(1000, "String"),
      dxftag(1010, [1, 2, 3]),
      dxftag(1040, 3.1415),
      dxftag(1071, 256),
      dxftag(1002, "}"),
    ]);
  });

  it("modify existing XDATA", () => {
    const xlist = new XDataUserList(new XData([list1()]));
    xlist.setItem(0, 3.1415);
    xlist.setItem(1, 256);
    xlist.commit();
    const tags = xlist.xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultList"),
      dxftag(1002, "{"),
      dxftag(1040, 3.1415),
      dxftag(1071, 256),
      dxftag(1002, "}"),
    ]);
  });

  it("modify existing user list", () => {
    const xlist = new XDataUserList(new XData([userList()]), "MyUserList", "MyAppID");
    xlist.setItem(0, 3.1415);
    xlist.setItem(1, 256);
    xlist.commit();
    const tags = xlist.xdata.get("MyAppID");
    expectTagsEqual(tags, [
      dxftag(1001, "MyAppID"),
      dxftag(1000, "MyUserList"),
      dxftag(1002, "{"),
      dxftag(1040, 3.1415),
      dxftag(1071, 256),
      dxftag(1002, "}"),
    ]);
  });

  it("context manager interface", () => {
    const xdata = new XData();
    new XDataUserList(xdata).withContext((xlist) => {
      xlist.extend(["String", new Vec3(1, 2, 3), 3.1415, 256]);
    });

    const tags = xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultList"),
      dxftag(1002, "{"),
      dxftag(1000, "String"),
      dxftag(1010, [1, 2, 3]),
      dxftag(1040, 3.1415),
      dxftag(1071, 256),
      dxftag(1002, "}"),
    ]);
  });

  it.each(["\n", "\r"])(
    "invalid line break characters raise exception (%j)",
    (char) => {
      const xlist = new XDataUserList();
      xlist.append(char);
      expect(() => xlist.commit()).toThrow(DXFValueError);
    },
  );

  it("too long string raise exception", () => {
    // The XDATA limit for group code 1000 is 255 characters
    const xlist = new XDataUserList();
    xlist.append("0123456789".repeat(26));
    expect(() => xlist.commit()).toThrow(DXFValueError);
  });
});

const DICT1 = `1001
EZDXF
1000
DefaultDict
1002
{
1000
Key0
1000
StringValue
1000
Float
1040
3.1415
1002
}
`;

const USER_DICT = `1001
MyAppID
1000
MyUserDict
1002
{
1000
MyKey
1000
MyString
1000
Int
1071
65535
1002
}
`;

describe("XDataUserDict", () => {
  const dict1 = () => Tags.fromText(DICT1);
  const userDict = () => Tags.fromText(USER_DICT);

  it("load not existing dict", () => {
    const xdict = new XDataUserDict(new XData());
    expect(xdict.length).toBe(0);
  });

  it("load existing dict", () => {
    const xdict = new XDataUserDict(new XData([dict1()]));
    expect(xdict.length).toBe(2);
    expect(xdict.get("Key0")).toBe("StringValue");
    expect(xdict.get("Float")).toBe(3.1415);
  });

  it("load user dict", () => {
    const xdict = new XDataUserDict(new XData([userDict()]), "MyUserDict", "MyAppID");
    expect(xdict.length).toBe(2);
    expect(xdict.get("MyKey")).toBe("MyString");
    expect(xdict.get("Int")).toBe(65535);
  });

  it("dict-like interface", () => {
    const xdict = new XDataUserDict(new XData([dict1()]));
    expect(xdict.length).toBe(2);
    expect(xdict.has("Key0")).toBe(true);
    expect(xdict.keys()).toEqual(["Key0", "Float"]);
    expect(xdict.values()).toEqual(["StringValue", 3.1415]);
  });

  it("dict-like setitem interface", () => {
    const xdict = new XDataUserDict();
    xdict.setItem("Test", 17);
    expect(xdict.length).toBe(1);
    expect(xdict.has("Test")).toBe(true);
  });

  // PORT: upstream parametrizes `[0, 3.14, (1, 1), Vec3()]`. JS object keys are
  // always strings, so numeric/tuple keys are passed directly to setItem.
  it.each([[0], [3.14], [[1, 1]], [new Vec3()]])(
    "setitem accepts only strings (%j)",
    (data) => {
      const xdict = new XDataUserDict();
      expect(() => xdict.setItem(data, "abc")).toThrow(DXFTypeError);
    },
  );

  it("dict-like del interface", () => {
    const xdict = new XDataUserDict(new XData([dict1()]));
    xdict.delItem("Key0");
    expect(xdict.length).toBe(1);
    xdict.clear();
    expect(xdict.length).toBe(0);
  });

  it("discard non existing key", () => {
    const xdict = new XDataUserDict();
    xdict.discard("XXX");
    expect(xdict.length).toBe(0);
  });

  it("commit creates valid XDATA", () => {
    const xdict = new XDataUserDict();
    xdict.setItem("Key0", "StringValue");
    xdict.setItem("Float", 3.1415);
    xdict.commit();
    const tags = xdict.xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultDict"),
      dxftag(1002, "{"),
      dxftag(1000, "Key0"),
      dxftag(1000, "StringValue"),
      dxftag(1000, "Float"),
      dxftag(1040, 3.1415),
      dxftag(1002, "}"),
    ]);
  });

  it("context manager interface", () => {
    const xdata = new XData();
    new XDataUserDict(xdata).withContext((xdict) => {
      xdict.setItem("Key1", 256);
      xdict.setItem("Key2", "Value2");
    });

    const tags = xdata.get("EZDXF");
    expectTagsEqual(tags, [
      dxftag(1001, "EZDXF"),
      dxftag(1000, "DefaultDict"),
      dxftag(1002, "{"),
      dxftag(1000, "Key1"),
      dxftag(1071, 256),
      dxftag(1000, "Key2"),
      dxftag(1000, "Value2"),
      dxftag(1002, "}"),
    ]);
  });

  it("update from dict", () => {
    const xdict = new XDataUserDict();
    xdict.update({ a: 1, b: "str" });
    expect(xdict.get("a")).toBe(1);
    expect(xdict.get("b")).toBe("str");
  });

  it("update supports only string keys", () => {
    const xdict = new XDataUserDict();
    // PORT: upstream passes `{0: 1}` (integer key). JS object keys stringify, so
    // a Map preserves the numeric key to exercise the string-key check.
    expect(() => xdict.update(new Map<unknown, unknown>([[0, 1]]))).toThrow(
      DXFTypeError,
    );
  });
});

describe("XDataTransformation", () => {
  const makeTags = () =>
    new Tags(
      tuplesToTags([
        [1001, "EZDXF"],
        [1010, [10, 20, 30]],
        [1011, [11, 21, 31]],
        [1012, [12, 22, 32]],
        [1013, [13, 23, 33]],
        [1041, 2],
        [1042, 2],
      ]),
    );

  it("move", () => {
    const data = new Tags(
      transformXdataTags(makeTags(), Matrix44.translate(100, 100, 100)),
    );
    // 1010 - fixed 3D point -> no transformation
    expect(new Vec3([10, 20, 30]).isclose(data[1]!.value as Vec3)).toBe(true);
    // 1011 - move, scale, rotate and mirror
    expect(new Vec3([111, 121, 131]).isclose(data[2]!.value as Vec3)).toBe(true);
    // 1012 - scale, rotate and mirror
    expect(new Vec3([12, 22, 32]).isclose(data[3]!.value as Vec3)).toBe(true);
    // 1013 - rotate and mirror
    expect(new Vec3([13, 23, 33]).isclose(data[4]!.value as Vec3)).toBe(true);
    // 1041 - scale distance
    expectApprox(data[5]!.value as number, 2);
    // 1042 - scale factor
    expectApprox(data[6]!.value as number, 2);
  });

  it("scale", () => {
    const data = new Tags(transformXdataTags(makeTags(), Matrix44.scale(2, 2, 2)));
    expect(new Vec3([10, 20, 30]).isclose(data[1]!.value as Vec3)).toBe(true);
    expect(new Vec3([22, 42, 62]).isclose(data[2]!.value as Vec3)).toBe(true);
    expect(new Vec3([24, 44, 64]).isclose(data[3]!.value as Vec3)).toBe(true);
    expect(new Vec3([13, 23, 33]).isclose(data[4]!.value as Vec3)).toBe(true);
    expectApprox(data[5]!.value as number, 4);
    expectApprox(data[6]!.value as number, 4);
  });

  it("mirror x", () => {
    const data = new Tags(transformXdataTags(makeTags(), Matrix44.scale(-1, 1, 1)));
    expect(new Vec3([10, 20, 30]).isclose(data[1]!.value as Vec3)).toBe(true);
    expect(new Vec3([-11, 21, 31]).isclose(data[2]!.value as Vec3)).toBe(true);
    expect(new Vec3([-12, 22, 32]).isclose(data[3]!.value as Vec3)).toBe(true);
    expect(new Vec3([-13, 23, 33]).isclose(data[4]!.value as Vec3)).toBe(true);
    // 1041 - scale distance - BricsCAD transforms to -2 ???
    expectApprox(data[5]!.value as number, 2);
    // 1042 - scale factor - BricsCAD transforms to -2 ???
    expectApprox(data[6]!.value as number, 2);
  });

  it("scale and mirror y", () => {
    const data = new Tags(transformXdataTags(makeTags(), Matrix44.scale(2, -2, 2)));
    expect(new Vec3([22, -42, 62]).isclose(data[2]!.value as Vec3)).toBe(true);
    expect(new Vec3([24, -44, 64]).isclose(data[3]!.value as Vec3)).toBe(true);
    expect(new Vec3([13, -23, 33]).isclose(data[4]!.value as Vec3)).toBe(true);
    expectApprox(data[5]!.value as number, 4);
    expectApprox(data[6]!.value as number, 4);
  });

  it("rotate", () => {
    const data = new Tags(
      transformXdataTags(makeTags(), Matrix44.zRotate(Math.PI / 2)),
    );
    expect(new Vec3([-21, 11, 31]).isclose(data[2]!.value as Vec3)).toBe(true);
    expect(new Vec3([-22, 12, 32]).isclose(data[3]!.value as Vec3)).toBe(true);
    expect(new Vec3([-23, 13, 33]).isclose(data[4]!.value as Vec3)).toBe(true);
    expectApprox(data[5]!.value as number, 2);
    expectApprox(data[6]!.value as number, 2);
  });
});
