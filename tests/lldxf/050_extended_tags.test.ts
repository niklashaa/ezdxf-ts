// Port of upstream/tests/test_00_dxf_low_level_structs/test_050_extended_tags.py
// Created: 30.04.2011, 2018 rewritten for pytest
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFTag } from "../../src/lldxf/types.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { DXFKeyError, DXFValueError } from "../../src/lldxf/const.js";

// PORT: TODO dedupe — minimal substitute for `ezdxf.lldxf.tagwriter.TagWriter`
// (out of scope, owned by another agent). `TagWriter.write_tags` iterates the
// tags and writes each `tag.dxfstr()` to a text stream; this collects the same
// string.
function writeTags(tags: Iterable<DXFTag>): string {
  let out = "";
  for (const tag of tags) out += tag.dxfstr();
  return out;
}

const xtags1 = (): ExtendedTags => ExtendedTags.fromText(XTAGS1);

describe("ExtendedTags XTAGS1", () => {
  it("test_init_appdata", () => {
    expect(xtags1().getAppData("{ACAD_XDICTIONARY")).not.toBeNull();
  });

  it("test_init_with_tags", () => {
    const tags = Tags.fromText(XTAGS1);
    const xtags = new ExtendedTags(tags);
    expect(xtags.subclasses.length).toBe(3);
    expect(xtags.xdata.length).toBe(1);
  });

  it("test_init_xdata", () => {
    expect(xtags1().getXdata("RAK")).not.toBeNull();
  });

  it("test_init_one_tag", () => {
    const xtags = new ExtendedTags([new DXFTag(0, "SECTION")]);
    expect(xtags.noclass[0]!.isEqual([0, "SECTION"])).toBe(true);
  });

  it("test_getitem", () => {
    const x = xtags1();
    expect(x.at(0)).toBe(x.noclass[0]);
  });

  it("test_appdata_content_count", () => {
    const xdict = xtags1().getAppData("{ACAD_XDICTIONARY");
    expect(xdict.length).toBe(3);
  });

  it("test_appdata_content", () => {
    const xdict = xtags1().getAppData("{ACAD_XDICTIONARY");
    expect(xdict.getFirstValue(360)).toBe("63D5");
  });

  it("test_tags_skips_appdata_content", () => {
    expect(() => xtags1().noclass.getFirstValue(360)).toThrow(DXFValueError);
  });

  it("test_xdata_content_count", () => {
    const rak = xtags1().getXdata("RAK");
    expect(rak.length).toBe(17);
  });

  it("test_tags_skips_xdata_content", () => {
    expect(() => xtags1().noclass.getFirstValue(1000)).toThrow(DXFValueError);
  });

  it("test_copy", () => {
    expect(writeTags(xtags1())).toBe(XTAGS1);
  });

  it("test_getitem_layer", () => {
    expect(xtags1().noclass[0]!.isEqual([0, "LAYER"])).toBe(true);
  });

  it("test_getitem_xdict", () => {
    expect(xtags1().noclass[2]!.isEqual([102, 0])).toBe(true);
  });

  it("test_getitem_parent", () => {
    expect(xtags1().noclass[3]!.isEqual([330, "18"])).toBe(true);
  });

  it("test_get_last_item", () => {
    expect(xtags1().noclass.at(-1)!.isEqual([330, "18"])).toBe(true);
  });

  it("test_tagscount", () => {
    // apdata counts as one tag and xdata counts as one tag.
    expect(xtags1().noclass.length).toBe(4);
  });

  it("test_subclass_AcDbSymbolTableRecord", () => {
    const subclass = xtags1().getSubclass("AcDbSymbolTableRecord");
    expect(subclass.length).toBe(1);
  });

  it("test_subclass_AcDbLayerTableRecord", () => {
    const subclass = xtags1().getSubclass("AcDbLayerTableRecord");
    expect(subclass.length).toBe(8);
  });

  it("test_clone_is_equal", () => {
    const x = xtags1();
    const clone = x.clone();
    expect(x).not.toBe(clone);
    expect(x.appdata).not.toBe(clone.appdata);
    expect(x.subclasses).not.toBe(clone.subclasses);
    expect(x.xdata).not.toBe(clone.xdata);
    expect(tagListEqual([...x], [...clone])).toBe(true);
  });

  it("test_replace_handle", () => {
    const x = xtags1();
    x.replaceHandle("AA");
    expect(x.getHandle()).toBe("AA");
  });
});

