// Port of upstream/tests/test_02_dxf_graphics/test_236_multileader.py
// Copyright (c) 2018-2022 Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import * as colors from "../../src/colors.js";
import { DXF2010 } from "../../src/lldxf/const.js";
import { Tags } from "../../src/lldxf/tags.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { Matrix44, Z_AXIS, Vec3, X_AXIS, WCSTransform } from "../../src/math/index.js";
import {
  LeaderLine,
  LeaderData,
  compileContextTags,
  MLeaderContext,
  MultiLeader,
  BlockData,
  MTextData,
  type MLeaderStyle,
} from "../../src/entities/mleader.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { AuditError, type Auditor } from "../../src/audit.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length, "tag count mismatch").toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!), `tag ${i} mismatch`).toBe(true);
  }
}

function makeMsp(): VirtualLayout {
  return new VirtualLayout();
}

/** PORT: minimal Auditor mock backed by the document's entitydb (real Auditor is phase 6). */
function makeAuditor(doc: unknown): Auditor & { fixes: { code: number }[] } {
  const fixes: { code: number }[] = [];
  const errors: { code: number }[] = [];
  const noop = (): void => {};
  return {
    doc,
    entitydb: (doc as { entitydb: unknown }).entitydb,
    fixes,
    addError(code: number) {
      errors.push({ code });
    },
    fixedError(code: number) {
      fixes.push({ code });
    },
    trash: noop,
    addPostAuditJob: noop,
    checkOwnerExist: noop,
    checkForValidLayerName: noop,
    checkEntityColorIndex: noop,
    checkEntityLinetype: noop,
    checkEntityLineweight: noop,
    checkExtrusionVector: noop,
    checkTextStyle: noop,
    checkTransparency: noop,
  } as unknown as Auditor & { fixes: { code: number }[] };
}

it("test new multileader", () => {
  const msp = makeMsp();
  const mleader = msp.newEntity("MULTILEADER", {});
  expect(mleader.dxftype()).toBe("MULTILEADER");
  expect(mleader.dxf.style_handle).toBeUndefined();
});

it("test synonym mleader", () => {
  const msp = makeMsp();
  const mleader = msp.newEntity("MLEADER", {});
  expect(mleader.dxftype()).toBe("MLEADER");
  expect(mleader.dxf.style_handle).toBeUndefined();
});

describe("TestMLeaderStyle", () => {
  let doc: ReturnType<typeof newDoc>;
  let newStyle: MLeaderStyle;

  beforeAll(() => {
    doc = newDoc("R2007");
    newStyle = (doc.mleader_styles as never as {
      "new"(name: string): MLeaderStyle;
    }).new("TEST1");
  });

  it("test standard mleader style", () => {
    const mleaderStyle = (
      doc.mleader_styles as never as { get(name: string): MLeaderStyle }
    ).get("Standard");
    expect(mleaderStyle.dxftype()).toBe("MLEADERSTYLE");
    expect(mleaderStyle.dxf.content_type).toBe(2);
    const textstyleHandle = mleaderStyle.dxf.text_style_handle as string;
    const standard = doc.entitydb.get(textstyleHandle)!;
    expect(standard.dxf.name).toBe("Standard");
    expect(
      mleaderStyle.dxf.leader_linetype_handle,
      "default linetype handle is not set (BYLAYER)",
    ).toBeUndefined();
    expect(
      mleaderStyle.dxf.arrow_head_handle,
      "default arrow handle is not set (closed filled)",
    ).toBeUndefined();
    expect(
      mleaderStyle.dxf.block_record_handle,
      "BLOCK_RECORD handle is not set",
    ).toBeUndefined();
  });

  it("test audit fixes invalid text style handle", () => {
    newStyle.dxf.text_style_handle = "ABBA";
    const auditor = makeAuditor(doc);
    newStyle.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    const textStyle = doc.entitydb.get(newStyle.dxf.text_style_handle as string)!;
    expect(textStyle.dxf.name).toBe("Standard");
  });

  it("test audit fixes invalid arrow head handle", () => {
    newStyle.dxf.arrow_head_handle = "ABBA";
    const auditor = makeAuditor(doc);
    newStyle.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(newStyle.dxf.arrow_head_handle, "reset to None").toBeUndefined();
  });

  it("test audit fixes invalid block record handle", () => {
    newStyle.dxf.block_record_handle = "ABBA";
    const auditor = makeAuditor(doc);
    newStyle.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(newStyle.dxf.block_record_handle, "reset to None").toBeUndefined();
  });
});

