// Port of upstream/tests/test_00_dxf_low_level_structs/test_053_embedded_object_tags.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { isEmbeddedObjectMarker } from "../../src/lldxf/types.js";

const MTEXT = String.raw`0
MTEXT
5
278
330
1F
100
AcDbEntity
8
0
100
AcDbMText
10
2762.147
20
2327.073
30
0.0
40
2.5
41
18.851
46
0.0
71
1
72
5
1
{\fArial|b0|i0|c162|p34;CHANGE;\P\P\PTEXT}
73
1
44
1.0
101
Embedded Object
70
1
10
1.0
20
0.0
30
0.0
11
2762.147
21
2327.073
31
0.0
40
18.851
41
0.0
42
15.428
43
15.042
71
2
72
1
44
18.851
45
12.5
73
0
74
0
46
0.0
`;

const mtextTags = (): ExtendedTags => ExtendedTags.fromText(MTEXT);

describe("embedded object tags", () => {
  it("test_parse_embedded_object", () => {
    const tags = mtextTags();
    expect(tags.embeddedObjects).not.toBeNull();
    expect(tags.embeddedObjects!.length).toBe(1);
  });

  it("test_embedded_object_structure", () => {
    const embObj = mtextTags().embeddedObjects![0]!;
    expect(isEmbeddedObjectMarker(embObj[0]!)).toBe(true);
    expect(embObj.length).toBe(15);
    expect(embObj.at(-1)!.isEqual([46, 0.0])).toBe(true);
  });

  it("test_mtext_structure", () => {
    expect(mtextTags().subclasses[2]!.length).toBe(10);
    // PORT: remaining assertions use `ezdxf.entities.mtext.MText` (entities
    // module, out of scope). Only the ExtendedTags structure is verified here.
  });

  // PORT: out of scope — targets `ezdxf.entities.mtext.MText` (entities module
  // not yet ported).
  it.skip("test_mtext_set_text", () => {});
});

const twoEmbeddedObjects = (): ExtendedTags =>
  ExtendedTags.fromText(`0
TEST
5
FFFF
101
Embedded Object
1
Text
101
Embedded Object
2
Text2
`);

describe("two embedded objects", () => {
  it("test_two_embedded_objects", () => {
    const tags = twoEmbeddedObjects();
    expect(tags.embeddedObjects!.length).toBe(2);

    let embObj = tags.embeddedObjects![0]!;
    expect(isEmbeddedObjectMarker(embObj[0]!)).toBe(true);
    expect(embObj[1]!.isEqual([1, "Text"])).toBe(true);

    embObj = tags.embeddedObjects![1]!;
    expect(isEmbeddedObjectMarker(embObj[0]!)).toBe(true);
    expect(embObj[1]!.isEqual([2, "Text2"])).toBe(true);
  });

  it("test_iter_tags", () => {
    const tags = twoEmbeddedObjects();
    const flatTags = [...tags];
    expect(flatTags.length).toBe(6);
    expect(flatTags[0]!.isEqual([0, "TEST"])).toBe(true);
    expect(flatTags.at(-1)!.isEqual([2, "Text2"])).toBe(true);
  });
});