/** PORT: element-wise equality of two DXFTag lists — models Python `list == list`. */
function tagListEqual(a: readonly DXFTag[], b: readonly DXFTag[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!a[i]!.isEqual(b[i]!)) return false;
  }
  return true;
}

const XTAGS1 = `  0
LAYER
  5
7
102
{ACAD_XDICTIONARY
360
63D5
102
}
330
18
100
AcDbSymbolTableRecord
100
AcDbLayerTableRecord
  2
0
 70
0
 62
7
  6
CONTINUOUS
370
-3
390
8
347
805
1001
RAK
1000
{75-LÄNGENSCHNITT-14
1070
0
1070
7
1000
CONTINUOUS
1071
-3
1071
1
1005
8
1000
75-LÄNGENSCHNITT-14}
1000
{75-LÄNGENSCHNITT-2005
1070
0
1070
7
1000
CONTINUOUS
1071
-3
1071
1
1005
8
1000
75-LÄNGENSCHNITT-2005}
`;

const xtags2 = (): ExtendedTags => ExtendedTags.fromText(XTAGS2);

describe("ExtendedTags XTAGS2", () => {
  it("test_xdata_count", () => {
    expect(xtags2().xdata.length).toBe(3);
  });

  it("test_tags_count", () => {
    // 3 xdata chunks and two 'normal' tag.
    expect(xtags2().noclass.length).toBe(2);
  });

  it("test_xdata3_tags", () => {
    const xdata = xtags2().getXdata("XDATA3");
    expect(xdata[0]!.isEqual([1001, "XDATA3"])).toBe(true);
    expect(xdata[1]!.isEqual([1000, "TEXT-XDATA3"])).toBe(true);
    expect(xdata[2]!.isEqual([1070, 2])).toBe(true);
    expect(xdata[3]!.isEqual([1070, 3])).toBe(true);
  });

  it("test_new_data", () => {
    const x = xtags2();
    x.newXdata("NEWXDATA", [[1000, "TEXT"]]);
    expect(x.hasXdata("NEWXDATA")).toBe(true);

    const xdata = x.getXdata("NEWXDATA");
    expect(xdata[0]!.isEqual([1001, "NEWXDATA"])).toBe(true);
    expect(xdata[1]!.isEqual([1000, "TEXT"])).toBe(true);
  });

  it("test_set_new_data", () => {
    const x = xtags2();
    x.newXdata("NEWXDATA", [[1000, "Extended Data String"]]);
    expect(x.hasXdata("NEWXDATA")).toBe(true);

    const xdata = x.getXdata("NEWXDATA");
    expect(xdata[0]!.isEqual([1001, "NEWXDATA"])).toBe(true);
    expect(xdata[1]!.isEqual([1000, "Extended Data String"])).toBe(true);
  });

  it("test_append_xdata", () => {
    const x = xtags2();
    let xdata = x.getXdata("MOZMAN");
    expect(xdata.length).toBe(4);

    xdata.push(new DXFTag(1000, "Extended Data String"));
    xdata = x.getXdata("MOZMAN");
    expect(xdata.length).toBe(5);

    expect(xdata[4]!.isEqual(new DXFTag(1000, "Extended Data String"))).toBe(true);
  });
});

const XTAGS2 = `  0
LAYER
  5
7
1001
RAK
1000
TEXT-RAK
1070
1
1070
1
1001
MOZMAN
1000
TEXT-MOZMAN
1070
2
1070
2
1001
XDATA3
1000
TEXT-XDATA3
1070
2
1070
3
`;

const xtags3 = (): ExtendedTags => ExtendedTags.fromText(SPECIALCASE_TEXT);