function matrix(scale = 1.0, rotate = 0, tx = 0, ty = 0, tz = 0): Matrix44 {
  return Matrix44.scale(scale)
    .matmul(Matrix44.zRotate(radians(rotate)))
    .matmul(Matrix44.translate(tx, ty, tz));
}

const LEADER_LINE_1 = `304
LEADER_LINE{
 10
181.0
 20
176.0
 30
0.0
 90
0
 11
204.0
 21
159.0
 31
0.0
 12
206.0
 22
158.0
 32
0.0
 91
0
 92
-1056964608
305
}
`;

describe("TestLeaderLine", () => {
  const tags = (): Tags => Tags.fromText(LEADER_LINE_1);

  it("test parse", () => {
    const line = LeaderLine.load(tags() as unknown as DXFTag[]);
    expect(line.vertices.length).toBe(1);
    expect(line.breaks.length).toBe(3);
    expect(line.index).toBe(0);
    expect(line.color).toBe(colors.BY_BLOCK_RAW_VALUE);
  });

  it("test export dxf", () => {
    const expected = basicTagsFromText(LEADER_LINE_1);
    const line = LeaderLine.load(tags() as unknown as DXFTag[]);
    const collector = new TagCollector();
    line.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);
  });

  it("test transform", () => {
    const point = new Vec3(2, 3, 0);
    const markerValue = 777;
    const m = matrix(1.0, 30, 7, 9);
    const pointTransformed = m.transform(point);

    const line = new LeaderLine();
    line.vertices.push(point);
    line.breaks.push(point);
    line.index = markerValue;
    line.color = markerValue;
    line.transform(new WCSTransform(m));

    expect(line.vertices[0]!.isclose(pointTransformed)).toBe(true);
    expect((line.breaks[0] as Vec3).isclose(pointTransformed)).toBe(true);
    expect(line.index).toBe(markerValue);
    expect(line.color).toBe(markerValue);
  });
});

const LEADER_1 = `302
LEADER{
290
1
291
1
10
213.9
20
199.1
30
0.0
11
1.0
21
0.0
31
0.0
12
215.2
22
199.1
32
0.0
13
219.0
23
199.1
33
0.0
90
0
40
8.0
304
LEADER_LINE{
10
195.8
20
176.1
30
0.0
91
0
92
-1056964608
305
}
271
0
303
}
`;

describe("TestLeader", () => {
  const tags = (): Tags => Tags.fromText(LEADER_1);

  it("test parse", () => {
    const ctx = compileContextTags(tags() as unknown as DXFTag[], 303);
    const leader = LeaderData.load(ctx);
    expect(leader.lines.length).toBe(1);
    expect(leader.has_last_leader_line).toBe(1);
    expect(leader.has_dogleg_vector).toBe(1);
    expect(leader.last_leader_point.isEqual([213.9, 199.1, 0])).toBe(true);
    expect(leader.dogleg_vector.isEqual([1, 0, 0])).toBe(true);
    expect(leader.breaks.length).toBe(2);
    expect(leader.dogleg_length).toBe(8.0);
    expect(leader.index).toBe(0);
  });

  it("test export dxf", () => {
    const expected = basicTagsFromText(LEADER_1);
    const ctx = compileContextTags(tags() as unknown as DXFTag[], 303);
    const leader = LeaderData.load(ctx);
    const collector = new TagCollector();
    leader.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);
  });

  it("test transform", () => {
    const point = new Vec3(2, 3, 0);
    const markerValue = 777;
    const doglegLength = 1.0;
    const m = matrix(1.0, 30, 7, 9);
    const pointTransformed = m.transform(point);
    const directionTransformed = m.transformDirection(point);

    const leader = new LeaderData();
    leader.last_leader_point = point;
    leader.dogleg_vector = point;
    leader.dogleg_length = doglegLength;
    leader.breaks.push(point);
    leader.has_last_leader_line = markerValue;
    leader.has_dogleg_vector = markerValue;

    leader.transform(new WCSTransform(m));
    expect(leader.last_leader_point.isclose(pointTransformed)).toBe(true);
    expect(leader.dogleg_vector.isclose(directionTransformed.normalize())).toBe(
      true,
    );
    expect(leader.dogleg_length).toBeCloseTo(doglegLength, 6);
    expect(leader.breaks[0]!.isclose(pointTransformed)).toBe(true);
    expect(leader.has_last_leader_line).toBe(markerValue);
    expect(leader.has_dogleg_vector).toBe(markerValue);
  });

  it("test scaling", () => {
    const doglegLength = 2.0;
    const scale = 3.0;
    const m = matrix(scale, 30, 7, 9);
    const leader = new LeaderData();
    leader.dogleg_length = doglegLength;
    leader.transform(new WCSTransform(m));
    expect(leader.dogleg_length).toBeCloseTo(doglegLength * scale, 6);
  });
});

