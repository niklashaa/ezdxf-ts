// Port of upstream/tests/test_02_dxf_graphics/test_252_acad_proxy_entity.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { beforeAll, it, expect } from "vitest";
import * as ezdxf from "../../src/index.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import * as factory from "../../src/entities/factory.js";
import { ACADProxyEntity } from "../../src/entities/acadProxyEntity.js";
import {
  TagCollector,
  basicTagsFromText,
} from "../../src/lldxf/tagwriter.js";
import { DXF2013 } from "../../src/lldxf/const.js";
import { Matrix44 } from "../../src/math/index.js";
import { CopyNotSupported } from "../../src/entities/copy.js";

let proxy: ACADProxyEntity;

beforeAll(() => {
  const xtags = ExtendedTags.fromText(AEC_DOOR);
  proxy = factory.load(xtags, ezdxf.new("R2018")) as unknown as ACADProxyEntity;
});

it("load acad proxy entity", () => {
  expect(proxy.dxftype()).toBe("ACAD_PROXY_ENTITY");
  expect(proxy.proxyGraphic).not.toBe(undefined); // expected proxy graphic data
});

it("export exact original data", () => {
  const expected = basicTagsFromText(AEC_DOOR);
  const collector = new TagCollector(DXF2013, true, true);
  proxy.exportDxf(collector);
  expect(collector.tags.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(collector.tags[i]!.isEqual(expected[i]!)).toBe(true);
  }
});

const EXPECTED_VIRTUAL_ENTITY_TYPES = [
  "POLYLINE",
  "POLYLINE",
  "ARC",
  "ARC",
  "POLYLINE",
  "POLYLINE",
];

// PORT: BLOCKED — proxy-graphic decoding needs the real `ProxyGraphic`
// (proxygraphic.ts is a phase-6 stub yielding no virtual entities). Un-skip
// once the decoder lands.
it.skip("virtual entities support (blocked: ProxyGraphic decoder stub)", () => {
  const types = [...proxy.virtualEntities()].map((e) => e.dxftype());
  expect(types).toEqual(EXPECTED_VIRTUAL_ENTITY_TYPES);
});

// PORT: BLOCKED — proxy-graphic decoding (see above).
it.skip("virtual sub entities source tracking (blocked: ProxyGraphic decoder stub)", () => {
  const result = new Set([...proxy.virtualEntities()].map((e) => e.sourceOfCopy));
  expect(result.size).toBe(1);
  expect(result.has(proxy)).toBe(true);
});

it("virtual entities if no proxy graphic exists", () => {
  const data = proxy.proxyGraphic;
  proxy.proxyGraphic = undefined;
  expect([...proxy.virtualEntities()].length).toBe(0);
  proxy.proxyGraphic = data;
});

// PORT: BLOCKED — SupportsVirtualEntities protocol helper + proxy-graphic
// decoding (see above).
it.skip("supports virtual entities protocol (blocked: ProxyGraphic decoder stub)", () => {
  const types = [...proxy.virtualEntities()].map((e) => e.dxftype());
  expect(types).toEqual(EXPECTED_VIRTUAL_ENTITY_TYPES);
});

it("proxy entity is not transformable", () => {
  // Transformation is only for the virtual entities possible!
  expect(() => proxy.transform(Matrix44.translate(1, 1, 1))).toThrow(
    /NotImplementedError/,
  );
});

it("proxy graphic is not copyable", () => {
  // Has to be copied as virtual entities!
  expect(() => proxy.copy()).toThrow(CopyNotSupported);
});

const AEC_DOOR = `  0
ACAD_PROXY_ENTITY
  5
59D
330
1F
100
AcDbEntity
  8
fire door - 60 mins
100
AcDbProxyEntity
 90
498
 91
518
 71
33
 97
155
 70
0
160
728
310
D80200000D0000000C00000010000000050000000C0000000E000000000100000C00000012000000FF7F0000100000002200000000000000000000000C00000010000000050000000C00000012000000000000000C0000000E000000010000006C00000007000000040000008705D40EB308C2404F852AD01EBFC340000000
310
0000000000188DCA03B308C240BF872AD01EA6C34000000000000000003988CA03B33AC240E19617BA1EA6C3400000000000000000A800D40EB33AC240719417BA1EBFC34000000000000000006C000000070000000400000043041686B408C2407A322AD01E11C7400000000000000000B27C1F91B408C2400A302AD01E2A
310
C7400000000000000000D3771F91B43AC2402C3F17BA1E2AC740000000000000000064FF1586B43AC2409C4117BA1E11C74000000000000000006400000004000000A800D40EB33AC240719417BA1EBFC34000000000000000000000000000908A4000000000000000000000000000000000010000000000F0BFD0A43C4F34
310
41DC3EADE1FCFFFFFFEF3F0000000000000000182D4454FB21F93F00000000640000000400000064FF1586B43AC2409C4117BA1E11C74000000000000000000000000000908A4000000000000000000000000000000000010000000000F03FD0A43C4F3441DCBEADE1FCFFFFFFEFBF0000000000000000182D4454FB21F93F
310
000000006C0000000700000004000000A800D40EB33AC240719417BA1EBFC3400000000000000000A36A8A18B33AC2404D9217BA1ED5C340000000000000000038418A18B3E3C340EE9276FE1DD5C34000000000000000003DD7D30EB3E3C340139576FE1DBFC34000000000000000006C000000070000000400000064FF15
310
86B43AC2409C4117BA1E11C740000000000000000069955F7CB43AC240C14317BA1EFBC6400000000000000000FE6B5F7CB4E3C340634476FE1DFBC6400000000000000000F9D51586B4E3C3403E4276FE1D11C7400000000000000000
162
626
311
9267B00330036003200330045003400450032002D0043003200360044002D0034004500300041002D0041004400370042002D003500340033004500420032003400360046003000450035007D00A80
161
1103
310
5430B80950542012A00C46E501D984612017F0E55A03D4D86811A148789E6883B87C56F0FE7FFFFFF79FC56F0FE7FFFFFF79F9A148789E6883B97D52A8000000000004138800000000000204FA000000000001810480A8000000000000092800000000000603920202A8696AA0A8205B88A82A0A82059E206A82A0A8400000
310
000002047A04A82A0A82A0
360
5A1
340
457
 94
0
1001
ACAD
1000
AcRTDxfName
1000
AEC_DOOR
1000
AcRTDxfName
1000
AEC_DOOR
1000
AcRTDxfName
1000
AEC_DOOR
`;