describe("ExtendedTags SPECIALCASE_TEXT", () => {
  it("test_read_tags", () => {
    const subclass2 = xtags3().getSubclass("AcDbText");
    expect(subclass2[0]!.isEqual([100, "AcDbText"])).toBe(true);
  });

  it("test_read_tags_2", () => {
    const subclass2 = xtags3().getSubclass("AcDbText");
    expect(subclass2[0]!.isEqual([100, "AcDbText"])).toBe(true);
    expect(subclass2[3]!.isEqual([1, "Title:"])).toBe(true);
  });

  it("test_read_tags_3", () => {
    const subclass2 = xtags3().getSubclass("AcDbText", 3);
    expect(subclass2[0]!.isEqual([100, "AcDbText"])).toBe(true);
    expect(subclass2[1]!.isEqual([73, 2])).toBe(true);
  });

  it("test_key_error", () => {
    expect(() => xtags3().getSubclass("AcDbText", 4)).toThrow(DXFKeyError);
  });

  it("test_skip_empty_subclass", () => {
    const x = xtags3();
    x.subclasses[1] = new Tags(); // create empty subclass
    const subclass2 = x.getSubclass("AcDbText");
    expect(subclass2[0]!.isEqual([100, "AcDbText"])).toBe(true);
  });
});

const SPECIALCASE_TEXT = `  0
TEXT
5
8C9
330
6D
100
AcDbEntity
8
0
100
AcDbText
10
4.30
20
1.82
30
0.0
40
0.125
1
Title:
41
0.85
7
ARIALNARROW
100
AcDbText
73
2
`;

const ACAD_REACTORS = "{ACAD_REACTORS";

const xtags4 = (): ExtendedTags => ExtendedTags.fromText(NO_REACTORS);

describe("ExtendedTags NO_REACTORS", () => {
  it("test_get_not_existing_reactor", () => {
    expect(() => xtags4().getAppData(ACAD_REACTORS)).toThrow(DXFValueError);
  });

  it("test_new_reactors", () => {
    const x = xtags4();
    x.newAppData(ACAD_REACTORS);
    // code = 102, value = index in appdata list
    expect(x.noclass.at(-1)!.isEqual([102, 0])).toBe(true);
  });

  it("test_append_not_existing_reactors", () => {
    const x = xtags4();
    x.newAppData(ACAD_REACTORS, [new DXFTag(330, "DEAD")]);
    const reactors = x.getAppDataContent(ACAD_REACTORS);
    expect(reactors.length).toBe(1);
    expect(reactors[0]!.isEqual(new DXFTag(330, "DEAD"))).toBe(true);
  });

  it("test_append_to_existing_reactors", () => {
    const x = xtags4();
    x.newAppData(ACAD_REACTORS, [new DXFTag(330, "DEAD")]);
    let reactors = x.getAppDataContent(ACAD_REACTORS);
    reactors.push(new DXFTag(330, "DEAD2"));
    x.setAppDataContent(ACAD_REACTORS, reactors);

    reactors = x.getAppDataContent(ACAD_REACTORS);
    expect(reactors[0]!.isEqual(new DXFTag(330, "DEAD"))).toBe(true);
    expect(reactors[1]!.isEqual(new DXFTag(330, "DEAD2"))).toBe(true);
  });
});

const NO_REACTORS = `  0
TEXT
  5
8C9
330
6D
100
AcDbEntity
  8
0
100
AcDbText
 10
4.30
 20
1.82
 30
0.0
 40
0.125
  1
Title:
 41
0.85
  7
ARIALNARROW
`;