// --- MLeaderTesting shared context tests ------------------------------------

function ctxFromText(text: string): MLeaderContext {
  const tags = MultiLeader.extractContextData(Tags.fromText(text));
  return MLeaderContext.load(compileContextTags(tags, 301));
}

function mleaderFromText(text: string): MultiLeader {
  return MultiLeader.load(ExtendedTags.fromText(text)) as MultiLeader;
}

function sharedContextTests(text: () => string): void {
  it("test context attribs definition", () => {
    const ctx = ctxFromText(text());
    for (const name of ctx.ATTRIBS.values()) {
      expect(Object.hasOwn(ctx, name) || name in ctx).toBe(true);
    }
  });

  it("test mleader export dxf", () => {
    const expected = basicTagsFromText(text());
    const mleader = mleaderFromText(text());
    const collector = new TagCollector(DXF2010);
    mleader.exportDxf(collector);
    expectTagsEqual(collector.tags, expected);
  });
}

describe("TestMTextContext", () => {
  const text = (): string => MTEXT_MLEADER_R2010;
  sharedContextTests(text);

  it("test mtext data attribs definition", () => {
    const ctx = ctxFromText(text());
    const mtext = ctx.mtext!;
    for (const name of mtext.ATTRIBS.values()) {
      expect(name in mtext).toBe(true);
    }
  });

  it("test load mtext context", () => {
    const ctx = ctxFromText(text());
    expect(ctx.leaders.length).toBe(2);
    expect(ctx.scale).toBe(1);
    expect(ctx.base_point.isEqual([187.4, 185, 0])).toBe(true);
    expect(ctx.char_height).toBe(5);
    expect(ctx.arrow_head_size).toBe(3);
    expect(ctx.landing_gap_size).toBe(2.5);
    expect(ctx.left_attachment).toBe(1);
    expect(ctx.right_attachment).toBe(1);
    expect(ctx.attachment_type).toBe(0);
    expect(ctx.mtext).not.toBeNull();
    expect(ctx.block).toBeNull();
    expect(ctx.plane_origin.isEqual([1, 2, 3])).toBe(true);
    expect(ctx.plane_x_axis.isEqual([0, 1, 0])).toBe(true);
    expect(ctx.plane_y_axis.isEqual([1, 0, 0])).toBe(true);
    expect(ctx.plane_normal_reversed).toBe(1);
    expect(ctx.top_attachment).toBe(8);
    expect(ctx.bottom_attachment).toBe(8);
    expect(ctx.plane_z_axis.isclose(Z_AXIS)).toBe(true);
  });

  it("test mtext data", () => {
    const mtext = ctxFromText(text()).mtext!;
    expect(mtext.default_content).toBe("MTEXT-DATA-CONTENT");
    expect(mtext.extrusion.isEqual([1, 0, 0])).toBe(true);
    expect(mtext.style_handle).toBe("FEFE");
    expect(mtext.insert.isEqual([236.6, 187.0, 0])).toBe(true);
    expect(mtext.text_direction.isEqual([0, 1, 0])).toBe(true);
    expect(mtext.rotation).toBe(0.2);
    expect(mtext.width).toBe(104.6);
    expect(mtext.line_spacing_factor).toBe(1.5);
    expect(mtext.line_spacing_style).toBe(1);
    expect(mtext.color).toBe(colors.BY_BLOCK_RAW_VALUE);
    expect(mtext.alignment).toBe(3);
    expect(mtext.flow_direction).toBe(1);
    expect(mtext.bg_color).toBe(-939524096);
    expect(mtext.bg_scale_factor).toBe(2);
    expect(mtext.bg_transparency).toBe(0);
    expect(mtext.use_window_bg_color).toBe(0);
    expect(mtext.has_bg_fill).toBe(0);
    expect(mtext.column_type).toBe(0);
    expect(mtext.use_auto_height).toBe(0);
    expect(mtext.column_width).toBe(0.0);
    expect(mtext.column_gutter_width).toBe(0.0);
    expect(mtext.column_flow_reversed).toBe(0);
    expect(mtext.column_sizes.length).toBe(0);
    expect(mtext.use_word_break).toBe(0);
  });

  it("test transform context", () => {
    const point = new Vec3(2, 3, 0);
    const markerValue = 777;
    const length = 1.0;
    const scale = 3.0;
    const m = matrix(scale, 30, 7, 9);
    const pointTransformed = m.transform(point);

    const ctx = new MLeaderContext();
    ctx.base_point = point;
    ctx.char_height = length;
    ctx.arrow_head_size = length;
    ctx.landing_gap_size = length;
    ctx.left_attachment = markerValue;
    ctx.right_attachment = markerValue;
    ctx.top_attachment = markerValue;
    ctx.bottom_attachment = markerValue;
    ctx.text_align_type = markerValue;
    ctx.attachment_type = markerValue;

    ctx.transform(new WCSTransform(m));
    expect(ctx.scale).toBeCloseTo(scale, 6);
    expect(ctx.base_point.isclose(pointTransformed)).toBe(true);
    expect(ctx.char_height).toBeCloseTo(scale * length, 6);
    expect(ctx.arrow_head_size).toBeCloseTo(scale * length, 6);
    expect(ctx.landing_gap_size).toBeCloseTo(scale * length, 6);
    expect(ctx.left_attachment).toBe(markerValue);
    expect(ctx.right_attachment).toBe(markerValue);
    expect(ctx.top_attachment).toBe(markerValue);
    expect(ctx.bottom_attachment).toBe(markerValue);
    expect(ctx.text_align_type).toBe(markerValue);
    expect(ctx.attachment_type).toBe(markerValue);
    expect(ctx.plane_origin.isclose(m.transform([0, 0, 0]))).toBe(true);
    expect(ctx.plane_x_axis.isclose(m.transformDirection([1, 0, 0]).normalize())).toBe(
      true,
    );
    expect(ctx.plane_y_axis.isclose(m.transformDirection([0, 1, 0]).normalize())).toBe(
      true,
    );
    expect(ctx.plane_normal_reversed).toBe(0);
  });

  it("test transform context reversed extrusion", () => {
    const ctx = new MLeaderContext();
    ctx.transform(new WCSTransform(Matrix44.scale(-1, 1, 1)));
    expect(ctx.plane_normal_reversed).toBe(1);
  });

  it("test transform mtext data", () => {
    const point = new Vec3(2, 3, 0);
    const length = 1.5;
    const scale = 3.0;
    const m = matrix(scale, 30, 7, 9);
    const pointTransformed = m.transform(point);

    const mtext = new MTextData();
    mtext.insert = point;
    mtext.width = length;
    mtext.defined_height = length;
    mtext.column_width = length;
    mtext.column_gutter_width = length;
    mtext.column_sizes = [length];
    mtext.transform(new WCSTransform(m));

    expect(mtext.insert.isclose(pointTransformed)).toBe(true);
    expect(mtext.text_direction.isclose(m.transformDirection(X_AXIS, true))).toBe(true);
    expect(mtext.rotation).toBeCloseTo(radians(30), 6);
    expect(mtext.width).toBeCloseTo(scale * length, 6);
    expect(mtext.defined_height).toBeCloseTo(scale * length, 6);
    expect(mtext.column_width).toBeCloseTo(scale * length, 6);
    expect(mtext.column_gutter_width).toBeCloseTo(scale * length, 6);
    expect(mtext.column_sizes[0]!).toBeCloseTo(scale * length, 6);
  });

  it("test transform mtext extrusion", () => {
    const mtext = new MTextData();
    const m = Matrix44.scale(-1, 1, 1);
    mtext.transform(new WCSTransform(m));
    expect(mtext.text_direction.isclose(m.transform(X_AXIS))).toBe(true);
    expect(
      mtext.extrusion.isclose(m.transform(Z_AXIS).negate()),
      "expected reversed z-axis",
    ).toBe(true);
  });
});

describe("TestBlockContext", () => {
  const text = (): string => BLOCK_MLEADER_R2010;
  sharedContextTests(text);

  it("test block data attribs definition", () => {
    const block = ctxFromText(text()).block!;
    for (const name of block.ATTRIBS.values()) {
      expect(name in block).toBe(true);
    }
  });

  it("test load block context", () => {
    const ctx = ctxFromText(text());
    expect(ctx.leaders.length).toBe(1);
    expect(ctx.scale).toBe(1);
    expect(ctx.base_point.isEqual([8.42, 0.7, 0])).toBe(true);
    expect(ctx.char_height).toBe(5);
    expect(ctx.arrow_head_size).toBe(3);
    expect(ctx.landing_gap_size).toBe(2.5);
    expect(ctx.left_attachment).toBe(1);
    expect(ctx.right_attachment).toBe(1);
    expect(ctx.attachment_type).toBe(0);
    expect(ctx.mtext).toBeNull();
    expect(ctx.block).not.toBeNull();
    expect(ctx.plane_origin.isEqual([1, 2, 3])).toBe(true);
    expect(ctx.plane_x_axis.isEqual([0, 1, 0])).toBe(true);
    expect(ctx.plane_y_axis.isEqual([1, 0, 0])).toBe(true);
    expect(ctx.plane_normal_reversed).toBe(1);
    expect(ctx.top_attachment).toBe(8);
    expect(ctx.bottom_attachment).toBe(8);
  });

  it("test block data", () => {
    const block = ctxFromText(text()).block!;
    expect(block.block_record_handle).toBe("FEFE");
    expect(block.extrusion.isEqual([0, 0, 1])).toBe(true);
    expect(block.insert.isEqual([18.42, 0.7, 0])).toBe(true);
    expect(block.scale.isEqual([1.0, 2.0, 3.0])).toBe(true);
    expect(block.rotation).toBe(0.2);
    expect(block.color).toBe(colors.BY_BLOCK_RAW_VALUE);
  });

  it("test get transformation matrix", () => {
    const block = ctxFromText(text()).block!;
    // The transformation matrix is stored in transposed order of Matrix44()!
    expect(block._matrix).toEqual([
      1, 0, 0, 18.42, 0, 1, 0, 0.7, 0, 0, 1, 0, 0, 0, 0, 1,
    ]);
    const row3 = block.matrix44.getRow(3);
    expect([...row3]).toEqual([18.42, 0.7, 0, 1]);
  });

  it("test set transformation matrix", () => {
    const m = new Matrix44();
    m.setRow(3, [4, 3, 2, 1]);
    const block = new BlockData();
    block.matrix44 = m;
    expect(block._matrix).toEqual([1, 0, 0, 4, 0, 1, 0, 3, 0, 0, 1, 2, 0, 0, 0, 1]);
  });

  it("test transform block data", () => {
    const point = new Vec3(2, 3, 0);
    const scale = 3.0;
    const m = matrix(scale, 30, 7, 9);

    const block = new BlockData();
    block.insert = point;
    block.transform(new WCSTransform(m));
    expect(block.insert.isclose(m.transform(point))).toBe(true);
    expect(block.scale.isclose(new Vec3(scale, scale, scale))).toBe(true);
    expect(block.rotation).toBeCloseTo(radians(30), 6);
    const actual = [...block.matrix44];
    const expected = [...m];
    for (let i = 0; i < 16; i++) {
      expect(actual[i]!).toBeCloseTo(expected[i]!, 6);
    }
  });

  it("test transform block data x reflection", () => {
    const block = new BlockData();
    block.transform(new WCSTransform(Matrix44.scale(-1, 1, 1)));
    expect(block.extrusion.isclose(Z_AXIS.negate())).toBe(true);
    expect(block.scale.isclose([1, -1, 1])).toBe(true);
  });

  it("test transform block data y reflection", () => {
    const block = new BlockData();
    block.transform(new WCSTransform(Matrix44.scale(1, -1, 1)));
    expect(block.extrusion.isclose(Z_AXIS.negate())).toBe(true);
    expect(block.scale.isclose([1, -1, 1])).toBe(true);
  });

  it("test transform block data xy reflection", () => {
    const block = new BlockData();
    block.transform(new WCSTransform(Matrix44.scale(-1, -1, 1)));
    expect(block.extrusion.isclose(Z_AXIS)).toBe(true);
    expect(block.scale.isclose([1, 1, 1])).toBe(true);
  });
});