describe("ExtendedTags legacy / special structures", () => {
  it("test_legacy_mode", () => {
    // Legacy mode does the same job as filter_subclass_markers().
    const tags = ExtendedTags.fromText(LEICA_DISTO_TAGS, true);
    expect(tags.noclass.length).toBe(9);
    expect(tags.subclasses.length).toBe(1);
    expect(tags.noclass[0]!.isEqual([0, "LINE"])).toBe(true);
    expect(tags.noclass[1]!.isEqual([8, "LEICA_DISTO_3D"])).toBe(true);
    expect(tags.noclass.at(-1)!.isEqual([210, [0, 0, 1]])).toBe(true);
  });

  it("test_group_code_1000_outside_XDATA", () => {
    const tags = new ExtendedTags(Tags.fromText(BLOCKBASEPOINTPARAMETER_CVIL_3D_2018));
    expect(tags.dxftype()).toBe("BLOCKBASEPOINTPARAMETER");
    expect(tags.subclasses.length).toBe(6);
    const blockBasePointParameter = tags.getSubclass("AcDbBlockBasepointParameter");
    expect(blockBasePointParameter.length).toBe(3);
    expect(blockBasePointParameter[0]!.isEqual([100, "AcDbBlockBasepointParameter"])).toBe(true);
    expect(blockBasePointParameter[1]!.isEqual([1011, [0.0, 0.0, 0.0]])).toBe(true);
    expect(blockBasePointParameter[2]!.isEqual([1012, [0.0, 0.0, 0.0]])).toBe(true);

    const blockElement = tags.getSubclass("AcDbBlockElement");
    expect(blockElement[4]!.isEqual([1071, 0])).toBe(true);

    const lines = writeTags(tags);
    expect(lines.split("\n").length).toBe(
      BLOCKBASEPOINTPARAMETER_CVIL_3D_2018.split("\n").length,
    );
  });

  it("test_xrecord_with_group_code_102", () => {
    const tags = new ExtendedTags(Tags.fromText(XRECORD_WITH_GROUP_CODE_102));
    expect(tags.dxftype()).toBe("XRECORD");
    expect(tags.appdata.length).toBe(1);
    expect(tags.noclass[2]!.isEqual([102, 0])).toBe(true); // 0 == index in appdata list
    expect(tags.appdata[0]![0]!.isEqual([102, "{ACAD_REACTORS"])).toBe(true);

    const xrecord = tags.getSubclass("AcDbXrecord");
    expect(xrecord[2]!.isEqual([102, "ACAD_ROUNDTRIP_PRE2007_TABLESTYLE"])).toBe(true);
    // +1 == appending '\n'
    expect([...tags].length * 2 + 1).toBe(
      XRECORD_WITH_GROUP_CODE_102.split("\n").length,
    );
  });

  it("test_xrecord_with_long_closing_tag", () => {
    const tags = new ExtendedTags(Tags.fromText(XRECORD_APP_DATA_LONG_CLOSING_TAG));
    expect(tags.dxftype()).toBe("XRECORD");
    // real app data just exists only in the base class, app data marker in
    // AcDbXrecord are just tags, interpreted by the associated application
    expect(tags.appdata.length).toBe(1);
    expect(tags.subclasses[1]!.length).toBe(35);
  });
});

const LEICA_DISTO_TAGS = `0
LINE
100
AcDbEntity
8
LEICA_DISTO_3D
62
256
6
ByLayer
5
75
100
AcDbLine
10
0.819021
20
-0.633955
30
-0.273577
11
0.753216
21
-0.582009
31
-0.276937
39
0
210
0
220
0
230
1
`;

const BLOCKBASEPOINTPARAMETER_CVIL_3D_2018 = `0
BLOCKBASEPOINTPARAMETER
5
4C25
330
4C23
100
AcDbEvalExpr
90
1
98
33
99
4
100
AcDbBlockElement
300
Base Point
98
33
99
4
1071
0
100
AcDbBlockParameter
280
1
281
0
100
AcDbBlock1PtParameter
1010
-3.108080399920343
1020
-0.9562299080084814
1030
0.0
93
0
170
0
171
0
100
AcDbBlockBasepointParameter
1011
0.0
1021
0.0
1031
0.0
1012
0.0
1022
0.0
1032
0.0
`;

const XRECORD_WITH_GROUP_CODE_102 = `0
XRECORD
5
D9B071D01A0CB6A5
102
{ACAD_REACTORS
330
D9B071D01A0CB69D
102
}
330
D9B071D01A0CB69D
100
AcDbXrecord
280
 1
102
ACAD_ROUNDTRIP_PRE2007_TABLESTYLE
90
    4
91
    0
1

92
    4
93
    0
2

94
    4
95
    0
3

`;

const XRECORD_APP_DATA_LONG_CLOSING_TAG = `  0
XRECORD
5
2F9
102
{ACAD_REACTORS
330
2FF
102
}
330
2FF
100
AcDbXrecord
280
1
1
AcDb_Thumbnail_Schema
102
{ATTRRECORD
341
2FA
102
USUAL_102_TAG_INSIDE_APP_DATA
2
AcDbDs::TreatedAsObjectData
280
1
291
1
102
ATTRRECORD}
102
USUAL_102_TAG_OUTSIDE_APP_DATA
102
{ATTRRECORD
341
2FB
2
AcDbDs::Legacy
280
1
291
1
102
ATTRRECORD}
2
AcDbDs::ID
280
10
91
8
102
{ATTRRECORD
341
2FC
2
AcDs:Indexable
280
1
291
1
102
ATTRRECORD}
102
{ATTRRECORD
341
2FD
2
AcDbDs::HandleAttribute
280
7
282
1
102
ATTRRECORD}
2
Thumbnail_Data
280
15
91
0
`;