const MTEXT_MLEADER_R2010 = `0
MULTILEADER
5
98
330
1F
100
AcDbEntity
8
0
100
AcDbMLeader
270
2
300
CONTEXT_DATA{
40
1.0
10
187.4
20
185.0
30
0.0
41
5.0
140
3.0
145
2.5
174
1
175
1
176
2
177
0
290
1
304
MTEXT-DATA-CONTENT
11
1.0
21
0.0
31
0.0
340
FEFE
12
236.6
22
187.0
32
0.0
13
0.0
23
1.0
33
0.0
42
0.2
43
104.6
44
0.0
45
1.5
170
1
90
-1056964608
171
3
172
1
91
-939524096
141
2.0
92
0
291
0
292
0
173
0
293
0
142
0.0
143
0.0
294
0
295
0
296
0
110
1.0
120
2.0
130
3.0
111
0.0
121
1.0
131
0.0
112
1.0
122
0.0
132
0.0
297
1
302
LEADER{
290
1
291
1
10
246.6
20
185.0
30
0.0
11
-1.0
21
0.0
31
0.0
90
0
40
8.0
304
LEADER_LINE{
10
287.3
20
220.5
30
0.0
91
0
92
-1056964608
305
}
271
0
303
}
302
LEADER{
290
1
291
1
10
179.4
20
185.0
30
0.0
11
1.0
21
0.0
31
0.0
90
1
40
8.0
304
LEADER_LINE{
10
146.5
20
149.0
30
0.0
91
1
92
-1056964608
305
}
271
0
303
}
272
8
273
8
301
}
340
6D
90
330752
170
1
91
-1056964608
341
14
171
-2
290
1
291
1
41
8.0
42
4.0
172
2
343
11
173
1
95
1
174
1
175
0
92
-1056964608
292
0
93
-1056964608
10
1.0
20
1.0
30
1.0
43
0.0
176
0
293
0
294
0
178
0
179
1
45
1.0
271
0
272
9
273
9
`;

const BLOCK_MLEADER_R2010 = `  0
MULTILEADER
5
B5
330
1F
100
AcDbEntity
8
0
100
AcDbMLeader
270
2
300
CONTEXT_DATA{
40
1.0
10
8.42
20
0.70
30
0.0
41
5.0
140
3.0
145
2.5
174
1
175
1
176
0
177
0
290
0
296
1
341
FEFE
14
0.0
24
0.0
34
1.0
15
18.42
25
0.70
35
0.0
16
1.0
26
2.0
36
3.0
46
0.2
93
-1056964608
47
1.0
47
0.0
47
0.0
47
18.42
47
0.0
47
1.0
47
0.0
47
0.70
47
0.0
47
0.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
110
1.0
120
2.0
130
3.0
111
0.0
121
1.0
131
0.0
112
1.0
122
0.0
132
0.0
297
1
302
LEADER{
290
1
291
1
10
9.42
20
0.70
30
0.0
11
1.0
21
0.0
31
0.0
90
0
40
8.0
304
LEADER_LINE{
10
1.15
20
-10.40
30
0.0
91
0
92
-1056964608
305
}
271
0
303
}
272
8
273
8
301
}
340
6D
90
6816768
170
1
91
-1056964608
341
14
171
-2
290
1
291
1
41
8.0
42
4.0
172
1
343
11
173
1
95
1
174
1
175
0
92
-1056964608
292
0
344
94
93
-1056964608
10
1.0
20
1.0
30
1.0
43
0.0
176
0
293
0
330
A3
177
1
44
0.0
302
B
294
0
178
0
179
1
45
1.0
271
0
272
9
273
9
`;

void AuditError;
